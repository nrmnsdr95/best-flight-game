import * as THREE from '../vendor/three.module.min.js';

/**
 * Pooled 3D particle system for wingtip contrails, afterburner puffs,
 * touchdown smoke, ring bursts, and crash explosions.
 */
export class ParticlesFX {
  constructor(scene) {
    this.particles = [];
    this.poolSize = 180;
    this.cursor = 0;

    const geo = new THREE.SphereGeometry(0.45, 6, 6);
    for (let i = 0; i < this.poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        startScale: 1,
        endScale: 3,
      });
    }
  }

  spawn(pos, vel, colorHex, startScale, endScale, maxLife) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.poolSize;

    p.mesh.position.copy(pos);
    p.mesh.scale.setScalar(startScale);
    p.mesh.material.color.setHex(colorHex);
    p.mesh.material.opacity = 0.85;
    p.mesh.visible = true;

    p.vel.copy(vel);
    p.life = maxLife;
    p.maxLife = maxLife;
    p.startScale = startScale;
    p.endScale = endScale;
  }

  emitWingtipContrails(physics) {
    if (physics.knots < 95 && Math.abs(physics.gForce) < 2.2) return;
    const tipL = new THREE.Vector3(-4.8, 0.05, 1.8).applyQuaternion(physics.quat).add(physics.position);
    const tipR = new THREE.Vector3(4.8, 0.05, 1.8).applyQuaternion(physics.quat).add(physics.position);
    const zero = new THREE.Vector3(0, 0.2, 0);
    this.spawn(tipL, zero, 0xeef8ff, 0.32, 1.4, 0.85);
    this.spawn(tipR, zero, 0xeef8ff, 0.32, 1.4, 0.85);
  }

  emitAfterburner(physics) {
    if (physics.throttle < 0.85 || physics.fuel <= 0) return;
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(physics.quat).multiplyScalar(14);
    const exhaust = new THREE.Vector3(0, -0.05, 4.3).applyQuaternion(physics.quat).add(physics.position);
    this.spawn(exhaust, back, 0xff9a3b, 0.55, 1.8, 0.25);
  }

  emitTouchdownSmoke(physics) {
    const posL = new THREE.Vector3(-1.15, -1.0, 0.85).applyQuaternion(physics.quat).add(physics.position);
    const posR = new THREE.Vector3(1.15, -1.0, 0.85).applyQuaternion(physics.quat).add(physics.position);
    for (let i = 0; i < 6; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 4, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 4);
      this.spawn(posL, v, 0xd8dfe6, 0.7, 3.2, 0.9);
      this.spawn(posR, v, 0xd8dfe6, 0.7, 3.2, 0.9);
    }
  }

  emitBurst(center, colorHex = 0xffd23f) {
    for (let i = 0; i < 16; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 28,
        (Math.random() - 0.5) * 28,
        (Math.random() - 0.5) * 28
      );
      this.spawn(center, v, colorHex, 0.8, 2.2, 0.7);
    }
  }

  emitCrash(center) {
    for (let i = 0; i < 28; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 30,
        4 + Math.random() * 22,
        (Math.random() - 0.5) * 30
      );
      const col = i % 2 === 0 ? 0xff4d1a : 0x333333;
      this.spawn(center, v, col, 1.4, 5.5, 1.4);
    }
  }

  update(dt) {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const t = 1 - p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = p.startScale + (p.endScale - p.startScale) * t;
      p.mesh.scale.setScalar(s);
      p.mesh.material.opacity = (1 - t) * 0.75;
    }
  }
}
