// Keyboard, mouse, Xbox controller and touch, merged into one state.
import { S } from './settings.js';
export const input = { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, held: {}, hit: {}, touch: 'ontouchstart' in window, capture: null, usingPad: false };
const keys = {}, stick = { x: 0, y: 0 }, touchHeld = {};
let padPrev = [], mouseScope = false, lookId = null, last = [0, 0];
const $ = id => document.getElementById(id);

export function initInput(canvas) {
  addEventListener('keydown', e => {
    if (input.capture?.type === 'key') { e.preventDefault(); input.capture.done(e.code === 'Escape' ? null : e.code); input.capture = null; return; }
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    keys[e.code] = true; input.usingPad = false;
    if (e.repeat) return;
    for (const [a, k] of Object.entries(S.keys)) if (k === e.code) input.hit[a] = true;
    const nav = { Escape: 'pause', KeyP: 'pause', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok' }[e.code];
    if (nav) input.hit[nav] = true;
  });
  addEventListener('keyup', e => keys[e.code] = false);
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement !== canvas) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} }
      else if (e.button === 0) input.hit.fire = true;
      if (e.button === 2) mouseScope = !mouseScope;
      if (e.button === 0) lookId = e.pointerId;
    } else lookId = e.pointerId;
    last = [e.clientX, e.clientY];
  });
  addEventListener('pointermove', e => {
    const locked = document.pointerLockElement === canvas;
    if (locked) { input.look.x += e.movementX; input.look.y += e.movementY; }
    else if (e.pointerId === lookId) { input.look.x += (e.clientX - last[0]) * 1.4; input.look.y += (e.clientY - last[1]) * 1.4; last = [e.clientX, e.clientY]; }
  });
  addEventListener('pointerup', e => { if (e.pointerId === lookId) lookId = null; });
  addEventListener('wheel', () => input.hit.zoom = true, { passive: true });

  const pad = $('pad'), knob = pad.firstElementChild;
  let padId = null;
  const setStick = e => {
    const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left - 55) / 45, y = (e.clientY - r.top - 55) / 45;
    const m = Math.max(1, Math.hypot(x, y)); stick.x = x / m; stick.y = y / m;
    knob.style.transform = `translate(${stick.x * 35}px,${stick.y * 35}px)`;
  };
  pad.addEventListener('pointerdown', e => { padId = e.pointerId; pad.setPointerCapture(padId); setStick(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === padId) setStick(e); });
  const release = () => { padId = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerup', release); pad.addEventListener('pointercancel', release);
  for (const b of document.querySelectorAll('[data-t]')) {
    const a = b.dataset.t;
    b.addEventListener('pointerdown', e => { e.preventDefault(); input.hit[a] = true; touchHeld[a] = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { touchHeld[a] = false; });
  }
}
export function poll(dt) {
  const k = a => !!keys[S.keys[a]];
  let x = (k('right') ? 1 : 0) - (k('left') ? 1 : 0) + stick.x, y = (k('back') ? 1 : 0) - (k('forward') ? 1 : 0) + stick.y;
  const held = { fire: k('fire') || !!touchHeld.fire, scope: !!touchHeld.scope, sprint: k('sprint') || Math.hypot(stick.x, stick.y) > .97, breath: k('breath') || !!touchHeld.breath };
  input.look.x += ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) * 500 * dt;
  input.look.y += ((keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0)) * 400 * dt;
  let p = null;
  try { p = [...navigator.getGamepads()].find(Boolean); } catch {}
  if (p) {
    const dz = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86;
    const down = p.buttons.map(b => b.pressed || b.value > .5);
    const edge = i => down[i] && !padPrev[i];
    if (down.some(Boolean)) input.usingPad = true;
    if (input.capture?.type === 'pad') {
      const i = down.findIndex((d, n) => d && !padPrev[n]);
      if (i >= 0) { input.capture.done(i === 9 ? null : i); input.capture = null; }
    } else {
      x += dz(p.axes[0]); y += dz(p.axes[1]);
      const rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
      input.look.x += rx * Math.abs(rx) * 900 * dt; input.look.y += ry * Math.abs(ry) * 700 * dt;
      for (const [a, i] of Object.entries(S.pad)) { if (edge(i)) input.hit[a] = true; if (down[i]) held[a] = true; }
      if (edge(9)) input.hit.pause = true;
      if (edge(12)) input.hit.up = true;
      if (edge(13)) input.hit.down = true;
      if (edge(0)) input.hit.ok = true;
      if (edge(1)) input.hit.backout = true;
    }
    padPrev = down;
  }
  const m = Math.max(1, Math.hypot(x, y));
  input.move.x = x / m; input.move.y = y / m; input.held = held;
  if (mouseScope) { input.hit.scope = true; mouseScope = false; }
}
export function clear() { input.hit = {}; input.look.x = input.look.y = 0; }
