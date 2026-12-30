// Act II: chapters 6 to 10, after the escape, going after the crew's boss.
import * as THREE from 'three';
import { sfx } from './audio.js';
const V = THREE.Vector3, DECK = 2, Z = -100;

export const ACT2 = [
  { name: 'Eyes in the Sky', mood: 3, wind: 3, ammo: 6, par: 3,
    brief: 'One week later. Mara and Theo are back to finish it. The crew boss has drones searching the harbor. Shoot down all three.',
    start: ['THEO: Three drones. They hover before they turn. That is your moment.'], done: 'The sky is clear. The boss is blind.' },
  { name: 'Paper Trail', mood: 0, wind: -4, ammo: 3,
    brief: 'A courier is carrying the crew ledger. Three men walk the pier with cases. Theo says the courier wears a blue cap. Shoot the case out of his hand.',
    start: ['THEO: Blue cap. Only the blue cap.'], done: 'The case bursts open. Every name and every payment, scattered for the police to find.' },
  { name: 'Four Locks', mood: 1, wind: 5, ammo: 6, par: 4,
    brief: 'The boss is holding dock workers in the containers. Shoot all four padlocks. Never fire while the guard is close to the lock: he will hear it.',
    start: ['THEO: Wait until the guard walks away, then take the lock.'], done: 'Four doors swing open. The workers run for the boats.' },
  { name: 'Black Rotor', mood: 2, wind: -6, ammo: 8, par: 3,
    brief: 'The boss has called a helicopter. Ground it: hit the glowing tail gearbox three times before it leaves.',
    start: ['THEO: Tail gearbox, three hits. Lead it!'], done: 'The helicopter drops onto the pier. Nobody is flying anywhere tonight.' },
  { name: 'First Light', mood: 4, wind: 2, ammo: 3,
    brief: 'The boss is cornered beside the fuel tanks with a detonator. When he raises it, shoot it out of his hand. Do not hurt anyone.',
    start: ['CREW BOSS: One button and the whole harbor burns!', 'THEO: He only lifts it when he shouts. Wait for it.'], done: 'The detonator shatters. Sirens fill the harbor. It is over.' }
];

export function createAct2(k, kit) {
  const { add, person, animate, near, hitsPerson, glow, end, M, finished } = kit;
  const metal = new THREE.MeshStandardMaterial({ color: 0x333a44, metalness: .8, roughness: .4 });
  const mesh = (geo, mat, x, y, z, parent) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; (parent || add(new THREE.Group())).add(o); return o; };
  const box = (w, h, d, mat, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  const man = (x, coat, cap, z = Z) => { const p = add(person(coat, cap)); p.position.set(x, DECK, z); return p; };
  const fall = o => { o.rotation.x = -Math.PI / 2; return o.position; };
  let t = 0;

  if (k === 0) {
    const drones = [[-22, 9, 0], [2, 12, 2], [24, 8, 4]].map(([x, y, p]) => {
      const g = add(new THREE.Group());
      box(1.3, .35, .8, metal, 0, 0, 0, g); box(2.4, .08, .1, metal, 0, .1, 0, g);
      for (const s of [-1.2, 1.2]) box(.8, .03, .12, metal, s, .2, 0, g);
      mesh(new THREE.SphereGeometry(.22, 10, 8), glow(0xff3020, 5), 0, -.2, .35, g);
      return { g, x, y, p, v: 0 };
    });
    M.update = dt => {
      t += dt;
      for (const d of drones) {
        if (!d.g.visible) continue;
        const s = Math.sin(t * .5 + d.p); // eased so each drone pauses at both ends
        d.g.position.set(d.x + s * 6, d.y + Math.sin(t * 2 + d.p) * .25, Z + 2);
        d.g.children.slice(2, 4).forEach(r => r.rotation.y += dt * 40);
      }
      const next = drones.find(d => d.g.visible);
      if (next) { M.focus.copy(next.g.position); M.objective = `Drones left: ${drones.filter(d => d.g.visible).length}`; }
    };
    M.shot = (a, b) => {
      const d = drones.find(o => o.g.visible && near(o.g.position, a, b) < .8);
      if (d) { d.g.visible = false; sfx.crash(); if (drones.every(o => !o.g.visible)) end(true); return d.g.position.clone(); }
    };
  } else if (k === 1) {
    const men = [[-14, 0x1f8a3c, 3, .35], [2, 0x2458d6, 5, .28], [17, 0x222222, 4, .4]].map(([x, cap, r, s]) => {
      const m = man(x, 0x39332c, cap);
      const c = box(.5, .36, .14, glow(0x8a5a2a, .7), 0, 0, 0);
      return { m, c, x, r, s, cap };
    });
    const courier = men[1];
    M.objective = 'Shoot the case carried by the blue cap';
    M.update = dt => {
      t += dt;
      for (const o of men) {
        o.m.position.x = o.x + Math.sin(t * o.s) * o.r; o.m.rotation.y = Math.cos(t * o.s) > 0 ? .4 : -.4; animate(o.m, t * 4, .3);
        if (o.c.visible) o.c.position.set(o.m.position.x + .62, DECK + .7, Z + .1);
      }
      M.focus.copy(courier.c.position);
    };
    M.shot = (a, b) => {
      for (const o of men) if (near(o.c.position, a, b) < .32) {
        o.c.visible = false; end(o === courier, o === courier ? undefined : 'Wrong man. The real courier is gone.'); return o.c.position.clone();
      }
      const o = men.find(n => hitsPerson(n.m, a, b));
      if (o) { end(false, 'You hit a man.'); return fall(o.m); }
    };
  } else if (k === 2) {
    const paint = new THREE.MeshStandardMaterial({ color: 0x2f5d52, metalness: .4, roughness: .6 });
    const locks = [-24, -9, 8, 23].map(x => {
      box(5, 3, 2.4, paint, x, DECK + 1.5, Z - 3);
      return mesh(new THREE.TorusGeometry(.26, .09, 8, 18), glow(0xffd23c, 2.5), x, DECK + 1.4, Z - 1.7);
    });
    const guard = man(-30, 0x2c3228, 0xc0392b);
    M.update = dt => {
      t += dt; guard.position.x = Math.sin(t * .22) * 30; guard.rotation.y = Math.cos(t * .22) > 0 ? Math.PI / 2 : -Math.PI / 2; animate(guard, t * 6, .6);
      const open = locks.filter(l => l.visible);
      const next = open.sort((a, b) => Math.abs(b.position.x - guard.position.x) - Math.abs(a.position.x - guard.position.x))[0];
      if (next) { M.focus.copy(next.position); M.objective = `Padlocks left: ${open.length}. Fire only when the guard is far`; }
    };
    M.shot = (a, b) => {
      if (hitsPerson(guard, a, b)) { end(false, 'You hit the guard.'); return fall(guard); }
      const l = locks.find(o => o.visible && near(o.position, a, b) < .42);
      if (l) {
        l.visible = false;
        if (Math.abs(l.position.x - guard.position.x) < 8) end(false, 'The guard heard it and raised the alarm.');
        else if (locks.every(o => !o.visible)) end(true);
        return l.position.clone();
      }
    };
  } else if (k === 3) {
    const heli = add(new THREE.Group());
    mesh(new THREE.SphereGeometry(1.5, 20, 14), metal, 0, 0, 0, heli).scale.set(1.5, 1, 1);
    box(4.5, .45, .45, metal, -3.8, .2, 0, heli);
    const rotor = box(9, .08, .35, metal, 0, 1.8, 0, heli), tail = box(.12, 1.9, .1, metal, -6, .2, .35, heli);
    const gear = mesh(new THREE.SphereGeometry(.5, 14, 10), glow(0xff7a1f, 4), -6, .2, 0, heli);
    let hits = 0, down = false;
    const place = () => M.focus.set(heli.position.x - 6, heli.position.y + .2, Z);
    heli.position.set(6, 11, Z); place();
    M.objective = 'Hit the tail gearbox (0/3)';
    M.update = dt => {
      t += dt; rotor.rotation.y += dt * (down ? 3 : 22); tail.rotation.z += dt * 30;
      if (!down) { heli.position.set(6 + Math.sin(t * .32) * 15, 11 + Math.sin(t * .8) * 1.5, Z); if (!finished() && t > 75) end(false, 'The helicopter got away.'); }
      else { heli.position.y = Math.max(DECK + 1.5, heli.position.y - dt * 5); heli.rotation.y += heli.position.y > DECK + 1.6 ? dt * 4 : 0; }
      place();
    };
    M.shot = (a, b) => {
      if (!down && near(M.focus, a, b) < .75) {
        const p = M.focus.clone(); M.objective = `Hit the tail gearbox (${++hits}/3)`; sfx.crash();
        if (hits >= 3) { down = true; gear.visible = false; end(true); }
        return p;
      }
    };
  } else {
    const tank = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: .6, roughness: .45 });
    for (const x of [-7, 7]) mesh(new THREE.CylinderGeometry(2.2, 2.2, 5, 24), tank, x, DECK + 2.5, Z - 3);
    const boss = man(0, 0x5a1620, null), hostage = man(-2.6, 0x2d5f8b, null);
    const det = mesh(new THREE.BoxGeometry(.28, .46, .16), glow(0x39ff6a, 3), 0, 0, 0);
    let up = 0, shout = false;
    M.update = dt => {
      t += dt;
      up = t % 7 > 4.6 ? Math.min(1, up + dt * 4) : Math.max(0, up - dt * 4);
      if (up > 0 && !shout) sfx.heart(); shout = up > 0;
      boss.userData.limbs[3].rotation.z = up * 2.4; animate(hostage, t * 2, .04);
      if (det.visible) det.position.set(.55 + up * .35, DECK + .75 + up * 1.25, Z + .1);
      M.focus.copy(det.position);
      M.objective = up > .9 ? 'NOW. Shoot the detonator' : 'Wait for him to raise the detonator';
    };
    M.shot = (a, b) => {
      if (det.visible && near(det.position, a, b) < .3) { det.visible = false; end(true); return det.position.clone(); }
      const p = [boss, hostage].find(o => hitsPerson(o, a, b));
      if (p) { end(false, p === boss ? 'He fell on the button.' : 'You hit a hostage.'); return fall(p); }
    };
  }
}
