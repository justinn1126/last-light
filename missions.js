// Characters, chapter targets, scripted behaviour and win/lose rules.
import * as THREE from 'three';
import { material } from './textures.js';
import { sfx } from './audio.js';
const V = THREE.Vector3, DECK = 2, Z = -100;

function person(coat, cap) {
  const g = new THREE.Group();
  const m = c => new THREE.MeshStandardMaterial({ color: c, roughness: .8 });
  const skin = m(0xb98466), cloth = m(coat), dark = m(0x1c2028);
  const add = (geo, mat, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const cap3 = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  add(cap3(.24, .45), cloth, 0, 1.18, 0);
  add(new THREE.SphereGeometry(.15, 16, 12), skin, 0, 1.69, 0);
  if (cap !== null) add(new THREE.CylinderGeometry(.165, .17, .11, 14), new THREE.MeshStandardMaterial({ color: cap, emissive: cap, emissiveIntensity: .25 }), 0, 1.82, 0);
  const limb = (x, y, r, len, mat) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); add(cap3(r, len), mat, 0, -len / 2 - r / 2, 0, p); return p; };
  g.userData.limbs = [limb(-.13, .85, .1, .62, dark), limb(.13, .85, .1, .62, dark), limb(-.33, 1.45, .075, .5, cloth), limb(.33, 1.45, .075, .5, cloth)];
  return g;
}
function animate(p, t, amount) {
  const s = Math.sin(t) * amount;
  p.userData.limbs.forEach((l, i) => l.rotation.x = [s, -s, -s * .8, s * .8][i]);
}
// Distance from a point to the bullet's path segment a-b.
const line = new THREE.Line3(), tmp = new V();
const near = (p, a, b) => line.set(a, b).closestPointToPoint(p, true, tmp).distanceTo(p);
const hitsPerson = (o, a, b) => [1.69, 1.35, 1.0, .6, .25].some((y, i) => near(new V(o.position.x, o.position.y + y, o.position.z), a, b) < [.16, .27, .27, .2, .18][i]);

export const CHAPTERS = [
  { name: 'Silence', wind: 2, ammo: 4,
    brief: 'Mara, the Harbor Crew took your brother Theo. Before you get him out, silence their radio. Climb to the rooftop and shoot the red beacon on the mast.',
    start: ['THEO (whisper): Mara? They check in by radio every few minutes.'],
    done: 'The radio is dead. Nobody can call for backup.' },
  { name: 'The Right Man', wind: -5, ammo: 3,
    brief: 'Night. Rain. Theo is caged on the pier. The man with his keys wears a yellow cap and never stops pacing. Shoot the keys off his belt. Harm nobody.',
    start: ['THEO: Three of them. Yellow cap, never stands still. Keys on his hip.'],
    done: 'The keys skitter to the cage. Theo is already working the lock.' },
  { name: 'Last Light', wind: 6, ammo: 4,
    brief: 'Theo is running for the boat with a man behind him. Once Theo is past the crane, shoot the cable and drop the crate between them.',
    start: ['THEO: He is right behind me! Wait until I am past the crate!'],
    done: 'The crate seals the pier. Theo leaps for the boat. "Took you long enough."' }
];

export function createMission(scene, i) {
  const group = new THREE.Group(); scene.add(group);
  const add = o => (group.add(o), o);
  const glow = (c, k) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k });
  const steel = new THREE.MeshStandardMaterial({ color: 0x777f88, metalness: .8, roughness: .35 });
  const place = (p, x, z = Z) => { p.position.set(x, DECK, z); return add(p); };
  let t = 0, result = null, finish = 0;
  const end = (win, text) => { if (!result) result = { win, text }; };
  const M = { objective: '', focus: new V(), group };

  if (i === 0) {
    const beacon = add(new THREE.Mesh(new THREE.SphereGeometry(.32, 16, 12), glow(0xff2a1f, 6)));
    beacon.position.set(38, 16.4, -103); M.focus.copy(beacon.position);
    M.objective = 'Shoot the red beacon on the radio mast';
    const guards = [place(person(0x3a3f35, 0x222222), 34), place(person(0x45372f, null), 20)];
    M.update = dt => {
      t += dt; if (beacon.visible) beacon.material.emissiveIntensity = 3 + 4 * (Math.sin(t * 5) > 0);
      guards.forEach((g, k) => { g.position.x = (k ? 20 : 33) + Math.sin(t * .25 + k) * 4; g.rotation.y = Math.cos(t * .25 + k) > 0 ? Math.PI / 2 : -Math.PI / 2; animate(g, t * 4, .4); });
    };
    M.shot = (a, b) => {
      if (beacon.visible && near(beacon.position, a, b) < .45) { beacon.visible = false; end(true); return beacon.position; }
      const g = guards.find(o => hitsPerson(o, a, b));
      if (g) { g.rotation.x = -Math.PI / 2; end(false, 'You shot a guard before the radio was down. He got the alarm out.'); return g.position; }
    };
  } else if (i === 1) {
    const cage = add(new THREE.Group());
    for (let x = -1.2; x <= 1.2; x += .4) for (const z of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 2.2, 6), steel); b.position.set(x - 14, DECK + 1.1, Z + z); cage.add(b); }
    const theo = place(person(0x2d5f8b, null), -14);
    const guards = [
      { m: place(person(0x40352c, 0xc0392b), -6), x: -6, r: 1.5, s: .3 },
      { m: place(person(0x333a33, 0xe8b512), 3, -101.5), x: 3, r: .5, s: .15 },
      { m: place(person(0x3b3340, 0xe8b512), 13), x: 13, r: 4, s: .32 }];
    const keys = add(new THREE.Mesh(new THREE.TorusGeometry(.17, .05, 8, 20), glow(0xffe27a, 2.5)));
    M.objective = 'Shoot the keys off the pacing man in the yellow cap'; M.focus.set(3, DECK + 1, Z);
    let fall = 0;
    M.update = dt => {
      t += dt; animate(theo, t * 2, .05);
      for (const g of guards) {
        const x = g.x + Math.sin(t * g.s) * g.r, moving = g.r > 1;
        g.m.position.x = x; g.m.rotation.y = moving ? (Math.cos(t * g.s) > 0 ? .5 : -.5) : 0;
        animate(g.m, t * 4, moving ? .35 : .03);
      }
      if (!fall) keys.position.copy(guards[2].m.position).add(tmp.set(.43, .9, .15));
      else { fall += dt * 9; keys.position.y = Math.max(DECK + .05, keys.position.y - fall * dt); keys.position.x -= dt * 3; }
    };
    M.shot = (a, b) => {
      if (!fall && near(keys.position, a, b) < .24) { fall = .01; end(true); return keys.position; }
      const g = guards.find(o => hitsPerson(o.m, a, b))?.m || (hitsPerson(theo, a, b) && theo);
      if (g) { g.rotation.x = -Math.PI / 2; end(false, g === theo ? 'You hit Theo.' : 'You hit a man. The whole pier erupts.'); return g.position; }
    };
  } else {
    const theo = place(person(0x2d5f8b, null), -20), hunter = place(person(0x2a2320, 0xc0392b), -40);
    const crate = add(new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), material('crate', 0xb08a55)));
    crate.position.set(0, 9.5, Z); crate.castShadow = true;
    const cableM = glow(0xdde3ea, .5);
    const cable = add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1, 8), cableM)); cable.position.set(0, 13.8, Z); cable.scale.y = 5.6;
    const hook = add(new THREE.Mesh(new THREE.TorusGeometry(.3, .1, 8, 18), glow(0xff8a2a, 1.5))); hook.position.set(0, 11.3, Z);
    M.focus.copy(hook.position); M.objective = 'When Theo is past the crate, cut the cable or hook';
    let cut = false, v = 0, landed = false;
    M.update = dt => {
      t += dt;
      if (!(landed && finish)) { theo.position.x += 2.4 * dt; theo.rotation.y = Math.PI / 2; animate(theo, t * 9, .8); }
      if (!landed || !finish) { hunter.position.x += 2.2 * dt; hunter.rotation.y = Math.PI / 2; animate(hunter, t * 8.5, .8); }
      if (!cut) { crate.rotation.y = Math.sin(t) * .15; return; }
      if (!landed) {
        v += 9.81 * dt; crate.position.y -= v * dt;
        if (crate.position.y <= DECK + 1.5) {
          crate.position.y = DECK + 1.5; crate.rotation.y = 0; landed = true; sfx.crash();
          const tx = theo.position.x, hx = hunter.position.x;
          if (Math.abs(tx) < 1.8 || Math.abs(hx) < 1.8) end(false, 'The crate came down on someone.');
          else if (tx < 0) end(false, 'Too early. The crate cut Theo off.');
          else if (hx > 0) end(false, 'Too late. The man got past the crate.');
          else { finish = 1; end(true); }
        }
      }
    };
    M.shot = (a, b) => {
      const cableHit = [11.3, 11.8, 12.4, 13, 13.6, 14.2, 14.8].some(y => near(new V(0, y, Z), a, b) < .36);
      if (!cut && cableHit) { cut = true; cable.visible = false; return hook.position; }
      const p = [theo, hunter].find(o => hitsPerson(o, a, b));
      if (p) { p.rotation.x = -Math.PI / 2; end(false, p === theo ? 'You hit Theo.' : 'Gunfire brings the whole crew down on Theo.'); return p.position; }
    };
    M.tick = () => { if (!cut && theo.position.x > 24) end(false, 'They caught Theo at the boat.'); };
    M.pending = () => cut && !result;
  }
  M.result = () => result;
  M.fail = text => end(false, text);
  M.dispose = () => { scene.remove(group); group.traverse(o => { o.geometry?.dispose(); }); };
  return M;
}
