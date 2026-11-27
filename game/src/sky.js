// Sky, sun and weather: a gradient dome with a real sun disc, a shadow-
// casting sun light that follows the plane, a drifting cloud field, and a
// storm system (rain, murk, low cloud) the rescue mission dials up. Three
// moods — day, golden, storm — cross-fade so light itself tells the story.

import * as THREE from 'three';
import { smoothstep } from './seeded-random.js';

const MOODS = {
  day: {
    top: new THREE.Color(0x2e6db0), horizon: new THREE.Color(0xcfe6ee), sun: new THREE.Color(0xfff2cf),
    fog: new THREE.Color(0xcfe0e8), fogNear: 1100, fogFar: 7000,
    sunDir: new THREE.Vector3(-0.42, 0.74, -0.34), sunIntensity: 2.7, hemiIntensity: 0.8, exposure: 1.02,
  },
  golden: {
    top: new THREE.Color(0x354d7d), horizon: new THREE.Color(0xffc98a), sun: new THREE.Color(0xffb35c),
    fog: new THREE.Color(0xeac9a4), fogNear: 900, fogFar: 6200,
    sunDir: new THREE.Vector3(-0.86, 0.2, -0.3), sunIntensity: 2.3, hemiIntensity: 0.55, exposure: 1.08,
  },
  storm: {
    top: new THREE.Color(0x2b333d), horizon: new THREE.Color(0x87929a), sun: new THREE.Color(0x9aa4ac),
    fog: new THREE.Color(0x7b878f), fogNear: 320, fogFar: 2500,
    sunDir: new THREE.Vector3(-0.3, 0.55, -0.2), sunIntensity: 1.0, hemiIntensity: 0.66, exposure: 0.99,
  },
};

export function createSky(scene, rng) {
  const uniforms = {
    topColor: { value: MOODS.day.top.clone() },
    horizonColor: { value: MOODS.day.horizon.clone() },
    sunColor: { value: MOODS.day.sun.clone() },
    sunDirection: { value: MOODS.day.sunDir.clone() },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(7600, 28, 16),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 sunDirection;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -0.08, 1.0);
          vec3 sky = mix(horizonColor, topColor, pow(max(h, 0.0), 0.62));
          float sunAmount = max(dot(normalize(vDir), normalize(sunDirection)), 0.0);
          sky += sunColor * (pow(sunAmount, 220.0) * 1.15 + pow(sunAmount, 10.0) * 0.24);
          gl_FragColor = vec4(sky, 1.0);
        }`,
    }),
  );
  dome.renderOrder = -10;
  scene.add(dome);

  const sun = new THREE.DirectionalLight(0xfff2cf, MOODS.day.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -300;
  sun.shadow.camera.right = 300;
  sun.shadow.camera.top = 300;
  sun.shadow.camera.bottom = -300;
  sun.shadow.camera.near = 40;
  sun.shadow.camera.far = 2600;
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xbfd9e8, 0x51683f, MOODS.day.hemiIntensity);
  scene.add(hemi);
  scene.fog = new THREE.Fog(MOODS.day.fog.clone(), MOODS.day.fogNear, MOODS.day.fogFar);

  // Clouds: clusters of flattened spheres, high and slow.
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: true });
  const clouds = [];
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 17; i++) {
    const cloud = new THREE.Group();
    const puffs = 4 + Math.floor(rng.next() * 4);
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const s = rng.range(16, 46);
      puff.position.set(rng.range(-42, 42), rng.range(-5, 6), rng.range(-18, 18));
      puff.scale.set(s, s * 0.38, s * 0.62);
      cloud.add(puff);
    }
    cloud.position.set(rng.range(-4200, 4200), rng.range(250, 430), rng.range(-4200, 4200));
    clouds.push(cloud);
    scene.add(cloud);
  }

  // Rain: a cylinder of streaks around the camera, recycled as it falls.
  const RAIN_COUNT = 1300;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(RAIN_COUNT * 3);
  const rainSeed = new Float32Array(RAIN_COUNT * 3);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainSeed[i * 3] = rng.range(-150, 150);
    rainSeed[i * 3 + 1] = rng.range(0, 150);
    rainSeed[i * 3 + 2] = rng.range(-150, 150);
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  // A soft vertical streak sprite, so rain reads as rain, not confetti.
  const streakCanvas = document.createElement('canvas');
  streakCanvas.width = 8; streakCanvas.height = 32;
  const sctx = streakCanvas.getContext('2d');
  const sgrad = sctx.createLinearGradient(0, 0, 0, 32);
  sgrad.addColorStop(0, 'rgba(255,255,255,0)');
  sgrad.addColorStop(0.5, 'rgba(255,255,255,0.9)');
  sgrad.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(3, 0, 2, 32);
  const rainMat = new THREE.PointsMaterial({ color: 0xbcd2e0, size: 2.1, map: new THREE.CanvasTexture(streakCanvas), transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.Points(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  let moodName = 'day';
  let storm = 0; // 0 clear .. 1 full storm
  let stormTarget = 0;
  const current = {
    top: MOODS.day.top.clone(), horizon: MOODS.day.horizon.clone(), sun: MOODS.day.sun.clone(),
    fog: MOODS.day.fog.clone(), fogNear: MOODS.day.fogNear, fogFar: MOODS.day.fogFar,
    sunDir: MOODS.day.sunDir.clone(), sunIntensity: MOODS.day.sunIntensity,
    hemiIntensity: MOODS.day.hemiIntensity, exposure: 1.02,
  };

  function blendInto(target, base, stormMood, amount, dt) {
    const k = 1 - Math.exp(-dt * 1.6);
    target.top.lerpColors(base.top, stormMood.top, amount);
    target.horizon.lerpColors(base.horizon, stormMood.horizon, amount);
    target.sun.lerpColors(base.sun, stormMood.sun, amount);
    target.fog.lerpColors(base.fog, stormMood.fog, amount);
    target.sunDir.lerpVectors(base.sunDir, stormMood.sunDir, amount).normalize();
    target.fogNear = THREE.MathUtils.lerp(base.fogNear, stormMood.fogNear, amount);
    target.fogFar = THREE.MathUtils.lerp(base.fogFar, stormMood.fogFar, amount);
    target.sunIntensity = THREE.MathUtils.lerp(base.sunIntensity, stormMood.sunIntensity, amount);
    target.hemiIntensity = THREE.MathUtils.lerp(base.hemiIntensity, stormMood.hemiIntensity, amount);
    target.exposure = THREE.MathUtils.lerp(base.exposure, stormMood.exposure, amount);
    // ease the live values toward the blended target
    current.top.lerp(target.top, k);
    current.horizon.lerp(target.horizon, k);
    current.sun.lerp(target.sun, k);
    current.fog.lerp(target.fog, k);
    current.sunDir.lerp(target.sunDir, k).normalize();
    current.fogNear += (target.fogNear - current.fogNear) * k;
    current.fogFar += (target.fogFar - current.fogFar) * k;
    current.sunIntensity += (target.sunIntensity - current.sunIntensity) * k;
    current.hemiIntensity += (target.hemiIntensity - current.hemiIntensity) * k;
    current.exposure += (target.exposure - current.exposure) * k;
  }

  const blended = {
    top: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), fog: new THREE.Color(),
    sunDir: new THREE.Vector3(), fogNear: 0, fogFar: 0, sunIntensity: 0, hemiIntensity: 0, exposure: 1,
  };

  return {
    setMood(name) {
      moodName = name;
    },
    setStorm(amount) {
      stormTarget = amount;
    },
    get storm() {
      return storm;
    },
    update(dt, focus, renderer) {
      storm += (stormTarget - storm) * (1 - Math.exp(-dt * 0.25));
      blendInto(blended, MOODS[moodName], MOODS.storm, smoothstep(0, 1, storm), dt);
      uniforms.topColor.value.copy(current.top);
      uniforms.horizonColor.value.copy(current.horizon);
      uniforms.sunColor.value.copy(current.sun);
      uniforms.sunDirection.value.copy(current.sunDir);
      scene.fog.color.copy(current.fog);
      scene.fog.near = current.fogNear;
      scene.fog.far = current.fogFar;
      sun.intensity = current.sunIntensity;
      sun.color.copy(current.sun);
      hemi.intensity = current.hemiIntensity;
      if (renderer) renderer.toneMappingExposure = current.exposure;
      sun.position.copy(focus).addScaledVector(current.sunDir, 950);
      sun.target.position.copy(focus);
      dome.position.copy(focus);
      for (const cloud of clouds) {
        cloud.position.x += dt * (2.2 + storm * 9);
        if (cloud.position.x > 4600) cloud.position.x = -4600;
      }
      cloudMat.color.setHex(0xffffff).lerp(new THREE.Color(0x848e96), storm * 0.85);
      // Rain follows the pilot, streaks slanting with the wind.
      rain.visible = storm > 0.04;
      if (rain.visible) {
        rainMat.opacity = storm * 0.6;
        const t = performance.now() / 1000;
        for (let i = 0; i < RAIN_COUNT; i++) {
          const fall = (rainSeed[i * 3 + 1] + t * 62) % 150;
          rainPos[i * 3] = focus.x + rainSeed[i * 3] - fall * 0.22;
          rainPos[i * 3 + 1] = focus.y + 75 - fall;
          rainPos[i * 3 + 2] = focus.z + rainSeed[i * 3 + 2];
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
    },
  };
}
