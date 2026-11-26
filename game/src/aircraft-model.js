import * as THREE from '../vendor/three.module.min.js';

/**
 * Detailed 3D Kestrel-9 tactical recon jet with animated control surfaces,
 * retractable landing gear, nav lights, afterburner, and lit 3D cockpit interior.
 */
export class KestrelAircraft {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);

    this.aileronL = null;
    this.aileronR = null;
    this.elevatorL = null;
    this.elevatorR = null;
    this.rudderL = null;
    this.rudderR = null;
    this.flapL = null;
    this.flapR = null;

    this.gearGroup = new THREE.Group();
    this.gearNose = null;
    this.gearMainL = null;
    this.gearMainR = null;

    this.abCones = [];
    this.strobeMat = null;
    this.canopyGlass = null;
    this.cockpitGroup = new THREE.Group();
    this.mfdCanvas = null;
    this.mfdCtx = null;
    this.mfdTexture = null;

    this._buildAirframe();
    this._buildCockpit();
    this._buildLandingGear();
  }

  _buildAirframe() {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd9e1e8,
      roughness: 0.35,
      metalness: 0.55,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x232b33,
      roughness: 0.5,
      metalness: 0.65,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x1b7fa6,
      roughness: 0.4,
      metalness: 0.4,
    });
    const orangeMat = new THREE.MeshStandardMaterial({
      color: 0xf27024,
      roughness: 0.45,
      metalness: 0.25,
    });

    // Main Fuselage (oriented along Z: -Z is nose, +Z is tail)
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 6.2, 12), bodyMat);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.scale.set(1.18, 1.0, 0.88);
    fuselage.castShadow = true;
    this.root.add(fuselage);

    // Nose cone
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.7, 12), darkMat);
    nose.rotation.x = -Math.PI / 2;
    nose.scale.set(1.15, 1.0, 0.86);
    nose.position.set(0, -0.04, -4.45);
    nose.castShadow = true;
    this.root.add(nose);

    // Dorsal spine
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 3.6), accentMat);
    spine.position.set(0, 0.54, 0.7);
    this.root.add(spine);

    // Twin Engine Nacelles
    for (const side of [-1, 1]) {
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 3.1, 10), darkMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(side * 0.58, -0.06, 2.1);
      nacelle.castShadow = true;
      this.root.add(nacelle);

      // Afterburner glow cone
      const abGeo = new THREE.ConeGeometry(0.28, 1.9, 10);
      abGeo.rotateX(Math.PI / 2);
      const abMat = new THREE.MeshBasicMaterial({
        color: 0x45d8ff,
        transparent: true,
        opacity: 0.85,
      });
      const ab = new THREE.Mesh(abGeo, abMat);
      ab.position.set(side * 0.58, -0.06, 4.4);
      this.root.add(ab);
      this.abCones.push(ab);
    }

    // Swept Main Wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.5, -1.2);
    wingShape.lineTo(4.7, 1.2);
    wingShape.lineTo(4.7, 2.1);
    wingShape.lineTo(0.5, 1.4);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);

    const wingR = new THREE.Mesh(wingGeo, bodyMat);
    wingR.position.set(0, 0.05, 0.1);
    wingR.castShadow = true;
    this.root.add(wingR);

    const wingL = wingR.clone();
    wingL.scale.x = -1;
    this.root.add(wingL);

    // Wingtip pods + Navigation Lights (Red Left, Green Right)
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.4, 8), orangeMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 4.75, 0.02, 1.7);
      this.root.add(pod);

      const navLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 8),
        new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2b2b : 0x2bff6e })
      );
      navLight.position.set(side * 4.82, 0.05, 1.2);
      this.root.add(navLight);
    }

    // Tail strobe light
    this.strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this.strobeMat);
    strobe.position.set(0, 0.8, 3.2);
    this.root.add(strobe);

    // Animated Ailerons
    const ailGeo = new THREE.BoxGeometry(1.55, 0.07, 0.42);
    this.aileronL = new THREE.Mesh(ailGeo, accentMat);
    this.aileronL.position.set(-3.6, 0.02, 1.95);
    this.aileronL.rotation.y = -0.35;
    this.root.add(this.aileronL);

    this.aileronR = new THREE.Mesh(ailGeo, accentMat);
    this.aileronR.position.set(3.6, 0.02, 1.95);
    this.aileronR.rotation.y = 0.35;
    this.root.add(this.aileronR);

    // Animated Flaps (inboard)
    const flapGeo = new THREE.BoxGeometry(1.5, 0.08, 0.48);
    this.flapL = new THREE.Mesh(flapGeo, orangeMat);
    this.flapL.position.set(-1.85, 0.02, 1.55);
    this.flapL.rotation.y = -0.15;
    this.root.add(this.flapL);

    this.flapR = new THREE.Mesh(flapGeo, orangeMat);
    this.flapR.position.set(1.85, 0.02, 1.55);
    this.flapR.rotation.y = 0.15;
    this.root.add(this.flapR);

    // Twin Canted Vertical Stabilizers + Rudders
    for (const side of [-1, 1]) {
      const vStabPivot = new THREE.Group();
      vStabPivot.position.set(side * 0.78, 0.4, 2.55);
      vStabPivot.rotation.z = -side * 0.28;

      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.55, 1.35), accentMat);
      fin.position.set(0, 0.75, 0);
      fin.castShadow = true;
      vStabPivot.add(fin);

      const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 0.42), orangeMat);
      rudder.position.set(0, 0.75, 0.78);
      vStabPivot.add(rudder);

      if (side < 0) this.rudderL = rudder;
      else this.rudderR = rudder;

      this.root.add(vStabPivot);
    }

    // Horizontal Stabilizers (Elevators)
    const elevGeo = new THREE.BoxGeometry(1.65, 0.08, 0.75);
    this.elevatorL = new THREE.Mesh(elevGeo, bodyMat);
    this.elevatorL.position.set(-1.35, 0.08, 2.95);
    this.root.add(this.elevatorL);

    this.elevatorR = new THREE.Mesh(elevGeo, bodyMat);
    this.elevatorR.position.set(1.35, 0.08, 2.95);
    this.root.add(this.elevatorR);

    // Outer Canopy Glass
    const canopyGeo = new THREE.CapsuleGeometry(0.48, 1.65, 6, 12);
    canopyGeo.rotateX(Math.PI / 2);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x7fd8ff,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.42,
    });
    this.canopyGlass = new THREE.Mesh(canopyGeo, canopyMat);
    this.canopyGlass.position.set(0, 0.56, -1.85);
    this.canopyGlass.scale.set(0.95, 0.88, 1.0);
    this.root.add(this.canopyGlass);
  }

  _buildCockpit() {
    this.cockpitGroup.position.set(0, 0.52, -2.15);
    this.root.add(this.cockpitGroup);

    const tubMat = new THREE.MeshStandardMaterial({ color: 0x161b20, roughness: 0.85 });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.34, 0.46), tubMat);
    dash.position.set(0, 0.16, -0.34);
    dash.rotation.x = 0.2;
    this.cockpitGroup.add(dash);

    // Dynamic glowing MFD instrument panel texture
    this.mfdCanvas = document.createElement('canvas');
    this.mfdCanvas.width = 512;
    this.mfdCanvas.height = 192;
    this.mfdCtx = this.mfdCanvas.getContext('2d');
    this.mfdTexture = new THREE.CanvasTexture(this.mfdCanvas);

    const mfdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.27),
      new THREE.MeshBasicMaterial({ map: this.mfdTexture })
    );
    mfdScreen.position.set(0, 0.2, -0.12);
    mfdScreen.rotation.x = -0.18;
    this.cockpitGroup.add(mfdScreen);

    // Canopy frame bow & HUD glass combiner frame
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: 0.5 });
    const hudFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.02), frameMat);
    hudFrameL.position.set(-0.14, 0.43, -0.22);
    this.cockpitGroup.add(hudFrameL);

    const hudFrameR = hudFrameL.clone();
    hudFrameR.position.x = 0.14;
    this.cockpitGroup.add(hudFrameR);

    const hudGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.2),
      new THREE.MeshBasicMaterial({
        color: 0x3ef5a3,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
      })
    );
    hudGlass.position.set(0, 0.44, -0.22);
    hudGlass.rotation.x = -0.35;
    this.cockpitGroup.add(hudGlass);

    // Subtle cockpit interior glow light
    const cockpitLight = new THREE.PointLight(0x3ef5a3, 0.45, 1.5);
    cockpitLight.position.set(0, 0.32, 0.05);
    this.cockpitGroup.add(cockpitLight);
  }

  _buildLandingGear() {
    this.root.add(this.gearGroup);
    const strutMat = new THREE.MeshStandardMaterial({ color: 0x8d9aa6, metalness: 0.6, roughness: 0.4 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.9 });

    const makeWheel = (x, z, scale = 1) => {
      const g = new THREE.Group();
      g.position.set(x, -0.45, z);
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.05 * scale, 0.72, 8), strutMat);
      strut.position.y = -0.32;
      g.add(strut);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.22 * scale, 0.14 * scale, 12), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.y = -0.68;
      g.add(tire);
      this.gearGroup.add(g);
      return g;
    };

    this.gearNose = makeWheel(0, -3.1, 0.85);
    this.gearMainL = makeWheel(-1.15, 0.85, 1.05);
    this.gearMainR = makeWheel(1.15, 0.85, 1.05);
  }

  setCockpitMode(isCockpit) {
    if (this.canopyGlass) {
      this.canopyGlass.visible = !isCockpit;
    }
  }

  _updateMfd(state) {
    const ctx = this.mfdCtx;
    if (!ctx) return;
    ctx.fillStyle = '#041219';
    ctx.fillRect(0, 0, 512, 192);

    // 3 MFD bezels
    ctx.strokeStyle = '#1d6f8a';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.strokeRect(8 + i * 168, 8, 160, 176);
    }

    // Left MFD: Artificial Horizon mini-ball
    ctx.save();
    ctx.beginPath();
    ctx.rect(12, 12, 152, 168);
    ctx.clip();
    ctx.translate(88, 96);
    ctx.rotate((-state.roll * Math.PI) / 180);
    const pitchOff = state.pitch * 1.8;
    ctx.fillStyle = '#155c82';
    ctx.fillRect(-120, -140 + pitchOff, 240, 140);
    ctx.fillStyle = '#5c4028';
    ctx.fillRect(-120, pitchOff, 240, 140);
    ctx.strokeStyle = '#3ef5a3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-80, pitchOff);
    ctx.lineTo(80, pitchOff);
    ctx.stroke();
    ctx.restore();

    // Center MFD: Engine / Fuel / Hull
    ctx.fillStyle = '#3ef5a3';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('ENG / SYS', 190, 32);
    ctx.fillStyle = '#58d5ff';
    ctx.font = '14px monospace';
    ctx.fillText(`THR  ${Math.round(state.throttle * 100)}%`, 190, 64);
    ctx.fillText(`FUEL ${Math.round(state.fuel)}%`, 190, 92);
    ctx.fillText(`HULL ${Math.round(state.hull)}%`, 190, 120);
    ctx.fillStyle = state.gearDown ? '#3ef5a3' : '#ffb03b';
    ctx.fillText(`GEAR ${state.gearDown ? 'DN' : 'UP'}`, 190, 152);

    // Right MFD: Nav / Speed / Alt
    ctx.fillStyle = '#3ef5a3';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('NAV / FLT', 358, 32);
    ctx.fillStyle = '#e6f2f8';
    ctx.font = '14px monospace';
    ctx.fillText(`SPD ${Math.round(state.knots)} KT`, 358, 64);
    ctx.fillText(`ALT ${Math.round(state.altitude)} M`, 358, 92);
    ctx.fillText(`HDG ${String(Math.round(state.heading)).padStart(3, '0')}`, 358, 120);
    ctx.fillStyle = state.stalling ? '#ff4d4d' : '#3ef5a3';
    ctx.fillText(state.stalling ? 'STALL!' : 'NOMINAL', 358, 152);

    this.mfdTexture.needsUpdate = true;
  }

  updateVisuals(state, input, time) {
    this.root.position.copy(state.position);
    this.root.quaternion.copy(state.quat);

    // Control surfaces
    const roll = input.roll || 0;
    const pitch = input.pitch || 0;
    const yaw = input.yaw || 0;

    if (this.aileronL && this.aileronR) {
      this.aileronL.rotation.x = roll * 0.42;
      this.aileronR.rotation.x = -roll * 0.42;
    }
    if (this.elevatorL && this.elevatorR) {
      this.elevatorL.rotation.x = pitch * 0.4;
      this.elevatorR.rotation.x = pitch * 0.4;
    }
    if (this.rudderL && this.rudderR) {
      this.rudderL.rotation.y = yaw * 0.38;
      this.rudderR.rotation.y = yaw * 0.38;
    }
    if (this.flapL && this.flapR) {
      this.flapL.rotation.x = state.flapsPos * 0.52;
      this.flapR.rotation.x = state.flapsPos * 0.52;
    }

    // Landing gear retraction
    const gAngle = (1 - state.gearPos) * 1.45;
    if (this.gearNose) this.gearNose.rotation.x = -gAngle;
    if (this.gearMainL) this.gearMainL.rotation.z = -gAngle;
    if (this.gearMainR) this.gearMainR.rotation.z = gAngle;
    this.gearGroup.visible = state.gearPos > 0.05;

    // Afterburner cones
    const flicker = 0.9 + Math.sin(time * 42) * 0.1;
    for (const ab of this.abCones) {
      const s = Math.max(0.05, state.throttle * 1.15) * flicker;
      ab.scale.set(0.6 + state.throttle * 0.5, 0.6 + state.throttle * 0.5, s);
      ab.material.opacity = state.throttle > 0.12 ? 0.35 + state.throttle * 0.6 : 0;
      ab.material.color.setHex(state.throttle > 0.85 ? 0xffaa3b : 0x45d8ff);
    }

    // Strobe blink
    if (this.strobeMat) {
      const blink = (time % 1.4) < 0.12;
      this.strobeMat.color.setHex(blink ? 0xffffff : 0x334455);
    }

    this._updateMfd(state);
  }
}
