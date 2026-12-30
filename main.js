// Game loop: player movement, rifle and ballistics, camera, HUD and post-processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { S, progress } from './settings.js';
import { createWorld, groundHeight, colliders, solids, NEST } from './world.js';
import { createMission, CHAPTERS } from './missions.js';
import { input, initInput, poll, clear } from './input.js';
import { menu } from './menu.js';
import { sfx, ambience, music, speak } from './audio.js';
import { cinema, INTRO, OUTRO } from './cinematic.js';
import { stars } from './settings.js';
import { createIntel, NOTES } from './intel.js';
import { createRoam } from './roam.js';

const V = THREE.Vector3, $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, .1, 2000);
camera.rotation.order = 'YXZ'; scene.add(camera);
const world = createWorld(scene);
const intel = createIntel(scene);
const roam = createRoam(scene, camera, world);
const hard = () => ({ Easy: .5, Normal: 1, Hard: 1.6 })[S.difficulty];

// Rifle view model.
const rifle = new THREE.Group();
const gunM = new THREE.MeshStandardMaterial({ color: 0x23272b, metalness: .85, roughness: .38 });
const stockM = new THREE.MeshStandardMaterial({ color: 0x3b3a2c, roughness: .7 });
const part = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; rifle.add(o); };
const tube = (r, l) => new THREE.CylinderGeometry(r, r, l, 16);
part(tube(.016, .62), gunM, 0, .01, -.55, Math.PI / 2); part(tube(.026, .1), gunM, 0, .01, -.89, Math.PI / 2);
part(new THREE.BoxGeometry(.07, .08, .4), stockM, 0, -.03, -.1); part(new THREE.BoxGeometry(.06, .13, .3), stockM, 0, -.07, .2);
part(tube(.032, .26), gunM, 0, .09, -.14, Math.PI / 2); part(tube(.043, .07), gunM, 0, .09, -.29, Math.PI / 2);
part(new THREE.BoxGeometry(.03, .05, .04), gunM, 0, .045, -.1); part(new THREE.BoxGeometry(.04, .11, .07), gunM, 0, -.11, -.08, .2);
camera.add(rifle);
const flashLight = new THREE.PointLight(0xffc27a, 0, 14); flashLight.position.set(.2, -.1, -1.2); camera.add(flashLight);

// Tracer and impact sparks.
const tracer = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshStandardMaterial({ emissive: 0xffc878, emissiveIntensity: 8 }));
tracer.visible = false; scene.add(tracer);
const sparkPos = new Float32Array(120 * 3), sparkVel = Array.from({ length: 120 }, () => new V());
const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffd29a, size: .09, transparent: true }));
sparks.frustumCulled = false; sparks.visible = false; scene.add(sparks);
let sparkLife = 0;
function burst(p) {
  sparkVel.forEach((v, i) => { v.set(Math.random() - .5, Math.random() * .8, Math.random() - .3).multiplyScalar(7); sparkPos.set([p.x, p.y, p.z], i * 3); });
  sparkLife = .9; sparks.visible = true; sfx.hit();
}

// Post-processing: bloom, then a colour grade with vignette, grain and edge fringing.
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .5, .85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, blur: { value: 0 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time,blur; varying vec2 v;
    void main(){ vec2 d=v-.5; float r=dot(d,d); vec3 c=vec3(0.);
      for(int i=0;i<6;i++){ vec2 q=v-d*float(i)*(blur*r*.12);
        c+=vec3(texture2D(tDiffuse,q+d*r*.006).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q-d*r*.006).b); }
      c/=6.; float l=dot(c,vec3(.299,.587,.114));
      c=mix(vec3(l),c,1.08); c*=mix(vec3(.93,1.,1.08),vec3(1.07,1.,.92),smoothstep(.1,.8,l));
      c*=1.-r*.75; c+=(fract(sin(dot(v*(time+1.),vec2(12.9898,78.233)))*43758.5453)-.5)*.035;
      gl_FragColor=vec4(c,1.); }`
});
composer.addPass(grade);

function apply() {
  const ratio = { Low: .7, Medium: 1, High: Math.min(devicePixelRatio, 1.5) }[S.quality];
  renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  bloom.enabled = S.quality !== 'Low';
  world.setQuality(S.quality);
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
}
addEventListener('resize', apply);

const player = { pos: new V(), vel: new V(), vy: 0, yaw: 0, pitch: 0, crouch: false, eye: 1.65, stride: 0 };
const rifleState = { ammo: 0, cool: 0, recoil: 0, scoped: false, zoom: 0, breath: 1, heart: 0 };
const ZOOM = [9, 4.5];
let state = 'menu', chapter = 0, mission = null, bullet = null, time = 0, playTime = 0, shots = 0, endDelay = 0, subT = 0, ready = false;

const subtitle = (text, s = 5) => {
  $('subs').textContent = text; subT = s;
  const [who, ...rest] = text.split(': '); if (rest.length && who !== 'FILE FOUND') speak(who.split(' ')[0], rest.join(': '));
};
let path = [];
function ui(playing) {
  $('hud').hidden = !playing; $('touch').hidden = !(playing && input.touch);
  if (!playing) { $('scope').hidden = true; $('subs').textContent = ''; document.exitPointerLock?.(); }
}
function load(i) {
  chapter = i; mission?.dispose(); mission = createMission(scene, i); intel.place(i);
  renderer.toneMappingExposure = world.setMood(CHAPTERS[i].mood ?? i).expo;
}
const hooks = {
  apply,
  brief(i) { state = 'menu'; load(i); ui(false); menu.brief(i); },
  roam() {
    cinema.stop(); menu.hide(); mission.group.visible = false; roam.enter(); state = 'roam'; document.body.classList.add('roaming'); rifle.visible = false; ui(true);
  },
  resumeRoam() { menu.hide(); state = 'roam'; ui(true); },
  weather() { roam.cycleWeather(); },
  time() { roam.skipTime(); },
  start(i, skip) {
    leaveRoam(); cinema.stop(); load(i); menu.hide(); state = 'play'; ready = false;
    Object.assign(player, { yaw: -.9, pitch: 0, crouch: false, eye: 1.65, vy: 0 });
    player.pos.set(16, groundHeight(16, 16), 16); player.vel.set(0, 0, 0);
    player.yaw = .95;
    Object.assign(rifleState, { ammo: CHAPTERS[i].ammo, cool: 0, recoil: 0, scoped: false, zoom: 0, breath: 1 });
    bullet = null; tracer.visible = false; playTime = 0; shots = 0; endDelay = 0;
    const begin = () => { state = 'play'; ui(true); subtitle('Head up the ramp to the rooftop.', 6); };
    if (skip) begin();
    else { state = 'cine'; ui(false); rifle.visible = false; cinema.play(INTRO[i], begin); }
  },
  restart() { hooks.start(chapter, true); },
  resume() { menu.hide(); state = 'play'; ui(true); },
  quit() { leaveRoam(); cinema.stop(); state = 'menu'; load(0); ui(false); menu.main(); }
};
function leaveRoam() { roam.exit(); document.body.classList.remove('roaming'); $('subs').textContent = ''; }
function pause() { state = 'pause'; ui(false); menu.pause(); }
const pauseRoam = () => { state = 'pause'; roam.pauseSave(); ui(false); menu.roamPause(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); if (document.hidden && state === 'roam') pauseRoam(); });
addEventListener('pagehide', () => roam.pauseSave());

function move(dt) {
  const sprint = input.held.sprint && !rifleState.scoped && !player.crouch;
  const speed = rifleState.scoped ? 1.2 : player.crouch ? 2 : sprint ? 7.5 : 4.3;
  const s = Math.sin(player.yaw), c = Math.cos(player.yaw), m = input.move;
  const want = new V((m.x * c + m.y * s) * speed, 0, (-m.x * s + m.y * c) * speed);
  player.vel.lerp(want, 1 - Math.exp(-(want.lengthSq() ? 9 : 12) * dt)); // inertia and friction
  const free = (x, z) => {
    if (x < -63 || x > 63 || z < -1 || z > 61) return false;
    if (groundHeight(x, z) - player.pos.y > .45) return false;
    return !colliders.some(b => x > b.x0 - .35 && x < b.x1 + .35 && z > b.z0 - .35 && z < b.z1 + .35 && player.pos.y < b.top - .3);
  };
  const nx = player.pos.x + player.vel.x * dt, nz = player.pos.z + player.vel.z * dt;
  if (free(nx, player.pos.z)) player.pos.x = nx; else player.vel.x = 0;
  if (free(player.pos.x, nz)) player.pos.z = nz; else player.vel.z = 0;
  const floor = groundHeight(player.pos.x, player.pos.z);
  if (player.pos.y > floor + .01) { player.vy -= 9.81 * dt; player.pos.y = Math.max(floor, player.pos.y + player.vy * dt); }
  else { player.pos.y = floor; player.vy = 0; }
  player.eye += ((player.crouch ? 1.05 : 1.65) - player.eye) * Math.min(1, dt * 10);
  const v = Math.hypot(player.vel.x, player.vel.z);
  const before = Math.floor(player.stride);
  player.stride += v * dt * .6;
  if (Math.floor(player.stride) !== before && v > .5) sfx.step();
}
// Bullet flight: gravity plus a sideways push from the wind.
const windNow = () => CHAPTERS[chapter].wind * hard() * (1 + .12 * Math.sin(time * .5));
function integrate(b, dt) {
  b.vel.x += windNow() * .9 * dt; b.vel.y -= 9.81 * dt; b.pos.addScaledVector(b.vel, dt); b.age += dt;
}
const newBullet = () => {
  const dir = new V(0, 0, -1).applyQuaternion(camera.quaternion);
  return { pos: camera.position.clone(), vel: dir.multiplyScalar(320), age: 0 };
};
function fire() {
  if (rifleState.cool > 0 || bullet) return;
  if (!ready) { subtitle('Get up to the rooftop first.', 3); return; }
  if (rifleState.ammo <= 0) return;
  rifleState.ammo--; rifleState.cool = 1.3; rifleState.recoil = 1; shots++;
  bullet = newBullet(); path = [bullet.pos.clone()]; flashLight.intensity = 60; sfx.shot(); sfx.bolt();
}
const ray = new THREE.Raycaster();
function wall(a, b) {
  const d = b.clone().sub(a), len = d.length();
  ray.set(a, d.divideScalar(len)); ray.far = len;
  return ray.intersectObjects(solids, false)[0]?.point;
}
function flyBullet(dt) {
  if (!bullet) return;
  for (let t = 0; t < dt && bullet; t += 1 / 240) {
    const a = bullet.pos.clone();
    integrate(bullet, 1 / 240);
    const blocker = wall(a, bullet.pos);
    const hit = mission.shot(a, blocker || bullet.pos);
    path.push((hit || blocker || bullet.pos).clone());
    if (hit || blocker) { burst(hit || blocker); bullet = null; }
    else if (bullet.pos.y < -1.6 || bullet.age > 2) { if (bullet.pos.y < -1.6) burst(bullet.pos); bullet = null; }
  }
  tracer.visible = !!bullet; if (bullet) tracer.position.copy(bullet.pos);
}
// Where a shot fired now would land, at the range of the current target.
function predict() {
  const b = newBullet(), range = camera.position.distanceTo(mission.focus);
  while (b.pos.distanceTo(camera.position) < range && b.age < 1.5) integrate(b, 1 / 120);
  return b.pos.project(camera);
}
function hud() {
  const w = windNow(), range = Math.round(camera.position.distanceTo(mission.focus));
  $('objective').textContent = ready ? mission.objective : 'Reach the rooftop (follow the marker)';
  $('stats').textContent = `ROUNDS ${'▮'.repeat(rifleState.ammo)}${'▯'.repeat(CHAPTERS[chapter].ammo - rifleState.ammo)}\nWIND ${w > 0 ? '→' : '←'} ${Math.abs(w).toFixed(1)} m/s\nRANGE ${range} m\n${rifleState.scoped ? (70 / ZOOM[rifleState.zoom]).toFixed(0) + '× SCOPE' : player.crouch ? 'CROUCHED' : 'STANDING'}`;
  const deg = ((-player.yaw * 180 / Math.PI) % 360 + 360) % 360, names = 'N · E · S · W · ';
  const at = Math.round(deg / 45) % 8 * 2;
  $('compass').textContent = (names + names + names).substring(names.length + at - 8, names.length + at + 9) + `\n${String(Math.round(deg)).padStart(8, ' ')}°`;
  $('breath').firstElementChild.style.width = rifleState.breath * 100 + '%';
  $('dot').hidden = rifleState.scoped;
  const target = ready ? mission.focus : new V(NEST.x, NEST.y + 1.2, NEST.z);
  const p = target.clone().project(camera), behind = p.z > 1;
  const mk = $('marker'); mk.hidden = rifleState.scoped;
  mk.style.left = THREE.MathUtils.clamp(behind ? (p.x > 0 ? -1 : 1) : p.x, -.9, .9) * 50 + 50 + '%';
  mk.style.top = 50 - THREE.MathUtils.clamp(behind ? -.6 : p.y, -.7, .65) * 50 + '%';
  mk.lastElementChild.textContent = Math.round(camera.position.distanceTo(target)) + ' m';
  const pred = $('pred'); pred.hidden = !(S.assist && S.difficulty !== 'Hard' && rifleState.scoped && ready);
  if (!pred.hidden) { const q = predict(); pred.style.left = (q.x * .5 + .5) * innerWidth + 'px'; pred.style.top = (.5 - q.y * .5) * innerHeight + 'px'; }
}
function step(dt) {
  playTime += dt;
  const h = input.hit;
  if (h.scope) rifleState.scoped = !rifleState.scoped;
  if (h.crouch) player.crouch = !player.crouch;
  if (h.zoom) rifleState.zoom = 1 - rifleState.zoom;
  const sens = .0004 * S.sensitivity * (rifleState.scoped ? 1 / ZOOM[rifleState.zoom] * 1.3 : 1);
  player.yaw -= input.look.x * sens;
  player.pitch = THREE.MathUtils.clamp(player.pitch - input.look.y * sens * (S.invertY ? -1 : 1), -1.3, 1.3);
  move(dt);
  if (intel.update(time, player.pos)) { subtitle(`FILE FOUND: ${NOTES[chapter]}`, 7); }
  if (!ready && player.pos.y > 4.9 && player.pos.distanceTo(NEST) < 7) {
    ready = true; subtitle(CHAPTERS[chapter].start[0], 7);
    // Turn toward the target.
    const d = mission.focus.clone().sub(player.pos); player.yaw = Math.atan2(-d.x, -d.z); player.pitch = 0;
  }
  rifleState.cool -= dt; rifleState.recoil = Math.max(0, rifleState.recoil - dt * 3);
  const holding = input.held.breath && rifleState.scoped && rifleState.breath > 0;
  rifleState.breath = holding ? Math.max(0, rifleState.breath - dt / 4) : Math.min(1, rifleState.breath + dt / 5);
  if (holding && (rifleState.heart -= dt) <= 0) { sfx.heart(); rifleState.heart = 1; }
  if (h.fire) fire();
  // The chapter clock starts once you are in position.
  if (ready) { mission.update(dt); mission.tick?.(); } else mission.update(0);
  flyBullet(dt);
  if (ready && rifleState.ammo <= 0 && !bullet && rifleState.cool < 0 && !mission.pending?.()) mission.fail('Out of rounds. They know where you are.');
  const res = mission.result();
  if (res) {
    endDelay += dt;
    if (endDelay > (res.win ? .8 : 2)) finishChapter(res);
  }
}
function finishChapter(res) {
  ui(false);
  const i = chapter, info = CHAPTERS[i], used = shots, secs = Math.round(playTime);
  const show = () => {
    state = 'result'; ui(false); tracer.visible = false;
    let text = res.text || info.done, extra = `Shots: ${used}. Time: ${secs} s.`;
    if (res.win) {
      const n = Math.max(1, 3 - (used - (info.par || 1))); stars.set(i, n); progress.set(i + 1); extra += `  ${'★'.repeat(n)}${'☆'.repeat(3 - n)}`;
    }
    menu.result(res.win, text, i, extra);
  };
  if (!res.win) return show();
  state = 'cine'; rifle.visible = false;
  cinema.play([{ path: path.slice(), bullet: tracer, dur: 2.8 }, ...OUTRO[i]], show);
}
function look(dt) {
  if (state === 'menu' || !mission) { // slow cinematic camera behind the menus
    camera.position.set(Math.sin(time * .05) * 30, 11, 30);
    camera.lookAt(0, 4, -90); camera.fov = 55; rifle.visible = false; camera.updateProjectionMatrix(); return;
  }
  if (state === 'cine') { $('scope').hidden = true; rifle.visible = false; return; }
  const sc = rifleState.scoped && state === 'play';
  const amp = !sc ? 0 : (input.held.breath && rifleState.breath > 0 ? .00025 : player.crouch ? .0018 : .0036) * hard();
  const bob = sc ? 0 : Math.sin(player.stride * Math.PI * 2) * Math.min(1, player.vel.length() / 4) * .04;
  camera.position.set(player.pos.x, player.pos.y + player.eye + bob, player.pos.z);
  camera.rotation.set(player.pitch + Math.sin(time * 2.6) * amp * .7 + rifleState.recoil ** 3 * .02, player.yaw + Math.sin(time * 1.5) * amp, 0);
  const base = innerWidth < innerHeight ? 82 : 68;
  const fov = sc ? ZOOM[rifleState.zoom] * (innerWidth < innerHeight ? 1.6 : 1) : input.held.sprint && player.vel.length() > 5 ? base + 6 : base;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 14); camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  rifle.visible = !sc;
  const narrow = Math.min(1, camera.aspect);
  rifle.position.set(.24 * narrow + .03, -.24 + bob * .3, -.35 + rifleState.recoil * .12);
  rifle.rotation.set(rifleState.recoil * .12 - input.look.y * .0003, .04 - input.look.x * .0003, 0);
  $('scope').hidden = !sc;
}

menu.init(hooks);
$('skip').onclick = () => cinema.skip();
initInput($('view'));
apply();
hooks.quit();
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;
  poll(dt);
  if (state === 'cine') {
    const h = input.hit;
    if (h.ok || h.fire || h.pause || h.backout) cinema.skip();
    else { if (!mission.result()) mission.update(0); else mission.update(dt); cinema.update(dt, camera); }
  } else if (menu.open) menu.navigate(input.hit);
  else if (state === 'roam') {
    if (input.hit.pause) pauseRoam(); else roam.update(dt, time);
  } else if (state === 'play') {
    if (input.hit.pause) pause();
    else step(dt);
  }
  if (state === 'menu') mission.update(dt * (chapter === 2 ? 0 : 1));
  if (!roam.active && world.update(state === 'pause' ? 0 : dt, time, windNow())) sfx.thunder();
  if (!roam.active) look(dt); else renderer.toneMappingExposure = world.exposure;
  const tense = state === 'cine' ? .45 : state !== 'play' || !ready ? 0 : rifleState.scoped ? 1 : .5;
  music(tense);
  if (state === 'play') hud();
  if (sparkLife > 0) {
    sparkLife -= dt;
    sparkVel.forEach((v, i) => { v.y -= 9.81 * dt; sparkPos[i * 3] += v.x * dt; sparkPos[i * 3 + 1] += v.y * dt; sparkPos[i * 3 + 2] += v.z * dt; });
    sparkGeo.attributes.position.needsUpdate = true; sparks.material.opacity = sparkLife; sparks.visible = sparkLife > 0;
  }
  if (subT > 0 && (subT -= dt) <= 0) $('subs').textContent = '';
  flashLight.intensity *= Math.exp(-25 * dt);
  ambience(roam.active ? roam.atmo.wind : windNow(), roam.active ? roam.atmo.rain > .2 : world.raining, time);
  grade.uniforms.time.value = time % 10; grade.uniforms.blur.value = state === 'play' && player.vel.length() > 5 ? .5 : 0;
  composer.render();
  clear();
});
window.game = { roam, get path() { return path; }, player, rifleState, hooks, get mission() { return mission; }, get state() { return state; }, get ready() { return ready; }, camera, input };
