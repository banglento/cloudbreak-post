// Particles and falling things: one pooled point system in two flavours —
// bright sparks for ring bursts and flare smoke, pale mist for sea spray
// and touchdown dust — plus the mail parcels and supply canisters that fall
// under little parachutes. Nothing allocates after creation; dead particles
// park far below the sea.

import * as THREE from 'three';

// One soft disc sprite shared by both pools, so particles read as puffs
// and sparks instead of hard squares.
function softDiscTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
const SOFT_DISC = softDiscTexture();

class ParticlePool {
  constructor(scene, { max, size, opacity }) {
    this.max = max;
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.velocities = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseColor = new Float32Array(max * 3);
    this.gravity = new Float32Array(max);
    this.cursor = 0;
    for (let i = 0; i < max; i++) this.positions[i * 3 + 1] = -500;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size, map: SOFT_DISC, vertexColors: true, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
      }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, life, color, gravity) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    this.velocities[i * 3] = vx;
    this.velocities[i * 3 + 1] = vy;
    this.velocities[i * 3 + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.gravity[i] = gravity;
    this.baseColor[i * 3] = color.r;
    this.baseColor[i * 3 + 1] = color.g;
    this.baseColor[i * 3 + 2] = color.b;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -500;
        this.colors[i * 3] = this.colors[i * 3 + 1] = this.colors[i * 3 + 2] = 0;
        continue;
      }
      this.velocities[i * 3 + 1] -= this.gravity[i] * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      const fade = this.life[i] / this.maxLife[i];
      this.colors[i * 3] = this.baseColor[i * 3] * fade;
      this.colors[i * 3 + 1] = this.baseColor[i * 3 + 1] * fade;
      this.colors[i * 3 + 2] = this.baseColor[i * 3 + 2] * fade;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

const GOLD = new THREE.Color(1.0, 0.72, 0.25);
const EMBER = new THREE.Color(1.0, 0.42, 0.16);
const MIST = new THREE.Color(0.5, 0.62, 0.68);

export function createEffects(scene, rng) {
  const sparks = new ParticlePool(scene, { max: 700, size: 2.4, opacity: 0.95 });
  const mist = new ParticlePool(scene, { max: 700, size: 2.7, opacity: 0.4 });
  const parcels = [];

  return {
    /** A ring cleared: a shell of gold sparks. */
    ringBurst(pos) {
      for (let i = 0; i < 46; i++) {
        const a = rng.range(0, Math.PI * 2);
        const b = rng.range(-1, 1);
        const sp = rng.range(6, 17);
        sparks.spawn(pos.x, pos.y, pos.z, Math.cos(a) * sp, b * sp * 0.7, Math.sin(a) * sp, rng.range(0.5, 1.1), GOLD, 5);
      }
    },
    /** A hard arrival: a thump of dust and spray. */
    impactPuff(pos, strength = 1) {
      for (let i = 0; i < 26 * strength; i++) {
        mist.spawn(
          pos.x + rng.range(-3, 3), pos.y + 0.5, pos.z + rng.range(-3, 3),
          rng.range(-6, 6), rng.range(1, 5), rng.range(-6, 6),
          rng.range(0.5, 1.2), MIST, 2.5,
        );
      }
    },
    /** Sea spray off the floats, called every frame while skimming. */
    spray(pos, backward, intensity) {
      const n = Math.floor(intensity * 3);
      for (let i = 0; i < n; i++) {
        mist.spawn(
          pos.x + rng.range(-1.6, 1.6), pos.y + 0.2, pos.z + rng.range(-1, 1),
          backward.x * rng.range(2, 7) + rng.range(-1.5, 1.5),
          rng.range(1.5, 4.5),
          backward.z * rng.range(2, 7) + rng.range(-1.5, 1.5),
          rng.range(0.35, 0.8), MIST, 6,
        );
      }
    },
    /** The rescue boat's flare smoke: a rising orange column. */
    flareSmoke(pos) {
      for (let i = 0; i < 2; i++) {
        sparks.spawn(
          pos.x + rng.range(-0.5, 0.5), pos.y, pos.z + rng.range(-0.5, 0.5),
          rng.range(-0.7, 0.7) - 1.6, rng.range(6, 9.5), rng.range(-0.7, 0.7),
          rng.range(1.4, 2.4), EMBER, -2.2,
        );
      }
    },
    /** Drop a parcel or canister under its parachute; onLand fires at ground. */
    dropParcel(fromPos, groundY, onLand) {
      const parcel = new THREE.Group();
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.95, 0.95),
        new THREE.MeshStandardMaterial({ color: 0x9a6b35, roughness: 0.9 }),
      );
      crate.castShadow = true;
      const chute = new THREE.Mesh(
        new THREE.ConeGeometry(1.7, 0.85, 9, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xe8722a, side: THREE.DoubleSide, roughness: 0.8 }),
      );
      chute.position.y = 1.75;
      parcel.add(crate, chute);
      parcel.position.copy(fromPos);
      scene.add(parcel);
      const falling = { group: parcel, chute, groundY, onLand, landed: false, sway: rng.range(0, 6) };
      parcels.push(falling);
      return falling;
    },
    update(dt, t) {
      sparks.update(dt);
      mist.update(dt);
      for (const p of parcels) {
        if (p.landed) continue;
        p.group.position.y -= 4.1 * dt;
        p.group.position.x += Math.sin(t * 1.7 + p.sway) * 1.4 * dt - 1.2 * dt;
        p.group.rotation.y = Math.sin(t * 1.3 + p.sway) * 0.2;
        if (p.group.position.y <= p.groundY + 0.5) {
          p.group.position.y = p.groundY + 0.5;
          p.landed = true;
          p.chute.rotation.x = 1.25;
          p.chute.position.y = 0.9;
          p.onLand(p.group.position.clone());
        }
      }
    },
    clearParcels(sceneToClean) {
      for (const p of parcels) sceneToClean.remove(p.group);
      parcels.length = 0;
    },
  };
}
