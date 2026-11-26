import * as THREE from '../vendor/three.module.min.js';
import { RUNWAY_ELEVATION } from './terrain-world.js';

const GRAVITY = 9.81;
const KNOTS_PER_MS = 1.94384;

/**
 * 3D fixed-wing flight dynamics with lift, drag, stall, flaps, gear,
 * fuel consumption, hull damage, crosswind, and runway/terrain collision.
 */
export class FlightPhysics {
  constructor(world) {
    this.world = world;
    this.position = new THREE.Vector3(0, RUNWAY_ELEVATION + 1.15, 195);
    this.velocity = new THREE.Vector3(0, 0, -55);
    this.quat = new THREE.Quaternion();
    this.angularVel = new THREE.Vector3(0, 0, 0);

    this.throttle = 0.72;
    this.flaps = false;
    this.flapsPos = 0;
    this.gearDown = true;
    this.gearPos = 1;
    this.airbrake = false;

    this.fuel = 100;
    this.hull = 100;

    this.airspeed = 55;
    this.knots = 107;
    this.altitude = RUNWAY_ELEVATION + 1.15;
    this.agl = 1.15;
    this.heading = 0;
    this.pitch = 0;
    this.roll = 0;
    this.vsi = 0;
    this.aoa = 0;
    this.gForce = 1;

    this.onGround = false;
    this.stalling = false;
    this.overspeed = false;
    this.gearWarning = false;
    this.lowFuel = false;
    this.crashed = false;
    this.crashReason = '';
    this.landedSafely = false;
    this.touchdownJustHappened = false;

    this.wind = new THREE.Vector3(0, 0, 0);
    this.gustStrength = 0;
  }

  reset({ position, headingDeg = 0, pitchDeg = 0, rollDeg = 0, speed = 68, throttle = 0.72, gearDown = false, flaps = false }) {
    this.position.copy(position);
    this.quat.setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(pitchDeg),
        THREE.MathUtils.degToRad(-headingDeg),
        THREE.MathUtils.degToRad(-rollDeg),
        'YXZ'
      )
    );
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quat);
    this.velocity.copy(forward).multiplyScalar(speed);
    this.angularVel.set(0, 0, 0);

    this.throttle = throttle;
    this.flaps = flaps;
    this.flapsPos = flaps ? 1 : 0;
    this.gearDown = gearDown;
    this.gearPos = gearDown ? 1 : 0;
    this.airbrake = false;

    this.fuel = 100;
    this.hull = 100;
    this.crashed = false;
    this.crashReason = '';
    this.landedSafely = false;
    this.onGround = false;
    this.stalling = false;
    this.touchdownJustHappened = false;

    this._computeDerivedMetrics();
  }

  setWind(windVec, gustStrength = 0) {
    this.wind.copy(windVec);
    this.gustStrength = gustStrength;
  }

  step(dt, input, time = 0) {
    this.touchdownJustHappened = false;
    if (this.crashed || this.landedSafely) return;

    const clampedDt = Math.min(dt, 0.05);

    // Throttle & systems
    this.throttle = THREE.MathUtils.clamp(this.throttle + (input.throttleDelta || 0) * clampedDt * 0.55, 0, 1);
    this.flapsPos += ((this.flaps ? 1 : 0) - this.flapsPos) * Math.min(1, clampedDt * 3.5);
    this.gearPos += ((this.gearDown ? 1 : 0) - this.gearPos) * Math.min(1, clampedDt * 2.5);
    this.airbrake = !!input.airbrake;

    // Fuel consumption
    if (this.fuel > 0) {
      const abFactor = this.throttle > 0.85 ? 1.85 : 1.0;
      this.fuel = Math.max(0, this.fuel - (0.09 + this.throttle * 0.34 * abFactor) * clampedDt);
    }
    this.lowFuel = this.fuel < 20;
    const effectiveThrottle = this.fuel > 0 ? this.throttle : 0;

    // Aircraft local axes
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.quat);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.quat);

    // Wind with optional gusts
    const gust = this.gustStrength > 0
      ? new THREE.Vector3(
          Math.sin(time * 1.7) * this.gustStrength,
          Math.sin(time * 2.9) * this.gustStrength * 0.25,
          Math.cos(time * 1.3) * this.gustStrength * 0.5
        )
      : new THREE.Vector3();
    const relVel = this.velocity.clone().sub(this.wind).sub(gust);
    const airspeed = relVel.length();

    // Control authority scales with airspeed
    const authority = THREE.MathUtils.clamp(airspeed / 36, 0.28, 1.15);
    const targetPitchRate = (input.pitch || 0) * 1.25 * authority;
    const targetRollRate = -(input.roll || 0) * 2.25 * authority;
    const targetYawRate = -(input.yaw || 0) * 0.85 * authority;

    // Coordinated bank-to-turn natural yaw
    const bankTurnYaw = -right.y * 0.48 * THREE.MathUtils.clamp(airspeed / 60, 0, 1);

    this.angularVel.x = THREE.MathUtils.lerp(this.angularVel.x, targetPitchRate, clampedDt * 7);
    this.angularVel.z = THREE.MathUtils.lerp(this.angularVel.z, targetRollRate, clampedDt * 8);
    this.angularVel.y = THREE.MathUtils.lerp(this.angularVel.y, targetYawRate + bankTurnYaw, clampedDt * 5);

    const dq = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        this.angularVel.x * clampedDt,
        this.angularVel.y * clampedDt,
        this.angularVel.z * clampedDt,
        'YXZ'
      )
    );
    this.quat.multiply(dq).normalize();

    // Recompute axes after rotation
    forward.set(0, 0, -1).applyQuaternion(this.quat);
    up.set(0, 1, 0).applyQuaternion(this.quat);
    right.set(1, 0, 0).applyQuaternion(this.quat);

    // Angle of Attack
    const fwdSpeed = relVel.dot(forward);
    const upSpeed = relVel.dot(up);
    const aoaRad = airspeed > 4 ? Math.atan2(-upSpeed, Math.max(1, fwdSpeed)) : 0;
    this.aoa = THREE.MathUtils.radToDeg(aoaRad);

    // Stall check
    const stallAoA = 18 + this.flapsPos * 4;
    this.stalling = !this.onGround && (airspeed < 28 || Math.abs(this.aoa) > stallAoA);
    this.overspeed = airspeed > 168;

    // Forces
    const force = new THREE.Vector3(0, -GRAVITY, 0); // mass = 1 normalized

    // Thrust
    const maxThrust = 26.5;
    const abBoost = effectiveThrottle > 0.85 ? 1.28 : 1.0;
    force.addScaledVector(forward, effectiveThrottle * maxThrust * abBoost);

    // Lift
    let cl = 0.16 + THREE.MathUtils.clamp(this.aoa * 0.052, -0.55, 0.95) + this.flapsPos * 0.32;
    if (this.stalling) {
      cl *= 0.42;
      // Gentle nose-drop in stall
      this.angularVel.x -= 0.45 * clampedDt;
    }
    const liftMag = 0.0041 * airspeed * airspeed * cl;
    force.addScaledVector(up, liftMag);
    this.gForce = THREE.MathUtils.clamp(liftMag / GRAVITY, -2.5, 7.5);

    // Side-slip damping (weathervane stability)
    const sideSpeed = relVel.dot(right);
    force.addScaledVector(right, -sideSpeed * 0.55);

    // Drag
    const cd =
      0.011 +
      0.025 * this.flapsPos +
      0.018 * this.gearPos +
      (this.airbrake ? 0.045 : 0) +
      Math.pow(Math.abs(this.aoa) / 25, 2) * 0.025;
    const dragMag = cd * airspeed * airspeed * 0.055;
    if (airspeed > 0.1) {
      force.addScaledVector(relVel.clone().normalize(), -dragMag);
    }

    // Integrate velocity & position
    this.velocity.addScaledVector(force, clampedDt);
    this.position.addScaledVector(this.velocity, clampedDt);

    // Ground & Runway Collision
    const groundY = this.world.getTerrainHeight(this.position.x, this.position.z);
    const wheelClearance = 1.15;
    const surfaceY = groundY + wheelClearance;

    if (this.position.y <= surfaceY) {
      const onRwy = this.world.isOnRunway(this.position.x, this.position.z);
      const sinkRate = this.velocity.y; // negative when descending

      if (!this.onGround) {
        // Initial contact
        if (!onRwy || this.gearPos < 0.7 || Math.abs(this.roll) > 22 || sinkRate < -9.5) {
          this.hull = 0;
          this.crashed = true;
          this.crashReason = !onRwy
            ? 'Terrain impact outside runway.'
            : this.gearPos < 0.7
            ? 'Gear-up belly impact!'
            : 'Excessive sink rate on touchdown.';
          this.position.y = surfaceY;
          this.velocity.set(0, 0, 0);
          return;
        }

        // Valid touchdown
        this.touchdownJustHappened = true;
        if (sinkRate < -5.0) {
          this.hull = Math.max(10, this.hull - Math.round((-sinkRate - 4.5) * 8));
        }
      }

      this.onGround = true;
      this.position.y = surfaceY;
      if (this.velocity.y < 0) this.velocity.y = 0;

      // Level wings on runway
      const euler = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ');
      euler.z *= Math.max(0, 1 - clampedDt * 8);
      if (euler.x < 0) euler.x *= Math.max(0, 1 - clampedDt * 8);
      this.quat.setFromEuler(euler);

      // Rolling friction & brakes
      const brakeDrag = (this.airbrake || input.brake ? 14.0 : 2.2) * clampedDt;
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (horizSpeed > 0.1) {
        const nextSpeed = Math.max(0, horizSpeed - brakeDrag);
        const ratio = nextSpeed / horizSpeed;
        this.velocity.x *= ratio;
        this.velocity.z *= ratio;
      }

      if (onRwy && horizSpeed < 7.5 && effectiveThrottle < 0.25) {
        this.landedSafely = true;
      }
    } else {
      this.onGround = false;
    }

    this._computeDerivedMetrics();
  }

  _computeDerivedMetrics() {
    this.airspeed = this.velocity.length();
    this.knots = this.airspeed * KNOTS_PER_MS;
    this.altitude = Math.max(0, this.position.y);
    const groundY = this.world.getTerrainHeight(this.position.x, this.position.z);
    this.agl = Math.max(0, this.position.y - groundY);
    this.vsi = this.velocity.y;

    const euler = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ');
    this.pitch = THREE.MathUtils.radToDeg(euler.x);
    this.roll = -THREE.MathUtils.radToDeg(euler.z);
    let hdg = -THREE.MathUtils.radToDeg(euler.y);
    this.heading = ((hdg % 360) + 360) % 360;

    this.gearWarning = !this.onGround && !this.gearDown && this.agl < 85 && this.vsi < -2.5;
  }
}
