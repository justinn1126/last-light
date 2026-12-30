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
  step(surface) { burst({ grass: 280, road: 900, wet: 2600, snow: 1500 }[surface] || 500, surface === 'snow' ? .14 : .07, .16, surface === 'wet' ? 'bandpass' : 'lowpass'); },
  horn() { if (!ac) return; for (const f of [330, 415]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.value = .08; o.connect(g).connect(master); o.start(); o.stop(ac.currentTime + .45); } },
  heart() { burst(90, .12, .9); burst(90, .1, .6, 'lowpass', .18); },
  thunder() { burst(160, 3, .9); }
};

// Generated score: slow pads, a low drone and a pulse that builds with tension.
let musicG, nextBeat = 0, beat = 0;
const CHORDS = [[50, 57, 62, 65], [46, 53, 62, 65], [43, 55, 58, 62], [45, 52, 61, 64]];
const hz = n => 440 * 2 ** ((n - 69) / 12);
function note(n, when, dur, gain, type, cutoff, attack) {
  const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
  o.type = type; o.frequency.value = hz(n); o.detune.value = Math.random() * 8 - 4;
  f.type = 'lowpass'; f.frequency.value = cutoff;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(gain, when + attack); g.gain.linearRampToValueAtTime(0, when + dur);
  o.connect(f).connect(g).connect(musicG); o.start(when); o.stop(when + dur + .05);
}
export function music(tension) {
  if (!ac || ac.state !== 'running') return;
  if (!musicG) { musicG = ac.createGain(); musicG.connect(master); }
  musicG.gain.value = S.music / 100;
  if (nextBeat < ac.currentTime) nextBeat = ac.currentTime + .05;
  while (nextBeat < ac.currentTime + .3) {
    const c = CHORDS[Math.floor(beat / 8) % 4];
    if (beat % 8 === 0) { for (const n of c) note(n, nextBeat, 5.2, .035, 'sawtooth', 700 + tension * 900, 1.4); note(c[0] - 12, nextBeat, 5, .12, 'sine', 400, .8); }
    if (tension > .3) note(c[0] - 12, nextBeat, .22, .16 * tension, 'triangle', 500, .01);
    if (tension > .6 && beat % 2) burst(6000, .05, .05 * S.music / 100, 'highpass', nextBeat - ac.currentTime);
    if (beat % 16 === 4) note(c[2] + 12, nextBeat, 2.4, .05, 'sine', 3000, .05);
    nextBeat += tension > .6 ? .34 : .6; beat++;
  }
}
export function speak(who, text) {
  if (!S.voice || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.pitch = { MARA: 1.15, THEO: .85, 'CREW BOSS': .5 }[who] ?? 1; u.rate = 1.02; u.volume = S.volume / 100;
  speechSynthesis.speak(u);
}
export const hush = () => window.speechSynthesis?.cancel();

let eng, engG;
export function engine(speed, on) {
  if (!ac) return;
  if (!eng) { eng = ac.createOscillator(); engG = ac.createGain(); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; eng.type = 'sawtooth'; engG.gain.value = 0; eng.connect(f).connect(engG).connect(master); eng.start(); }
  const gear = speed % 13; // rising pitch that drops at each gear change
  eng.frequency.value = 45 + gear * 6 + Math.min(speed, 50); engG.gain.value = on ? .13 + Math.min(.1, speed * .003) : 0;
}
