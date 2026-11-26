import * as THREE from '../vendor/three.module.min.js';

export const RUNWAY_ELEVATION = 8.0;
export const RUNWAY_HALF_WIDTH = 17.5;
export const RUNWAY_HALF_LENGTH = 245.0;

/**
 * Deterministic PRNG (Mulberry32) for reproducible archipelago generation.
 */
export function createRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix, iz, seed) {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x, z, seed, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, z * freq, seed + i * 19);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
  const dx = px - (ax + t * vx);
  const dz = pz - (az + t * vz);
  return Math.hypot(dx, dz);
}

/**
 * Procedural archipelago terrain, ocean, clouds, and main airfield.
 */
export class ArchipelagoWorld {
  constructor(scene, seed = 1) {
    this.scene = scene;
    this.seed = seed;
    this.rng = createRng(seed);
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.papiLightsSouth = [];
    this.papiLightsNorth = [];
    this.radarDish = null;
    this.windsock = null;
    this.ocean = null;
    this.clouds = [];
    this.lavaGlow = null;

    this._buildLightingAndSky();
    this._buildOcean();
    this._buildTerrain();
    this._buildAirfield();
    this._buildOutposts();
    this._buildClouds();
  }

  /**
   * Returns exact ground/sea height at world (x, z).
   */
  getTerrainHeight(x, z) {
    // 1. Main Airfield Island (centered around 0, 0)
    const dMain = Math.hypot(x * 0.9, z * 0.72);
    let hMain = (1 - smoothstep(140, 480, dMain)) * 32;
    hMain += fbm2D(x * 0.004, z * 0.004, this.seed, 4) * 36 * (1 - smoothstep(180, 470, dMain));

    // 2. Volcanic Caldera Island (NW: -920, -1080)
    const vx = x + 920;
    const vz = z + 1080;
    const dVolc = Math.hypot(vx, vz);
    let hVolc = (1 - smoothstep(120, 680, dVolc)) * 320;
    // Caldera crater dip at peak
    if (dVolc < 140) {
      hVolc -= (1 - smoothstep(0, 140, dVolc)) * 95;
    }
    hVolc += fbm2D(x * 0.0035, z * 0.0035, this.seed + 7, 4) * 75 * (1 - smoothstep(200, 660, dVolc));

    // 3. Canyon Gorge Island (NE: +860, -900)
    const cx = x - 860;
    const cz = z + 900;
    const dCanyonIsland = Math.hypot(cx * 0.85, cz * 0.85);
    let hCanyon = (1 - smoothstep(160, 740, dCanyonIsland)) * 185;
    hCanyon += fbm2D(x * 0.0045, z * 0.0045, this.seed + 13, 4) * 58 * (1 - smoothstep(220, 720, dCanyonIsland));

    // Carve winding canyon path through NE island
    const canyonPath = [
      [500, -520],
      [680, -760],
      [840, -880],
      [1020, -980],
      [1180, -1180],
    ];
    let minCanyonDist = 9999;
    for (let i = 0; i < canyonPath.length - 1; i++) {
      const d = distToSegment(
        x,
        z,
        canyonPath[i][0],
        canyonPath[i][1],
        canyonPath[i + 1][0],
        canyonPath[i + 1][1]
      );
      if (d < minCanyonDist) minCanyonDist = d;
    }
    const canyonCarve = 1 - smoothstep(38, 125, minCanyonDist);
    hCanyon = hCanyon * (1 - canyonCarve * 0.82) + canyonCarve * 14;

    // 4. Southern Recon Atoll (SE: +760, +840)
    const sx = x - 760;
    const sz = z - 840;
    const dSouth = Math.hypot(sx, sz);
    let hSouth = (1 - smoothstep(80, 420, dSouth)) * 68;
    hSouth += fbm2D(x * 0.005, z * 0.005, this.seed + 23, 3) * 28 * (1 - smoothstep(120, 400, dSouth));

    // 5. Western Ridge Island (SW: -960, +680)
    const wx = x + 960;
    const wz = z - 680;
    const dWest = Math.hypot(wx * 0.8, wz * 1.1);
    let hWest = (1 - smoothstep(90, 520, dWest)) * 140;
    hWest += fbm2D(x * 0.004, z * 0.004, this.seed + 31, 4) * 45 * (1 - smoothstep(140, 500, dWest));

    let h = Math.max(hMain, hVolc, hCanyon, hSouth, hWest) - 6.0;

    // Flatten Main Airfield plateau cleanly
    const ax = Math.abs(x);
    const az = Math.abs(z);
    if (ax < 140 && az < 360) {
      const blendX = smoothstep(55, 140, ax);
      const blendZ = smoothstep(275, 360, az);
      const blend = Math.max(blendX, blendZ);
      h = RUNWAY_ELEVATION * (1 - blend) + h * blend;
    }

    return Math.max(-4, h);
  }

  isOnRunway(x, z) {
    return Math.abs(x) <= RUNWAY_HALF_WIDTH + 2.5 && Math.abs(z) <= RUNWAY_HALF_LENGTH + 5;
  }

  _buildLightingAndSky() {
    this.scene.background = new THREE.Color(0x6ec3f4);
    this.fog = new THREE.FogExp2(0x8fd0f2, 0.00024);
    this.scene.fog = this.fog;

    this.hemiLight = new THREE.HemisphereLight(0xcbeeff, 0x2b5038, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d6, 1.85);
    this.sunLight.position.set(900, 1200, 600);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 100;
    this.sunLight.shadow.camera.far = 3200;
    const d = 550;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // Visible Sun Disc
    const sunGeo = new THREE.SphereGeometry(90, 20, 20);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, fog: false });
    this.sunDisc = new THREE.Mesh(sunGeo, sunMat);
    this.sunDisc.position.set(1800, 2200, 1200);
    this.group.add(this.sunDisc);
  }

  setWeather(mode) {
    if (mode === 'storm') {
      this.scene.background.setHex(0x3b4d5e);
      this.fog.color.setHex(0x475a6b);
      this.fog.density = 0.00055;
      this.sunLight.intensity = 0.75;
      this.hemiLight.intensity = 0.65;
      this.sunDisc.visible = false;
    } else {
      this.scene.background.setHex(0x6ec3f4);
      this.fog.color.setHex(0x8fd0f2);
      this.fog.density = 0.00024;
      this.sunLight.intensity = 1.85;
      this.hemiLight.intensity = 0.85;
      this.sunDisc.visible = true;
    }
  }

  _buildOcean() {
    const geo = new THREE.PlaneGeometry(12000, 12000, 64, 64);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0b5a82,
      roughness: 0.22,
      metalness: 0.35,
      flatShading: true,
    });
    this.ocean = new THREE.Mesh(geo, mat);
    this.ocean.position.y = 0;
    this.ocean.receiveShadow = true;
    this.group.add(this.ocean);
  }

  _buildTerrain() {
    const size = 4400;
    const segs = 190;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.getTerrainHeight(x, z);
      pos.setY(i, h);

      if (h < 1.2) {
        col.setHex(0x1b6e82); // Shallow reef
      } else if (h < 5.5) {
        col.setHex(0xdcc796); // Sandy beach
      } else if (h < 55) {
        col.setHex(0x3a7d44); // Lush coastal jungle
      } else if (h < 135) {
        col.setHex(0x4e6e48); // Highland scrub
      } else if (h < 225) {
        col.setHex(0x635d58); // Basalt cliff rock
      } else {
        col.setHex(0x47413f); // Volcanic peak
      }

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.05,
      flatShading: true,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.group.add(mesh);

    // Glowing lava vent inside NW Volcano Caldera
    const lavaGeo = new THREE.CircleGeometry(65, 24);
    lavaGeo.rotateX(-Math.PI / 2);
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff4d1a });
    this.lavaGlow = new THREE.Mesh(lavaGeo, lavaMat);
    this.lavaGlow.position.set(-920, 218, -1080);
    this.group.add(this.lavaGlow);
  }

  _createRunwayTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d');

    // Asphalt base
    ctx.fillStyle = '#25292e';
    ctx.fillRect(0, 0, 512, 2048);

    // Subtle texture noise
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 3000; i++) {
      ctx.fillRect(this.rng() * 512, this.rng() * 2048, 3, 6);
    }

    // Side edge lines
    ctx.fillStyle = '#e8edf2';
    ctx.fillRect(18, 24, 10, 2000);
    ctx.fillRect(484, 24, 10, 2000);

    // Threshold piano keys (both ends)
    for (let i = 0; i < 8; i++) {
      const x = 56 + i * 52;
      ctx.fillRect(x, 36, 28, 90);
      ctx.fillRect(x, 2048 - 126, 28, 90);
    }

    // Centerline dashes
    for (let y = 260; y < 1790; y += 96) {
      ctx.fillRect(249, y, 14, 52);
    }

    // Runway numbers "01" (South end, facing North -Z) & "19" (North end)
    ctx.fillStyle = '#f2f6fa';
    ctx.font = 'bold 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('01', 256, 1840);
    ctx.save();
    ctx.translate(256, 210);
    ctx.rotate(Math.PI);
    ctx.fillText('19', 0, 0);
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    return tex;
  }

  _buildAirfield() {
    const airfield = new THREE.Group();
    airfield.position.set(0, RUNWAY_ELEVATION, 0);
    this.group.add(airfield);

    // Main Runway strip
    const rwyGeo = new THREE.PlaneGeometry(RUNWAY_HALF_WIDTH * 2, RUNWAY_HALF_LENGTH * 2);
    rwyGeo.rotateX(-Math.PI / 2);
    const rwyMat = new THREE.MeshStandardMaterial({
      map: this._createRunwayTexture(),
      roughness: 0.78,
      metalness: 0.08,
    });
    const rwy = new THREE.Mesh(rwyGeo, rwyMat);
    rwy.position.y = 0.06;
    rwy.receiveShadow = true;
    airfield.add(rwy);

    // Taxiway apron to East
    const apronGeo = new THREE.PlaneGeometry(60, 140);
    apronGeo.rotateX(-Math.PI / 2);
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x31363c, roughness: 0.85 });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(42, 0.04, -55);
    apron.receiveShadow = true;
    airfield.add(apron);

    // Runway edge lights
    const edgeLightGeo = new THREE.SphereGeometry(0.42, 8, 8);
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xfff0aa });
    for (let z = -230; z <= 230; z += 38) {
      for (const side of [-1, 1]) {
        const light = new THREE.Mesh(edgeLightGeo, edgeMat);
        light.position.set(side * (RUNWAY_HALF_WIDTH + 0.8), 0.45, z);
        airfield.add(light);
      }
    }

    // 4-light PAPI systems (South approach for Runway 01, North approach for Runway 19)
    const papiBoxGeo = new THREE.BoxGeometry(1.6, 0.9, 1.0);
    const papiBoxMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.7 });
    const papiBulbGeo = new THREE.SphereGeometry(0.45, 10, 10);

    for (let i = 0; i < 4; i++) {
      // South PAPI (left of Runway 01 touchdown zone)
      const boxS = new THREE.Mesh(papiBoxGeo, papiBoxMat);
      boxS.position.set(-24 - i * 3.0, 0.5, 175);
      airfield.add(boxS);
      const matS = new THREE.MeshBasicMaterial({ color: i < 2 ? 0xff2b2b : 0xffffff });
      const bulbS = new THREE.Mesh(papiBulbGeo, matS);
      bulbS.position.set(-24 - i * 3.0, 0.65, 175.55);
      airfield.add(bulbS);
      this.papiLightsSouth.push(matS);

      // North PAPI
      const boxN = new THREE.Mesh(papiBoxGeo, papiBoxMat);
      boxN.position.set(24 + i * 3.0, 0.5, -175);
      airfield.add(boxN);
      const matN = new THREE.MeshBasicMaterial({ color: i < 2 ? 0xff2b2b : 0xffffff });
      const bulbN = new THREE.Mesh(papiBulbGeo, matN);
      bulbN.position.set(24 + i * 3.0, 0.65, -175.55);
      airfield.add(bulbN);
      this.papiLightsNorth.push(matN);
    }

    // Control Tower
    const tower = new THREE.Group();
    tower.position.set(54, 0, 35);
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(8, 22, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8dee4, roughness: 0.7 })
    );
    shaft.position.y = 11;
    shaft.castShadow = true;
    tower.add(shaft);

    const cab = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 5.5, 5.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x1b3347, roughness: 0.25, metalness: 0.6 })
    );
    cab.position.y = 24.5;
    cab.castShadow = true;
    tower.add(cab);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(7.6, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.6 })
    );
    roof.position.y = 28.2;
    tower.add(roof);

    this.radarDish = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 1.1, 0.5),
      new THREE.MeshBasicMaterial({ color: 0x3ef5a3 })
    );
    this.radarDish.position.y = 30.2;
    tower.add(this.radarDish);
    airfield.add(tower);

    // Hangars
    const hangarMat = new THREE.MeshStandardMaterial({ color: 0x5d6d7a, roughness: 0.65, metalness: 0.25 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd97d2b, roughness: 0.5 });
    for (const hz of [-45, -95]) {
      const hangar = new THREE.Mesh(new THREE.BoxGeometry(24, 11, 32), hangarMat);
      hangar.position.set(62, 5.5, hz);
      hangar.castShadow = true;
      hangar.receiveShadow = true;
      airfield.add(hangar);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(24.4, 1.4, 32.4), trimMat);
      stripe.position.set(62, 10.2, hz);
      airfield.add(stripe);
    }

    // Windsock near runway midpoint
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xcccccc })
    );
    pole.position.set(-25, 4, 25);
    airfield.add(pole);

    this.windsock = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 3.5, 10, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xff6a1a, side: THREE.DoubleSide })
    );
    this.windsock.rotation.z = Math.PI / 2;
    this.windsock.position.set(-23.2, 7.6, 25);
    airfield.add(this.windsock);
  }

  _buildOutposts() {
    // Southern Atoll Lighthouse (760, 840)
    const lhX = 760;
    const lhZ = 840;
    const lhY = this.getTerrainHeight(lhX, lhZ);
    const lh = new THREE.Group();
    lh.position.set(lhX, lhY, lhZ);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 3.8, 22, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.6 })
    );
    body.position.y = 11;
    body.castShadow = true;
    lh.add(body);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(2.9, 3.2, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.6 })
    );
    band.position.y = 12;
    lh.add(band);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffee88 })
    );
    beacon.position.y = 23;
    lh.add(beacon);

    this.group.add(lh);
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    });
    const puffGeo = new THREE.DodecahedronGeometry(1, 1);

    for (let i = 0; i < 48; i++) {
      const cluster = new THREE.Group();
      const cx = (this.rng() - 0.5) * 4200;
      const cz = (this.rng() - 0.5) * 4200;
      const cy = 280 + this.rng() * 190;
      cluster.position.set(cx, cy, cz);

      const puffs = 3 + Math.floor(this.rng() * 4);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(puffGeo, cloudMat);
        const s = 26 + this.rng() * 38;
        mesh.scale.set(s * 1.4, s * 0.55, s);
        mesh.position.set((this.rng() - 0.5) * 75, (this.rng() - 0.5) * 14, (this.rng() - 0.5) * 55);
        cluster.add(mesh);
      }

      this.group.add(cluster);
      this.clouds.push({ group: cluster, speed: 2.5 + this.rng() * 3.5 });
    }
  }

  /**
   * Updates PAPI glide-slope lights, radar dish, windsock, and cloud drift.
   */
  update(dt, time, aircraftPos, windVec) {
    if (this.radarDish) {
      this.radarDish.rotation.y += dt * 1.8;
    }

    if (this.windsock) {
      const windAngle = Math.atan2(windVec.x, windVec.z);
      this.windsock.rotation.y = windAngle + Math.sin(time * 7) * 0.12;
    }

    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 2200) c.group.position.x = -2200;
    }

    // Update South PAPI (for Runway 01 approach from +Z)
    if (aircraftPos) {
      const dx = aircraftPos.x;
      const dz = aircraftPos.z - 175;
      const dist = Math.max(20, Math.hypot(dx, dz));
      const altAboveRwy = Math.max(0, aircraftPos.y - RUNWAY_ELEVATION);
      const glideDeg = (Math.atan2(altAboveRwy, dist) * 180) / Math.PI;

      // Standard 3.0 deg PAPI: >3.5 all white, 3.2..3.5 3W1R, 2.8..3.2 2W2R, 2.5..2.8 1W3R, <2.5 all red
      let whiteCount = 2;
      if (glideDeg > 3.6) whiteCount = 4;
      else if (glideDeg > 3.2) whiteCount = 3;
      else if (glideDeg >= 2.8) whiteCount = 2;
      else if (glideDeg >= 2.4) whiteCount = 1;
      else whiteCount = 0;

      for (let i = 0; i < 4; i++) {
        const isWhite = i >= 4 - whiteCount;
        this.papiLightsSouth[i].color.setHex(isWhite ? 0xffffff : 0xff2b2b);
        this.papiLightsNorth[i].color.setHex(isWhite ? 0xffffff : 0xff2b2b);
      }
    }
  }
}
