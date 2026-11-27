// The Postrunner's flight model: a small arcade-physics core with real
// decisions in it. Throttle makes speed, speed makes lift, slow flight near
// the stall drops the nose, banked turns bleed height, flaps trade drag for
// a slower stall, fuel burns faster at full throttle, and the ground is
// judged on how you meet it — a gentle arrival on the strip or the water is
// a landing, anything harder costs hull.
//
// stepPlane() is pure state in, state out: the world is only ever asked
// through the surfaceAt(x, z) callback, which answers { height, kind } with
// kind 'runway', 'land' or 'water'.

export const SURFACE_RUNWAY = 'runway';
export const SURFACE_LAND = 'land';
export const SURFACE_WATER = 'water';

const GRAVITY = 9.81;
const MAX_THRUST_ACCEL = 16.5; // m/s^2 at full throttle, before drag
const DRAG_COEF = 0.0024; // level top speed = sqrt(16.5 / 0.0024) ≈ 83 m/s
const FLOAT_CLEARANCE = 1.55; // the floats ride this far below the origin

export function createPlane() {
  return {
    pos: { x: 520, y: 15.6, z: 150 },
    heading: 0, // facing north down the strip, 325 m of runway ahead
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    flaps: 0, // 0 up, 1 down
    fuel: 100,
    hull: 100,
    onGround: true,
    groundKind: SURFACE_RUNWAY,
    stalled: false,
    crashed: false,
    verticalSpeed: 0,
    flightTime: 0,
  };
}

export function stallSpeed(plane) {
  return plane.flaps > 0 ? 20.5 : 26.5;
}

export function rotateSpeed(plane) {
  return plane.flaps > 0 ? 23 : 29;
}

/** Place the plane back on the home strip, tank full, hull whole. */
export function resetPlane(plane) {
  const fresh = createPlane();
  for (const key of Object.keys(fresh)) plane[key] = fresh[key];
}

/**
 * Advance the plane one step. input: { pitch, roll, rudder, throttleDelta,
 * windX, windZ } with axes in -1..1. Returns an events object the caller
 * reacts to: { tookOff, landed, crashed, splashed } — landed carries the
 * surface kind, the sink rate and the speed at contact.
 */
export function stepPlane(plane, input, dt, surfaceAt) {
  const events = {};
  if (plane.crashed) return events;

  plane.throttle = clamp(plane.throttle + (input.throttleDelta ?? 0) * dt * 0.55, 0, 1);
  const stall = stallSpeed(plane);
  const authority = plane.onGround ? 1 : clamp(plane.speed / stall, 0.25, 1);

  // Attitude: pitch and bank answer the stick, banked flight turns the nose.
  const targetRoll = (input.roll ?? 0) * 1.02;
  plane.roll += clamp(targetRoll - plane.roll, -1.9 * dt * authority, 1.9 * dt * authority);
  if (!plane.onGround) {
    plane.pitch += (input.pitch ?? 0) * 0.85 * dt * authority;
    plane.pitch = clamp(plane.pitch, -0.62, 0.48);
    // The nose settles toward the horizon at rest and drops when stalled.
    plane.pitch += clamp(0 - plane.pitch, -0.12 * dt, 0.12 * dt) * (input.pitch ? 0 : 1);
    if (plane.stalled) plane.pitch = clamp(plane.pitch - 0.55 * dt, -0.62, 0.48);
    const turnRate = (GRAVITY * Math.tan(plane.roll)) / Math.max(plane.speed, 12);
    plane.heading += turnRate * dt + (input.rudder ?? 0) * 0.25 * dt * authority;
  } else {
    // Rolling on the surface: rudder and aileron steer, no pitch until rotate.
    plane.heading += (input.rudder ?? 0) * 0.5 * dt * clamp(plane.speed / 18, 0, 1);
    plane.heading += (input.roll ?? 0) * 0.35 * dt * clamp(plane.speed / 18, 0, 1);
    const canRotate = plane.speed > rotateSpeed(plane) && plane.groundKind !== SURFACE_WATER;
    const waterRotate = plane.speed > rotateSpeed(plane) + 6 && plane.groundKind === SURFACE_WATER;
    if ((canRotate || waterRotate) && (input.pitch ?? 0) > 0.25) {
      plane.pitch = clamp(plane.pitch + 0.5 * dt, 0, 0.3);
    } else if (plane.speed < rotateSpeed(plane)) {
      plane.pitch = clamp(plane.pitch - 1.2 * dt, 0, 0.3);
    }
  }

  // Speed: thrust against drag and the hill of gravity on the flight path.
  const drag = DRAG_COEF * plane.speed * plane.speed * (1 + plane.flaps * 0.9);
  const accel = plane.throttle * MAX_THRUST_ACCEL - drag - GRAVITY * Math.sin(plane.pitch) * (plane.onGround ? 0 : 1);
  plane.speed = Math.max(0, plane.speed + accel * dt);
  if (plane.onGround) {
    const friction = plane.groundKind === SURFACE_WATER ? 0.55 : 0.32;
    plane.speed = Math.max(0, plane.speed - friction * dt * (plane.throttle > 0.05 ? 0.25 : 1));
  }

  // Stall: below the speed the wing quits, and the sink builds until it bites.
  plane.stalled = !plane.onGround && plane.speed < stall;
  let sink = 0;
  if (plane.stalled) sink = (stall - plane.speed) * 0.42;

  // Move: along the nose in the air, along the heading on the surface.
  const cosPitch = Math.cos(plane.pitch);
  const vx = Math.sin(plane.heading) * cosPitch * plane.speed + (input.windX ?? 0);
  const vz = -Math.cos(plane.heading) * cosPitch * plane.speed + (input.windZ ?? 0);
  let vy = Math.sin(plane.pitch) * plane.speed * Math.cos(plane.roll * 0.7);
  if (plane.onGround) vy = 0;
  vy -= sink;
  const prevY = plane.pos.y;
  plane.pos.x += vx * dt;
  plane.pos.y += vy * dt;
  plane.pos.z += vz * dt;
  plane.verticalSpeed = dt > 0 ? (plane.pos.y - prevY) / dt : 0;
  if (!plane.onGround) plane.flightTime += dt;

  // Fuel: a working engine drinks; a parked one, refuelled by the ground crew.
  if (plane.onGround && plane.speed < 0.5 && plane.groundKind === SURFACE_RUNWAY) {
    plane.fuel = Math.min(100, plane.fuel + 16 * dt);
  } else if (plane.throttle > 0.02 || !plane.onGround) {
    plane.fuel = Math.max(0, plane.fuel - dt * (0.1 + plane.throttle * 0.3));
    if (plane.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.8);
  }

  // The ground, and how we meet it.
  const surface = surfaceAt(plane.pos.x, plane.pos.z);
  const groundY = surface.height + FLOAT_CLEARANCE;
  if (plane.pos.y <= groundY) {
    const impactSink = -plane.verticalSpeed;
    plane.pos.y = groundY;
    if (!plane.onGround) {
      const gentle = impactSink < 3.2 && plane.speed < (surface.kind === SURFACE_WATER ? 27 : 31) && plane.pitch > -0.06;
      const survivable = impactSink < 6.5 && plane.speed < 46;
      if (gentle) {
        plane.onGround = true;
        plane.groundKind = surface.kind;
        plane.pitch = Math.max(0, plane.pitch);
        events.landed = { kind: surface.kind, sink: impactSink, speed: plane.speed };
        if (surface.kind === SURFACE_WATER) events.splashed = true;
      } else if (survivable && surface.kind !== SURFACE_LAND) {
        plane.hull -= 18 + impactSink * 4;
        plane.onGround = true;
        plane.groundKind = surface.kind;
        plane.speed *= 0.55;
        events.landed = { kind: surface.kind, sink: impactSink, speed: plane.speed, hard: true };
        if (plane.hull <= 0) {
          plane.crashed = true;
          events.crashed = { kind: surface.kind };
        }
      } else {
        plane.hull -= 34 + impactSink * 6 + plane.speed * 0.4;
        plane.crashed = true;
        plane.onGround = true;
        plane.groundKind = surface.kind;
        plane.speed = 0;
        events.crashed = { kind: surface.kind };
      }
    }
  } else if (plane.onGround) {
    // Rolled off a rise or pitched up past rotate speed: we are flying.
    plane.onGround = false;
    events.tookOff = true;
  }
  if (plane.onGround && plane.pitch > 0.12 && plane.speed > rotateSpeed(plane)) {
    plane.onGround = false;
    events.tookOff = true;
  }

  return events;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}
