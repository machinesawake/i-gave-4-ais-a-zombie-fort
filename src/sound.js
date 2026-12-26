// Sounds are short recordings in sfx/<name>_<n>.mp3, loaded after the first tap. One of the takes is picked each time, at a slightly
// different pitch, so a crowd does not repeat itself. A sound that is missing is simply silent.
const TAKES = { pistol: 1, smg: 1, rifle: 2, shotgun: 1, turret: 2, flamer: 2, launcher: 1, boom: 2, smash: 3, break: 3, chew: 3, die: 3, groan: 5, bite: 2, place: 3, no: 1, night: 1, dawn: 1, over: 1 };
const VOL = { pistol: .35, smg: .25, rifle: .4, shotgun: .5, turret: .22, flamer: .3, launcher: .5, boom: .9, smash: .35, break: .5, chew: .08, die: .11, groan: .08, bite: .4, place: .35, no: .3, night: .18, dawn: .5, over: .7 };
const GAP = { pistol: .06, smg: .07, turret: .07, rifle: .07, shotgun: .08, flamer: .35, launcher: .1, die: .12, groan: 2.4, break: .12, boom: .1, smash: .12, chew: .22, place: .05 }; // seconds before the same sound may play again
let ac = null, out = null, on = true; const last = {}, buf = {}, was = {};
export function unlock() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ac.createGain(); out.gain.value = on ? .7 : 0; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination);
  for (const [n, k] of Object.entries(TAKES)) { buf[n] = []; for (let i = 1; i <= k; i++) fetch(`sfx/${n}_${i}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ac.decodeAudioData(b)).then(b => buf[n].push(b)).catch(() => {}); }
}
export function toggle() { on = !on; if (out) out.gain.value = on ? .7 : 0; return on; }
export function play(n) {
  const b = buf[n]; if (!ac || !on || !b || !b.length) return; const t = ac.currentTime; if (t - (last[n] ?? -9) < (GAP[n] || .05)) return; last[n] = t;
  let i = Math.floor(Math.random() * b.length); if (i === was[n]) i = (i + 1) % b.length; was[n] = i;
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b[i]; s.playbackRate.value = n === "night" || n === "dawn" || n === "over" ? 1 : .93 + Math.random() * .14; g.gain.value = VOL[n] * (.85 + Math.random() * .3); s.connect(g).connect(out); s.start(t);
}
