// The KA-7 "Postrunner": a high-wing mail seaplane built from primitives —
// tapered fuselage, twin floats, a glass canopy with the pilot inside, and
// control surfaces that actually move with the stick. The propeller spins
// with the throttle and blurs into a disc; nav lights burn at the wingtips.
// Everything casts a shadow, so the plane sits in the world, not on it.

import * as THREE from 'three';

const PAINT = new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 0.5, metalness: 0.12 });
const TEAL = new THREE.MeshStandardMaterial({ color: 0x0e7f86, roughness: 0.45, metalness: 0.15 });
const ORANGE = new THREE.MeshStandardMaterial({ color: 0xe8722a, roughness: 0.55, metalness: 0.1 });
const DARK = new THREE.MeshStandardMaterial({ color: 0x2b3136, roughness: 0.8 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x14262f, roughness: 0.12, metalness: 0.55, transparent: true, opacity: 0.82 });

function box(w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

export function buildPostrunner() {
  const group = new THREE.Group();
  // Parts are built around the waterline; the airframe wrapper lifts the
  // group's origin to flight-model height (floats 1.55 m below it).
  const airframe = new THREE.Group();
  airframe.position.y = -1.55;
  group.add(airframe);
  const moving = {};

  // Fuselage: a tapered tube, a rounded nose, a tail cone, a teal band.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.98, 6.2, 18), PAINT);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 2.3, 0.4);
  airframe.add(fuselage);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.98, 18, 14), PAINT);
  nose.scale.set(1, 1, 1.25);
  nose.position.set(0, 2.3, -2.7);
  airframe.add(nose);
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.55, 18), TEAL);
  cowl.rotation.x = Math.PI / 2;
  cowl.position.set(0, 2.3, -2.55);
  airframe.add(cowl);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.8, 0.55, 18), ORANGE);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 2.3, 1.15);
  airframe.add(band);
  const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.55, 2.3, 12), PAINT);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 2.48, 4.4);
  airframe.add(tailCone);

  // Canopy and the pilot under it.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.98, 20, 14), GLASS);
  canopy.scale.set(0.84, 0.62, 1.6);
  canopy.position.set(0, 3.02, -0.55);
  airframe.add(canopy);
  const pilotHead = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.7 }));
  pilotHead.position.set(0, 2.98, -0.35);
  airframe.add(pilotHead);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), PAINT);
  helmet.position.copy(pilotHead.position);
  helmet.position.y += 0.03;
  airframe.add(helmet);

  // Wing: two panels with a touch of dihedral, orange tips, moving ailerons.
  const wingL = box(5.6, 0.16, 1.65, PAINT, -2.85, 3.62, -0.35);
  wingL.rotation.z = 0.055;
  const wingR = box(5.6, 0.16, 1.65, PAINT, 2.85, 3.62, -0.35);
  wingR.rotation.z = -0.055;
  const wingC = box(1.9, 0.2, 1.65, TEAL, 0, 3.58, -0.35);
  const tipL = box(0.5, 0.18, 1.65, ORANGE, -5.62, 3.78, -0.35);
  const tipR = box(0.5, 0.18, 1.65, ORANGE, 5.62, 3.78, -0.35);
  airframe.add(wingL, wingR, wingC, tipL, tipR);
  moving.aileronL = hinge(box(1.9, 0.07, 0.55, TEAL, 0, 0, 0.3), -4.55, 3.66, 0.5);
  moving.aileronR = hinge(box(1.9, 0.07, 0.55, TEAL, 0, 0, 0.3), 4.55, 3.66, 0.5);
  airframe.add(moving.aileronL, moving.aileronR);

  // Tail feathers, with a working elevator and rudder.
  const hStab = box(3.6, 0.12, 1.0, PAINT, 0, 2.78, 5.15);
  const vStab = box(0.14, 1.85, 1.15, PAINT, 0, 3.6, 5.2);
  const vTip = box(0.16, 0.5, 1.15, ORANGE, 0, 4.5, 5.2);
  airframe.add(hStab, vStab, vTip);
  moving.elevator = hinge(box(3.3, 0.08, 0.55, TEAL, 0, 0, 0.28), 0, 2.78, 5.62);
  moving.rudder = hinge(box(0.08, 1.6, 0.6, TEAL, 0, 0, 0.3), 0, 3.55, 5.72);
  moving.rudder.rotation.order = 'YXZ';
  airframe.add(moving.elevator, moving.rudder);

  // Floats and their struts: she is a seaplane, the sea is a runway too.
  const floatGeo = new THREE.CapsuleGeometry(0.52, 4.4, 4, 10);
  for (const side of [-1, 1]) {
    const float = new THREE.Mesh(floatGeo, TEAL);
    float.rotation.x = Math.PI / 2;
    float.position.set(side * 1.5, 0.55, -0.1);
    airframe.add(float);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), ORANGE);
    tip.position.set(side * 1.5, 0.62, -2.6);
    airframe.add(tip);
    for (const zz of [-1.35, 1.15]) {
      const strut = box(0.13, 1.7, 0.13, DARK, side * 1.28, 1.3, zz);
      strut.rotation.z = side * 0.22;
      airframe.add(strut);
    }
  }

  // Propeller: spinner, two blades, and a blur disc that fades in with rpm.
  const prop = new THREE.Group();
  prop.position.set(0, 2.3, -3.95);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.85, 12), ORANGE);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.3;
  prop.add(spinner);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.4 });
  const blade1 = box(0.15, 2.55, 0.045, bladeMat, 0, 0, 0);
  const blade2 = box(2.55, 0.15, 0.045, bladeMat, 0, 0, 0);
  prop.add(blade1, blade2);
  const blur = new THREE.Mesh(
    new THREE.CircleGeometry(1.34, 24),
    new THREE.MeshBasicMaterial({ color: 0xe8f0f2, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  blur.position.z = 0.06;
  prop.add(blur);
  airframe.add(prop);
  moving.prop = prop;
  moving.blur = blur;

  // Nav lights and a landing light in the nose.
  const lightGeo = new THREE.SphereGeometry(0.1, 8, 6);
  const navL = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  navL.position.set(-5.85, 3.8, -0.35);
  const navR = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0x2eff6a }));
  navR.position.set(5.85, 3.8, -0.35);
  const navTail = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  navTail.position.set(0, 3.1, 5.85);
  airframe.add(navL, navR, navTail);
  const landingLight = new THREE.SpotLight(0xfff3d0, 0, 300, 0.46, 0.55, 1.2);
  landingLight.position.set(0, 1.9, -3.4);
  const lightTarget = new THREE.Object3D();
  lightTarget.position.set(0, 0, -60);
  airframe.add(lightTarget);
  landingLight.target = lightTarget;
  airframe.add(landingLight);
  moving.landingLight = landingLight;

  group.traverse((obj) => {
    if (obj.isMesh && obj.material !== GLASS && obj !== blur) obj.castShadow = true;
  });

  let propAngle = 0;
  return {
    group,
    setPropVisible(v) {
      prop.visible = v;
    },
    update(dt, s) {
      propAngle += (1.2 + s.throttle * 58) * dt * (s.throttle > 0.01 || s.speed > 4 ? 1 : 0.25);
      prop.rotation.z = propAngle;
      blur.material.opacity = THREE.MathUtils.clamp((s.throttle - 0.3) * 0.5, 0, 0.32);
      blur.visible = s.throttle > 0.32;
      moving.aileronL.rotation.x = s.rollInput * 0.5;
      moving.aileronR.rotation.x = -s.rollInput * 0.5;
      moving.elevator.rotation.x = -s.pitchInput * 0.45;
      moving.rudder.rotation.y = s.rudderInput * 0.42;
      landingLight.intensity = s.landingLight ? 900 : 0;
    },
  };
}

function hinge(mesh, x, y, z) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  pivot.add(mesh);
  return pivot;
}
