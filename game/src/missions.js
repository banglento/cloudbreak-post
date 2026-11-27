// The day's round, in four sorties that chain into one story:
//   1. the Ring Run — six gates over the bay and around Gull Rock;
//   2. the Village Drop — thread the green gate low, then drop the mail
//      sack on the village green by parachute, scored on accuracy;
//   3. the Storm Rescue — weather closes in, a fishing boat is taking
//      water south-east; find her flare and drop supplies close aboard;
//   4. Home for Supper — bring the Postrunner back to the strip, or settle
//      her on the buoyed bay, gently.
// The module owns the ring meshes, the gate, the boat and the scoring; the
// conductor (main.js) owns the plane, the weather and the screens, and
// reacts to the events update() returns.

import * as THREE from 'three';
import { buildFishingBoat, heightAt, VILLAGE } from './archipelago.js';

const RING_POSITIONS = [
  [430, 70, -420],
  [760, 112, -760],
  [1180, 132, -1080],
  [1520, 112, -1420],
  [1150, 86, -1560],
  [640, 76, -1180],
];
const GATE = { x: VILLAGE.x, z: VILLAGE.z, y: null }; // y set from terrain
const BOAT_POS = { x: 980, z: 1480 };
const RING_RADIUS = 15;

export function createMissions(scene, effects) {
  GATE.y = heightAt(GATE.x, GATE.z) + 26;

  // --- Ring meshes: amber for the live one, teal for the ones to come.
  const ringGroup = new THREE.Group();
  const ringMatActive = new THREE.MeshBasicMaterial({ color: 0xffb340 });
  const ringMatNext = new THREE.MeshBasicMaterial({ color: 0x39d0c4, transparent: true, opacity: 0.5 });
  const ringMatDone = new THREE.MeshBasicMaterial({ color: 0x57c84f, transparent: true, opacity: 0.3 });
  const glowTexture = makeGlowTexture();
  const rings = RING_POSITIONS.map(([x, y, z], i) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 0.7, 10, 42), ringMatNext);
    mesh.position.set(x, y, z);
    const next = RING_POSITIONS[i + 1];
    if (next) mesh.lookAt(next[0], next[1], next[2]);
    else mesh.lookAt(GATE.x, GATE.y, GATE.z);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture, color: 0xffb340, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.setScalar(52);
    mesh.add(glow);
    ringGroup.add(mesh);
    return { mesh, glow, pos: new THREE.Vector3(x, y, z), normal: new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion) };
  });
  scene.add(ringGroup);

  // --- The drop gate over the village green.
  const gate = new THREE.Mesh(new THREE.TorusGeometry(17, 0.8, 10, 42), ringMatNext.clone());
  gate.position.set(GATE.x, GATE.y, GATE.z);
  gate.lookAt(GATE.x, GATE.y, GATE.z - 100);
  gate.visible = false;
  scene.add(gate);

  // --- The fishing boat, waiting out at sea for her weather.
  const boat = buildFishingBoat();
  boat.position.set(BOAT_POS.x, 0, BOAT_POS.z);
  boat.rotation.y = 0.7;
  scene.add(boat);

  const state = {
    stage: 'takeoff',
    ringIndex: 0,
    gateArmed: false,
    dropped: false,
    elapsed: 0,
    ringChainTime: 0,
    scores: { rings: 0, drops: 0, rescue: 0, landing: 0 },
    stormTarget: 0,
    finished: false,
  };

  const scratch = new THREE.Vector3();

  function refreshRingMaterials() {
    rings.forEach((ring, i) => {
      const active = state.stage === 'rings' && i === state.ringIndex;
      ring.mesh.material = i < state.ringIndex ? ringMatDone : active ? ringMatActive : ringMatNext;
      ring.glow.visible = active;
    });
    gate.visible = state.stage === 'drop';
    if (state.stage === 'drop') {
      gate.material = state.gateArmed ? ringMatActive : ringMatNext;
    }
  }
  refreshRingMaterials();

  function objective() {
    switch (state.stage) {
      case 'takeoff':
        return { mission: 'SORTIE 1 · THE RING RUN', task: 'Take off — climb away and find the first ring', target: rings[0].pos };
      case 'rings':
        return {
          mission: 'SORTIE 1 · THE RING RUN',
          task: `Fly the amber ring — ${state.ringIndex + 1} of ${rings.length}`,
          target: rings[state.ringIndex].pos,
        };
      case 'drop':
        return state.gateArmed
          ? { mission: 'SORTIE 2 · THE VILLAGE DROP', task: 'Over the green — SPACE to drop the mail sack', target: new THREE.Vector3(VILLAGE.x, GATE.y - 20, VILLAGE.z) }
          : { mission: 'SORTIE 2 · THE VILLAGE DROP', task: 'Thread the gate low over the village green', target: gate.position };
      case 'rescue':
        return { mission: 'SORTIE 3 · STORM RESCUE', task: 'Find the flare — drop supplies close aboard the boat', target: boat.position };
      case 'return':
        return { mission: 'SORTIE 4 · HOME FOR SUPPER', task: 'Land on the home strip — or settle on the buoyed bay', target: new THREE.Vector3(520, 20, 60) };
      default:
        return { mission: 'CLOUDBREAK POST', task: 'Round complete', target: null };
    }
  }

  function setStage(stage, events) {
    state.stage = stage;
    events.push({ type: 'stage', stage });
    refreshRingMaterials();
  }

  return {
    get stage() {
      return state.stage;
    },
    get scores() {
      return state.scores;
    },
    get stormTarget() {
      return state.stormTarget;
    },
    get finished() {
      return state.finished;
    },
    objective,

    /** Turbulence for the flight model while the storm is up. */
    windGust(t) {
      if (state.stormTarget <= 0) return { x: 0, z: 0 };
      const s = state.stormTarget;
      return {
        x: (Math.sin(t * 0.9) + Math.sin(t * 2.3 + 1.3)) * 3.4 * s - 4.5 * s,
        z: (Math.cos(t * 1.1 + 0.6) + Math.sin(t * 1.9)) * 2.8 * s,
      };
    },

    update(dt, t, plane, dropPressed) {
      const events = [];
      state.elapsed += dt;
      // The boat rides the swell, and burns her flare once the rescue is on.
      boat.position.y = Math.sin(t * 1.1) * 0.32;
      boat.rotation.x = Math.sin(t * 0.9) * 0.03;
      boat.rotation.z = Math.cos(t * 0.7) * 0.035;
      if (state.stage === 'rescue') {
        scratch.set(BOAT_POS.x, 9.5, BOAT_POS.z);
        effects.flareSmoke(scratch);
      }
      // The live ring breathes.
      if (state.stage === 'rings') {
        const ring = rings[state.ringIndex];
        const pulse = 1 + Math.sin(t * 3.2) * 0.045;
        ring.mesh.scale.setScalar(pulse);
      }

      if (plane.onGround || state.finished) return events;
      const pos = plane.pos;

      if (state.stage === 'takeoff') {
        if (pos.y > 46) {
          state.ringChainTime = 0;
          setStage('rings', events);
        }
      } else if (state.stage === 'rings') {
        state.ringChainTime += dt;
        const ring = rings[state.ringIndex];
        scratch.set(pos.x - ring.pos.x, pos.y - ring.pos.y, pos.z - ring.pos.z);
        const axial = scratch.dot(ring.normal);
        const radial = Math.sqrt(Math.max(0, scratch.lengthSq() - axial * axial));
        if (Math.abs(axial) < 8.5 && radial < RING_RADIUS + 1.5) {
          state.scores.rings += 150;
          effects.ringBurst(ring.pos);
          events.push({ type: 'ring', index: state.ringIndex });
          state.ringIndex += 1;
          if (state.ringIndex >= rings.length) {
            if (state.ringChainTime < 170) state.scores.rings += 100;
            setStage('drop', events);
          }
          refreshRingMaterials();
        }
      } else if (state.stage === 'drop') {
        if (!state.gateArmed) {
          const dx = pos.x - GATE.x;
          const dy = pos.y - GATE.y;
          const dz = pos.z - GATE.z;
          if (Math.abs(dz) < 9 && dx * dx + dy * dy < 18 * 18) {
            state.gateArmed = true;
            events.push({ type: 'gateArmed' });
            refreshRingMaterials();
          }
        } else if (dropPressed && !state.dropped) {
          const distGreen = Math.hypot(pos.x - VILLAGE.x, pos.z - VILLAGE.z);
          if (distGreen < 100 && pos.y - heightAt(VILLAGE.x, VILLAGE.z) < 95) {
            state.dropped = true;
            const groundY = heightAt(VILLAGE.x, VILLAGE.z);
            scratch.set(pos.x, pos.y - 2, pos.z);
            effects.dropParcel(scratch.clone(), groundY, (landPos) => {
              const miss = Math.hypot(landPos.x - VILLAGE.x, landPos.z - VILLAGE.z);
              const score = miss < 9 ? 400 : miss < 19 ? 300 : miss < 30 ? 200 : 90;
              state.scores.drops = score;
              events.push({ type: 'dropResult', score, miss });
              state.stormTarget = 1;
              state.dropped = false; // the rescue canister is a fresh drop
              setStage('rescue', events);
            });
            events.push({ type: 'parcelAway' });
          } else {
            events.push({ type: 'dropHint' });
          }
        }
      } else if (state.stage === 'rescue') {
        if (dropPressed && !state.dropped) {
          const distBoat = Math.hypot(pos.x - BOAT_POS.x, pos.z - BOAT_POS.z);
          if (distBoat < 135 && pos.y < 130) {
            state.dropped = true;
            scratch.set(pos.x, pos.y - 2, pos.z);
            effects.dropParcel(scratch.clone(), 0, (landPos) => {
              const miss = Math.hypot(landPos.x - BOAT_POS.x, landPos.z - BOAT_POS.z);
              const score = miss < 42 ? 500 : miss < 88 ? 380 : miss < 135 ? 220 : 0;
              state.scores.rescue = score;
              events.push({ type: 'rescueResult', score, miss });
              state.stormTarget = 0.22;
              setStage('return', events);
            });
            events.push({ type: 'parcelAway' });
          } else {
            events.push({ type: 'dropHint' });
          }
        }
      }
      return events;
    },

    /** main calls this whenever the plane touches down. */
    onLanded(landing) {
      if (state.stage !== 'return' || state.finished) return null;
      state.finished = true;
      let score = landing.kind === 'runway' ? 260 : landing.kind === 'water' ? 180 : 40;
      if (landing.sink < 1.2) score += 140;
      else if (landing.sink < 2.2) score += 90;
      else if (landing.sink < 3.2) score += 40;
      if (landing.speed < 24) score += 60;
      else if (landing.speed < 28) score += 30;
      state.scores.landing = score;
      return { landingScore: score };
    },

    /** Arrange a fixed scene for the maker's screenshots. */
    stageScene(name) {
      if (name === 'cover') {
        state.stage = 'rings';
        state.ringIndex = 2;
        state.scores.rings = 300;
      } else if (name === 'rescue') {
        state.stage = 'rescue';
        state.stormTarget = 1;
        state.scores.rings = 1000;
        state.scores.drops = 300;
      } else if (name === 'return') {
        state.stage = 'return';
        state.stormTarget = 0.15;
        state.scores.rings = 1000;
        state.scores.drops = 300;
        state.scores.rescue = 500;
      }
      refreshRingMaterials();
    },

    reset() {
      state.stage = 'takeoff';
      state.ringIndex = 0;
      state.gateArmed = false;
      state.dropped = false;
      state.elapsed = 0;
      state.ringChainTime = 0;
      state.scores = { rings: 0, drops: 0, rescue: 0, landing: 0 };
      state.stormTarget = 0;
      state.finished = false;
      refreshRingMaterials();
    },
  };
}

function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}
