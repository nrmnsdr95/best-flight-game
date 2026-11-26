import * as THREE from '../vendor/three.module.min.js';
import { RUNWAY_ELEVATION } from './terrain-world.js';

export const MISSION_DEFS = {
  canyon: {
    id: 'canyon',
    name: 'Canyon Ring Slalom',
    badge: 'SLALOM',
    requiresLanding: false,
  },
  recon: {
    id: 'recon',
    name: 'Coastal Recon & Drop',
    badge: 'RECON',
    requiresLanding: true,
  },
  storm: {
    id: 'storm',
    name: 'Stormy Crosswind Approach',
    badge: 'STORM',
    requiresLanding: true,
  },
  free: {
    id: 'free',
    name: 'Free Flight',
    badge: 'SANDBOX',
    requiresLanding: false,
  },
};

/**
 * Manages mission objectives, glowing checkpoint rings, recon beacons, and scoring.
 */
export class MissionManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.activeMissionId = 'canyon';
    this.waypoints = [];
    this.currentIndex = 0;
    this.score = 0;
    this.ringsCleared = 0;
    this.totalRings = 0;
    this.completed = false;
    this.objectiveText = '';
    this.lastEvent = null; // 'ring' | 'drop' | 'complete'

    this.ringMeshes = [];
    this.beaconMeshes = [];
  }

  _clearMeshes() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.ringMeshes = [];
    this.beaconMeshes = [];
  }

  startMission(missionId) {
    this._clearMeshes();
    this.activeMissionId = missionId;
    this.currentIndex = 0;
    this.score = 0;
    this.ringsCleared = 0;
    this.completed = false;
    this.lastEvent = null;

    if (missionId === 'canyon') {
      this.world.setWeather('clear');
      this.waypoints = [
        { type: 'ring', pos: new THREE.Vector3(140, 95, -290), radius: 24 },
        { type: 'ring', pos: new THREE.Vector3(330, 105, -450), radius: 24 },
        { type: 'ring', pos: new THREE.Vector3(500, 95, -540), radius: 24 },
        { type: 'ring', pos: new THREE.Vector3(640, 82, -710), radius: 24 },
        { type: 'ring', pos: new THREE.Vector3(770, 76, -830), radius: 24 },
        { type: 'ring', pos: new THREE.Vector3(920, 80, -930), radius: 24 },
        { type: 'ring', pos: new THREE.Vector3(1080, 90, -1060), radius: 24 },
        { type: 'ring', pos: new THREE.Vector3(960, 145, -1240), radius: 24 },
        { type: 'ring', pos: new THREE.Vector3(620, 155, -1050), radius: 26 },
        { type: 'ring', pos: new THREE.Vector3(220, 120, -680), radius: 26 },
      ];
      this.totalRings = this.waypoints.length;
      this._buildRings();
      this.objectiveText = `Gate 1 / ${this.totalRings} — Enter NE Canyon`;
    } else if (missionId === 'recon') {
      this.world.setWeather('clear');
      this.waypoints = [
        { type: 'beacon', label: 'Southern Atoll Lighthouse', pos: new THREE.Vector3(760, 110, 840), radius: 65 },
        { type: 'beacon', label: 'Western Ridge Outpost', pos: new THREE.Vector3(-960, 175, 680), radius: 65 },
        { type: 'beacon', label: 'Caldera Rim Sensor', pos: new THREE.Vector3(-920, 310, -1080), radius: 75 },
        { type: 'land', label: 'Runway 01', pos: new THREE.Vector3(0, RUNWAY_ELEVATION + 2, 0), radius: 80 },
      ];
      this.totalRings = 3;
      this._buildBeacons();
      this.objectiveText = 'Recon 1/3: Fly low over Southern Atoll Lighthouse';
    } else if (missionId === 'storm') {
      this.world.setWeather('storm');
      this.waypoints = [
        { type: 'ring', pos: new THREE.Vector3(0, 125, 1100), radius: 34 },
        { type: 'ring', pos: new THREE.Vector3(0, 72, 620), radius: 32 },
        { type: 'land', label: 'Runway 01 Touchdown', pos: new THREE.Vector3(0, RUNWAY_ELEVATION + 2, 80), radius: 60 },
      ];
      this.totalRings = 2;
      this._buildRings();
      this.objectiveText = 'Follow approach gates & land on Runway 01 (Crosswind 14 kt)';
    } else {
      this.world.setWeather('clear');
      this.waypoints = [
        { type: 'ring', pos: new THREE.Vector3(0, 95, -420), radius: 28 },
        { type: 'ring', pos: new THREE.Vector3(480, 115, -620), radius: 28 },
        { type: 'ring', pos: new THREE.Vector3(-520, 190, -820), radius: 28 },
      ];
      this.totalRings = this.waypoints.length;
      this._buildRings();
      this.objectiveText = 'Free Flight — Explore Archipelago & Practice Landings';
    }
  }

  _buildRings() {
    for (let i = 0; i < this.waypoints.length; i++) {
      const wp = this.waypoints[i];
      if (wp.type !== 'ring') {
        this.ringMeshes.push(null);
        continue;
      }

      const ringGroup = new THREE.Group();
      ringGroup.position.copy(wp.pos);

      // Orient ring toward next waypoint or runway
      const next = this.waypoints[i + 1]?.pos ?? new THREE.Vector3(0, 45, 0);
      ringGroup.lookAt(next);

      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(wp.radius, 1.35, 12, 36),
        new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffd23f : 0x38d9ff, transparent: true, opacity: 0.92 })
      );
      ringGroup.add(torus);

      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(wp.radius * 0.78, 0.45, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
      );
      ringGroup.add(inner);

      this.group.add(ringGroup);
      this.ringMeshes.push({ group: ringGroup, torus, inner });
    }
  }

  _buildBeacons() {
    for (const wp of this.waypoints) {
      if (wp.type !== 'beacon') {
        this.beaconMeshes.push(null);
        continue;
      }
      const g = new THREE.Group();
      g.position.set(wp.pos.x, 0, wp.pos.z);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(18, 18, 420, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x3ef5a3,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
        })
      );
      pillar.position.y = 210;
      g.add(pillar);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(wp.radius * 0.6, 1.6, 10, 32),
        new THREE.MeshBasicMaterial({ color: 0xffd23f })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = wp.pos.y;
      g.add(halo);

      this.group.add(g);
      this.beaconMeshes.push({ group: g, pillar, halo });
    }
  }

  getActiveWaypoint() {
    if (this.completed || this.currentIndex >= this.waypoints.length) return null;
    return this.waypoints[this.currentIndex];
  }

  update(physics, dt, time) {
    this.lastEvent = null;

    // Animate rings
    for (let i = 0; i < this.ringMeshes.length; i++) {
      const rm = this.ringMeshes[i];
      if (!rm) continue;
      const isCurrent = i === this.currentIndex;
      const isPassed = i < this.currentIndex;
      rm.group.visible = !isPassed;
      if (!isPassed) {
        rm.torus.material.color.setHex(isCurrent ? 0xffd23f : 0x38d9ff);
        rm.torus.material.opacity = isCurrent ? 0.96 : 0.42;
        rm.inner.rotation.z = time * (isCurrent ? 2.2 : 0.8);
      }
    }

    // Animate beacons
    for (let i = 0; i < this.beaconMeshes.length; i++) {
      const bm = this.beaconMeshes[i];
      if (!bm) continue;
      const isCurrent = i === this.currentIndex;
      bm.group.visible = i >= this.currentIndex;
      bm.halo.material.color.setHex(isCurrent ? 0xffd23f : 0x3ef5a3);
      bm.pillar.material.opacity = isCurrent ? 0.24 : 0.08;
      bm.halo.rotation.z = time * 1.4;
    }

    if (this.completed) return;

    const wp = this.getActiveWaypoint();
    if (!wp) return;

    if (wp.type === 'ring') {
      const dist = physics.position.distanceTo(wp.pos);
      if (dist <= wp.radius + 5) {
        this.ringsCleared++;
        this.score += 250 + Math.round(physics.knots * 0.5);
        this.lastEvent = 'ring';
        this.currentIndex++;
        if (this.currentIndex >= this.waypoints.length) {
          if (this.activeMissionId === 'canyon') {
            this.completed = true;
            this.lastEvent = 'complete';
            this.objectiveText = 'All 10 Canyon Gates Cleared! RTB or Continue Flying';
          } else if (this.activeMissionId === 'free') {
            this.currentIndex = 0; // loop in free flight
          }
        } else {
          const nextWp = this.waypoints[this.currentIndex];
          if (nextWp.type === 'ring') {
            this.objectiveText = `Gate ${this.currentIndex + 1} / ${this.totalRings}`;
          } else {
            this.objectiveText = `Final Approach: Land on Runway 01`;
          }
        }
      }
    } else if (wp.type === 'beacon') {
      const horizDist = Math.hypot(physics.position.x - wp.pos.x, physics.position.z - wp.pos.z);
      if (horizDist <= wp.radius && physics.agl < 210) {
        this.ringsCleared++;
        this.score += 400;
        this.lastEvent = 'drop';
        this.currentIndex++;
        const nextWp = this.waypoints[this.currentIndex];
        if (nextWp && nextWp.type === 'beacon') {
          this.objectiveText = `Recon ${this.currentIndex + 1}/3: ${nextWp.label}`;
        } else {
          this.objectiveText = 'All Drops Complete — Return & Land on Runway 01';
        }
      }
    } else if (wp.type === 'land') {
      if (physics.landedSafely) {
        this.score += 600 + Math.round(physics.fuel * 3) + Math.round(physics.hull * 3);
        this.completed = true;
        this.lastEvent = 'complete';
        this.objectiveText = 'Touchdown Confirmed!';
      }
    }
  }
}
