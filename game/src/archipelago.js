// The Shattered Isles: one analytic heightfield makes the terrain mesh, the
// collision heights and the surface answers, so what you see is exactly
// what you can hit. A gaussian-sum island chain (home island with its
// mountain, Gull Rock, Pine Isle, the Far Atoll, East Cay and the lighthouse
// rock), an airfield plateau blended flat into the home island's east bowl,
// and everything the eye needs to read the place: the strip with its lights,
// the village and its green, trees, rocks, buoys and the lighthouse.

import * as THREE from 'three';
import { smoothstep } from './seeded-random.js';

export const RUNWAY = { x: 520, zHalf: 176, halfWidth: 9.5, height: 14 };
export const VILLAGE = { x: 385, z: 265 };
export const HOME_BAY = { x: 780, z: 720, r: 130 };
export const LIGHTHOUSE = { x: 1120, z: 560 };

const BUMPS = [
  { x: -700, z: -450, amp: 300, sigma: 620 }, // home island massif
  { x: -1250, z: -700, amp: 210, sigma: 520 }, // Mount Cloudbreak
  { x: 650, z: 0, amp: 30, sigma: 480 }, // eastern coastal plain
  { x: 1550, z: -1300, amp: 100, sigma: 330 }, // Gull Rock
  { x: -1700, z: -1000, amp: 140, sigma: 480 }, // Pine Isle
  { x: -1000, z: 1700, amp: 65, sigma: 560 }, // the Far Atoll
  { x: 1850, z: 950, amp: 50, sigma: 300 }, // East Cay
  { x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, amp: 30, sigma: 120 }, // lighthouse rock
];

function gauss(x, z, bump) {
  const dx = x - bump.x;
  const dz = z - bump.z;
  return bump.amp * Math.exp(-(dx * dx + dz * dz) / (2 * bump.sigma * bump.sigma));
}

/** Terrain height in metres at (x, z); the sea surface is 0. */
export function heightAt(x, z) {
  let h = -16;
  for (const bump of BUMPS) h += gauss(x, z, bump);
  h += 1.1 * Math.sin(x * 0.011 + 1.7) * Math.sin(z * 0.013 + 0.4) * smoothstep(-4, 30, h);
  // The airfield plateau: an elliptical bowl flattened to strip height.
  const ex = (x - RUNWAY.x) / 420;
  const ez = z / 520;
  const ellipse = Math.sqrt(ex * ex + ez * ez);
  const plateau = 1 - smoothstep(0.75, 1.0, ellipse);
  return h * (1 - plateau) + RUNWAY.height * plateau;
}

/** What the flight model meets at (x, z): a height and a kind. */
export function surfaceAt(x, z) {
  if (Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && Math.abs(z) <= RUNWAY.zHalf) {
    return { height: RUNWAY.height, kind: 'runway' };
  }
  const h = heightAt(x, z);
  if (h <= 0.35) return { height: 0, kind: 'water' };
  return { height: h, kind: 'land' };
}

const PALETTE = {
  sand: new THREE.Color(0xd9c08a),
  grassLight: new THREE.Color(0x74ac55),
  grassDark: new THREE.Color(0x3f7d3c),
  rock: new THREE.Color(0x8d867b),
  snow: new THREE.Color(0xeef3f3),
  sea: new THREE.Color(0x1b6d8c),
  deepSea: new THREE.Color(0x14486a),
};

function terrainColor(h, slopeY, rng) {
  let color;
  if (h < 1.6) color = PALETTE.sand.clone();
  else if (h < 42) color = PALETTE.grassLight.clone().lerp(PALETTE.grassDark, rng.next() * 0.7);
  else if (h < 130) color = PALETTE.grassDark.clone().lerp(PALETTE.rock, smoothstep(60, 130, h));
  else color = PALETTE.rock.clone().lerp(PALETTE.snow, smoothstep(168, 205, h));
  if (slopeY < 0.74 && h > 1.6) color.lerp(PALETTE.rock, 0.75);
  return color;
}

export function buildArchipelago(scene, rng) {
  const animated = [];

  // --- Terrain: one heightfield mesh, vertex-coloured by height and slope.
  const terrainGeo = new THREE.PlaneGeometry(9500, 9500, 230, 230);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  }
  terrainGeo.computeVertexNormals();
  const normals = terrainGeo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const c = terrainColor(pos.getY(i), normals.getY(i), rng);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 }),
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // --- Sea: a bright working surface over a deep disc, so horizons end in water.
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(6400, 72),
    new THREE.MeshPhongMaterial({ color: PALETTE.sea, shininess: 110, specular: 0xaad4e8, transparent: true, opacity: 0.95 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  sea.receiveShadow = true;
  scene.add(sea);
  const deep = new THREE.Mesh(new THREE.CircleGeometry(9000, 48), new THREE.MeshBasicMaterial({ color: PALETTE.deepSea }));
  deep.rotation.x = -Math.PI / 2;
  deep.position.y = -3;
  scene.add(deep);

  buildRunway(scene, animated);
  buildVillage(scene, rng);
  scatterTreesAndRocks(scene, rng);
  buildLighthouse(scene, animated);
  buildBuoys(scene, animated);

  return {
    animate(t, dt) {
      for (const fn of animated) fn(t, dt);
    },
  };
}

function buildRunway(scene, animated) {
  const group = new THREE.Group();
  const y = RUNWAY.height;
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x33373b, roughness: 0.95 });
  const gravel = new THREE.MeshStandardMaterial({ color: 0x77805f, roughness: 1 });
  const white = new THREE.MeshBasicMaterial({ color: 0xf4f6f2 });

  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(27, 0.25, 372), gravel);
  shoulder.position.set(RUNWAY.x, y - 0.02, 0);
  shoulder.receiveShadow = true;
  group.add(shoulder);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(17, 0.3, 352), asphalt);
  strip.position.set(RUNWAY.x, y + 0.08, 0);
  strip.receiveShadow = true;
  group.add(strip);

  // Centreline dashes and threshold bars.
  const dashGeo = new THREE.BoxGeometry(0.55, 0.34, 11);
  const dashes = new THREE.InstancedMesh(dashGeo, white, 11);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 11; i++) {
    m4.setPosition(RUNWAY.x, y + 0.16, -150 + i * 30);
    dashes.setMatrixAt(i, m4);
  }
  group.add(dashes);
  for (const end of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 7), white);
      bar.position.set(RUNWAY.x - 5.4 + i * 3.6, y + 0.16, end * 166);
      group.add(bar);
    }
  }

  // Edge lights: amber beads down both sides, lit day and night.
  const lightGeo = new THREE.SphereGeometry(0.3, 8, 6);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffb340 });
  const edgeLights = new THREE.InstancedMesh(lightGeo, lightMat, 22);
  let li = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      m4.setPosition(RUNWAY.x + side * 10.6, y + 0.45, -165 + i * 33);
      edgeLights.setMatrixAt(li++, m4);
    }
  }
  group.add(edgeLights);

  // PAPI boxes at the near threshold: red over white when you are low.
  const papiRed = new THREE.MeshBasicMaterial({ color: 0xff4b3e });
  const papiWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = 0; i < 4; i++) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.6), i < 2 ? papiWhite : papiRed);
    box.position.set(RUNWAY.x - 14 - i * 1.4, y + 0.5, 188);
    group.add(box);
  }

  // Hangar, tower, drums and crates: the working end of the field.
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x8a5138, roughness: 0.9 });
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(26, 8, 20), hangarMat);
  hangar.position.set(458, y + 4, 96);
  hangar.castShadow = true;
  group.add(hangar);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(28, 0.6, 15), new THREE.MeshStandardMaterial({ color: 0x4c4f52 }));
  roof.position.set(458, y + 9.6, 96);
  roof.rotation.z = 0.0;
  group.add(roof);
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xc9ced0, roughness: 0.8 });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(6, 13, 6), towerMat);
  tower.position.set(464, y + 6.5, -74);
  tower.castShadow = true;
  group.add(tower);
  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(7.4, 2.6, 7.4),
    new THREE.MeshStandardMaterial({ color: 0x1d303c, roughness: 0.2, metalness: 0.4, emissive: 0x2b4a55, emissiveIntensity: 0.7 }),
  );
  cab.position.set(464, y + 14.2, -74);
  group.add(cab);
  const drumMat = new THREE.MeshStandardMaterial({ color: 0xb3541e, roughness: 0.7 });
  for (let i = 0; i < 5; i++) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.5, 10), drumMat);
    drum.position.set(446 + (i % 3) * 1.8, y + 0.75, 74 + Math.floor(i / 3) * 1.8);
    drum.castShadow = true;
    group.add(drum);
  }

  // Windsock: pole and a cone that swings with the breeze.
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 7.5, 6), towerMat);
  pole.position.set(494, y + 3.75, -128);
  group.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(0.85, 3.4, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xe8722a, side: THREE.DoubleSide, roughness: 0.8 }),
  );
  sock.rotation.z = Math.PI / 2 + 0.25;
  sock.position.set(494 + 1.7, y + 7.1, -128);
  group.add(sock);
  animated.push((t) => {
    sock.rotation.y = Math.sin(t * 0.6) * 0.5;
    sock.rotation.z = Math.PI / 2 + 0.25 + Math.sin(t * 1.7) * 0.06;
  });

  scene.add(group);
}

function buildVillage(scene, rng) {
  const group = new THREE.Group();
  // The green: the mail-drop target, a mown circle with a white ring.
  const greenY = heightAt(VILLAGE.x, VILLAGE.z);
  const green = new THREE.Mesh(new THREE.CircleGeometry(27, 28), new THREE.MeshStandardMaterial({ color: 0x7fb95c, roughness: 1 }));
  green.rotation.x = -Math.PI / 2;
  green.position.set(VILLAGE.x, greenY + 0.18, VILLAGE.z);
  green.receiveShadow = true;
  group.add(green);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(19, 0.5, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(VILLAGE.x, greenY + 0.3, VILLAGE.z);
  group.add(ring);

  // Houses: warm boxes with pyramid roofs, instanced, ringing the green.
  const houseGeo = new THREE.BoxGeometry(7.5, 4.6, 6.4);
  const roofGeo = new THREE.ConeGeometry(5.9, 2.8, 4);
  const houseMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x74513a, roughness: 1 });
  const count = 26;
  const houses = new THREE.InstancedMesh(houseGeo, houseMat, count);
  const roofs = new THREE.InstancedMesh(roofGeo, roofMat, count);
  const dummy = new THREE.Object3D();
  const houseColors = [0xf0e2c8, 0xe8cfa5, 0xdfe8e4, 0xf2d5b8, 0xe6ddcb];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rng.range(-0.12, 0.12);
    const radius = rng.range(38, 78);
    const x = VILLAGE.x + Math.cos(angle) * radius;
    const z = VILLAGE.z + Math.sin(angle) * radius;
    const y = heightAt(x, z);
    dummy.position.set(x, y + 2.3, z);
    dummy.rotation.set(0, rng.range(0, Math.PI), 0);
    dummy.updateMatrix();
    houses.setMatrixAt(i, dummy.matrix);
    houses.setColorAt(i, new THREE.Color(rng.pick(houseColors)));
    dummy.position.y = y + 6.0;
    dummy.rotation.y += Math.PI / 4;
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);
  }
  houses.castShadow = true;
  group.add(houses, roofs);

  // The chapel and its steeple watch over the green.
  const chapel = new THREE.Mesh(new THREE.BoxGeometry(8, 7, 13), new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.9 }));
  const cx = VILLAGE.x - 34;
  const cz = VILLAGE.z - 30;
  chapel.position.set(cx, heightAt(cx, cz) + 3.5, cz);
  chapel.castShadow = true;
  group.add(chapel);
  const steeple = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6.5, 4), roofMat);
  steeple.position.set(cx, heightAt(cx, cz) + 10.2, cz - 4);
  steeple.rotation.y = Math.PI / 4;
  group.add(steeple);

  scene.add(group);
}

function scatterTreesAndRocks(scene, rng) {
  const dummy = new THREE.Object3D();
  const spots = [];
  let guard = 0;
  while (spots.length < 620 && guard++ < 9000) {
    const x = rng.range(-2700, 2700);
    const z = rng.range(-2700, 2700);
    const h = heightAt(x, z);
    if (h < 3 || h > 125) continue;
    const ex = (x - RUNWAY.x) / 420;
    const ez = z / 520;
    if (Math.sqrt(ex * ex + ez * ez) < 1.06) continue; // keep the field clear
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 92) continue;
    const slope = Math.abs(heightAt(x + 6, z) - h) + Math.abs(heightAt(x, z + 6) - h);
    if (slope > 7) continue;
    spots.push({ x, z, h });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.5, 2.8, 5);
  const canopyGeo = new THREE.ConeGeometry(2.8, 8, 7);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1 }), spots.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, new THREE.MeshStandardMaterial({ roughness: 1 }), spots.length);
  const greens = [0x2f6b33, 0x3a7d3c, 0x2a5e2e, 0x478a41];
  spots.forEach((spot, i) => {
    const s = rng.range(0.75, 1.5);
    dummy.position.set(spot.x, spot.h + 1.4 * s, spot.z);
    dummy.scale.setScalar(s);
    dummy.rotation.set(0, rng.range(0, 3), 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = spot.h + (2.8 + 3.6) * s;
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    canopies.setColorAt(i, new THREE.Color(rng.pick(greens)));
  });
  canopies.castShadow = true;
  scene.add(trunks, canopies);

  const rockGeo = new THREE.DodecahedronGeometry(1.9);
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x847d70, roughness: 1, flatShading: true }), 130);
  let placed = 0;
  guard = 0;
  while (placed < 130 && guard++ < 4000) {
    const x = rng.range(-2800, 2800);
    const z = rng.range(-2800, 2800);
    const h = heightAt(x, z);
    if (!((h > -1.5 && h < 7) || h > 120)) continue;
    dummy.position.set(x, Math.max(h, 0) + 0.4, z);
    dummy.scale.set(rng.range(0.6, 2.6), rng.range(0.5, 1.6), rng.range(0.6, 2.6));
    dummy.rotation.set(rng.range(0, 3), rng.range(0, 3), rng.range(0, 3));
    dummy.updateMatrix();
    rocks.setMatrixAt(placed++, dummy.matrix);
  }
  rocks.count = placed;
  scene.add(rocks);
}

function buildLighthouse(scene, animated) {
  const group = new THREE.Group();
  const baseY = heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z);
  const white = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc33d2e, roughness: 0.8 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.1, 13, 12), white);
  tower.position.set(LIGHTHOUSE.x, baseY + 6.5, LIGHTHOUSE.z);
  tower.castShadow = true;
  group.add(tower);
  for (const yy of [3.4, 8.6]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.75 - yy * 0.06, 2.95 - yy * 0.06, 1.9, 12), red);
    band.position.set(LIGHTHOUSE.x, baseY + yy + 1.6, LIGHTHOUSE.z);
    group.add(band);
  }
  const lamp = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 1.7, 2.3, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
  );
  lamp.position.set(LIGHTHOUSE.x, baseY + 14.2, LIGHTHOUSE.z);
  group.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.8, 10), red);
  cap.position.set(LIGHTHOUSE.x, baseY + 16.2, LIGHTHOUSE.z);
  group.add(cap);
  const beamPivot = new THREE.Group();
  beamPivot.position.copy(lamp.position);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe2ae, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(11, 85, 18, 1, true), beamMat);
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 42;
  beamPivot.add(beam);
  group.add(beamPivot);
  const glow = new THREE.PointLight(0xffc37a, 2600, 420, 1.7);
  glow.position.copy(lamp.position);
  group.add(glow);
  animated.push((t, dt) => {
    beamPivot.rotation.y = t * 0.45;
  });
  scene.add(group);
}

function buildBuoys(scene, animated) {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xc33d2e, roughness: 0.7 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.7 });
  const buoys = [];
  for (let i = 0; i < 6; i++) {
    const buoy = new THREE.Group();
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 1.5, 10), red);
    lower.position.y = 0.4;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.05, 1.3, 10), white);
    upper.position.y = 1.7;
    const lampBall = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5347 }));
    lampBall.position.y = 2.7;
    buoy.add(lower, upper, lampBall);
    buoy.position.set(648 + i * 52, 0, 606 + i * 44);
    buoys.push(buoy);
    group.add(buoy);
  }
  animated.push((t) => {
    buoys.forEach((buoy, i) => {
      buoy.position.y = Math.sin(t * 1.3 + i * 1.7) * 0.35;
      buoy.rotation.x = Math.sin(t * 0.9 + i) * 0.09;
      buoy.rotation.z = Math.cos(t * 1.1 + i * 2.1) * 0.09;
    });
  });
  scene.add(group);
}

/** A little fishing boat, built here so the rescue mission can sail it. */
export function buildFishingBoat() {
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 2.2, 10.5),
    new THREE.MeshStandardMaterial({ color: 0xa83c26, roughness: 0.8 }),
  );
  hull.position.y = 0.9;
  hull.castShadow = true;
  boat.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.6, 4), hull.material);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.62);
  bow.position.set(0, 0.9, -6.6);
  boat.add(bow);
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 2.1, 3.4),
    new THREE.MeshStandardMaterial({ color: 0xf0ead9, roughness: 0.85 }),
  );
  cabin.position.set(0, 2.9, 1.4);
  cabin.castShadow = true;
  boat.add(cabin);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.4, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a2e }));
  mast.position.set(0, 5.4, -1.6);
  boat.add(mast);
  const lampBall = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc37a }));
  lampBall.position.set(0, 8.4, -1.6);
  boat.add(lampBall);
  return boat;
}
