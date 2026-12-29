const DEF = {
  quality: 'High', volume: 80, sensitivity: 5, invertY: false, assist: true,
  keys: { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', crouch: 'KeyC', scope: 'KeyF', fire: 'Space', breath: 'KeyQ', zoom: 'KeyE' },
  pad: { fire: 7, scope: 6, breath: 4, zoom: 5, sprint: 10, crouch: 1 }
};
function read(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
const saved = read('ll-settings', {});
export const S = { ...DEF, ...saved, keys: { ...DEF.keys, ...saved.keys }, pad: { ...DEF.pad, ...saved.pad } };
export const save = () => { try { localStorage.setItem('ll-settings', JSON.stringify(S)); } catch {} };
export const progress = { get: () => read('ll-chapter', 0), set: n => { try { localStorage.setItem('ll-chapter', Math.max(n, read('ll-chapter', 0))); } catch {} } };
export const resetControls = () => { S.keys = { ...DEF.keys }; S.pad = { ...DEF.pad }; save(); };
