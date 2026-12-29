// Procedural PBR maps: colour plus a normal map derived from a height field.
import * as THREE from 'three';
const N = 256;
let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function lattice(n) { const a = Array.from({ length: n * n }, rnd); return (x, y) => a[(y % n) * n + (x % n)]; }
const layers = [8, 16, 64].map(n => ({ n, f: lattice(n) }));
export function fbm(u, v) {
  let sum = 0, amp = .57;
  for (const { n, f } of layers) {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    const p = f(i, j) * (1 - a) + f(i + 1, j) * a, q = f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a;
    sum += (p * (1 - b) + q * b) * amp; amp *= .5;
  }
  return sum;
}
function tex(data, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  c.getContext('2d').putImageData(new ImageData(data, N, N), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function normalMap(height, strength) {
  const d = new Uint8ClampedArray(N * N * 4);
  const h = (x, y) => height[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = new THREE.Vector3((h(x - 1, y) - h(x + 1, y)) * strength, (h(x, y + 1) - h(x, y - 1)) * strength, 1).normalize();
    d.set([v.x * 127 + 128, v.y * 127 + 128, v.z * 127 + 128, 255], (y * N + x) * 4);
  }
  return tex(d, false);
}
const patterns = {
  concrete: (u, v, n) => ({ k: .75 + n * .45, h: n }),
  planks: (u, v, n) => { const gap = (u * 8) % 1 < .06; return { k: gap ? .25 : .65 + fbm(u * 6 % 1, v) * .7, h: gap ? 0 : .8 + n * .3 }; },
  corrugated: (u, v, n) => { const r = Math.sin(u * Math.PI * 32); return { k: .8 + n * .4 - (n > .62 ? .25 : 0), h: r * .5 + .5 }; },
  brick: (u, v, n) => { const row = Math.floor(v * 12), m = (v * 12) % 1 < .12 || (u * 6 + (row % 2) * .5) % 1 < .05; return { k: m ? 1.25 : .7 + n * .5, h: m ? 0 : .7 + n * .2 }; },
  crate: (u, v, n) => { const edge = u < .08 || u > .92 || v < .08 || v > .92 || Math.abs(u - v) < .05; return { k: (edge ? .65 : 1) * (.7 + n * .6), h: edge ? 1 : .5 + n * .2 }; }
};
const cache = {};
export function material(kind, color, rx = 1, ry = 1, extra = {}) {
  if (!cache[kind]) {
    const c = new Uint8ClampedArray(N * N * 4), h = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, p = patterns[kind](u, v, fbm(u, v)), i = y * N + x, g = p.k * 200;
      h[i] = p.h; c.set([g, g, g, 255], i * 4);
    }
    cache[kind] = { map: tex(c, true), normal: normalMap(h, 2.5) };
  }
  const map = cache[kind].map.clone(), normal = cache[kind].normal.clone();
  map.repeat.set(rx, ry); normal.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ color, map, normalMap: normal, roughness: .85, metalness: .05, ...extra });
}
