// The harbor: sky, water, weather, buildings, piers, crane and lighting.
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { material, normalMap, fbm, rnd } from './textures.js';

export const NEST = new THREE.Vector3(0, 5, 8);
export const colliders = [];   // walking: {x0,x1,z0,z1,top}
export const solids = [];      // meshes that stop bullets
export function groundHeight(x, z) {
  if (z >= 4 && z <= 12) {
    if (x >= -8 && x <= 8) return 5;
    if (x > 8 && x < 20) return 5 * (20 - x) / 12;
  }
  return 0;
}
const V = THREE.Vector3;

export function createWorld(scene) {
  const box = (w, h, d, mat, x, y, z, o = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = o.cast !== false; m.receiveShadow = true;
    (o.parent || scene).add(m);
    if (o.walk) colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top: y + h / 2 });
    if (o.solid !== false) solids.push(m);
    return m;
  };

  // Sky with sun, scattering gradient and moving clouds.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 }, top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sun: { value: new V(0, 1, 0) }, cover: { value: .5 } },
    vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float time,cover; uniform vec3 top,low,sunC,sun; varying vec3 p;
      float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      float fb(vec2 q){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(q);q*=2.03;a*=.5;}return s;}
      void main(){ vec3 d=normalize(p); float y=max(d.y,0.); float s=max(dot(d,sun),0.);
        vec3 c=mix(low,top,pow(y,.45)); c+=sunC*(pow(s,800.)*6.+pow(s,8.)*.35);
        vec2 q=d.xz/(y+.12)*1.6+vec2(time*.012,0.); float k=smoothstep(1.-cover,1.-cover+.4,fb(q+fb(q*.7)))*smoothstep(0.,.12,y);
        vec3 cc=mix(low*.55,low*1.15+sunC*.25,fb(q*2.3))+sunC*pow(s,4.)*.3;
        gl_FragColor=vec4(mix(c,cc,k*.9),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  scene.add(sky);

  const sunLight = new THREE.DirectionalLight(0xffffff, 3);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -90, right: 90, top: 70, bottom: -70, near: 1, far: 400 });
  sunLight.shadow.bias = -.0004; sunLight.shadow.normalBias = .04;
  sunLight.target.position.set(0, 0, -40); scene.add(sunLight, sunLight.target);
  const hemi = new THREE.HemisphereLight(0x8899cc, 0x332820, 1); scene.add(hemi);
  scene.fog = new THREE.FogExp2(0x886655, .003);

  // Water: true planar reflection on High, a plain PBR surface otherwise.
  const hs = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) hs[y * 256 + x] = fbm(x / 256, y / 256);
  const waves = normalMap(hs, 6);
  const water = new Water(new THREE.PlaneGeometry(1600, 1600), { textureWidth: 512, textureHeight: 512, waterNormals: waves, sunDirection: new V(0, 1, 0), sunColor: 0xffffff, waterColor: 0x08222c, distortionScale: 2.5, fog: true });
  const flatNormals = waves.clone(); flatNormals.repeat.set(160, 160);
  const flat = new THREE.Mesh(water.geometry, new THREE.MeshStandardMaterial({ color: 0x0b2a35, roughness: .15, metalness: .6, normalMap: flatNormals }));
  for (const m of [water, flat]) { m.rotation.x = -Math.PI / 2; m.position.y = -1.6; scene.add(m); }

  // Quay (the explorable side), vantage platform and ramp.
  const concrete = material('concrete', 0x8b8d90, 24, 12, { roughness: .9 });
  box(130, 2, 62, concrete, 0, -1, 29, { cast: false });
  const brick = material('brick', 0x9a5844, 5, 2);
  box(16, 5, 8, brick, 0, 2.5, 8);
  const ramp = box(13, .3, 8, material('planks', 0x80664a, 3, 2), 14, 2.35, 8);
  ramp.rotation.z = -Math.atan(5 / 12);
  const rail = material('corrugated', 0x39424c, 2, 1, { metalness: .7, roughness: .45 });
  box(16, .12, .12, rail, 0, 6, 4.1, { solid: false });
  for (let x = -8; x <= 8; x += 4) box(.12, 1, .12, rail, x, 5.5, 4.1, { solid: false });
  box(1.2, .8, .7, material('crate', 0xa9824f), -3, 5.4, 5);
  for (let x = -62; x <= 62; x += 7) { // bollards
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.28, .36, .8, 12), rail); b.position.set(x, .4, -1); b.castShadow = true; scene.add(b);
    colliders.push({ x0: x - .35, x1: x + .35, z0: -1.35, z1: -.65, top: .8 });
  }
  // Shipping containers and crates scattered on the quay.
  const paints = [0x8e2f27, 0x1f5673, 0x39603d, 0xb5852b, 0x6a6e73].map(c => material('corrugated', c, 2, 1, { roughness: .6, metalness: .4 }));
  for (const [x, z, n] of [[-22, 14, 2], [-34, 30, 3], [-15, 36, 1], [26, 22, 2], [40, 40, 3], [18, 44, 1], [-48, 12, 1], [50, 12, 2], [-4, 26, 1]]) {
    for (let i = 0; i < n; i++) box(8, 2.8, 3, paints[Math.floor(rnd() * 5)], x + (i ? rnd() - .5 : 0), 1.4 + i * 2.8, z, { walk: i === 0 });
  }
  const crateM = material('crate', 0xb08a55);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * 110 - 55, z = 16 + rnd() * 40, s = .7 + rnd() * .8;
    if (Math.abs(x) > 6) box(s, s, s, crateM, x, s / 2, z, { walk: true }).rotation.y = 0;
  }
  // Warehouses with lit windows, behind the player and across the water, using LOD.
  const winGeo = new THREE.PlaneGeometry(1.1, 1.5);
  const winM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffc46b, emissiveIntensity: 2 });
  const walls = [material('brick', 0x7c4a3c, 6, 4), material('concrete', 0x6d7078, 4, 4), material('corrugated', 0x4c5864, 4, 2)];
  const building = (x, z, w, h, d, facing) => {
    const lod = new THREE.LOD(), near = new THREE.Group();
    box(w, h, d, walls[Math.floor(rnd() * 3)], 0, h / 2, 0, { parent: near, solid: false });
    box(w + .6, .5, d + .6, rail, 0, h + .25, 0, { parent: near, solid: false });
    const cells = [];
    for (let wx = -w / 2 + 2; wx <= w / 2 - 1.5; wx += 2.6) for (let wy = 2.5; wy < h - 1; wy += 3) if (rnd() < .45) cells.push([wx, wy]);
    const wins = new THREE.InstancedMesh(winGeo, winM, cells.length), o = new THREE.Object3D();
    cells.forEach(([wx, wy], i) => { o.position.set(wx, wy, facing * (d / 2 + .03)); o.rotation.y = facing < 0 ? Math.PI : 0; o.updateMatrix(); wins.setMatrixAt(i, o.matrix); });
    near.add(wins);
    const far = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), walls[1]); far.position.y = h / 2;
    lod.addLevel(near, 0); lod.addLevel(far, 260); lod.position.set(x, 0, z); scene.add(lod);
  };
  for (let x = -60; x <= 60; x += 20) if (x) building(x, 68, 17, 9 + rnd() * 9, 12, -1);
  for (const s of [-1, 1]) for (let z = 10; z < 55; z += 18) building(s * 74, z, 14, 8 + rnd() * 8, 15, 1);
  colliders.push({ x0: -70, x1: 70, z0: 61, z1: 80, top: 20 });
  box(260, 2, 70, concrete, 0, -1, -165, { cast: false, solid: false });
  for (let x = -120; x <= 120; x += 17) building(x, -150 - rnd() * 25, 13 + rnd() * 3, 10 + rnd() * 30, 14, 1);

  // Target pier.
  const wood = material('planks', 0x8a6a49, 20, 2);
  box(110, .6, 10, wood, 0, 1.7, -100, { cast: false });
  const pile = new THREE.CylinderGeometry(.35, .4, 4.4, 10), pileM = material('planks', 0x4a3726, 2, 2);
  for (let x = -52; x <= 52; x += 8) for (const z of [-96, -104]) { const p = new THREE.Mesh(pile, pileM); p.position.set(x, -.4, z); p.castShadow = true; scene.add(p); }
  // Lamp posts: a few real lights plus glowing bulbs.
  const bulb = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffd39a, emissiveIntensity: 6 });
  const lamps = [];
  for (const [x, z, y] of [[-30, -104, 2], [0, -104, 2], [30, -104, 2], [-28, 2, 0], [28, 2, 0]]) {
    box(.16, 5, .16, rail, x, y + 2.5, z, { solid: false });
    const b = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), bulb); b.position.set(x, y + 5.1, z); scene.add(b);
    const l = new THREE.PointLight(0xffb870, 0, 30, 1.6); l.position.set(x, y + 4.8, z + .6); scene.add(l); lamps.push(l);
  }
  // Floodlight that keeps people on the pier readable at night.
  const flood = [-8, 14].map(x => { const l = new THREE.PointLight(0xcfe0ff, 0, 40, 1.4); l.position.set(x, 8, -94); scene.add(l); return l; });
  // Radio mast.
  for (const dx of [-.8, .8]) box(.14, 14, .14, rail, 38 + dx, 9, -103, { solid: false });
  for (let y = 3; y < 16; y += 1.6) box(1.6, .08, .08, rail, 38, y, -103, { solid: false });
  // Crane.
  const yellow = material('corrugated', 0xc99a1e, 1, 4, { metalness: .5, roughness: .5 });
  box(.9, 15, .9, yellow, 9, 9.5, -104);
  box(12, .7, .7, yellow, 4, 16.8, -104, { solid: false });
  box(.5, .4, 4.4, yellow, 0, 16.8, -102, { solid: false });
  // Boats.
  const hull = material('planks', 0xd9d4c8, 6, 1, { roughness: .5 }), boats = [];
  for (const [x, z] of [[30, -92], [-44, -40], [52, -55]]) {
    const g = new THREE.Group(); g.position.set(x, -1.2, z); scene.add(g); boats.push(g);
    box(8, 1.4, 3, hull, 0, .3, 0, { parent: g, solid: false }); box(3, 1.3, 2.2, rail, -1, 1.6, 0, { parent: g, solid: false });
  }

  // Soft cones of light under the lamps.
  const coneM = new THREE.MeshBasicMaterial({ color: 0xffb870, transparent: true, opacity: .05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const l of lamps) { const c = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5, 20, 1, true), coneM); c.position.set(l.position.x, l.position.y - 2.2, l.position.z - .6); scene.add(c); }
  // Seagulls circling the harbor.
  const wing = new THREE.BufferGeometry().setFromPoints([new V(0, 0, 0), new V(.9, 0, .1), new V(0, 0, .35)]);
  const gullM = new THREE.MeshBasicMaterial({ color: 0xb9c0c8, side: THREE.DoubleSide });
  const gulls = Array.from({ length: 14 }, (_, i) => {
    const g = new THREE.Group(), a = new THREE.Mesh(wing, gullM), b = new THREE.Mesh(wing, gullM); b.scale.x = -1; g.add(a, b); scene.add(g);
    return { g, a, b, r: 14 + rnd() * 30, h: 22 + rnd() * 14, s: .15 + rnd() * .2, p: i * 1.7 };
  });
  // Rain.
  const count = 5000, pos = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 120 - 60, y = Math.random() * 40, z = Math.random() * 180 - 130;
    pos.set([x, y, z, x, y + .7, z], i * 6);
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9fb8d8, transparent: true, opacity: .28 }));
  rain.frustumCulled = false; scene.add(rain);

  const MOODS = [
    { top: 0x243b6b, low: 0xe58a55, sun: 0xffa858, dir: [-.5, .16, -.85], light: 2.8, hemi: .9, fog: .0028, cover: .48, rain: false, lamps: 25, expo: 1 },
    { top: 0x03060f, low: 0x1b2a44, sun: 0x9db8ff, dir: [.4, .55, -.7], light: .8, hemi: 1.3, fog: .0038, cover: .7, rain: true, lamps: 90, expo: 1.35 },
    { top: 0x171c38, low: 0x8a5a68, sun: 0xff7b4a, dir: [.55, .07, -.8], light: 1.8, hemi: 1, fog: .0055, cover: .65, rain: false, lamps: 55, expo: 1.05 },
    { top: 0x02040a, low: 0x26384f, sun: 0xaec6ff, dir: [-.45, .4, -.8], light: .9, hemi: 1.3, fog: .0048, cover: .55, rain: true, lamps: 70, expo: 1.3 },
    { top: 0x4a6fa8, low: 0xf2b184, sun: 0xffd0a0, dir: [.35, .12, -.93], light: 3, hemi: 1.1, fog: .0022, cover: .42, rain: false, lamps: 10, expo: 1 }
  ];
  let mood = MOODS[0], age = 0, flash = 0;
  const u = sky.material.uniforms;
  return {
    // Free roam drives the sky and lights every frame.
    apply(m, t, cam) {
      u.top.value.copy(m.top); u.low.value.copy(m.low); u.sunC.value.copy(m.sun); u.cover.value = m.cover; u.time.value = t; u.sun.value.copy(m.dir);
      sunLight.color.copy(m.sun); sunLight.intensity = m.light; hemi.color.copy(m.low); hemi.intensity = m.hemi;
      scene.fog.color.copy(m.low).multiplyScalar(.85); scene.fog.density = m.fog; sky.position.copy(cam);
      for (const l of lamps) l.intensity = m.lamps; for (const l of flood) l.intensity = m.lamps; rain.visible = false;
      water.material.uniforms.sunDirection.value.copy(m.dir); water.material.uniforms.sunColor.value.copy(m.sun); water.material.uniforms.time.value = t * .6;
      this.exposure = m.expo;
    },
    // Keep the shadow area around the player in the large world.
    follow(p, roaming) {
      sunLight.target.position.set(roaming ? p.x : 0, roaming ? p.y : 0, roaming ? p.z : -40);
      if (roaming) sunLight.position.copy(u.sun.value).multiplyScalar(180).add(sunLight.target.position); else sky.position.set(0, 0, 0);
    },
    exposure: 1,
    MOODS,
    get raining() { return mood.rain; },
    setMood(i) {
      mood = MOODS[i]; age = 0;
      u.top.value.set(mood.top); u.low.value.set(mood.low); u.sunC.value.set(mood.sun); u.cover.value = mood.cover;
      sunLight.color.set(mood.sun); scene.fog.color.set(mood.low).multiplyScalar(.7); scene.fog.density = mood.fog;
      rain.visible = mood.rain; for (const l of lamps) l.intensity = mood.lamps;
      for (const l of flood) l.intensity = mood.lamps * 1.5;
      concrete.roughness = mood.rain ? .3 : .9; wood.roughness = mood.rain ? .35 : .85; // wet surfaces
      return mood;
    },
    setQuality(q) {
      water.visible = q === 'High'; flat.visible = !water.visible;
      sunLight.castShadow = q !== 'Low';
    },
    // Returns true when lightning strikes.
    update(dt, t, wind) {
      age += dt; u.time.value = t * (1 + Math.abs(wind) * .3);
      // Slow time-of-day drift: the sun sinks while you play.
      const d = new V(...mood.dir); d.y = Math.max(.04, d.y - age * .0003); d.normalize();
      u.sun.value.copy(d); sunLight.position.copy(sunLight.target.position).addScaledVector(d, 180);
      water.material.uniforms.sunDirection.value.copy(d); water.material.uniforms.sunColor.value.set(mood.sun);
      water.material.uniforms.time.value = t * .6; flat.material.normalMap.offset.set(t * .02, t * .013);
      sunLight.intensity = mood.light; hemi.color.set(mood.low); hemi.intensity = mood.hemi;
      boats.forEach((b, i) => { b.position.y = -1.2 + Math.sin(t * 1.2 + i * 2) * .12; b.rotation.z = Math.sin(t * .9 + i) * .03; });
      for (const q of gulls) {
        const a = t * q.s + q.p, flap = Math.sin(t * 7 + q.p) * .5;
        q.g.visible = !mood.rain; q.g.position.set(Math.cos(a) * q.r, q.h + Math.sin(a * 2), -70 + Math.sin(a) * q.r);
        q.g.rotation.y = -a; q.a.rotation.z = flap; q.b.rotation.z = -flap;
      }
      let strike = false;
      if (mood.rain) {
        const a = rg.attributes.position.array;
        for (let i = 0; i < a.length; i += 6) {
          let y = a[i + 1] - 28 * dt, x = a[i] + wind * dt;
          if (y < -1) y += 40; if (x > 60) x -= 120; if (x < -60) x += 120;
          a[i] = x; a[i + 1] = y; a[i + 3] = x - wind * .025; a[i + 4] = y + .7;
        }
        rg.attributes.position.needsUpdate = true;
        if (Math.random() < dt / 14) { flash = .25; strike = true; }
      }
      if (flash > 0) { flash -= dt; hemi.intensity += flash * 18; }
      return strike;
    }
  };
}
