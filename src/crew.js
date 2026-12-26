// Daytime in a watched game: the survivors climb down, carry each piece to its tile and hammer it together.
// Pictures only. The sim has already done the action; this decides when each piece is shown.
import * as S from "./sim.js";
const { OFF, ITEMS, topOf } = S, C = OFF + S.FIRE.x + .5, WALK = 5, BEAT = .42;
export class Crew {
  constructor() { this.onhit = this.ondone = () => {}; this.reset(); }
  reset() { this.on = false; this.home = false; this.people = {}; this.wait = new Map(); this.heal = new Map(); this.plate = new Map(); this.rise = new Map(); this.pace = 1; }
  start(g, actions) {
    this.reset(); this.on = true; for (const s of S.alive(g)) this.people[s.name] = { name: s.name, x: s.x, z: s.y, y: 0, f: s.face, q: [], t: 0, hammer: false, carry: null };
    let est = 0; const n = Math.max(1, S.alive(g).length); const len = (p, q) => Math.min(S.PLOT, Math.abs((q ?? p) - p)) || 0;     // AIs send odd orders too, so never trust the numbers
    for (const a of actions) est += a[0] === "build" ? 1 + .8 * (Math.max(len(a[2], a[4]), len(a[3], a[5])) + 1) / n : a[0] === "repair" ? 3 : .5;
    this.pace = Math.max(1, est / 15);       // a long list of orders is worked through faster
  }
  // run one order and hand out the work. Returns the names of who does it.
  order(g, a, run) {
    const had = new Set(g.things.map(t => t.id)), hurt = a[0] === "repair" ? g.things.filter(t => t.hp < t.max).map(t => [t, t.hp]) : [], err = run(); let list = [];
    if (a[0] === "build") { list = g.things.filter(t => !had.has(t.id)).map(t => ({ t, kind: "build" })); for (const j of list) this.wait.set(j.t.id, j.t); }
    else if ((a[0] === "reinforce" || a[0] === "raise") && !err) { const t = g.things.find(t => t.px === (a[1] | 0) && t.py === (a[2] | 0)); if (t) { this.plate.set(t.id, { lvl: (t.lvl || 0) - (a[0] === "reinforce"), floors: (t.floors || 0) - (a[0] === "raise") }); list = [{ t, kind: "repair" }]; } }
    else if (a[0] === "repair") { list = hurt.filter(([t, hp]) => t.hp > hp).map(([t, hp]) => { this.heal.set(t.id, hp / t.max); return { t, kind: "repair" }; }); list.sort((p, q) => Math.atan2(p.t.y - C, p.t.x - C) - Math.atan2(q.t.y - C, q.t.x - C)); }
    const ppl = Object.values(this.people), out = []; if (!list.length || !ppl.length) return { err, who: out };
    const size = Math.max(1, Math.ceil(list.length / ppl.length)), free = new Set(ppl), near = t => { let b = null, d = 1e9; for (const p of free) { const e = Math.hypot(p.x - t.x - .5, p.z - t.y - .5); if (e < d) { d = e; b = p; } } free.delete(b); return b; };
    const beats = list.length > 24 ? 1 : a[0] === "repair" || size > 2 ? 1.5 : ITEMS[list[0].t.kind].top > 1.5 ? 4 : 2.5;
    for (let i = 0; i < list.length; i += size) { const part = list.slice(i, i + size), p = near(part[0].t); if (!p) break; if (Math.hypot(p.x - part.at(-1).t.x, p.z - part.at(-1).t.y) < Math.hypot(p.x - part[0].t.x, p.z - part[0].t.y)) part.reverse(); for (const j of part) p.q.push({ ...j, beats, side: 0 }); out.push(p.name); }
    if (list.length === 1 && free.size && beats > 2) { const p = near(list[0].t); p.q.push({ ...list[0], beats, side: 1, help: true }); out.push(p.name); }    // big single pieces take two
    return { err, who: out, n: list.length };
  }
  get busy() { return Object.values(this.people).some(p => p.q.length); }
  goHome() { this.home = true; }
  atHome(g) { return Object.values(this.people).every(p => p.up); }
  show(id) { const t = this.wait.get(id); if (t) { this.wait.delete(id); this.ondone(t); } this.heal.delete(id); this.plate.delete(id); }
  finish() { for (const id of [...this.wait.keys()]) this.show(id); this.heal.clear(); this.plate.clear(); for (const p of Object.values(this.people)) p.q = []; this.on = false; }
  ground(g, x, z) { const t = g.grid[(z | 0) * S.N + (x | 0)]; return t && !this.wait.has(t.id) && ITEMS[t.kind].solid && ITEMS[t.kind].top < 1.3 ? ITEMS[t.kind].top * .8 : 0; }     // they vault low walls
  update(g, dt) {
    if (!this.on) return; dt *= this.pace; for (const [id, r] of this.rise) if ((r.t += dt) > r.d) this.rise.delete(id);
    for (const p of Object.values(this.people)) {
      p.hammer = false; p.moving = false; p.carry = null; const j = p.q[0]; let tx, tz, stop = .08;
      if (j) { const cx = j.t.x + .5, cz = j.t.y + .5; let dx = C - cx, dz = C - cz; const l = Math.hypot(dx, dz) || 1; dx = l > .1 ? dx / l : 1; dz = l > .1 ? dz / l : 0; if (j.side) [dx, dz] = [-dz, dx]; tx = cx + dx * .8; tz = cz + dz * .8; if (j.kind === "build" && !j.help) p.carry = j.t.kind; }
      else if (this.home) { const s = g.survivors.find(s => s.name === p.name); tx = s.x; tz = s.y; stop = .05; }
      else { p.up = false; p.y += (this.ground(g, p.x, p.z) - p.y) * Math.min(1, dt * 8); continue; }
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d > stop) { const v = Math.min(d, WALK * dt); p.x += dx / d * v; p.z += dz / d * v; p.f = Math.atan2(dx, dz); p.moving = true; p.up = false; }
      if (j && d - WALK * dt <= stop) {
        p.carry = null; p.hammer = true; p.moving = false; p.f = Math.atan2(j.t.x + .5 - p.x, j.t.y + .5 - p.z); if (!p.t && j.kind === "build" && !this.rise.has(j.t.id) && this.wait.has(j.t.id)) { this.show(j.t.id); this.rise.set(j.t.id, { t: 0, d: j.beats * BEAT }); }
        const b = Math.floor(p.t / BEAT); p.t += dt; if (Math.floor(p.t / BEAT) !== b || b === 0 && p.t - dt === 0) this.onhit(j.t, p); if (p.t >= j.beats * BEAT) { p.t = 0; p.q.shift(); if (j.kind === "repair") this.show(j.t.id); }
      }
      if (!j && this.home && d <= stop + .02) p.up = true;
      const s = p.up && g.grid[(p.z | 0) * S.N + (p.x | 0)], top = s ? topOf(s) || 0 : this.ground(g, p.x, p.z); p.y += (top - p.y) * Math.min(1, dt * 8);
    }
  }
}
