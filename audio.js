// All sound is synthesised, so there are no audio files to load.
import { S } from './settings.js';
let ac, master, noise, windG, rainG, waveG;

function loop(type, freq) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = 0;
  s.connect(f).connect(g).connect(master); s.start(0, Math.random());
  return g;
}
export function init() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  windG = loop('bandpass', 380); rainG = loop('highpass', 2500); waveG = loop('lowpass', 300);
  volume();
}
export function volume() { if (master) master.gain.value = S.volume / 100; }
export function ambience(wind, rain, t) {
  if (!ac) return;
  windG.gain.value = Math.abs(wind) * .018 * (1 + .5 * Math.sin(t * .7));
  rainG.gain.value = rain ? .09 : 0;
  waveG.gain.value = .12 + .08 * Math.sin(t * 1.3);
}
function burst(freq, dur, gain, type = 'lowpass', delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur);
}
export const sfx = {
  shot() { burst(3000, .25, 1.4); burst(500, 1.6, .7); burst(900, .9, .18, 'lowpass', .45); },
  bolt() { burst(3500, .06, .4, 'bandpass', .55); burst(2200, .08, .4, 'bandpass', .8); },
  hit() { burst(1800, .18, .6, 'bandpass'); },
  crash() { burst(250, 1.2, 1.5); burst(1200, .5, .5, 'bandpass'); },
  step() { burst(500, .07, .16); },
  heart() { burst(90, .12, .9); burst(90, .1, .6, 'lowpass', .18); },
  thunder() { burst(160, 3, .9); }
};
