// Characters, chapter targets, scripted behaviour and win/lose rules.
import * as THREE from 'three';
import { material } from './textures.js';
import { sfx } from './audio.js';
import { ACT2, createAct2 } from './act2.js';
const V = THREE.Vector3, DECK = 2, Z = -100;

export function person(coat, cap) {
  const g = new THREE.Group();
  const m = c => new THREE.MeshStandardMaterial({ color: c, roughness: .8 });
  const skin = m(0xb98466), cloth = m(coat), dark = m(0x1c2028);
  const add = (geo, mat, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const cap3 = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  add(cap3(.24, .45), cloth, 0, 1.18, 0);
  add(new THREE.SphereGeometry(.15, 16, 12), skin, 0, 1.69, 0);
  if (cap !== null) add(new THREE.CylinderGeometry(.165, .17, .11, 14), new THREE.MeshStandardMaterial({ color: cap, emissive: cap, emissiveIntensity: .25 }), 0, 1.82, 0);
  const limb = (x, y, r, len, mat) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); add(cap3(r, len), mat, 0, -len / 2 - r / 2, 0, p); if (mat === dark) add(new THREE.BoxGeometry(.17, .1, .3), dark, 0, -len - r - .03, .07, p); else add(new THREE.SphereGeometry(.075, 10, 8), skin, 0, -len - r - .06, 0, p); return p; };
  add(new THREE.CylinderGeometry(.06, .07, .1, 8), skin, 0, 1.55, 0);
  add(new THREE.BoxGeometry(.05, .05, .06), skin, 0, 1.68, .15);
  add(new THREE.BoxGeometry(.6, .16, .3), cloth, 0, 1.42, 0);
  add(new THREE.BoxGeometry(.46, .08, .34), dark, 0, .88, 0);
  g.userData.limbs = [limb(-.13, .85, .1, .62, dark), limb(.13, .85, .1, .62, dark), limb(-.33, 1.45, .075, .5, cloth), limb(.33, 1.45, .075, .5, cloth)];
  return g;
}
export function animate(p, t, amount) {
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
    done: 'The crate seals the pier. Theo leaps for the boat.' },
  { name: 'Blackout', wind: -7, ammo: 6, par: 3,
    brief: 'The crew is sweeping the water with three searchlights. Shoot out all three. After the first one goes, you have 25 seconds before they find you.',
    start: ['THEO: Three lights. Start when you are sure.'],
    done: 'Darkness falls over the harbor. Theo slips the boat off its mooring.' },
  { name: 'Open Water', wind: 4, ammo: 4,
    brief: 'Theo is away, with a crew boat on his tail. Hit the red fuel drum on their stern before they reach him. Lead the target.',
    start: ['THEO: Now, Mara! Red drum, on the back!'],
    done: 'Their engine dies in a sheet of flame. Theo is free.' },
  ...ACT2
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
      if (!fall && near(keys.position, a, b) < .32) { fall = .01; end(true); return keys.position; }
      const g = guards.find(o => hitsPerson(o.m, a, b))?.m || (hitsPerson(theo, a, b) && theo);
      if (g) { g.rotation.x = -Math.PI / 2; end(false, g === theo ? 'You hit Theo.' : 'You hit a man. The whole pier erupts.'); return g.position; }
    };
  } else if (i === 2) {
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
  } else if (i === 3) {
    const lights = [[-24, 9], [4, 12.5], [28, 8]].map(([x, y], k) => {
      const post = add(new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, y - DECK, 8), steel)); post.position.set(x, (y + DECK) / 2, Z - 3);
      const lamp = add(new THREE.Mesh(new THREE.SphereGeometry(.5, 16, 12), glow(0xeaf4ff, 7))); lamp.position.set(x, y, Z - 2.6);
      const beam = add(new THREE.Group()); beam.position.copy(lamp.position);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(5, 34, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      cone.position.y = -17; const pivot = new THREE.Group(); pivot.add(cone); pivot.rotation.x = -1; beam.add(pivot);
      return { lamp, beam, k };
    });
    const guards = [place(person(0x2a2f38, 0xc0392b), -12), place(person(0x343028, null), 17)];
    M.objective = 'Shoot out all three searchlights'; M.focus.copy(lights[0].lamp.position);
    let left = 25, started = false;
    M.update = dt => {
      t += dt;
      for (const l of lights) l.beam.rotation.y = Math.sin(t * .4 + l.k * 2) * 1.1;
      guards.forEach((g, k) => { g.position.x = (k ? 17 : -12) + Math.sin(t * .4 + k) * 4; g.rotation.y = Math.cos(t * .4 + k) > 0 ? Math.PI / 2 : -Math.PI / 2; animate(g, t * 4, .4); });
      if (started && !result && (left -= dt) <= 0) end(false, 'The beams found your rooftop.');
      const next = lights.find(l => l.lamp.visible);
      if (next) { M.focus.copy(next.lamp.position); M.objective = `Searchlights left: ${lights.filter(l => l.lamp.visible).length}${started ? ` · ${Math.ceil(left)} s` : ''}`; }
    };
    M.shot = (a, b) => {
      const l = lights.find(o => o.lamp.visible && near(o.lamp.position, a, b) < .62);
      if (l) { l.lamp.visible = l.beam.visible = false; started = true; if (lights.every(o => !o.lamp.visible)) end(true); return l.lamp.position; }
      const g = guards.find(o => hitsPerson(o, a, b));
      if (g) { g.rotation.x = -Math.PI / 2; end(false, 'You shot a man. Every light swung to your rooftop.'); return g.position; }
    };
  } else if (i === 4) {
    const hull = material('planks', 0xcfc8b8, 4, 1), dark = material('corrugated', 0x2b3038, 2, 1);
    const boat = (x, paint) => {
      const g = add(new THREE.Group()); g.position.set(x, -1.1, -60);
      const box = (w, h, d, m, bx, by) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(bx, by, 0); o.castShadow = true; g.add(o); return o; };
      box(7, 1.1, 2.8, paint, 0, .2); const bow = box(2, 1.1, 2, paint, 3.5, .2); bow.rotation.y = Math.PI / 4; box(2, 1.1, 2, dark, .2, 1.3);
      return g;
    };
    const mine = boat(-35, hull), chase = boat(-55, dark);
    const theo = person(0x2d5f8b, null); theo.position.set(-2, .7, 0); theo.rotation.y = Math.PI / 2; mine.add(theo);
    const thug = person(0x2a2320, 0xc0392b); thug.position.set(1.8, .7, 0); thug.rotation.y = Math.PI / 2; chase.add(thug);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, 1.2, 18), glow(0xff2f1f, 1.2)); drum.position.set(-2.6, 1.4, 0); chase.add(drum);
    const fire = add(new THREE.PointLight(0xff7a22, 0, 40, 1.5));
    M.objective = 'Hit the red fuel drum on the chasing boat';
    const aim = () => M.focus.set(chase.position.x - 2.6, chase.position.y + 1.4, -60);
    let dead = false; aim();
    M.update = dt => {
      t += dt;
      mine.position.x += 3.4 * dt; mine.position.y = -1.1 + Math.sin(t * 2.2) * .1;
      if (!dead) { chase.position.x += 3.8 * dt; chase.position.y = -1.1 + Math.sin(t * 2.6 + 1) * .12; }
      else { fire.intensity = 200 + Math.random() * 150; chase.rotation.z = Math.max(-.35, chase.rotation.z - dt * .1); }
      aim();
      if (!dead && mine.position.x - chase.position.x < 8) end(false, 'They caught up with him.');
    };
    M.shot = (a, b) => {
      if (!dead && near(M.focus, a, b) < .65) { dead = true; drum.visible = false; fire.position.copy(M.focus); sfx.crash(); end(true); return M.focus.clone(); }
      for (const [p, bt] of [[thug, chase], [theo, mine]]) {
        const w = bt.localToWorld(p.position.clone());
        if (near(w.add(tmp.set(0, 1.2, 0)).clone(), a, b) < .35) { end(false, p === theo ? 'You hit Theo.' : 'Wrong target. Aim for the drum.'); return w; }
      }
    };
  }
  else createAct2(i - 5, { add, person, animate, near, hitsPerson, glow, end, M, finished: () => !!result });
  M.result = () => result;
  M.fail = text => end(false, text);
  M.dispose = () => { scene.remove(group); group.traverse(o => { o.geometry?.dispose(); }); };
  return M;
}
