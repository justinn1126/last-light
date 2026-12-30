// Traffic, pedestrians and wildlife that live around the player.
import * as THREE from 'three';
import { height, region, roadDistance } from './openworld.js';
import { person, animate } from './missions.js';
const V = THREE.Vector3;
export function carModel(color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paint = new THREE.MeshStandardMaterial({ color, metalness: .65, roughness: .3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x18242e, metalness: .9, roughness: .08 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: .8 });
  const add = (geo, m, x, y, z, p = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  add(new THREE.BoxGeometry(2, .55, 4.4), paint, 0, .75, 0); add(new THREE.BoxGeometry(1.75, .55, 2.1), glass, 0, 1.3, -.2); add(new THREE.BoxGeometry(1.8, .1, 1.6), paint, 0, 1.62, -.25);
  const lamp = new THREE.MeshStandardMaterial({ color: 0x555555, emissive: 0xfff0c8, emissiveIntensity: 0 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a10, emissiveIntensity: .5 });
  for (const s of [-.65, .65]) { add(new THREE.BoxGeometry(.4, .18, .05), lamp, s, .8, 2.22); add(new THREE.BoxGeometry(.4, .16, .05), tail, s, .8, -2.22); }
  const wheel = new THREE.CylinderGeometry(.42, .42, .32, 18); wheel.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const x of [-1, 1]) for (const z of [-1.45, 1.45]) { const pivot = new THREE.Group(); pivot.position.set(x, .42, z); g.add(pivot); add(wheel, dark, 0, 0, 0, pivot); wheels.push(pivot); }
  g.userData = { body, wheels, lamp, tail };
  return g;
}
export function createPopulation(root) {
  const rand = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
  const cars = Array.from({ length: 12 }, () => { const m = carModel(pick([0x8a1f1f, 0x1f4a8a, 0xd8d8d8, 0x202428, 0x2f6b45, 0xc08a1e])); root.add(m); return { m, v: 0, axis: 'z', dir: 1, lane: 0, at: 1e9 }; });
  const people = Array.from({ length: 22 }, () => { const m = person(pick([0x394b63, 0x6b3a3a, 0x3f5a3c, 0x55504a]), Math.random() < .4 ? pick([0x222222, 0x884422]) : null); root.add(m); return { m, dir: 0, phase: rand(0, 6), flee: 0, at: true }; });
  const deer = Array.from({ length: 8 }, () => {
    const g = new THREE.Group(), fur = new THREE.MeshStandardMaterial({ color: 0x8a6240, roughness: 1 });
    const add = (w, h, d, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), fur); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    add(.55, .6, 1.3, 0, 1.1, 0); add(.25, .7, .25, 0, 1.55, .65); add(.3, .3, .5, 0, 1.95, .85);
    const legs = [[-.2, .5], [.2, .5], [-.2, -.5], [.2, -.5]].map(([x, z]) => add(.12, .85, .12, x, .42, z));
    root.add(g); return { m: g, legs, dir: rand(0, 6), flee: 0, at: true };
  });
  // Put something on a street near the player, out of sight if possible.
  const onRoad = (p, min, max) => {
    for (let i = 0; i < 40; i++) {
      const a = rand(0, 6.3), r = rand(min, max), x = Math.round((p.x + Math.cos(a) * r) / 100) * 100, z = p.z + Math.sin(a) * r;
      if (z > 110 && Math.abs(x) < 990 && z < 1600 && roadDistance(x, z) < .1) return { x, z };
    }
  };
  // Signals alternate between the two road directions every 9 seconds.
  const green = (t, axis) => (Math.floor(t / 9) % 2 === 0) === (axis === 'z');
  return {
    cars, green,
    update(dt, t, player, { dark, wet, rain, driving, noise }) {
      for (const c of cars) {
        const p = c.m.position;
        if (Math.hypot(p.x - player.x, p.z - player.z) > 330 || c.at > 1e8) {
          const s = onRoad(player, 60, 280); if (!s) continue;
          c.axis = Math.random() < .5 ? 'x' : 'z'; c.dir = Math.random() < .5 ? 1 : -1; c.at = 0; c.v = 8;
          if (c.axis === 'z') p.set(s.x - c.dir * 2.5, 0, s.z); else { const z = Math.round((s.z - 100) / 100) * 100 + 100; if (roadDistance(s.x, z) > .1) continue; p.set(s.x, 0, z + c.dir * 2.5); }
        }
        const along = c.axis === 'z' ? p.z : p.x;
        let want = (wet > .4 ? 8 : 12);
        // Stop for red lights, then for anything ahead.
        const stopAt = c.dir > 0 ? Math.ceil((along + 9) / 100) * 100 : Math.floor((along - 9) / 100) * 100, gap = Math.abs(stopAt - along) - 9;
        if (!green(t, c.axis) && gap < 14 && roadDistance(p.x, p.z) < 6 && p.z < 560) want = Math.min(want, Math.max(0, gap - 1));
        const ahead = (q) => { const d = (c.axis === 'z' ? q.z - p.z : q.x - p.x) * c.dir, side = Math.abs(c.axis === 'z' ? q.x - p.x : q.z - p.z); if (d > 0 && d < 16 && side < 2.2) want = Math.min(want, Math.max(0, d - 7)); };
        cars.forEach(o => o !== c && ahead(o.m.position)); ahead(player);
        c.v += THREE.MathUtils.clamp(want - c.v, -14 * dt, 4 * dt);
        p[c.axis] += c.v * c.dir * dt; p.y = height(p.x, p.z);
        if (p.z < 100) c.at = 1e9;
        c.m.rotation.y = c.axis === 'z' ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        c.m.userData.lamp.emissiveIntensity = dark * 6;
        c.m.userData.wheels.forEach(w => w.children[0].rotation.x += c.v * dt / .42);
      }
      for (const n of people) {
        const p = n.m.position;
        if (n.at || Math.hypot(p.x - player.x, p.z - player.z) > 160) {
          const s = onRoad(player, 20, 130); if (!s) continue;
          p.set(s.x + pick([-7, 7]), 0, s.z); n.dir = pick([0, Math.PI]); n.at = false;
        }
        const close = Math.hypot(p.x - player.x, p.z - player.z);
        if ((driving && close < 12) || (noise && close < 60)) { n.flee = 4; n.dir = Math.atan2(p.x - player.x, p.z - player.z); }
        n.flee -= dt;
        const speed = n.flee > 0 ? 4.5 : rain ? 2.6 : dark > .7 ? 1 : 1.4;
        p.x += Math.sin(n.dir) * speed * dt; p.z += Math.cos(n.dir) * speed * dt; p.y = height(p.x, p.z);
        if (roadDistance(p.x, p.z) > 12 && n.flee <= 0) n.dir += Math.PI;
        n.m.rotation.y = n.dir; n.phase += dt * speed * 3.5; animate(n.m, n.phase, Math.min(.9, speed * .3));
        n.m.visible = !(dark > .85 && n.phase % 3 < 1.2); // fewer people out late
      }
      for (const d of deer) {
        const p = d.m.position, close = Math.hypot(p.x - player.x, p.z - player.z);
        if (d.at || close > 220) {
          const x = player.x + rand(-160, 160), z = player.z + rand(-160, 160);
          d.m.visible = z > 1150 && z < 1850 && roadDistance(x, z) > 15; if (!d.m.visible) continue;
          p.set(x, height(x, z), z); d.at = false;
        }
        if (close < (driving ? 35 : 20) || (noise && close < 100)) { d.flee = 5; d.dir = Math.atan2(p.x - player.x, p.z - player.z); }
        d.flee -= dt;
        const speed = d.flee > 0 ? 9 : Math.sin(t * .3 + d.dir * 7) > .4 ? .8 : 0;
        p.x += Math.sin(d.dir) * speed * dt; p.z += Math.cos(d.dir) * speed * dt; p.y = height(p.x, p.z);
        d.m.rotation.y = d.dir; d.legs.forEach((l, i) => l.rotation.x = Math.sin(t * speed * 2 + (i % 3 ? 3 : 0)) * Math.min(.7, speed * .1));
      }
    }
  };
}
