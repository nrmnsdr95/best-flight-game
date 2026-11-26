import * as THREE from '../vendor/three.module.min.js';

/**
 * Smooth Chase, Lit 3D Cockpit, and Scenic Orbit camera controller.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'chase'; // 'chase' | 'cockpit' | 'orbit'
    this.modes = ['chase', 'cockpit', 'orbit'];
    this.smoothPos = new THREE.Vector3();
    this.smoothLook = new THREE.Vector3();
    this.initialized = false;
    this.orbitAngle = 0.55;
  }

  cycleMode() {
    const idx = (this.modes.indexOf(this.mode) + 1) % this.modes.length;
    this.mode = this.modes[idx];
    this.initialized = false;
    return this.mode;
  }

  setMode(mode) {
    if (this.modes.includes(mode)) {
      this.mode = mode;
      this.initialized = false;
    }
  }

  update(physics, aircraft, dt, time) {
    const isCockpit = this.mode === 'cockpit';
    aircraft.setCockpitMode(isCockpit);

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(physics.quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(physics.quat);

    if (isCockpit) {
      // Pilot eye position inside Kestrel-9 lit cockpit, clear of nose cone
      const eyeLocal = new THREE.Vector3(0, 0.92, -1.72).applyQuaternion(physics.quat);
      const eyePos = physics.position.clone().add(eyeLocal);
      const lookTarget = eyePos.clone().addScaledVector(forward, 60).addScaledVector(up, -2.2);

      this.camera.position.copy(eyePos);
      this.camera.up.copy(up);
      this.camera.lookAt(lookTarget);
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.mode === 'orbit') {
      this.orbitAngle += dt * 0.28;
      const dist = 16.5;
      const desiredPos = physics.position
        .clone()
        .add(new THREE.Vector3(Math.sin(this.orbitAngle) * dist, 4.2, Math.cos(this.orbitAngle) * dist));
      this.camera.position.copy(desiredPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(physics.position);
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
      return;
    }

    // Chase Cam: smooth spring-damped behind & above aircraft
    const worldUp = new THREE.Vector3(0, 1, 0);
    const blendedUp = up.clone().lerp(worldUp, 0.72).normalize();
    const desiredPos = physics.position
      .clone()
      .addScaledVector(forward, -15.5)
      .addScaledVector(blendedUp, 4.1);

    const desiredLook = physics.position.clone().addScaledVector(forward, 26);

    if (!this.initialized) {
      this.smoothPos.copy(desiredPos);
      this.smoothLook.copy(desiredLook);
      this.initialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-dt * 9.5);
      const lookAlpha = 1 - Math.exp(-dt * 14.0);
      this.smoothPos.lerp(desiredPos, posAlpha);
      this.smoothLook.lerp(desiredLook, lookAlpha);
    }

    this.camera.position.copy(this.smoothPos);
    this.camera.up.copy(blendedUp);
    this.camera.lookAt(this.smoothLook);

    const targetFov = 60 + THREE.MathUtils.clamp((physics.knots - 90) * 0.08, 0, 14);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 5));
    this.camera.updateProjectionMatrix();
  }
}
