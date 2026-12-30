// In-engine cutscenes and the bullet-cam replay, with letterbox bars, captions and voices.
import * as THREE from 'three';
import { speak, hush } from './audio.js';
const V = THREE.Vector3, el = id => document.getElementById(id);
let shot = null, queue = [], t = 0, done = null;

function next() {
  shot = queue.shift(); t = 0;
  if (!shot) return finish();
  const [who, text] = shot.line || [];
  el('caption').textContent = who ? `${who}: ${text}` : '';
  if (who) speak(who, text);
}
function finish() {
  const cb = done; done = null; shot = null; queue = [];
  el('cine').hidden = true; hush(); cb?.();
}
export const cinema = {
  get active() { return !!done; },
  play(shots, cb) { queue = [...shots]; done = cb; el('cine').hidden = false; next(); },
  skip() { if (done) finish(); },
  stop() { done = null; finish(); },
  update(dt, camera) {
    if (!shot) return;
    t += dt;
    const k = Math.min(1, t / shot.dur), e = k * k * (3 - 2 * k);
    if (shot.path) { // chase the bullet along its recorded flight
      const p = shot.path, f = Math.min(1, t / (shot.dur * .8)) * (p.length - 1), i = Math.floor(f);
      const at = p[i].clone().lerp(p[Math.min(i + 1, p.length - 1)], f - i);
      const dir = p[p.length - 1].clone().sub(p[0]).normalize();
      camera.position.copy(at).addScaledVector(dir, -2.4).add(new V(.7, .25, 0));
      camera.lookAt(at.clone().addScaledVector(dir, 6));
      shot.bullet.position.copy(at); shot.bullet.visible = f < p.length - 1;
      camera.fov = 45;
    } else {
      camera.position.fromArray(shot.from).lerp(new V().fromArray(shot.to), e);
      camera.lookAt(new V().fromArray(shot.look));
      camera.fov = shot.fov || 45;
    }
    camera.updateProjectionMatrix();
    if (t >= shot.dur) next();
  }
};
const s = (from, to, look, line, dur = 4.5, fov) => ({ from, to, look, line, dur, fov });
export const INTRO = [
  [s([60, 30, 20], [30, 14, -20], [0, 4, -100], ['MARA', 'This is where they are keeping my brother.'], 5),
   s([44, 18, -82], [42, 17, -90], [38, 16, -103], ['THEO', 'Their radio runs off that red beacon. Kill it.'])],
  [s([-24, 6, -82], [-18, 4, -88], [-14, 3, -100], ['THEO', 'They moved me to a cage. It is freezing out here.']),
   s([16, 5, -88], [12, 4, -91], [13, 3, -100], ['THEO', 'Yellow cap. Never stands still. He has the keys.'])],
  [s([-34, 4, -90], [-22, 4, -90], [-24, 3, -100], ['THEO', 'I am out! He saw me. I am running!'], 4),
   s([10, 8, -80], [4, 11, -86], [0, 10, -100], ['MARA', 'Get past the crane. I will close the door behind you.'])],
  [s([-30, 16, -60], [0, 18, -64], [4, 8, -101], ['CREW BOSS', 'Light up the water. Nobody leaves this harbor.'], 5),
   s([34, 9, -84], [28, 9, -88], [28, 8, -100], ['THEO', 'Take out all three lights. Fast, once you start.'])],
  [s([-30, 3, -46], [-22, 3, -48], [-35, 0, -60], ['THEO', 'Engine is running. They are right behind me!'], 4),
   s([-62, 4, -50], [-56, 3, -54], [-55, 0, -60], ['MARA', 'Red fuel drum, back of their boat. One clean shot.'])]
];
export const OUTRO = [
  [s([44, 17, -88], [50, 20, -80], [38, 14, -103], ['THEO', 'The radio is dead. Now come get me.'], 3.5)],
  [s([-12, 4, -92], [-17, 4, -90], [-14, 3, -100], ['THEO', 'Got the keys. Give me two minutes.'], 3.5)],
  [s([8, 6, -86], [20, 8, -80], [8, 3, -100], ['THEO', 'Took you long enough.'], 3.5)],
  [s([0, 20, -40], [0, 24, -30], [0, 6, -100], ['MARA', 'Lights out. Go, Theo. Go now.'], 4)],
  [s([-20, 4, -45], [-5, 5, -42], [-15, 0, -60], ['THEO', 'They are dead in the water. We made it, Mara.'], 4),
   s([0, 8, 30], [0, 34, 46], [0, 6, -100], ['MARA', 'Come home.'], 6)],
  [s([30, 20, -70], [20, 16, -76], [0, 10, -98], ['THEO', 'Act two. His drones are up.'], 3.5)],
  [s([-18, 5, -86], [8, 4, -88], [2, 3, -100], ['MARA', 'The ledger ends it. Blue cap, you said.'], 3.5)],
  [s([-32, 6, -82], [26, 6, -84], [0, 3, -101], ['THEO', 'They are locked in those containers.'], 3.5)],
  [s([-20, 6, -70], [-10, 14, -74], [4, 11, -100], ['CREW BOSS', 'You think this harbor is yours? Watch me leave.'], 5)],
  [s([10, 4, -86], [2, 3.5, -91], [0, 3, -100], ['CREW BOSS', 'Come any closer and it all burns.'], 5)],
  ...[['THEO', 'Three down.'], ['MARA', 'Got his ledger.'], ['THEO', 'They are all out. Every one.'], ['MARA', 'He is not going anywhere.']].map(l => [s([12, 9, -82], [-4, 8, -84], [0, 4, -100], l, 3.5)]),
  [s([-4, 5, -88], [-10, 9, -80], [0, 3, -100], ['THEO', 'It is over. Really over.'], 4), s([0, 8, 30], [0, 40, 55], [0, 6, -100], ['MARA', 'Look. First light.'], 7)]
];
