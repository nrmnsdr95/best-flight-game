import * as THREE from '../vendor/three.module.min.js';
import { ArchipelagoWorld, RUNWAY_ELEVATION } from './terrain-world.js';
import { KestrelAircraft } from './aircraft-model.js';
import { FlightPhysics } from './flight-physics.js';
import { MissionManager, MISSION_DEFS } from './missions.js';
import { HudRenderer } from './hud-instruments.js';
import { CameraRig } from './camera-rig.js';
import { InputController } from './input-controls.js';
import { ParticlesFX } from './particles-fx.js';
import { AudioSynth } from './audio-synth.js';

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const seed = Number(params.get('seed')) || 1;

const webglCanvas = document.getElementById('webgl-canvas');
const hudCanvas = document.getElementById('hud-canvas');

const renderer = new THREE.WebGLRenderer({ canvas: webglCanvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.2, 9500);

const world = new ArchipelagoWorld(scene, seed);
const aircraft = new KestrelAircraft(scene);
const physics = new FlightPhysics(world);
const missions = new MissionManager(scene, world);
const hud = new HudRenderer(hudCanvas);
const cameraRig = new CameraRig(camera);
const input = new InputController();
const particles = new ParticlesFX(scene);
const audio = new AudioSynth();

// UI Elements
const titleScreen = document.getElementById('title-screen');
const flightBar = document.getElementById('flight-bar');
const missionBadge = document.getElementById('mission-badge');
const missionObjective = document.getElementById('mission-objective');
const controlsDrawer = document.getElementById('controls-drawer');
const debriefScreen = document.getElementById('debrief-screen');
const debriefStatus = document.getElementById('debrief-status');
const debriefTitle = document.getElementById('debrief-title');
const debriefSubtitle = document.getElementById('debrief-subtitle');
const debriefStats = document.getElementById('debrief-stats');
const btnResume = document.getElementById('btn-resume');
const btnMute = document.getElementById('btn-mute');

let selectedMission = 'canyon';
let gameState = 'title'; // 'title' | 'flying' | 'paused' | 'debrief'
let sortieTime = 0;

function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  hud.resize();
  if (gameState === 'shot') {
    renderer.render(scene, camera);
    hud.render(physics, missions, cameraRig.mode, false, { x: 0, y: 0 });
  }
}
window.addEventListener('resize', onResize);

// Mission card selection
document.querySelectorAll('.mission-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.mission-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedMission = card.dataset.mission;
  });
});

function startMission(missionId) {
  audio.init();
  selectedMission = missionId;
  missions.startMission(missionId);
  sortieTime = 0;

  if (missionId === 'storm') {
    physics.setWind(new THREE.Vector3(7.2, 0, 0), 2.4);
    physics.reset({
      position: new THREE.Vector3(-45, 165, 1480),
      headingDeg: 0,
      pitchDeg: -3.2,
      rollDeg: 0,
      speed: 62,
      throttle: 0.62,
      gearDown: true,
      flaps: true,
    });
  } else if (missionId === 'canyon') {
    physics.setWind(new THREE.Vector3(1.2, 0, -0.8), 0);
    physics.reset({
      position: new THREE.Vector3(0, 95, -60),
      headingDeg: 28,
      pitchDeg: 1.5,
      rollDeg: 12,
      speed: 78,
      throttle: 0.78,
      gearDown: false,
      flaps: false,
    });
  } else {
    physics.setWind(new THREE.Vector3(1.5, 0, -1.0), 0);
    physics.reset({
      position: new THREE.Vector3(0, RUNWAY_ELEVATION + 1.15, 200),
      headingDeg: 0,
      pitchDeg: 0,
      rollDeg: 0,
      speed: 44,
      throttle: 0.88,
      gearDown: true,
      flaps: true,
    });
  }

  cameraRig.setMode('chase');
  titleScreen.classList.add('hidden');
  debriefScreen.classList.add('hidden');
  flightBar.classList.remove('hidden');
  controlsDrawer.classList.add('hidden');

  missionBadge.textContent = MISSION_DEFS[missionId].badge;
  missionObjective.textContent = missions.objectiveText;
  gameState = 'flying';
}

function showDebrief(isVictory, title, subtitle, isPause = false) {
  gameState = isPause ? 'paused' : 'debrief';
  debriefScreen.classList.remove('hidden');
  btnResume.classList.toggle('hidden', !isPause);

  debriefStatus.textContent = isPause ? 'SORTIE PAUSED' : isVictory ? 'SORTIE COMPLETE' : 'SORTIE FAILED';
  debriefStatus.classList.toggle('fail', !isPause && !isVictory);
  debriefTitle.textContent = title;
  debriefSubtitle.textContent = subtitle;

  debriefStats.innerHTML = `
    <div class="stat-box"><div class="stat-label">SCORE</div><div class="stat-val">${missions.score}</div></div>
    <div class="stat-box"><div class="stat-label">OBJECTIVES</div><div class="stat-val">${missions.ringsCleared} / ${missions.totalRings}</div></div>
    <div class="stat-box"><div class="stat-label">FUEL LEFT</div><div class="stat-val">${Math.round(physics.fuel)}%</div></div>
    <div class="stat-box"><div class="stat-label">HULL INTEGRITY</div><div class="stat-val">${Math.round(physics.hull)}%</div></div>
  `;
}

// Button & Input wiring
document.getElementById('btn-launch').addEventListener('click', () => startMission(selectedMission));
document.getElementById('btn-retry').addEventListener('click', () => startMission(selectedMission));
document.getElementById('btn-hangar').addEventListener('click', () => {
  debriefScreen.classList.add('hidden');
  flightBar.classList.add('hidden');
  titleScreen.classList.remove('hidden');
  setupHangarPreview();
  gameState = 'title';
});
btnResume.addEventListener('click', () => {
  debriefScreen.classList.add('hidden');
  gameState = 'flying';
});
btnMute.addEventListener('click', () => {
  const m = audio.toggleMute();
  btnMute.textContent = m ? 'AUDIO: OFF' : 'AUDIO: ON';
});
document.getElementById('btn-help').addEventListener('click', () => {
  controlsDrawer.classList.toggle('hidden');
});
document.getElementById('btn-pause').addEventListener('click', () => {
  if (gameState === 'flying') showDebrief(true, 'Flight Paused', 'Adjust controls or resume sortie.', true);
});

input.setCallbacks({
  onFlaps: () => {
    if (gameState === 'flying') physics.flaps = !physics.flaps;
  },
  onGear: () => {
    if (gameState === 'flying' && !physics.onGround) physics.gearDown = !physics.gearDown;
  },
  onAirbrake: () => {
    if (gameState === 'flying') physics.airbrake = !physics.airbrake;
  },
  onCamera: () => {
    if (gameState === 'flying') cameraRig.cycleMode();
  },
  onMute: () => {
    const m = audio.toggleMute();
    btnMute.textContent = m ? 'AUDIO: OFF' : 'AUDIO: ON';
  },
  onHelp: () => {
    if (gameState === 'flying') controlsDrawer.classList.toggle('hidden');
  },
  onPause: () => {
    if (gameState === 'flying') showDebrief(true, 'Flight Paused', 'Adjust controls or resume sortie.', true);
    else if (gameState === 'paused') {
      debriefScreen.classList.add('hidden');
      gameState = 'flying';
    }
  },
});

function setupHangarPreview() {
  world.setWeather('clear');
  missions.startMission('canyon');
  physics.reset({
    position: new THREE.Vector3(0, RUNWAY_ELEVATION + 1.15, 110),
    headingDeg: 15,
    pitchDeg: 0,
    rollDeg: 0,
    speed: 0,
    throttle: 0.18,
    gearDown: true,
    flaps: false,
  });
  cameraRig.setMode('orbit');
}

function setupDeterministicShot(mode) {
  titleScreen.classList.add('hidden');
  debriefScreen.classList.add('hidden');
  flightBar.classList.remove('hidden');
  gameState = 'shot';

  if (mode === 'cockpit') {
    missions.startMission('canyon');
    physics.reset({
      position: new THREE.Vector3(75, 98, -195),
      headingDeg: 28,
      pitchDeg: -1.5,
      rollDeg: 10,
      speed: 82,
      throttle: 0.84,
      gearDown: false,
      flaps: false,
    });
    cameraRig.setMode('cockpit');
  } else if (mode === 'approach') {
    missions.startMission('storm');
    world.setWeather('clear'); // Keep sunlit archipelago crisp with 4-light PAPI & runway
    physics.reset({
      position: new THREE.Vector3(0, 28, 330),
      headingDeg: 0,
      pitchDeg: -3.2,
      rollDeg: 0,
      speed: 58,
      throttle: 0.56,
      gearDown: true,
      flaps: true,
    });
    cameraRig.setMode('chase');
  } else if (mode === 'canyon') {
    missions.startMission('canyon');
    missions.currentIndex = 3;
    physics.reset({
      position: new THREE.Vector3(560, 88, -620),
      headingDeg: 42,
      pitchDeg: -1,
      rollDeg: 22,
      speed: 88,
      throttle: 0.92,
      gearDown: false,
      flaps: false,
    });
    cameraRig.setMode('chase');
  } else {
    // Default 'chase'
    missions.startMission('canyon');
    physics.reset({
      position: new THREE.Vector3(60, 108, -150),
      headingDeg: 32,
      pitchDeg: 2,
      rollDeg: 18,
      speed: 84,
      throttle: 0.88,
      gearDown: false,
      flaps: false,
    });
    cameraRig.setMode('chase');
  }

  missionBadge.textContent = 'KESTREL-9';
  missionObjective.textContent = missions.objectiveText;

  // Step visuals & particles a few frames so trails/afterburners/HUD are live
  for (let i = 0; i < 6; i++) {
    particles.emitWingtipContrails(physics);
    particles.emitAfterburner(physics);
    particles.update(0.03);
  }
  aircraft.updateVisuals(physics, { pitch: 0.1, roll: 0.25, yaw: 0 }, 1.2);
  world.update(0.016, 1.2, physics.position, physics.wind);
  cameraRig.update(physics, aircraft, 0.1, 1.2);
  renderer.render(scene, camera);
  hud.render(physics, missions, cameraRig.mode, false, { x: 0, y: 0 });
  window.__SHOT_READY = true;
}

if (shotMode) {
  setupDeterministicShot(shotMode);
} else {
  setupHangarPreview();
}

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const elapsed = now / 1000;

  if (gameState === 'shot') {
    renderer.render(scene, camera);
    hud.render(physics, missions, cameraRig.mode, false, { x: 0, y: 0 });
    return;
  }

  if (gameState === 'title') {
    aircraft.updateVisuals(physics, { pitch: 0, roll: 0, yaw: 0 }, elapsed);
    world.update(dt, elapsed, null, physics.wind);
    cameraRig.update(physics, aircraft, dt, elapsed);
    renderer.render(scene, camera);
    return;
  }

  if (gameState === 'flying') {
    sortieTime += dt;
    const sampled = input.sample();
    physics.step(dt, sampled, elapsed);
    missions.update(physics, dt, elapsed);
    missionObjective.textContent = missions.objectiveText;

    if (physics.touchdownJustHappened) {
      particles.emitTouchdownSmoke(physics);
      audio.playTouchdown();
    }
    if (missions.lastEvent === 'ring') {
      particles.emitBurst(physics.position, 0xffd23f);
      audio.playRingChime();
    } else if (missions.lastEvent === 'drop') {
      particles.emitBurst(physics.position, 0x3ef5a3);
      audio.playDropTone();
    } else if (missions.lastEvent === 'complete') {
      audio.playRingChime();
      showDebrief(true, 'Mission Accomplished!', `${MISSION_DEFS[selectedMission].name} completed cleanly.`);
    }

    if (physics.crashed) {
      particles.emitCrash(physics.position);
      audio.playCrash();
      showDebrief(false, 'Aircraft Lost', physics.crashReason || 'Impact detected.');
    } else if (physics.landedSafely && !missions.completed) {
      showDebrief(true, 'Safe Touchdown', 'Kestrel-9 recovered on Archipelago Airfield.');
    }

    particles.emitWingtipContrails(physics);
    particles.emitAfterburner(physics);
    particles.update(dt);
    aircraft.updateVisuals(physics, sampled, elapsed);
    world.update(dt, elapsed, physics.position, physics.wind);
    cameraRig.update(physics, aircraft, dt, elapsed);
    audio.update(physics, true, elapsed);
    hud.render(physics, missions, cameraRig.mode, input.mouseStick, input.mouseNorm);
  } else {
    audio.update(physics, false, elapsed);
    particles.update(dt);
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
