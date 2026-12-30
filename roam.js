// Free roam: walking and driving, cameras, discoveries, activities, map, waypoints and saving.
import * as THREE from 'three';
import { S } from './settings.js';
import { input } from './input.js';
import { sfx, engine } from './audio.js';
import { createOpenWorld, height, region, roadDistance, LANDMARKS, BOUNDS } from './openworld.js';
import { createPopulation, carModel } from './population.js';
import { createAtmosphere, WEATHERS } from './atmosphere.js';
import { person, animate } from './missions.js';
import { colliders as quay, groundHeight } from './world.js';

const V = THREE.Vector3, $ = id => document.getElementById(id), SAVE = 'll-roam';
const RACE = [[0, 130], [0, 300], [200, 300], [200, 500], [0, 600], [-300, 600], [-300, 300], [0, 100]];

export function createRoam(scene, camera, world) {
  let land, pop, atmo, avatar, car, beacon, active = false, saveT = 0, race = null, message = '', msgT = 0, mapOpen = false, noise = false, third = true;
  const p = { pos: new V(), yaw: Math.PI, pitch: -.1, vy: 0, stride: 0, driving: false };
  const veh = { pos: new V(8, 0, 110), heading: 0, v: 0, slip: 0, steer: 0, lean: 0, dive: 0 };
  const save = { found: [], cache: [], best: 0, way: null };
  const say = (t, s = 5) => { message = t; msgT = s; };

  function setup() {
    if (land) return;
    land = createOpenWorld(scene); pop = createPopulation(land.root); atmo = createAtmosphere(scene);
    avatar = person(0x3b4a35, 0x222222); land.root.add(avatar);
    car = carModel(0xb8451f); land.root.add(car);
    const lights = new THREE.SpotLight(0xfff0cc, 0, 90, .55, .5, 1); lights.position.set(0, 1, 2); lights.target.position.set(0, 0, 20); car.add(lights, lights.target); car.userData.beam = lights;
    beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 60, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true, opacity: .25, side: THREE.DoubleSide, depthWrite: false })); land.root.add(beacon);
  }
  function write() {
    try { localStorage.setItem(SAVE, JSON.stringify({ ...save, pos: p.pos.toArray(), car: veh.pos.toArray(), heading: veh.heading, driving: p.driving, hour: atmo.s.hour, weather: atmo.s.weather })); } catch {}
  }
  function read() {
    let d = null; try { d = JSON.parse(localStorage.getItem(SAVE)); } catch {}
    p.pos.set(0, 0, 95);
    if (!d) return;
    Object.assign(save, { found: d.found || [], cache: d.cache || [], best: d.best || 0, way: d.way || null });
    p.pos.fromArray(d.pos); veh.pos.fromArray(d.car); veh.heading = d.heading; p.driving = d.driving; atmo.s.hour = d.hour; atmo.s.weather = d.weather;
  }
  const groundAt = (x, z) => z < 61 ? groundHeight(x, z) : height(x, z);
  function blocked(x, z, y, r) {
    if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < -1 || z > BOUNDS.z1) return true;
    if (z < 62) {
      if (Math.abs(x) > 63 && z < 58) return true;
      return groundHeight(x, z) - y > .45 || quay.some(b => b.z0 < 60 && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && y < b.top - .3);
    }
    // The warehouse row along the quay, with a gate at the centre.
    if (z < 74.5 && Math.abs(x) > 11.5 && Math.abs(x) < 69) return true;
    return land.hit(x, z, y, r);
  }
  function walk(dt) {
    const wind = atmo.s.wind, sprint = input.held.sprint;
    const speed = sprint ? 8 : 4.2, s = Math.sin(p.yaw), c = Math.cos(p.yaw), m = input.move;
    let vx = (m.x * c + m.y * s) * speed, vz = (-m.x * s + m.y * c) * speed;
    if (atmo.s.snow > .5) { vx *= .75; vz *= .75; }
    if (vx || vz) vx += wind * .03;
    const nx = p.pos.x + vx * dt, nz = p.pos.z + vz * dt;
    if (!blocked(nx, p.pos.z, p.pos.y, .35)) p.pos.x = nx;
    if (!blocked(p.pos.x, nz, p.pos.y, .35)) p.pos.z = nz;
    const floor = groundAt(p.pos.x, p.pos.z);
    if (p.pos.y > floor + .5) { p.vy -= 9.81 * dt; p.pos.y += p.vy * dt; } else { p.pos.y = floor; p.vy = 0; }
    const v = Math.hypot(vx, vz), before = Math.floor(p.stride); p.stride += v * dt * .6;
    if (before !== Math.floor(p.stride) && v > .5) sfx.step(atmo.s.snow > .4 ? 'snow' : roadDistance(p.pos.x, p.pos.z) < 5 ? (atmo.s.wet > .4 ? 'wet' : 'road') : 'grass');
    if (v > .3) avatar.rotation.y = Math.atan2(vx, vz);
    animate(avatar, p.stride * Math.PI * 2, v > .3 ? (sprint ? 1 : .55) : 0);
  }
  function drive(dt) {
    const gas = Math.max(input.held.fire ? 1 : 0, Math.max(0, -input.move.y)), brake = Math.max(input.held.scope ? 1 : 0, Math.max(0, input.move.y));
    const off = veh.pos.z > 62 && roadDistance(veh.pos.x, veh.pos.z) > 6;
    const grip = Math.max(.18, 1 - atmo.s.wet * .35 - atmo.s.snow * .55 - (off ? .2 : 0));
    const slope = (groundAt(veh.pos.x + Math.sin(veh.heading) * 2, veh.pos.z + Math.cos(veh.heading) * 2) - veh.pos.y) / 2;
    let a = gas * 11 * (off ? .6 : 1) * (.4 + grip * .6);
    if (brake) a -= veh.v > .5 ? 22 * grip * brake : 6 * brake;
    a -= veh.v * Math.abs(veh.v) * .006 + veh.v * (off ? .35 : .06) + slope * 9; // air drag, rolling resistance, gravity
    veh.v = THREE.MathUtils.clamp(veh.v + a * dt, -9, 52);
    if (!gas && !brake && Math.abs(veh.v) < .3) veh.v = 0;
    veh.steer += (-input.move.x - veh.steer) * Math.min(1, dt * 6);
    const turn = veh.steer * Math.min(1, Math.abs(veh.v) / 6) * (1.9 / (1 + Math.abs(veh.v) * .035)) * Math.sign(veh.v) * (.45 + grip * .55);
    veh.heading += turn * dt;
    veh.slip += (turn * veh.v * (1 - grip) * .5 - veh.slip * (1 + grip * 5)) * dt;
    const fx = Math.sin(veh.heading), fz = Math.cos(veh.heading);
    const nx = veh.pos.x + (fx * veh.v - fz * veh.slip) * dt, nz = veh.pos.z + (fz * veh.v + fx * veh.slip) * dt;
    const free = (x, z) => [-1.6, 1.6].every(o => !blocked(x + fx * o, z + fz * o, veh.pos.y, .9)) && !pop.cars.some(c => Math.hypot(c.m.position.x - x, c.m.position.z - z) < 2.6);
    if (free(nx, nz)) veh.pos.set(nx, groundAt(nx, nz), nz);
    else { if (Math.abs(veh.v) > 5) sfx.crash(); veh.v *= -.25; veh.slip = 0; }
    veh.dive += (-a * .004 - veh.dive) * Math.min(1, dt * 7); veh.lean += (turn * veh.v * .006 - veh.lean) * Math.min(1, dt * 6);
    p.pos.copy(veh.pos);
    return off;
  }
  function interact() {
    if (p.driving) {
      if (Math.abs(veh.v) > 4) return say('Slow down before getting out.');
      p.driving = false; p.pos.set(veh.pos.x - Math.cos(veh.heading) * 2, veh.pos.y, veh.pos.z + Math.sin(veh.heading) * 2);
      if (blocked(p.pos.x, p.pos.z, p.pos.y, .35)) p.pos.copy(veh.pos);
    } else if (p.pos.distanceTo(veh.pos) < 4.5) p.driving = true;
    else if (Math.hypot(p.pos.x - 16, p.pos.z - 96) < 4 && !race) { race = { i: 0, t: 0 }; say('Harbor Loop: follow the beacons. Take your car.', 6); }
    else say('Nothing to use here.', 2);
  }
  function discoveries() {
    LANDMARKS.forEach((l, i) => {
      const d = Math.hypot(p.pos.x - l.x, p.pos.z - l.z);
      if (d < 20 && !save.found.includes(i)) { save.found.push(i); say(`DISCOVERED: ${l.name}. ${l.note}`, 8); write(); }
      if (d < 7 && !p.driving && Math.hypot(p.pos.x - l.x + 3, p.pos.z - l.z - 3) < 3 && !save.cache.includes(i)) { save.cache.push(i); say(`CACHE OPENED (${save.cache.length}/${LANDMARKS.length}): a page of Theo's sketchbook.`, 6); write(); }
    });
  }
  // --- World map ---
  const map = $('map'), ctx = map.getContext('2d');
  const toMap = (x, z) => [(x - BOUNDS.x0) / 2000 * map.width, map.height - z / 2060 * map.height];
  function drawMap() {
    map.width = map.height = Math.round(Math.min(innerWidth, innerHeight) * .92);
    const n = 50, s = map.width / n;
    const tint = { Harbor: '#4d5560', 'Port Ashby': '#666872', Ironworks: '#6b5a48', 'Low Fields': '#77713d', Northside: '#4e6a3a', 'Hollow Pines': '#2c4428', 'Greyback Mountains': '#7b7c78' };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { ctx.fillStyle = tint[region(BOUNDS.x0 + (i + .5) * 40, (n - j - .5) * 41.2)]; ctx.fillRect(i * s, j * s, s + 1, s + 1); }
    ctx.strokeStyle = '#ccc8'; ctx.lineWidth = 2;
    for (const x of [-600, -300, 0, 300, 600]) { ctx.beginPath(); ctx.moveTo(...toMap(x, 100)); ctx.lineTo(...toMap(x, 2000)); ctx.stroke(); }
    for (const z of [100, 300, 600, 900, 1200]) { ctx.beginPath(); ctx.moveTo(...toMap(-1000, z)); ctx.lineTo(...toMap(1000, z)); ctx.stroke(); }
    ctx.font = '600 11px system-ui'; ctx.textAlign = 'center';
    LANDMARKS.forEach((l, i) => { const [x, y] = toMap(l.x, l.z), known = save.found.includes(i); ctx.fillStyle = known ? '#ffd27a' : '#fff6'; ctx.fillText(known ? l.name : '?', x, y - 7); ctx.fillRect(x - 3, y - 3, 6, 6); });
    const dot = (x, z, c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(...toMap(x, z), r, 0, 7); ctx.fill(); };
    dot(veh.pos.x, veh.pos.z, '#ff6a3d', 4); dot(p.pos.x, p.pos.z, '#8fd0ff', 6);
    if (save.way) dot(...save.way, '#fff', 5);
    ctx.fillStyle = '#fff'; ctx.fillText('Tap: set waypoint · tap a discovered place: fast travel · M / View: close', map.width / 2, map.height - 8);
  }
  map.addEventListener('pointerdown', e => {
    const r = map.getBoundingClientRect(), x = BOUNDS.x0 + (e.clientX - r.left) / r.width * 2000, z = (1 - (e.clientY - r.top) / r.height) * 2060;
    const i = LANDMARKS.findIndex((l, i) => save.found.includes(i) && Math.hypot(l.x - x, l.z - z) < 50);
    if (i >= 0) { const l = LANDMARKS[i]; p.driving = false; p.pos.set(l.x, height(l.x, l.z - 12), l.z - 12); veh.pos.set(l.x + 5, height(l.x + 5, l.z - 14), l.z - 14); veh.v = 0; land.stream(p.pos, 2, 30); say(`Travelled to ${l.name}.`); toggleMap(false); }
    else { save.way = [x, z]; drawMap(); write(); }
  });
  function toggleMap(open = !mapOpen) { mapOpen = open; map.hidden = !open; if (open) { document.exitPointerLock?.(); drawMap(); } }

  return {
    get active() { return active; }, get mapOpen() { return mapOpen; }, player: p, vehicle: veh, save, get atmo() { return atmo?.s; },
    enter() {
      setup(); active = true; land.root.visible = true; read();
      camera.far = 1800; camera.updateProjectionMatrix();
      land.stream(p.pos, 2, 30);
      say('Free roam. Your car is by the harbor gate. R / X: use · M / View: map · V / R3: camera.', 9);
    },
    exit() {
      if (!active) return;
      write(); active = false; toggleMap(false); race = null; land.root.visible = false; atmo.hide(); engine(0, false);
      camera.far = 2000; camera.updateProjectionMatrix(); world.follow(new V(0, 0, 0), false);
    },
    pauseSave() { if (active) { write(); engine(0, false); } },
    cycleWeather() { atmo.s.weather = WEATHERS[(WEATHERS.indexOf(atmo.s.weather) + 1) % WEATHERS.length]; atmo.s.timer = 300; return atmo.s.weather; },
    skipTime() { atmo.s.hour = (atmo.s.hour + 3) % 24; return atmo.s.hour; },
    update(dt, t) {
      const h = input.hit;
      if (h.map) toggleMap();
      if (mapOpen) { if (h.backout) toggleMap(false); return; }
      if (h.view || h.zoom) third = !third;
      if (h.use) interact();
      noise = false; if (h.fire && p.driving === false) noise = false;
      const sens = .0004 * S.sensitivity;
      p.yaw -= input.look.x * sens; p.pitch = THREE.MathUtils.clamp(p.pitch - input.look.y * sens * (S.invertY ? -1 : 1), -1, .9);
      let off = false;
      if (p.driving) off = drive(dt); else { walk(dt); veh.v = 0; }
      const a = atmo.s;
      land.stream(p.pos, S.quality === 'Low' ? 1 : 2, 1);
      pop.update(dt, t, p.pos, { dark: a.dark, wet: a.wet, rain: a.rain > .2, driving: p.driving && Math.abs(veh.v) > 3, noise: p.driving && input.held.breath });
      if (p.driving && h.breath) sfx.horn();
      car.position.copy(veh.pos); car.rotation.y = veh.heading;
      car.userData.body.rotation.set(veh.dive + (off ? Math.sin(t * 31) * veh.v * .0008 : 0), 0, veh.lean); car.userData.body.position.y = off ? Math.sin(t * 23) * Math.min(.05, Math.abs(veh.v) * .004) : 0;
      car.userData.wheels.forEach((w, i) => { w.rotation.y = i % 2 ? veh.steer * .5 : 0; w.children[0].rotation.x += veh.v * dt / .42; });
      car.userData.lamp.emissiveIntensity = a.dark * 6; car.userData.beam.intensity = a.dark * 60; car.userData.tail.emissiveIntensity = input.move.y > .2 || input.held.scope ? 4 : .5;
      engine(Math.abs(veh.v), p.driving);
      avatar.position.copy(p.pos); avatar.visible = !p.driving && third;
      // Camera
      const eye = p.driving ? 1.55 : 1.65;
      if (p.driving) { let d = veh.heading + Math.PI - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(input.look.x) < 1 && Math.abs(veh.v) > 2) p.yaw += d * Math.min(1, dt * 2.5); }
      camera.rotation.set(p.pitch, p.yaw, 0);
      const back = new V(0, 0, 1).applyEuler(camera.rotation);
      camera.position.set(p.pos.x, p.pos.y + eye, p.pos.z);
      if (third) {
        let dist = p.driving ? 8 + Math.abs(veh.v) * .05 : 4;
        while (dist > 1 && blocked(p.pos.x + back.x * dist, p.pos.z + back.z * dist, p.pos.y + eye, .2)) dist -= .5;
        camera.position.addScaledVector(back, dist); camera.position.y += p.driving ? 1.2 : .3;
        camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + .4);
      }
      const base = innerWidth < innerHeight ? 82 : 68, fov = base + (p.driving ? Math.min(12, Math.abs(veh.v) * .25) : 0);
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix();
      atmo.update(dt, t, camera.position, world);
      world.follow(p.pos, true);
      land.look(a.dark, a.wet, a.snow, t);
      if (a.thunder) { sfx.thunder(); a.thunder = false; }
      discoveries();
      // Optional challenge: a timed loop through the city.
      let goal = save.way;
      if (race) {
        race.t += dt; goal = RACE[race.i];
        if (Math.hypot(p.pos.x - goal[0], p.pos.z - goal[1]) < 9) { sfx.hit(); if (++race.i === RACE.length) { const s = Math.round(race.t); if (!save.best || s < save.best) save.best = s; say(`Harbor Loop finished in ${s} s. Best: ${save.best} s.`, 7); race = null; write(); } }
        if (race) goal = RACE[race.i];
      } else if (Math.hypot(p.pos.x - 16, p.pos.z - 96) < 4) say('Harbor Loop time trial: press R / X to start.', .5);
      beacon.visible = true; const at = goal || [16, 96]; beacon.position.set(at[0], groundAt(...at) + 30, at[1]);
      beacon.scale.setScalar(goal ? 1 : .4);
      if (!goal) beacon.position.y = groundAt(...at) + 12;
      if ((saveT += dt) > 10) { saveT = 0; write(); }
      // HUD
      const hh = Math.floor(a.hour), mm = String(Math.floor((a.hour % 1) * 60)).padStart(2, '0');
      $('stats').textContent = `${String(hh).padStart(2, '0')}:${mm}  ${a.weather.toUpperCase()}\n${region(p.pos.x, p.pos.z)}\n${p.driving ? Math.round(Math.abs(veh.v) * 3.6) + ' km/h' : 'ON FOOT'}\nFOUND ${save.found.length}/${LANDMARKS.length}  CACHES ${save.cache.length}/${LANDMARKS.length}`;
      $('objective').textContent = race ? `Harbor Loop ${race.i}/${RACE.length} · ${race.t.toFixed(1)} s` : goal ? `Waypoint ${Math.round(Math.hypot(p.pos.x - goal[0], p.pos.z - goal[1]))} m` : 'Explore. Open the map to choose a destination.';
      const deg = ((-p.yaw * 180 / Math.PI) % 360 + 360) % 360;
      $('compass').textContent = `${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8]} ${Math.round(deg)}°`;
      if (msgT > 0) { msgT -= dt; $('subs').textContent = msgT > 0 ? message : ''; }
    }
  };
}
