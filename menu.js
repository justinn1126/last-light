// Screens: main menu, chapters, settings, controls, briefing, pause and results.
import { S, save, progress, resetControls, stars } from './settings.js';
import { CHAPTERS } from './missions.js';
import { input } from './input.js';
import { volume, init as audioInit } from './audio.js';
const el = document.getElementById('menu');
let sel = 0, hooks, current = null;

function show(title, text, items, back) {
  current = { title, text, items, back };
  el.hidden = false; el.innerHTML = '';
  const add = (tag, t) => { const n = document.createElement(tag); n.textContent = t; el.append(n); return n; };
  add(title === 'LAST LIGHT' ? 'h1' : 'h2', title);
  if (text) add('p', text);
  items.forEach(([label, fn, off], i) => {
    const b = add('button', label); b.disabled = !!off;
    b.onclick = () => { audioInit(); sel = i; fn(); };
  });
  sel = Math.min(sel, items.length - 1); mark();
}
function mark() {
  const b = el.querySelectorAll('button');
  b.forEach((n, i) => n.classList.toggle('sel', i === sel));
  b[sel]?.scrollIntoView({ block: 'nearest' });
}
const go = fn => () => { sel = 0; fn(); };
const redraw = fn => () => { const s = sel; fn(); sel = s; mark(); };

export const menu = {
  init(h) { hooks = h; },
  get open() { return !el.hidden; },
  hide() { el.hidden = true; current = null; },
  navigate(hit) {
    if (!current) return;
    const b = [...el.querySelectorAll('button')], n = b.length;
    for (const d of ['up', 'down']) if (hit[d] && n) {
      do sel = (sel + (d === 'up' ? n - 1 : 1)) % n; while (b[sel].disabled);
      mark();
    }
    if (hit.ok && !hit.fire) b[sel]?.click();
    else if ((hit.backout || hit.pause) && current.back) go(current.back)();
  },
  main() {
    const p = progress.get();
    show('LAST LIGHT', 'A harbor. A storm coming in. Your brother is waiting.', [
      [p > 0 && p < CHAPTERS.length ? 'Continue' : 'New Game', go(() => hooks.brief(p < CHAPTERS.length ? p : 0))],
      ['Free Roam', go(() => hooks.roam())], ['Chapters', go(menu.chapters)], ['Settings', go(() => menu.settings(menu.main))], ['How to Play', go(() => menu.help(menu.main))]]);
  },
  chapters() {
    show('CHAPTERS', '', [...CHAPTERS.map((c, i) => [`${i + 1}. ${c.name} ${'★'.repeat(stars.get(i))}`, go(() => hooks.brief(i)), i > progress.get()]), ['Back', go(menu.main)]], menu.main);
  },
  brief(i) {
    show(`${i + 1} · ${CHAPTERS[i].name.toUpperCase()}`, CHAPTERS[i].brief, [['Begin', () => hooks.start(i)], ['Main Menu', go(menu.main)]], menu.main);
  },
  settings(back) {
    const again = redraw(() => menu.settings(back));
    const cycle = (key, list) => () => { S[key] = list[(list.indexOf(S[key]) + 1) % list.length]; save(); volume(); hooks.apply(); again(); };
    show('SETTINGS', 'Select an option to change it.', [
      [`Graphics: ${S.quality}`, cycle('quality', ['Low', 'Medium', 'High'])],
      [`Volume: ${S.volume}%`, cycle('volume', [0, 20, 40, 60, 80, 100])],
      [`Difficulty: ${S.difficulty}`, cycle('difficulty', ['Easy', 'Normal', 'Hard'])],
      [`Music: ${S.music}%`, cycle('music', [0, 20, 40, 60, 80, 100])],
      [`Voices: ${S.voice ? 'On' : 'Off'}`, cycle('voice', [false, true])],
      [`Look sensitivity: ${S.sensitivity}`, cycle('sensitivity', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])],
      [`Invert look Y: ${S.invertY ? 'On' : 'Off'}`, cycle('invertY', [false, true])],
      [`Ballistic marker: ${S.assist ? 'On' : 'Off'}`, cycle('assist', [false, true])],
      ['Customize Controls', go(() => menu.controls(() => menu.settings(back)))],
      ['Back', go(back)]], back);
  },
  controls(back) {
    const again = redraw(() => menu.controls(back));
    const items = [];
    for (const type of ['key', 'pad']) {
      const map = type === 'key' ? S.keys : S.pad;
      for (const a of Object.keys(map)) items.push([`${type === 'key' ? 'Key' : 'Pad'} · ${a}: ${type === 'key' ? map[a].replace('Key', '') : PAD[map[a]] ?? map[a]}`, () => {
        input.capture = { type, done: v => { if (v !== null) { for (const o in map) if (map[o] === v) map[o] = map[a]; map[a] = v; save(); } setTimeout(again, 150); } };
        el.querySelectorAll('button')[sel].textContent = type === 'key' ? 'Press a key (Esc cancels)' : 'Press a button (Menu cancels)';
      }]);
    }
    items.push(['Reset to defaults', () => { resetControls(); again(); }], ['Back', go(back)]);
    show('CONTROLS', 'Select an action, then press the new key or button.', items, back);
  },
  help(back) {
    show('HOW TO PLAY', 'Walk up the ramp to the rooftop. Scope in, hold your breath, and fire. Bullets drop with distance and drift with the wind; the red circle shows where they will land if the ballistic marker is on. ' +
      'XBOX: left stick move, right stick look, LT scope, RT fire, LB breath, RB zoom, L3 sprint, B crouch, Menu pause. ' +
      'KEYBOARD: WASD move, mouse or arrows look, F or right-click scope, Space or click fire, Q breath, E or wheel zoom, Shift sprint, C crouch, P pause. ' +
      'FREE ROAM: R or X button uses cars and activities, M or View opens the map, V or R3 changes camera; when driving RT or W accelerates, LT or S brakes, LB or Q honks. ' +
      'TOUCH: left stick move, drag the screen to look, buttons for everything else.', [['Back', go(back)]], back);
  },
  pause() {
    show('PAUSED', '', [['Resume', hooks.resume], ['Restart Chapter', hooks.restart], ['Settings', go(() => menu.settings(menu.pause))], ['How to Play', go(() => menu.help(menu.pause))], ['Main Menu', go(hooks.quit)]], hooks.resume);
  },
  roamPause() {
    show('PAUSED', 'Progress saves automatically.', [['Resume', hooks.resumeRoam],
      ['Change weather', redraw(() => hooks.weather())], ['Pass 3 hours', redraw(() => hooks.time())],
      ['Settings', go(() => menu.settings(menu.roamPause))], ['Main Menu', go(hooks.quit)]], hooks.resumeRoam);
  },
  result(win, text, i, stats) {
    const last = win && i === CHAPTERS.length - 1;
    show(last ? 'THE END' : win ? 'CHAPTER COMPLETE' : 'MISSION FAILED', `${text}  ${stats}${last ? '  The sun comes up on a quiet harbor.' : ''}`,
      [...(win && !last ? [['Next Chapter', go(() => hooks.brief(i + 1))]] : []), [win ? 'Replay' : 'Retry', go(() => hooks.start(i, true))], ['Main Menu', go(hooks.quit)]]);
  }
};
const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'];
