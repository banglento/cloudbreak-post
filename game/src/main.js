// CLOUDBREAK POST — the conductor. It builds the world and the plane, runs
// the fixed-step flight loop, works the chase and cockpit cameras, wires
// the mission events to sound, toasts and score, and owns the screens:
// title, flying, paused, debrief. It also stages the four screenshot
// scenes (?shot=cover|cockpit|storm|landing) the maker captures.

import * as THREE from 'three';
import { angleDelta, createRandom } from './seeded-random.js';
import { createPlane, resetPlane, stepPlane } from './flight-model.js';
import { buildArchipelago, surfaceAt } from './archipelago.js';
import { createSky } from './sky.js';
import { buildPostrunner } from './aircraft.js';
import { createInstruments } from './instruments.js';
import { createHud, formatClock } from './hud.js';
import { createEffects } from './effects.js';
import { createMissions } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') ?? '', 10) || 20261126;

const container = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 16000);
camera.position.set(560, 40, 220);

const rng = createRandom(seed);
const archipelago = buildArchipelago(scene, rng);
const sky = createSky(scene, createRandom(seed + 3));
const effects = createEffects(scene, createRandom(seed + 7));
const postrunner = buildPostrunner();
scene.add(postrunner.group);
const missions = createMissions(scene, effects);
const instruments = createInstruments(document.getElementById('instruments'));
const hud = createHud();
const input = createInput(renderer.domElement);
const audio = createAudio();
const plane = createPlane();

const BEST_KEY = 'cloudbreak-post-best';
let best = 0;
try {
  best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
} catch {
  best = 0;
}

let screen = shotName ? 'flying' : 'title';
let cameraMode = 'chase';
let flightClock = 0;
let hintAt = -10;
let airborneToastShown = false;
const camPos = new THREE.Vector3(560, 42, 230);
const camTarget = new THREE.Vector3();
const scratchV = new THREE.Vector3();

sky.setMood('golden');
hud.showTitle(best);
if (shotName) {
  hud.hideTitle();
  document.getElementById('title').style.display = 'none';
  document.getElementById('controls').style.display = 'none';
}

function planeForward() {
  return { x: Math.sin(plane.heading), z: -Math.cos(plane.heading) };
}

function syncAircraftMesh() {
  postrunner.group.position.set(plane.pos.x, plane.pos.y, plane.pos.z);
  postrunner.group.rotation.order = 'YXZ';
  postrunner.group.rotation.y = -plane.heading;
  postrunner.group.rotation.x = plane.pitch;
  postrunner.group.rotation.z = -plane.roll;
}

function updateChaseCamera(dt) {
  postrunner.setPropVisible(true);
  const fwd = planeForward();
  scratchV.set(
    plane.pos.x - fwd.x * 24 - fwd.z * 3.0,
    plane.pos.y + 4.6,
    plane.pos.z - fwd.z * 24 + fwd.x * 3.0,
  );
  const k = 1 - Math.exp(-dt * 3.4);
  camPos.lerp(scratchV, k);
  camera.position.copy(camPos);
  camTarget.set(plane.pos.x + fwd.x * 36, plane.pos.y + 2.4, plane.pos.z + fwd.z * 36);
  camera.lookAt(camTarget);
}

function updateCockpitCamera() {
  postrunner.setPropVisible(false);
  scratchV.set(0, 1.5, -2.75);
  postrunner.group.localToWorld(scratchV);
  camera.position.copy(scratchV);
  scratchV.set(0, 0.7, -80);
  postrunner.group.localToWorld(scratchV);
  camera.lookAt(scratchV);
}

function updateTitleCamera(t) {
  const a = t * 0.07;
  camera.position.set(plane.pos.x + Math.cos(a) * 30, plane.pos.y + 8.5, plane.pos.z + Math.sin(a) * 30);
  camera.lookAt(plane.pos.x, plane.pos.y + 2, plane.pos.z);
}

function scoreTotal() {
  const s = missions.scores;
  return s.rings + s.drops + s.rescue + s.landing;
}

function mailDone() {
  const order = { takeoff: 0, rings: 0, drop: 1, rescue: 2, return: 3 };
  return order[missions.stage] ?? 0;
}

function finishRun(crashKind) {
  const s = missions.scores;
  const bonus = crashKind ? 0 : Math.round(plane.hull * 1.5 + plane.fuel * 1.0);
  const total = s.rings + s.drops + s.rescue + s.landing + bonus;
  if (!crashKind && total > best) {
    best = total;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Private windows forget; the debrief still shows the score.
    }
  }
  const titles = {
    runway: 'CRUMPLED ON THE STRIP',
    water: 'DOWN IN THE SEA',
    land: 'INTO THE HILLSIDE',
  };
  hud.showDebrief({
    title: crashKind ? titles[crashKind] ?? 'DOWN' : 'DELIVERY COMPLETE',
    verdict: crashKind
      ? 'The mail is soggy, but the Post always flies again tomorrow.'
      : total > 2400
        ? 'A flawless round — every sack delivered, every stamp licked.'
        : 'Every sack delivered. The kettle is on at the tower.',
    rings: s.rings,
    drops: s.drops,
    rescue: s.rescue,
    landing: s.landing,
    bonus,
    total,
  });
  screen = 'debrief';
  if (crashKind) audio.fail();
  else audio.success();
}

function restart() {
  resetPlane(plane);
  missions.reset();
  effects.clearParcels(scene);
  sky.setMood('day');
  sky.setStorm(0);
  flightClock = 0;
  airborneToastShown = false;
  hud.hideDebrief();
  hud.hideTitle();
  screen = 'flying';
}

function handleFlightEvents(events) {
  if (events.tookOff && !airborneToastShown) {
    airborneToastShown = true;
    hud.toast('AIRBORNE<span class="small">the round is on</span>', 1800);
  }
  if (events.splashed) {
    effects.impactPuff(postrunner.group.position, 0.8);
  }
  if (events.landed) {
    const result = missions.onLanded(events.landed);
    if (events.landed.hard) {
      audio.thud(0.7);
      effects.impactPuff(postrunner.group.position, 1);
      hud.toast('ROUGH ARRIVAL<span class="small">the hull felt that one</span>', 2400);
    } else if (result) {
      audio.thud(0.25);
      hud.toast(`TOUCHDOWN<span class="small">landing +${result.landingScore} pts</span>`, 2600);
      plane.throttle = 0;
      setTimeout(() => finishRun(null), 900);
    } else if (events.landed.kind === 'runway') {
      hud.toast('TOUCHDOWN<span class="small">the sorties are not done — throttle up when ready</span>', 2400);
    } else if (events.landed.kind === 'water') {
      hud.toast('DOWN ON THE WATER<span class="small">she floats — throttle up to climb away</span>', 2400);
    } else {
      hud.toast('ROUGH ARRIVAL IN THE ROUGH<span class="small">hull damage — get her home gently</span>', 2400);
    }
  }
  if (events.crashed) {
    audio.thud(1);
    effects.impactPuff(postrunner.group.position, 1.6);
    setTimeout(() => finishRun(events.crashed.kind), 700);
  }
}

function handleMissionEvents(events, t) {
  for (const event of events) {
    if (event.type === 'ring') {
      audio.ring();
      hud.toast(`RING ${event.index + 1} CLEARED<span class="small">+150 pts</span>`, 1500);
    } else if (event.type === 'stage') {
      if (event.stage === 'drop') hud.toast('RING RUN DONE<span class="small">the village is waiting for its mail</span>', 3000);
      if (event.stage === 'rescue') {
        sky.setMood('golden');
        hud.toast('STORM FRONT<span class="small">a fishing boat is in trouble, south-east</span>', 3400);
      }
      if (event.stage === 'return') hud.toast('SUPPLIES AWAY<span class="small">bring her home</span>', 3000);
    } else if (event.type === 'gateArmed') {
      hud.toast('THROUGH THE GATE<span class="small">drop the sack over the green — SPACE</span>', 2600);
    } else if (event.type === 'parcelAway') {
      audio.drop();
      hud.toast('AWAY!', 1200);
    } else if (event.type === 'dropHint') {
      if (t - hintAt > 2.5) {
        hintAt = t;
        hud.toast('NOT YET<span class="small">closer, and lower</span>', 1400);
      }
    } else if (event.type === 'dropResult') {
      const lines = {
        400: 'BULLSEYE ON THE GREEN',
        300: 'ON THE GREEN',
        200: 'ON THE FRINGE',
        90: 'IN SOMEONE’S GARDEN',
      };
      hud.toast(`${lines[event.score] ?? 'DELIVERED'}<span class="small">+${event.score} pts · ${Math.round(event.miss)} m from the ring</span>`, 3000);
    } else if (event.type === 'rescueResult') {
      const lines = {
        500: 'ALONGSIDE — THEY’VE GOT IT',
        380: 'CLOSE ABOARD',
        220: 'IN THE WATER NEARBY',
        0: 'LOST TO THE SEA',
      };
      hud.toast(`${lines[event.score] ?? 'DELIVERED'}<span class="small">+${event.score} pts</span>`, 3000);
    }
  }
}

function stepFlying(dt, t) {
  const axes = input.read();
  if (input.wasPressed('KeyF')) {
    plane.flaps = plane.flaps > 0 ? 0 : 1;
    hud.toast(plane.flaps ? 'FLAPS DOWN<span class="small">slower stall, more drag</span>' : 'FLAPS UP', 1300);
  }
  if (input.wasPressed('KeyC')) {
    cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
    if (cameraMode === 'chase') camPos.copy(camera.position);
  }
  const gust = missions.windGust(t);
  const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
  const h = dt / steps;
  let events = {};
  for (let i = 0; i < steps; i++) {
    events = stepPlane(plane, { ...axes, windX: gust.x, windZ: gust.z }, h, surfaceAt);
    if (events.landed || events.crashed) break;
  }
  handleFlightEvents(events);
  const dropPressed = input.wasPressed('Space');
  handleMissionEvents(missions.update(dt, t, plane, dropPressed), t);
  sky.setStorm(missions.stormTarget);
  flightClock += dt;

  // Spray off the floats when skimming or rolling on the water.
  const surface = surfaceAt(plane.pos.x, plane.pos.z);
  const hag = plane.pos.y - surface.height;
  if ((plane.onGround && plane.groundKind === 'water' && plane.speed > 6) || (!plane.onGround && surface.kind === 'water' && hag < 3.2 && plane.speed > 30)) {
    const fwd = planeForward();
    scratchV.set(plane.pos.x, Math.max(plane.pos.y - 1.5, 0.4), plane.pos.z);
    effects.spray(scratchV, { x: -fwd.x, z: -fwd.z }, plane.onGround ? 2 : 1);
  }

  postrunner.update(dt, {
    throttle: plane.throttle,
    speed: plane.speed,
    rollInput: axes.roll,
    pitchInput: axes.pitch,
    rudderInput: axes.rudder,
    landingLight: sky.storm > 0.35 || missions.stage === 'return',
  });
  audio.setEngine(plane.throttle, plane.speed / 83);
}

function updateHud() {
  const altFt = plane.pos.y * 3.281;
  const spdKt = plane.speed * 1.944;
  const hdg = ((plane.heading * 180) / Math.PI % 360 + 360) % 360;
  hud.setReadouts(altFt, spdKt, hdg);
  const objective = missions.objective();
  hud.setObjective(objective.mission, objective.task);
  if (objective.target) {
    const dx = objective.target.x - plane.pos.x;
    const dz = objective.target.z - plane.pos.z;
    const bearing = Math.atan2(dx, -dz);
    hud.setPointer(angleDelta(bearing, plane.heading), Math.hypot(dx, dz));
  } else {
    hud.setPointer(null, null);
  }
  if (shotName !== 'landing') {
    hud.setScore(scoreTotal(), `${mailDone()}/3`, formatClock(flightClock), best);
  }
  const surface = surfaceAt(plane.pos.x, plane.pos.z);
  const hag = plane.pos.y - surface.height;
  hud.setWarning('stall', plane.stalled);
  hud.setWarning('fuel', plane.fuel < 18 && screen === 'flying');
  hud.setWarning('terrain', !plane.onGround && hag < 60 && hag > 0 && plane.verticalSpeed < -6);
  instruments.draw({
    spdKt, altFt, hdgDeg: hdg,
    pitchRad: plane.pitch, rollRad: plane.roll,
    fuel01: plane.fuel / 100, vsiFpm: plane.verticalSpeed * 196.85, thr01: plane.throttle,
  });
}

// --- Screenshot staging -------------------------------------------------
function stageShot(name) {
  document.getElementById('controls').style.display = 'none';
  if (name === 'cover') {
    missions.stageScene('cover');
    sky.setMood('golden');
    Object.assign(plane.pos, { x: 1095, y: 130, z: -985 });
    plane.heading = 0.73;
    plane.pitch = 0.03;
    plane.roll = 0.24;
    plane.speed = 58;
    plane.throttle = 0.82;
    plane.fuel = 78;
    plane.onGround = false;
    best = Math.max(best, 1840);
  } else if (name === 'cockpit') {
    missions.stageScene('return');
    cameraMode = 'cockpit';
    Object.assign(plane.pos, { x: 520, y: 52, z: 330 });
    plane.heading = 0;
    plane.pitch = -0.09;
    plane.speed = 27;
    plane.throttle = 0.34;
    plane.flaps = 1;
    plane.fuel = 36;
    plane.onGround = false;
    best = Math.max(best, 2740);
  } else if (name === 'storm') {
    missions.stageScene('rescue');
    sky.setMood('golden');
    sky.setStorm(1);
    Object.assign(plane.pos, { x: 935, y: 13, z: 1428 });
    plane.heading = 2.43;
    plane.pitch = -0.02;
    plane.roll = -0.2;
    plane.speed = 55;
    plane.throttle = 0.8;
    plane.fuel = 41;
    plane.onGround = false;
    best = Math.max(best, 2740);
    for (let i = 0; i < 26; i++) {
      missions.update(0.12, 40 + i * 0.12, plane, false);
      effects.update(0.12, 40 + i * 0.12);
    }
  } else if (name === 'landing') {
    missions.stageScene('return');
    sky.setMood('golden');
    Object.assign(plane.pos, { x: 520, y: 15.55, z: 26 });
    plane.heading = 0;
    plane.speed = 15;
    plane.throttle = 0.04;
    plane.fuel = 22;
    plane.onGround = true;
    plane.groundKind = 'runway';
    effects.impactPuff(new THREE.Vector3(520, 15.4, 34), 1.1);
    effects.update(0.5, 1);
    effects.update(0.4, 1.5);
    hud.setScore(2740, '3/3', '4:37', 2740);
    hud.toast('DELIVERY COMPLETE<span class="small">every sack home — 2,740 pts</span>', 100000);
  }
  syncAircraftMesh();
  flightClock = { cover: 96, cockpit: 262, storm: 231, landing: 277 }[name] ?? 0;
  // Settle the sky/weather blends so the staged light is final, not fading.
  const focus = new THREE.Vector3(plane.pos.x, plane.pos.y, plane.pos.z);
  for (let i = 0; i < 8; i++) sky.update(1.5, focus, renderer);
  if (cameraMode === 'cockpit') updateCockpitCamera();
  else {
    camPos.set(
      plane.pos.x - Math.sin(plane.heading) * 24 + Math.cos(plane.heading) * 3.0,
      plane.pos.y + 4.6,
      plane.pos.z + Math.cos(plane.heading) * 24 + Math.sin(plane.heading) * 3.0,
    );
    updateChaseCamera(0.5);
    updateChaseCamera(0.5);
  }
}

// --- Main loop ----------------------------------------------------------
const clock = new THREE.Clock();
let framesRendered = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (shotName) {
    if (framesRendered === 0) stageShot(shotName);
    syncAircraftMesh();
    postrunner.update(dt, { throttle: plane.throttle, speed: plane.speed, rollInput: 0.4, pitchInput: 0, rudderInput: 0, landingLight: shotName === 'storm' });
    archipelago.animate(t, dt);
    sky.update(dt, postrunner.group.position, renderer);
    effects.update(dt, t);
    updateHud();
    renderer.render(scene, camera);
    framesRendered += 1;
    if (framesRendered >= 4) window.__shotReady = true;
    return;
  }

  if (screen === 'title') {
    if (input.wasPressed('Enter')) {
      audio.start();
      hud.hideTitle();
      sky.setMood('day');
      screen = 'flying';
      hud.toast('THE RING RUN<span class="small">throttle up — W — and roll when she is ready</span>', 3200);
    }
    postrunner.update(dt, { throttle: 0.12, speed: 0, rollInput: 0, pitchInput: 0, rudderInput: 0, landingLight: false });
    updateTitleCamera(t);
  } else if (screen === 'flying') {
    if (input.wasPressed('KeyP')) {
      screen = 'paused';
      hud.toast('PAUSED<span class="small">P to fly on</span>', 1200);
    } else {
      stepFlying(dt, t);
    }
    syncAircraftMesh();
    if (cameraMode === 'cockpit') updateCockpitCamera();
    else updateChaseCamera(dt);
  } else if (screen === 'paused') {
    if (input.wasPressed('KeyP')) screen = 'flying';
  } else if (screen === 'debrief') {
    if (input.wasPressed('Enter')) restart();
    // Let a surviving plane roll out while the board is up.
    if (!plane.crashed && plane.onGround && plane.speed > 0) {
      stepPlane(plane, { pitch: 0, roll: 0, rudder: 0, throttleDelta: -1 }, dt, surfaceAt);
      syncAircraftMesh();
    }
    updateTitleCamera(t);
  }

  archipelago.animate(t, dt);
  sky.update(dt, postrunner.group.position, renderer);
  effects.update(dt, t);
  if (screen !== 'title') updateHud();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.__cloudbreak = { plane, missions };
frame();
