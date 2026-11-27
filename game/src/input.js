// Keyboard and mouse input. The stick is the arrow keys (arcade sense: up
// climbs), W/S work the throttle, A/D the rudder; holding the mouse and
// dragging steers by where the pointer sits. One-shot keys (flaps, drop,
// camera, pause, start) are consumed through wasPressed so a held key fires
// once.

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyC', 'KeyP', 'Enter',
]);

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let steering = false;
  let steerX = 0;
  let steerY = 0;

  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (e) => {
    steering = true;
    steerX = e.clientX;
    steerY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!steering) return;
    steerX = e.clientX;
    steerY = e.clientY;
  });
  canvas.addEventListener('pointerup', () => {
    steering = false;
  });

  return {
    read() {
      let pitch = 0;
      let roll = 0;
      let rudder = 0;
      let throttleDelta = 0;
      if (held.has('ArrowUp')) pitch += 1;
      if (held.has('ArrowDown')) pitch -= 1;
      if (held.has('ArrowRight')) roll += 1;
      if (held.has('ArrowLeft')) roll -= 1;
      if (held.has('KeyD')) rudder += 1;
      if (held.has('KeyA')) rudder -= 1;
      if (held.has('KeyW')) throttleDelta += 1;
      if (held.has('KeyS')) throttleDelta -= 1;
      if (steering) {
        const nx = (steerX / window.innerWidth) * 2 - 1;
        const ny = (steerY / window.innerHeight) * 2 - 1;
        roll = clamp(roll + nx * 1.3, -1, 1);
        pitch = clamp(pitch - ny * 1.1, -1, 1);
      }
      return { pitch, roll, rudder, throttleDelta };
    },
    wasPressed(code) {
      if (!pressed.has(code)) return false;
      pressed.delete(code);
      return true;
    },
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
