// 24-hour cycle and weather for free roam: sun, moon, stars, fog, rain, snow and lightning.
import * as THREE from 'three';
export const WEATHERS = ['Clear', 'Overcast', 'Fog', 'Light rain', 'Heavy rain', 'Thunderstorm', 'Snow'];
const W = {
  Clear: { cover: .3, fog: .0014, rain: 0, snow: 0, wind: 2, dim: 1 }, Overcast: { cover: .8, fog: .0025, rain: 0, snow: 0, wind: 4, dim: .55 },
  Fog: { cover: .6, fog: .014, rain: 0, snow: 0, wind: 1, dim: .6 }, 'Light rain': { cover: .75, fog: .004, rain: .35, snow: 0, wind: 4, dim: .5 },
  'Heavy rain': { cover: .9, fog: .007, rain: 1, snow: 0, wind: 8, dim: .4 }, Thunderstorm: { cover: 1, fog: .008, rain: 1, snow: 0, wind: 13, dim: .3 },
  Snow: { cover: .85, fog: .007, rain: 0, snow: 1, wind: 3, dim: .65 }
};
const C = n => new THREE.Color(n), mix = (a, b, k) => C(a).lerp(C(b), k), step = THREE.MathUtils.smoothstep;
export function createAtmosphere(scene) {
  const points = (n, spread, tall, mat, dome) => {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (dome) { const a = Math.random() * 6.3, y = Math.random() * .9 + .1, r = Math.sqrt(1 - y * y); pos.set([Math.cos(a) * r * 800, y * 800, Math.sin(a) * r * 800], i * 3); }
      else pos.set([(Math.random() - .5) * spread, Math.random() * tall, (Math.random() - .5) * spread], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, mat); p.frustumCulled = false; p.visible = false; scene.add(p); return p;
  };
  const stars = points(1200, 0, 0, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, fog: false }), true);
  const rain = points(5000, 80, 30, new THREE.PointsMaterial({ color: 0xaec4e0, size: .09, transparent: true, opacity: .6 }));
  const snow = points(3500, 80, 30, new THREE.PointsMaterial({ color: 0xffffff, size: .14, transparent: true, opacity: .9 }));
  const s = { hour: 17, weather: 'Clear', wet: 0, snow: 0, wind: 2, cover: .3, fog: .0014, rain: 0, flake: 0, dim: 1, flash: 0, timer: 100, dark: 0, thunder: false };
  const fall = (p, amount, speed, drift, cam, dt, t) => {
    p.visible = amount > .02; if (!p.visible) return;
    const a = p.geometry.attributes.position.array, n = a.length / 3;
    p.geometry.setDrawRange(0, Math.floor(n * amount));
    for (let i = 0; i < n * amount; i++) { const k = i * 3; a[k] += (drift + Math.sin(t + i) * .5) * dt; a[k + 1] -= speed * dt; if (a[k + 1] < 0) a[k + 1] += 30; if (a[k] > 40) a[k] -= 80; if (a[k] < -40) a[k] += 80; }
    p.geometry.attributes.position.needsUpdate = true; p.position.set(cam.x, cam.y - 12, cam.z);
  };
  return {
    s,
    hide() { stars.visible = rain.visible = snow.visible = false; },
    update(dt, t, cam, world) {
      s.hour = (s.hour + dt / 40) % 24; // one game hour every 40 seconds
      if ((s.timer -= dt) < 0) { s.timer = 90 + Math.random() * 120; s.weather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)]; }
      const w = W[s.weather], k = Math.min(1, dt * .25);
      for (const [a, b] of [['cover', 'cover'], ['fog', 'fog'], ['rain', 'rain'], ['flake', 'snow'], ['wind', 'wind'], ['dim', 'dim']]) s[a] += (w[b] - s[a]) * k;
      s.wet = THREE.MathUtils.clamp(s.wet + (s.rain > .1 ? s.rain * dt / 15 : -dt / 60), 0, 1);
      s.snow = THREE.MathUtils.clamp(s.snow + (s.flake > .2 ? dt / 45 : -dt / 70), 0, 1);
      const ang = (s.hour - 6) / 12 * Math.PI, elev = Math.sin(ang);
      const day = step(elev, -.08, .3), dusk = Math.max(0, 1 - Math.abs(elev) / .35);
      s.dark = 1 - step(elev, -.12, .15);
      const sunUp = elev > -.02;
      const dir = new THREE.Vector3(Math.cos(ang) * (sunUp ? 1 : -1), Math.max(.06, Math.abs(elev)), -.45).normalize();
      const top = mix(0x050914, 0x2f62ad, day), low = mix(0x121c30, 0xa9c4dc, day).lerp(C(0xf0824a), dusk * .75);
      const grey = mix(0x151a22, 0x8d98a4, day), cloudy = 1 - s.dim;
      top.lerp(grey, cloudy); low.lerp(grey, cloudy);
      if (s.rain > .9 && s.weather === 'Thunderstorm' && Math.random() < dt / 9) { s.flash = .25; s.thunder = true; }
      s.flash = Math.max(0, s.flash - dt);
      world.apply({
        top, low, sun: sunUp ? mix(0xff8a48, 0xfff2da, step(elev, 0, .5)) : C(0x9db8ff), dir, light: (sunUp ? .4 + day * 2.8 : .5) * s.dim,
        hemi: .55 + day * .7 + s.flash * 20, fog: s.fog, cover: s.cover, expo: 1.25 - day * .25, lamps: s.dark * 60
      }, t, cam);
      stars.visible = s.dark > .3 && s.cover < .7; stars.material.opacity = s.dark * (1 - s.cover); stars.position.copy(cam);
      fall(rain, s.rain, 26, s.wind * .5, cam, dt, t); fall(snow, s.flake, 2.2, s.wind * .3, cam, dt, t);
    }
  };
}
