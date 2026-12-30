// Streamed 2 km x 2 km mainland north of the harbor: terrain, roads, buildings, vegetation and colliders.
import * as THREE from 'three';
import { material, fbm, rnd } from './textures.js';
const V = THREE.Vector3;
export const BOUNDS = { x0: -1000, x1: 1000, z0: 61, z1: 2060 };
export const SIZE = 200;
const ROAD_X = [-600, -300, 0, 300, 600], ROAD_Z = [100, 300, 600, 900, 1200];
const near = (v, list) => Math.min(...list.map(r => Math.abs(v - r)));
const inCity = (x, z) => Math.abs(x) < 360 && z < 560;
export function roadDistance(x, z) {
  let d = Math.min(near(x, ROAD_X), near(z, ROAD_Z));
  if (inCity(x, z)) d = Math.min(d, Math.abs(((x % 100) + 150) % 100 - 50), Math.abs(((z - 100) % 100 + 150) % 100 - 50));
  return d;
}
export function region(x, z) {
  if (z < 61) return 'Harbor';
  if (z > 1550) return 'Greyback Mountains';
  if (z > 1150) return 'Hollow Pines';
  if (inCity(x, z)) return 'Port Ashby';
  if (z < 750 && x > 0) return 'Ironworks';
  if (z < 900 && x < 0) return 'Low Fields';
  return 'Northside';
}
export function height(x, z) {
  if (z < 1100) return 0;
  const k = THREE.MathUtils.smoothstep(z, 1100, 1900);
  const flat = THREE.MathUtils.smoothstep(near(x, [0, -600, 600]), 10, 90); // passes cut for the highways
  return k * flat * (fbm((x + 1000) / 900 % 1, z / 900 % 1) * 190 - 40 + Math.sin(x * .011) * 14) * (z > 1150 ? 1 : .2);
}
export const LANDMARKS = [
  { name: 'Lighthouse Stump', x: -180, z: 150, note: 'Where Mara and Theo used to fish.' },
  { name: 'Ashby Clock Tower', x: 45, z: 345, note: 'Stopped at the minute the crew took over the docks.' },
  { name: 'Rusted Foundry', x: 450, z: 450, note: 'Crates here carry the same stamp as the boss\'s ledger.' },
  { name: 'Silo Farm', x: -450, z: 450, note: 'A boat engine receipt is nailed to the door.' },
  { name: 'Drive-In Screen', x: 150, z: 750, note: 'Someone still parks here to watch the harbor.' },
  { name: 'Abandoned Cabin', x: -150, z: 1350, note: 'A bunk, a radio, and a map with your house circled.' },
  { name: 'Ranger Tower', x: 450, z: 1420, note: 'From up here the whole harbor looks small.' },
  { name: 'Summit Shrine', x: 40, z: 1880, note: 'Theo left a coin here when he was ten.' }
];

export function createOpenWorld(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const chunks = new Map();
  const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...extra });
  const ground = std(0xffffff, { vertexColors: true });
  const asphalt = material('concrete', 0x34363b, 1, 20);
  const paint = std(0xd8d4bd);
  const roofM = material('planks', 0x6e3f33, 2, 2);
  const trunk = std(0x4a3627), leaf = std(0x2f4d2c), rock = std(0x6c6a66, { flatShading: true });
  // Vertex-level foliage motion adds subtle wind response without per-tree CPU updates.
  const windUniform = { value: 0 };
  leaf.onBeforeCompile = (shader) => {
    shader.uniforms.uFoliageWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\\nuniform float uFoliageWindTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\\ntransformed.x += sin(position.y * 0.42 + uFoliageWindTime) * 0.045 * max(position.y, 0.0);\\ntransformed.z += cos(position.y * 0.31 + uFoliageWindTime * 0.73) * 0.025 * max(position.y, 0.0);');
  };
  leaf.customProgramCacheKey = () => 'last-light-foliage-wind-v1';
  const bulb = std(0x222222, { emissive: 0xffd39a, emissiveIntensity: 0 });
  // Facade texture: rows of windows, some lit after dark.
  const facade = (lit) => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = lit ? '#000' : '#fff'; g.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { g.fillStyle = lit ? (rnd() < .45 ? '#ffcf80' : '#000') : '#33404c'; g.fillRect(x * 32 + 8, y * 32 + 6, 16, 20); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const day = facade(false), night = facade(true);
  const walls = [0x9a6a55, 0x8d9096, 0x66727e, 0xb3a68c].map(c => std(c, { map: day, emissiveMap: night, emissive: 0xffffff, emissiveIntensity: 0 }));
  const geo = { box: new THREE.BoxGeometry(1, 1, 1), trunk: new THREE.CylinderGeometry(.25, .4, 3, 6), pine: new THREE.ConeGeometry(2.2, 6, 8), rock: new THREE.DodecahedronGeometry(1), bulb: new THREE.SphereGeometry(.25, 8, 6), pole: new THREE.CylinderGeometry(.1, .14, 6, 6), roof: new THREE.ConeGeometry(.75, 1, 4) };

  function build(cx, cz) {
    const g = new THREE.Group(), colliders = [], lists = new Map(), o = new THREE.Object3D();
    const put = (gm, mat, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => {
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(0, ry, 0); o.updateMatrix();
      const key = gm.uuid + mat.uuid; if (!lists.has(key)) lists.set(key, { gm, mat, m: [] }); lists.get(key).m.push(o.matrix.clone());
    };
    const block = (x, z, w, d, h) => colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top: height(x, z) + h });
    const x0 = cx * SIZE, z0 = cz * SIZE;
    // Terrain with per-vertex region colour.
    const tg = new THREE.PlaneGeometry(SIZE, SIZE, 40, 40); tg.rotateX(-Math.PI / 2);
    const p = tg.attributes.position, col = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + x0 + SIZE / 2, z = Math.max(61, p.getZ(i) + z0 + SIZE / 2), y = height(x, z), r = region(x, z);
      p.setXYZ(i, x, y - .03, z);
      c.set({ 'Port Ashby': 0x6d6c68, Ironworks: 0x6b5e50, 'Low Fields': 0x8a8142, Northside: 0x55703c, 'Hollow Pines': 0x33492b, 'Greyback Mountains': 0x5f6058, Harbor: 0x6d6c68 }[r]);
      if (y > 80) c.lerp(new THREE.Color(0xe8edf2), Math.min(1, (y - 80) / 30));
      c.multiplyScalar(.85 + fbm((x + 1000) / 60 % 1, z / 60 % 1) * .3);
      col.push(c.r, c.g, c.b);
    }
    tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, ground); terrain.receiveShadow = true; g.add(terrain);
    // Roads and centre lines, in 10 m pieces so they follow the ground.
    for (let x = x0 + 5; x < x0 + SIZE; x += 10) for (let z = z0 + 5; z < z0 + SIZE; z += 10) {
      if (z < 61) continue;
      const city = inCity(x, z), xs = city ? [Math.round(x / 100) * 100] : ROAD_X, zs = city ? [Math.round((z - 100) / 100) * 100 + 100] : ROAD_Z;
      const onX = xs.find(r => r >= x - 5 && r < x + 5), onZ = zs.find(r => r >= z - 5 && r < z + 5);
      if (onX !== undefined) { put(geo.box, asphalt, onX, height(onX, z) + .02, z, 10, .06, 10.2); put(geo.box, paint, onX, height(onX, z) + .065, z, .18, .02, 4); }
      if (onZ !== undefined) { put(geo.box, asphalt, x, height(x, onZ) + .025, onZ, 10.2, .06, 10); if (onX === undefined) put(geo.box, paint, x, height(x, onZ) + .07, onZ, 4, .02, .18); }
      // Street lamps along the roads.
      if (onX !== undefined && Math.floor(z / 10) % 4 === 0) { const y = height(onX, z); put(geo.pole, trunk, onX + 6.5, y + 3, z); put(geo.bulb, bulb, onX + 6.5, y + 6.1, z); }
    }
    // Scenery, chosen by region.
    const step = 25;
    for (let x = x0 + 12; x < x0 + SIZE; x += step) for (let z = z0 + 12; z < z0 + SIZE; z += step) {
      const jx = x + (rnd() - .5) * 8, jz = z + (rnd() - .5) * 8;
      if (jz < 80 || roadDistance(jx, jz) < 14 || LANDMARKS.some(l => Math.hypot(l.x - jx, l.z - jz) < 25)) continue;
      const r = region(jx, jz), y = height(jx, jz);
      if (r === 'Port Ashby') {
        const w = 13 + rnd() * 6, d = 13 + rnd() * 6, h = 8 + rnd() ** 2 * 42;
        put(geo.box, walls[Math.floor(rnd() * 4)], jx, h / 2, jz, w, h, d); put(geo.box, asphalt, jx, h + .4, jz, w + .6, .8, d + .6); block(jx, jz, w, d, h);
      } else if (r === 'Ironworks') {
        if (rnd() < .45) { const w = 14 + rnd() * 7, h = 6 + rnd() * 6; put(geo.box, walls[2], jx, h / 2, jz, w, h, 14); block(jx, jz, w, 14, h); if (rnd() < .5) { put(geo.pole, rock, jx + 3, h + 6, jz, 8, 2, 8); } }
      } else if (r === 'Northside') {
        if (rnd() < .5) { const h = 4 + rnd() * 2; put(geo.box, walls[Math.floor(rnd() * 4)], jx, h / 2, jz, 9, h, 8); put(geo.roof, roofM, jx, h + 1.6, jz, 8.5, 3.2, 8, Math.PI / 4); block(jx, jz, 9, 8, h); }
        else { put(geo.trunk, trunk, jx, 1.5, jz); put(geo.rock, leaf, jx, 4.5, jz, 2.4, 2.2, 2.4); block(jx, jz, .8, .8, 6); }
      } else if (r === 'Low Fields') {
        for (let i = 0; i < 3; i++) put(geo.box, roofM, jx, .25, jz + i * 4 - 4, 18, .5, 1.2);
      } else {
        const n = r === 'Hollow Pines' ? 5 : 2;
        for (let i = 0; i < n; i++) {
          const tx = x + (rnd() - .5) * step, tz = z + (rnd() - .5) * step, ty = height(tx, tz), s = .8 + rnd();
          if (roadDistance(tx, tz) < 10 || ty > 90) continue;
          put(geo.trunk, trunk, tx, ty + 1.5 * s, tz, s, s, s); put(geo.pine, leaf, tx, ty + 5 * s, tz, s, s, s); block(tx, tz, .7 * s, .7 * s, 6);
        }
        if (rnd() < .25) { const s = 1 + rnd() * 2.5; put(geo.rock, rock, jx, y + s * .4, jz, s, s, s, rnd() * 6); block(jx, jz, s * 1.5, s * 1.5, s); }
      }
    }
    // Landmarks, each a distinct structure with a doorway you can walk into.
    for (const l of LANDMARKS) if (l.x >= x0 && l.x < x0 + SIZE && l.z >= z0 && l.z < z0 + SIZE) {
      const y = height(l.x, l.z), m = walls[l.x & 1 ? 0 : 3];
      const wall = (dx, dz, w, d) => { put(geo.box, m, l.x + dx, y + 2, l.z + dz, w, 4, d); block(l.x + dx, l.z + dz, w, d, 4); };
      wall(0, 5, 12, .5); wall(-6, 0, .5, 10); wall(6, 0, .5, 10); wall(-4, -5, 4, .5); wall(4, -5, 4, .5);
      put(geo.box, roofM, l.x, y + 4.2, l.z, 13, .4, 11);
      const tall = /Tower|Lighthouse|Shrine/.test(l.name) ? 22 : 9;
      put(geo.box, m, l.x, y + 4 + tall / 2, l.z + 3, 3, tall, 3); put(geo.roof, roofM, l.x, y + 4 + tall + 2, l.z + 3, 3, 4, 3, Math.PI / 4);
      put(geo.box, roofM, l.x - 3, y + .5, l.z + 3, 3, 1, 1.6); put(geo.bulb, bulb, l.x, y + 3.6, l.z);
    }
    for (const { gm, mat, m } of lists.values()) {
      const inst = new THREE.InstancedMesh(gm, mat, m.length); m.forEach((mm, i) => inst.setMatrixAt(i, mm));
      inst.castShadow = gm !== geo.box || mat !== paint; inst.receiveShadow = true; inst.computeBoundingSphere(); g.add(inst);
    }
    return { group: g, colliders };
  }
  return {
    root,
    // Load chunks around the player (a few per frame) and free the distant ones.
    stream(pos, radius, budget = 1) {
      const px = Math.floor(pos.x / SIZE), pz = Math.floor(pos.z / SIZE);
      for (let r = 0; r <= radius && budget > 0; r++) for (let dx = -r; dx <= r && budget > 0; dx++) for (let dz = -r; dz <= r && budget > 0; dz++) {
        const cx = px + dx, cz = pz + dz, key = cx + ',' + cz;
        if (chunks.has(key) || cx < -5 || cx > 4 || cz < 0 || cz > 10) continue;
        const ch = build(cx, cz); ch.cx = cx; ch.cz = cz; chunks.set(key, ch); root.add(ch.group); budget--;
      }
      for (const [key, ch] of chunks) if (Math.max(Math.abs(ch.cx - px), Math.abs(ch.cz - pz)) > radius + 1) {
        root.remove(ch.group); ch.group.children.forEach(m => { if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }); chunks.delete(key);
      }
      return chunks.size;
    },
    // Spatial partition: only colliders in the chunks next to a point are tested.
    hit(x, z, y, r = .4) {
      const px = Math.floor(x / SIZE), pz = Math.floor(z / SIZE);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++)
        for (const b of chunks.get((px + dx) + ',' + (pz + dz))?.colliders || [])
          if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && y < b.top - .3) return true;
      return false;
    },
    // Night lighting, wet roads and settled snow.
    look(dark, wet, snow, time = 0) {
      windUniform.value = time;
      bulb.emissiveIntensity = dark * 7; for (const w of walls) w.emissiveIntensity = dark * 1.3;
      asphalt.roughness = .9 - wet * .7; asphalt.metalness = wet * .35;
      const white = new THREE.Color(0xdfe6ee);
      ground.color.setScalar(1).lerp(new THREE.Color(2.4, 2.6, 2.9), snow);
      leaf.color.set(0x2f4d2c).lerp(white, snow * .7); roofM.color.set(0x6e3f33).lerp(white, snow * .8); asphalt.color.set(0x34363b).lerp(white, snow * .5);
    }
  };
}
