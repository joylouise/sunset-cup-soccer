// Sunset Cup — input: keyboard and mouse, mapped into pitch coordinates.
// The canvas is drawn at a fixed 1280x720 and scaled by CSS, so pointer
// positions are converted through the canvas bounding box.

import { VIEW } from './config.js';

export function createInput(canvas) {
  const keys = new Set();
  const pointer = { x: VIEW.width / 2, y: VIEW.height / 2, down: false, clicked: false, inside: false };
  let anyKey = false;

  function toPitch(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * VIEW.width,
      y: ((e.clientY - r.top) / r.height) * VIEW.height,
    };
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    anyKey = true;
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    const p = toPitch(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = toPitch(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.clicked = true;
    anyKey = true;
  });
  window.addEventListener('pointerup', () => { pointer.down = false; });

  // Movement vector from WASD or the arrow keys, normalised.
  function moveVector() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('d') || keys.has('ArrowRight')) x += 1;
    if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('s') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }

  return {
    keys,
    pointer,
    anyKeyPressed() { return anyKey; },
    consumeAnyKey() { const v = anyKey; anyKey = false; return v; },
    moveVector,
    sprinting() { return keys.has('Shift'); },
    // Edge-triggered actions: true once per physical press.
    shootPressed() {
      if (keys.has(' ')) { keys.delete(' '); return true; }
      return false;
    },
    passPressed() {
      if (keys.has('x') || keys.has('k')) { keys.delete('x'); keys.delete('k'); return true; }
      return false;
    },
    clickShot() {
      if (pointer.clicked) { pointer.clicked = false; return { x: pointer.x, y: pointer.y }; }
      return null;
    },
    pressed(code) {
      if (keys.has(code)) { keys.delete(code); return true; }
      return false;
    },
  };
}
