// Zombie fortress: the whole game in one deterministic, dependency-free module.
// The browser, the AI harness and the replays all run this same file, so a run is fully described by { seed, days: [actions...] }.

export const N = 57;            // the world is N x N tiles
export const PLOT = 23;         // the fort plot is PLOT x PLOT tiles...
export const OFF = 17;          // ...starting at this world tile
export const DT = 0.05;         // seconds per step
export const NIGHT_MAX = 90;    // sunrise: whatever is still walking burns
export const BLIND_RANGE = 4;   // how far a survivor sees in the dark
export const TURN_TIME = 9;     // seconds between the bite and turning
export const FIRE = { x: 11, y: 11, r: 5 };   // campfire, plot coordinates

export const ITEMS = {
  wood:     { name: "Wood wall", cost: 5, hp: 150, solid: true, drag: true, top: 1.0, info: "Cheap. Blocks the dead until they smash it or climb over. Too thin to stand on." },
  concrete: { name: "Concrete", cost: 14, hp: 500, solid: true, drag: true, top: 1.15, perch: true, info: "Over three times as tough as wood. Survivors can stand on it, but it is low." },
  wire:     { name: "Barbed wire", cost: 6, hp: 260, trap: true, drag: true, info: "Slows them to a third and cuts them. Wears out." },
  spikes:   { name: "Spike trap", cost: 10, hp: 480, trap: true, drag: true, info: "Hurts everything that walks over it. Wears out." },
  mine:     { name: "Landmine", cost: 12, hp: 1, trap: true, info: "One big blast. Also hurts your own walls." },
  bomb:     { name: "Land bomb", cost: 45, hp: 1, trap: true, from: 5, blast: 2.6, dmg: 300, wall: 90, info: "Buried, so the dead walk right over it. The survivors set it off when enough of them stand on it. From day 5." },
  light:    { name: "Floodlight", cost: 25, hp: 70, solid: true, top: 1.9, r: 7, info: "Survivors only see 4 tiles in the dark. This lights 7." },
  platform: { name: "Platform", cost: 30, hp: 650, solid: true, top: 1.7, perch: true, boost: 1.15, info: "One survivor stands on top: 15% more range. A pile of the dead can reach it." },
  tower:    { name: "Watchtower", cost: 60, hp: 800, solid: true, top: 2.6, perch: true, boost: 1.35, info: "One survivor on top: 35% more range, and it takes a far bigger pile to reach." },
  turret:   { name: "Auto turret", cost: 100, hp: 160, solid: true, top: 0.9, range: 7, dmg: 13, rate: 2.4, ammo: 0.5, info: "Shoots by itself. Uses your ammo." },
};
export const GUNS = {
  pistol:   { name: "Pistol", cost: 0, dmg: 15, rate: 1.2, range: 6, ammo: 1 },
  shotgun:  { name: "Shotgun", cost: 30, dmg: 26, rate: 0.6, range: 4.5, ammo: 2, spread: 4 },
  smg:      { name: "SMG", cost: 45, dmg: 10, rate: 4.8, range: 6, ammo: 0.5 },
  rifle:    { name: "Rifle", cost: 50, dmg: 65, rate: 0.6, range: 10, ammo: 2, pierce: 2, big: true },
  flamer:   { name: "Flamethrower", cost: 80, dmg: 9, rate: 3, range: 4, ammo: 1, cone: true },
  launcher: { name: "Grenade launcher", cost: 110, dmg: 80, rate: 0.27, range: 8.5, ammo: 6, blast: 1.7, big: true },
};
export const ZOMBIES = {
  walker:  { name: "Walker", hp: 60, speed: 0.7, wall: 10, pts: 1 },
  runner:  { name: "Runner", hp: 42, speed: 1.9, wall: 9, pts: 1.4 },
  bloater: { name: "Bloater", hp: 120, speed: 0.6, wall: 8, pts: 2.6, blast: 1.7, blastDmg: 170 },
  brute:   { name: "Brute", hp: 520, speed: 0.55, wall: 65, pts: 6 },
};
export const CAST = ["Ada", "Boone", "Cass", "Duke"];
export const AMMO = { cost: 15, rounds: 200 };
// Everyone starts with the same kit on the same empty lot. What they do with it is up to them.
export const START = { scrap: 200, ammo: 300, kit: { wood: 48, concrete: 4, wire: 8, spikes: 4, mine: 2, bomb: 0, light: 3, platform: 0, tower: 1, turret: 0 } };
export const PREP = 1000;      // rules 2 and 3: scrap on day 1, for one big building day before the first night
export const STAMINA = 3.5;
// Piling up: the dead that press against a structure stand on each other. How many fit in each layer of a pile on one tile, how tall
// a layer is, how far a grab reaches above their feet, and how much each body on the ground raises the next pile.
// How far the dead will walk around before they smash instead: one extra tile for every this many health in the way.
export const DETOUR = { walk: 5, brute: 40 };
export const PILE = { layers: [3, 2, 2, 1, 1, 1], step: 0.45, reach: 0.9, step_up: 0.3, body: 0.05, bodyMax: 0.7, grab: 0.8 };
// Land bombs: the crate everyone finds on the day they unlock, and how many of the dead must be in range before the survivors press the button.
// Rules 2: smashers (brutes) hit in big swings that grow stronger every day. Rules 1 (the first recorded games) keep the old steady damage.
export const SMASH = { from: 4, hit: 60, grow: 8, every: 1 };
export const smashHit = day => SMASH.hit + SMASH.grow * Math.max(0, day - SMASH.from);
export const BOMB = { gift: 2, trigger: 6, brute: 4 };
// Reinforcing a platform or tower: metal plates and spikes, up to three levels on each.
export const PLATE = { cost: 25, levels: 3, hp: 0.6, spikes: 10 };
// Building a platform or tower taller: extra floors under the survivor. A taller one is as easy to smash as before.
export const RAISE = { cost: 30, floors: 2, up: 0.9, boost: 0.1 };
export const topOf = t => (ITEMS[t.kind].top || 0) + (t.floors || 0) * RAISE.up;
// What is left of the old fort: its four concrete corners still stand, 15 x 15 tiles from corner to corner.
export const RUINS = [[4, 1], [18, -1]].flatMap(([x, a]) => [[4, 1], [18, -1]].flatMap(([y, b]) => [[x, y], [x + a, y], [x + 2 * a, y], [x, y + b], [x, y + 2 * b]]));
export const POSTS = [[9, 9], [13, 9], [9, 13], [13, 13]];     // four platforms stand here at the start, one survivor on each
export const income = day => 150 + 15 * day;      // scrap found each morning from day 2 on
export const SIDES = ["north", "east", "south", "west"];

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const idx = (x, y) => y * N + x;
const inPlot = (x, y) => x >= 0 && y >= 0 && x < PLOT && y < PLOT;
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

// Things that stand around the plot: [kind, x, y, w, h, rotation]. They block the dead, nothing else.
export const SCENERY = [
  ["house", 3, 3, 4, 3, 0], ["house", 20, 3, 4, 3, 0], ["house", 29, 2, 4, 3, 0], ["house", 38, 4, 4, 3, 0], ["house", 47, 3, 4, 3, 0],
  ["house", 2, 13, 3, 4, 1], ["house", 2, 23, 3, 4, 1], ["house", 2, 33, 3, 4, 1], ["house", 48, 13, 3, 4, 3], ["house", 50, 23, 3, 4, 3], ["house", 48, 33, 3, 4, 3],
  ["house", 3, 50, 4, 3, 2], ["house", 19, 51, 4, 3, 2], ["house", 29, 50, 4, 3, 2], ["house", 38, 51, 4, 3, 2], ["house", 48, 50, 4, 3, 2],
  ["car", 10, 20, 1, 2, 0], ["car", 11, 32, 1, 2, 0], ["car", 23, 44, 2, 1, 1], ["car", 38, 45, 2, 1, 1], ["car", 10, 6, 1, 2, 0], ["car", 43, 11, 2, 1, 1],
];

export function newGame(seed = 1, rules = 1) {
  const g = {
    seed, rules, day: 1, phase: "day", scrap: rules > 1 ? PREP : START.scrap, ammo: START.ammo, stock: { ...START.kit }, t: 0, clock: 0, kills: 0, nextId: 1,
    grid: new Array(N * N).fill(null), rock: new Uint8Array(N * N), things: [], zombies: [], events: [], survivors: [], log: [], over: false,
    rand: rng(seed * 7919 + 17), lit: new Uint8Array(N * N), bodies: new Float32Array(N * N), fieldA: null, fieldB: null, fieldT: 0, nightStats: null,
  };
  for (const [, x, y, w, h] of SCENERY) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g.rock[idx(x + i, y + j)] = 1;
  g.rock[idx(OFF + FIRE.x, OFF + FIRE.y)] = 1;
  for (const [x, y] of RUINS) put(g, "concrete", x, y);
  const spots = POSTS; for (const [x, y] of spots) put(g, "platform", x, y);
  g.survivors = CAST.map((name, i) => ({ name, i, px: spots[i][0], py: spots[i][1], x: OFF + spots[i][0] + .5, y: OFF + spots[i][1] + .5, gun: "pistol", state: "ok", cd: 0, stamina: STAMINA, kills: 0, contact: 0, face: 0, stun: 0 }));
  relight(g);
  return g;
}
// A daytime state as plain JSON (undo, autosave). Nights reseed themselves from seed + day, so nothing else is needed.
const KEEP = ["seed", "rules", "day", "scrap", "ammo", "clock", "kills", "nextId", "stock", "things", "survivors", "log", "nightStats"];
export const save = g => JSON.stringify(Object.fromEntries(KEEP.map(k => [k, g[k]])));
export function load(json) { const o = JSON.parse(json), g = newGame(o.seed, o.rules || 1); Object.assign(g, o); g.grid.fill(null); for (const t of g.things) g.grid[idx(t.x, t.y)] = t; relight(g); return g; }
export const at = (g, px, py) => inPlot(px, py) ? g.grid[idx(px + OFF, py + OFF)] : null;
export const alive = g => g.survivors.filter(s => s.state === "ok");

const who_ = (g, who) => { const w = String(who).toLowerCase(); return g.survivors.find(s => s.name.toLowerCase() === w || s.name[0].toLowerCase() === w); };   // a full name or the map letter

// ---- waves -----------------------------------------------------------------
export function forecast(g, day = g.day) {
  const r = rng(g.seed * 1009 + day * 97), sides = SIDES.slice();
  for (let i = 3; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [sides[i], sides[j]] = [sides[j], sides[i]]; }
  const nSides = day < 3 ? 1 : day < 5 ? 2 : day < 8 ? 3 : 4;
  let pts = Math.round(14 + 9 * day + 2.4 * day * day);
  const count = { walker: 0, runner: 0, bloater: 0, brute: 0 };
  if (day >= 4) count.brute = Math.floor((day - 2) / 2);
  if (day >= 3) count.bloater = day - 2;
  if (day >= 2) count.runner = Math.floor(pts * (0.12 + 0.02 * Math.min(day, 9)));
  pts -= count.brute * 6 + count.bloater * 2.6 + count.runner * 1.4;
  count.walker = Math.max(6, Math.round(pts));
  return { day, sides: sides.slice(0, nSides), count, total: count.walker + count.runner + count.bloater + count.brute, tough: day > 5 ? 1 + 0.08 * (day - 5) : 1 };
}

// ---- building (daytime) ----------------------------------------------------
export function canPlace(g, item, px, py) {
  if (!ITEMS[item]) return "unknown item";
  if (ITEMS[item].from > g.day) return `${item} is not available before day ${ITEMS[item].from}`;
  if (!inPlot(px, py)) return "outside the plot";
  if (px === FIRE.x && py === FIRE.y) return "the campfire is there";
  if (at(g, px, py)) return "tile already has a " + at(g, px, py).kind;
  if (ITEMS[item].solid && !ITEMS[item].perch && g.survivors.some(s => s.state === "ok" && s.px === px && s.py === py)) return "a survivor is standing there";
  if (!(g.stock[item] > 0) && g.scrap < ITEMS[item].cost) return "not enough scrap";
  return null;
}
export function place(g, item, px, py) {
  const err = canPlace(g, item, px, py); if (err) return err;
  if (g.stock[item] > 0) g.stock[item]--; else g.scrap -= ITEMS[item].cost;     // the kit first, then scrap
  put(g, item, px, py); if (item === "light") relight(g);
  return null;
}
function put(g, item, px, py) { const t = { id: g.nextId++, kind: item, px, py, x: px + OFF, y: py + OFF, hp: ITEMS[item].hp, max: ITEMS[item].hp, cd: 0, face: 0 }; if (item === "bomb") t.trigger = BOMB.trigger; g.grid[idx(t.x, t.y)] = t; g.things.push(t); }
export function canReinforce(g, px, py) {
  const t = at(g, px, py); if (!t || (t.kind !== "platform" && t.kind !== "tower")) return "only a platform or tower can be reinforced";
  if ((t.lvl || 0) >= PLATE.levels) return "already fully reinforced"; if (g.scrap < PLATE.cost) return "not enough scrap"; return null;
}
export function reinforce(g, px, py) {
  const err = canReinforce(g, px, py); if (err) return err; const t = at(g, px, py), more = ITEMS[t.kind].hp * PLATE.hp;
  g.scrap -= PLATE.cost; t.lvl = (t.lvl || 0) + 1; t.max += more; t.hp += more; return null;
}
export function canRaise(g, px, py) {
  const t = at(g, px, py); if (!t || (t.kind !== "platform" && t.kind !== "tower")) return "only a platform or tower can be made taller";
  if ((t.floors || 0) >= RAISE.floors) return "already as tall as it gets"; if (g.scrap < RAISE.cost) return "not enough scrap"; return null;
}
export function raise(g, px, py) { const err = canRaise(g, px, py); if (err) return err; g.scrap -= RAISE.cost; const t = at(g, px, py); t.floors = (t.floors || 0) + 1; return null; }
const extras = t => (t.lvl || 0) * PLATE.cost + (t.floors || 0) * RAISE.cost;
export function remove(g, px, py) {           // undamaged things go back into the kit, damaged ones are broken down for scrap
  const t = at(g, px, py); if (!t) return "nothing there"; const up = g.survivors.find(s => s.state === "ok" && s.px === px && s.py === py); if (up) return up.name + " is standing on it";
  g.scrap += Math.floor(extras(t) * 0.5 * t.hp / t.max);
  if (t.hp >= t.max) g.stock[t.kind]++; else g.scrap += Math.floor(ITEMS[t.kind].cost * 0.5 * t.hp / t.max); drop(g, t); return null;
}
function drop(g, t) { g.grid[idx(t.x, t.y)] = null; const i = g.things.indexOf(t); if (i >= 0) g.things.splice(i, 1); if (t.kind === "light") relight(g); }
export function moveSurvivor(g, who, px, py) {
  const s = typeof who === "number" ? g.survivors[who] : who_(g, who);
  if (!s) return "no survivor called " + who; if (s.state !== "ok") return s.name + " is gone";
  if (!inPlot(px, py)) return "outside the plot"; if (px === FIRE.x && py === FIRE.y) return "the campfire is there";
  const t = at(g, px, py); if (!t || !ITEMS[t.kind].perch) return t ? "nobody can stand on a " + t.kind : "nothing to stand on there (survivors stand on a platform, tower or concrete)";
  if (g.survivors.some(o => o !== s && o.state === "ok" && o.px === px && o.py === py)) return "another survivor is there";
  s.px = px; s.py = py; s.x = px + OFF + .5; s.y = py + OFF + .5; return null;
}
export function buyGun(g, who, gun) {
  const s = typeof who === "number" ? g.survivors[who] : who_(g, who);
  if (!s) return "no survivor called " + who; if (s.state !== "ok") return s.name + " is gone"; if (!GUNS[gun]) return "unknown gun"; if (s.gun === gun) return null;
  if (g.scrap < GUNS[gun].cost) return "not enough scrap"; g.scrap -= GUNS[gun].cost; s.gun = gun; return null;
}
export function buyAmmo(g, packs = 1) { packs = Math.floor(packs); if (!(packs > 0)) return "bad amount"; if (g.scrap < AMMO.cost * packs) return "not enough scrap"; g.scrap -= AMMO.cost * packs; g.ammo += AMMO.rounds * packs; return null; }
export const repairCost = t => t.hp >= t.max ? 0 : Math.ceil((ITEMS[t.kind].cost + extras(t)) * 0.5 * (1 - t.hp / t.max));
export function repairAll(g) {
  let spent = 0; const list = g.things.filter(t => t.hp < t.max).sort((a, b) => a.hp / a.max - b.hp / b.max || a.id - b.id);
  for (const t of list) { const c = repairCost(t); if (c <= g.scrap) { g.scrap -= c; spent += c; t.hp = t.max; } }
  return spent;
}
// One action from a player, an AI or a replay. Returns an error text or null.
//   ["build", item, x1, y1, x2?, y2?]  ["remove", x, y]  ["move", name, x, y]  ["gun", name, gun]  ["ammo", packs]  ["repair"]
//   ["trigger", x, y, n]  (land bomb: set it off when n of the dead are in its blast)
//   ["reinforce", x, y]  (platform or tower: one more level of plates and spikes)
//   ["raise", x, y]  (platform or tower: one more floor)
export function act(g, a) {
  if (g.phase !== "day" || g.over) return "it is not daytime";
  const [op, p, q, r, s, t] = a;
  if (g.rules > 2) {      // a tile must be two whole numbers; older games rounded or read a missing one as 0
    const c = op === "build" ? [q, r, ...(s == null ? [] : [s]), ...(t == null ? [] : [t])] : op === "move" ? [q, r] : ["trigger", "reinforce", "raise", "remove"].includes(op) ? [p, q] : [];
    if (c.some(v => v == null || v === "" || !Number.isInteger(Number(v)))) return "a tile needs whole numbers for x and y";
  }
  if (op === "build") {
    if (!ITEMS[p]) return "unknown item " + p;
    const x1 = q | 0, y1 = r | 0, x2 = s == null ? x1 : s | 0, y2 = t == null ? y1 : t | 0, n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    if (n > PLOT) return "line leaves the plot"; if (x1 !== x2 && y1 !== y2) return "lines must be straight, along x or y";
    let bad = null, ok = 0; for (let i = 0; i <= n; i++) { const e = place(g, p, x1 + Math.sign(x2 - x1) * i, y1 + Math.sign(y2 - y1) * i); if (e) bad = bad || `${e} at (${x1 + Math.sign(x2 - x1) * i},${y1 + Math.sign(y2 - y1) * i})`; else ok++; }
    return bad ? `${ok} of ${n + 1} built; ${bad}` : null;
  }
  if (op === "trigger") { const b = at(g, p | 0, q | 0), n = Math.floor(r); if (!b || b.kind !== "bomb") return "no bomb there"; if (!(n >= 1 && n <= 200)) return "bad number"; b.trigger = n; return null; }
  if (op === "reinforce") return reinforce(g, p | 0, q | 0);
  if (op === "raise") return raise(g, p | 0, q | 0);
  if (op === "remove") return remove(g, p | 0, q | 0);
  if (op === "move") return moveSurvivor(g, p, q | 0, r | 0);
  if (op === "gun") return buyGun(g, p, q);
  if (op === "ammo") return buyAmmo(g, p);
  if (op === "repair") { repairAll(g); return null; }
  return "unknown action " + op;
}

// ---- light -----------------------------------------------------------------
export function relight(g) {
  g.lit.fill(0); const spots = [[OFF + FIRE.x, OFF + FIRE.y, FIRE.r]];
  for (const t of g.things) if (t.kind === "light") spots.push([t.x, t.y, ITEMS.light.r]);
  for (const [cx, cy, r] of spots) for (let y = Math.max(0, cy - r); y <= Math.min(N - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(N - 1, cx + r); x++) if (dist2(x, y, cx, cy) <= r * r + 0.5) g.lit[idx(x, y)] = 1;
  g.litVersion = (g.litVersion || 0) + 1;
}
const isLit = (g, x, y) => { const cx = x | 0, cy = y | 0; return cx >= 0 && cy >= 0 && cx < N && cy < N && g.lit[idx(cx, cy)] === 1; };

// ---- paths -----------------------------------------------------------------
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
const solidAt = (g, i) => g.rock[i] === 1 || (g.grid[i] !== null && !!ITEMS[g.grid[i].kind].solid);
function field(g, perHp) {     // cheapest way to the nearest survivor, where walls cost the time it takes to chew through
  const D = new Float64Array(N * N).fill(1e9), hk = [], hv = [];
  const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; } return v; };
  for (const s of g.survivors) if (s.state === "ok" || s.state === "bitten") { const i = idx(Math.min(N - 1, Math.max(0, s.x | 0)), Math.min(N - 1, Math.max(0, s.y | 0))); D[i] = 0; push(0, i); }
  const done = new Uint8Array(N * N);
  while (hk.length) {
    const i = pop(); if (done[i]) continue; done[i] = 1; const x = i % N, y = (i / N) | 0, t = g.grid[i];
    const here = t && ITEMS[t.kind].solid ? t.hp * perHp : 0;      // cost of entering this tile from outside
    for (const [dx, dy, c] of DIRS) {
      const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= N || b >= N) continue; const j = idx(a, b); if (g.rock[j] || done[j]) continue;
      if (dx && dy && (solidAt(g, idx(a, y)) || solidAt(g, idx(x, b)) || solidAt(g, i) || solidAt(g, j))) continue;
      const nd = D[i] + c + here; if (nd < D[j]) { D[j] = nd; push(nd, j); }
    }
  }
  return D;
}

// The way in, as a zombie from the middle of each side would walk it with the fort as it stands: how far, and what it would smash on the way.
export function routes(g, sides = SIDES) {
  const F = field(g, 1 / DETOUR.walk), m = OFF + (PLOT >> 1), out = {}; if (!alive(g).length) return out;
  for (const side of sides) {
    let [x, y] = { north: [m, OFF - 3], south: [m, OFF + PLOT + 2], west: [OFF - 3, m], east: [OFF + PLOT + 2, m] }[side], walk = 0; const path = [[x, y]], smash = [];
    for (let n = 0; n < 400 && F[idx(x, y)] > 0; n++) {
      let bv = 1e9, bx = x, by = y, bc = 0; for (const [dx, dy, c] of DIRS) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= N || b >= N) continue; const j = idx(a, b); if (g.rock[j] || (dx && dy && (solidAt(g, idx(a, y)) || solidAt(g, idx(x, b)) || solidAt(g, j)))) continue; const t = g.grid[j], v = F[j] + c + (t && ITEMS[t.kind].solid ? t.hp / DETOUR.walk : 0); if (v < bv) { bv = v; bx = a; by = b; bc = c; } }
      if (bx === x && by === y) break; x = bx; y = by; const t = g.grid[idx(x, y)]; path.push([x, y]); walk += bc; if (t && ITEMS[t.kind].solid && F[idx(x, y)] > 0) smash.push([t.kind, x - OFF, y - OFF]);
    }
    out[side] = { path, walk: Math.round(walk), smash };
  }
  return out;
}

// how much health a smasher counts as one tile of walking: the harder it hits, the less it walks around
const bruteDetour = g => g.rules > 1 ? DETOUR.brute * smashHit(g.day) / SMASH.hit : DETOUR.brute;
// ---- night -----------------------------------------------------------------
export function startNight(g) {
  if (g.phase !== "day" || g.over) return; const f = forecast(g), r = rng(g.seed * 7919 + g.day * 131); g.rand = r;
  g.phase = "night"; g.t = 0; g.zombies = []; g.wave = f; g.queue = [];
  g.bodies.fill(0); g.press = null; g.fuse = 0; for (const s of g.survivors) { s.climb = 0; s.stamina = STAMINA; s.contact = 0; s.cd = 0; s.stun = 0; }
  const span = 34 + Math.min(30, f.day * 3);
  for (const kind of ["walker", "runner", "bloater", "brute"]) for (let i = 0; i < f.count[kind]; i++) {
    const pulse = Math.floor(r() * 4) / 4; let t = 1 + (pulse + r() * 0.22) * span; if (kind === "brute") t += span * 0.2;
    g.queue.push({ t, kind, side: f.sides[Math.floor(r() * f.sides.length)], u: r() });
  }
  g.queue.sort((a, b) => a.t - b.t);
  g.nightStats = { day: g.day, kills: 0, lost: {}, damage: {}, shots: 0, bitten: [], dry: false, scrapUnspent: g.scrap }; g.fieldT = 0; for (const t of g.things) if (t.kind === "bomb") t.near = 0;
}
function spawn(g, kind, x, y, hp, r = g.rand) {
  const Z = ZOMBIES[kind], tough = g.wave ? g.wave.tough : 1;
  const z = { id: g.nextId++, kind, x, y, hp: hp || Z.hp * tough, max: hp || Z.hp * tough, speed: Z.speed * (0.85 + r() * 0.3), ox: r() * .5 - .25, oy: r() * .5 - .25, face: 0, burn: 0, atk: 0, hit: 0, look: Math.floor(r() * 1000), slow: 0, h: 0 };
  g.zombies.push(z); return z;
}
function spawnFromSide(g, q) {
  // spread over the middle of that map edge, stepping aside if a house is there
  const u = 6 + q.u * (N - 12); let x, y;
  for (let d = 4.6; d > 0; d -= 1) { if (q.side === "north") { x = u; y = d; } else if (q.side === "south") { x = u; y = N - d; } else if (q.side === "west") { x = d; y = u; } else { x = N - d; y = u; } if (!g.rock[idx(x | 0, y | 0)]) break; }
  spawn(g, q.kind, x, y);
}
const hurtThing = (g, t, d) => {
  if (t.hp <= 0 || t.kind === "bomb") return; t.hp -= d; const s = g.nightStats; s.damage[t.kind] = (s.damage[t.kind] || 0) + d;
  if (t.hp <= 0) {
    s.lost[t.kind] = (s.lost[t.kind] || 0) + 1; drop(g, t); g.events.push({ e: "break", kind: t.kind, x: t.x + .5, y: t.y + .5, id: t.id, look: t.id }); g.fieldT = 0;
    if (ITEMS[t.kind].perch) for (const v of g.survivors) if ((v.state === "ok" || v.state === "bitten") && (v.x | 0) === t.x && (v.y | 0) === t.y) { v.stun = 1.2; g.events.push({ e: "fall", name: v.name, x: v.x, y: v.y }); }
  }
};
function blast(g, x, y, r, dmg, by, wallDmg) {
  g.events.push({ e: "boom", x, y, r });
  for (const z of g.zombies) if (z.hp > 0) { const d2 = dist2(z.x, z.y, x, y); if (d2 < r * r) hurtZombie(g, z, dmg * (1 - 0.5 * Math.sqrt(d2) / r), by); }
  if (wallDmg) for (const t of g.things.slice()) { const d2 = dist2(t.x + .5, t.y + .5, x, y); if (d2 < (r + .3) * (r + .3)) hurtThing(g, t, wallDmg * (1 - 0.5 * Math.sqrt(d2) / (r + .3))); }
}
function hurtZombie(g, z, d, by) {
  if (z.hp <= 0) return; z.hp -= d; z.hit = 0.12;
  if (z.hp <= 0) {
    g.kills++; g.nightStats.kills++; { const i = idx(Math.min(N - 1, z.x | 0), Math.min(N - 1, z.y | 0)); g.bodies[i] = Math.min(PILE.bodyMax, g.bodies[i] + PILE.body * (z.kind === "brute" ? 4 : 1)); } if (by) by.kills = (by.kills || 0) + 1; g.events.push({ e: "die", kind: z.kind, x: z.x, y: z.y, id: z.id, h: z.h, face: z.face, look: z.look, who: z.who, by: by && by.name });
    if (z.kind === "bloater") blast(g, z.x, z.y, ZOMBIES.bloater.blast, 45, by, ZOMBIES.bloater.blastDmg);
  }
}
export const perchOf = (g, s) => { const t = g.grid[idx(s.x | 0, s.y | 0)]; return t && ITEMS[t.kind].perch ? t : null; };
const topAt = (g, i) => { const t = g.grid[i]; return t && ITEMS[t.kind].solid ? topOf(t) : 0; };
const taken = (g, t, but) => g.survivors.some(s => s !== but && (s.state === "ok" || s.state === "bitten") && (s.x | 0) === t.x && (s.y | 0) === t.y);
const clear = (g, ax, ay, bx, by) => {   // no wall between two nearby points
  for (let i = 1; i < 6; i++) { const x = ax + (bx - ax) * i / 6, y = ay + (by - ay) * i / 6; if (solidAt(g, idx(x | 0, y | 0))) return false; } return true;
};
function pickTarget(g, x, y, range, big, eyes) {
  let best = null, bs = 1e9; const r2 = range * range;
  for (const z of g.zombies) { if (z.hp <= 0) continue; const d2 = dist2(z.x, z.y, x, y); if (d2 > r2) continue; if (d2 > eyes * eyes && !isLit(g, z.x, z.y)) continue;
    let sc = Math.sqrt(d2); if (big) sc -= z.max > 100 ? 3 : 0; if (sc < bs) { bs = sc; best = z; } }
  return best;
}
function shoot(g, s, gun, range, eyes) {
  const z = pickTarget(g, s.x, s.y, range, gun.big, eyes); if (!z) return false;
  const dx = z.x - s.x, dy = z.y - s.y, d = Math.sqrt(dx * dx + dy * dy) || 1; s.face = Math.atan2(dx, dy);
  if (g.ammo < gun.ammo) {        // out of rounds: swing whatever is in your hands
    if (!g.nightStats.dry) { g.nightStats.dry = true; g.events.push({ e: "dry" }); }
    if (s.name && d < 1.5) { hurtZombie(g, z, 16, s); s.cd = 0.8; g.events.push({ e: "swing", x: s.x, y: s.y, name: s.name }); return true; } return false;
  }
  g.ammo -= gun.ammo; g.nightStats.shots++; s.cd = 1 / gun.rate + (g.rules > 2 && s.cd < 0 && s.cd > -DT ? s.cd : 0);   // rules 3: what is left of a step counts, so a gun really fires at its listed rate
 
  const kind = gun.blast ? "launcher" : gun.cone ? "flamer" : gun.spread ? "shotgun" : gun.pierce ? "rifle" : s.kind === "turret" ? "turret" : gun === GUNS.smg ? "smg" : "pistol";
  g.events.push({ e: "shot", gun: kind, x: s.x, y: s.y, tx: z.x, ty: z.y, name: s.name, id: s.id, up: s.up || 0, th: z.h });
  const nx = dx / d, ny = dy / d;
  if (gun.blast) blast(g, z.x, z.y, gun.blast, gun.dmg, s, 0);
  else if (gun.cone || gun.spread) { let n = 0; for (const o of g.zombies) { if (o.hp <= 0) continue; const ax = o.x - s.x, ay = o.y - s.y, l = Math.sqrt(ax * ax + ay * ay) || 1; if (l > range || (ax * nx + ay * ny) / l < (gun.cone ? 0.9 : 0.93)) continue; hurtZombie(g, o, gun.dmg * (gun.spread ? 1.6 - l / range : 1), s); if (gun.cone) o.burn = 2; if (gun.spread && ++n >= gun.spread) break; } }
  else if (gun.pierce) { const line = []; for (const o of g.zombies) { if (o.hp <= 0) continue; const ax = o.x - s.x, ay = o.y - s.y, al = ax * nx + ay * ny; if (al < 0 || al > range) continue; const off = Math.abs(ax * ny - ay * nx); if (o === z || off < 0.35) line.push([al, o]); } line.sort((a, b) => a[0] - b[0]); for (const [, o] of line.slice(0, gun.pierce)) hurtZombie(g, o, gun.dmg, s); }
  else hurtZombie(g, z, gun.dmg, s);
  return true;
}

const bombLoad = (g, t) => { const r = ITEMS.bomb.blast; let n = 0; for (const z of g.zombies) if (z.hp > 0 && dist2(z.x, z.y, t.x + .5, t.y + .5) < r * r * (g.rules > 2 ? 1 : .8)) n += z.kind === "brute" ? BOMB.brute : 1; return n; };
function detonate(g, t) { const B = ITEMS.bomb, k = g.kills; g.fuse = .5; drop(g, t); g.nightStats.lost.bomb = (g.nightStats.lost.bomb || 0) + 1; const ev = { e: "bomb", x: t.x + .5, y: t.y + .5 }; g.events.push(ev); blast(g, t.x + .5, t.y + .5, B.blast, B.dmg * (g.wave ? g.wave.tough : 1), null, B.wall); const n = g.kills - k; g.nightStats.bombed = (g.nightStats.bombed || 0) + n; ev.n = n; }

export function step(g) {
  if (g.phase !== "night") return; const dt = DT; g.t += dt; g.clock += dt;
  while (g.queue.length && g.queue[0].t <= g.t) spawnFromSide(g, g.queue.shift());
  g.fieldT -= dt; if (g.fieldT <= 0 || !g.fieldA) { g.fieldA = field(g, 1 / DETOUR.walk); g.fieldB = field(g, 1 / bruteDetour(g)); g.fieldT = 0.6; }

  // survivors
  for (const s of g.survivors) {
    if (s.state === "bitten") { s.turn -= dt; if (s.turn <= 0) { s.state = "turned"; g.events.push({ e: "turn", name: s.name, x: s.x, y: s.y }); const z = spawn(g, "runner", s.x, s.y, 110, g.rules > 2 ? rng(g.seed * 6007 + g.day * 41 + s.i) : g.rand);   // rules 3: its own dice, so a lost survivor does not change who comes next
      z.who = s.name; z.speed = 1.9; z.h = s.up || 0; g.fieldT = 0; continue; } }
    else if (s.state !== "ok") continue;
    s.cd -= dt; if (s.stun > 0) { s.stun -= dt; continue; }
    const tw = perchOf(g, s), gun = GUNS[s.gun]; s.up = tw ? topOf(tw) : 0; s.moving = false;
    let near = null, nd = 1e9; for (const z of g.zombies) { if (z.hp <= 0) continue; const d = dist2(z.x, z.y, s.x, s.y); if (d < nd) { nd = d; near = z; } }
    if (!tw) {        // knocked off: make for the nearest free structure and climb, dodging what is close
      let goal = null, gd = 1e9; for (const t of g.things) if (ITEMS[t.kind].perch && !taken(g, t, s)) { let d = Math.sqrt(dist2(t.x + .5, t.y + .5, s.x, s.y)); for (const z of g.zombies) if (z.hp > 0 && dist2(z.x, z.y, t.x + .5, t.y + .5) < 2.5) d += .7; if (d < gd) { gd = d; goal = t; } }
      const danger = near && nd < 2.0 * 2.0 && near.h < .6 && clear(g, s.x, s.y, near.x, near.y), gx = goal ? goal.x + .5 - s.x : 0, gy = goal ? goal.y + .5 - s.y : 0, gl = Math.sqrt(gx * gx + gy * gy) || 1;
      if (goal && gl < 1.25) { s.climb += dt; s.moving = true; if (s.climb > .7) { s.x = goal.x + .5; s.y = goal.y + .5; s.climb = 0; s.contact = 0; g.fieldT = 0; g.events.push({ e: "climb", name: s.name, x: s.x, y: s.y }); continue; } }
      else {
        s.climb = 0; let bx = 0, by = 0, bs = -1e9;
        if (danger || goal) for (let k = 0; k < 8; k++) { const [dx, dy, c] = DIRS[k], X = s.x + dx / c * .5, Y = s.y + dy / c * .5; if (X < 1 || Y < 1 || X > N - 1 || Y > N - 1 || solidAt(g, idx(X | 0, Y | 0)) || solidAt(g, idx(X | 0, s.y | 0)) || solidAt(g, idx(s.x | 0, Y | 0))) continue; let sc = goal ? (dx * gx + dy * gy) / c / gl * .8 : 0; for (const z of g.zombies) if (z.hp > 0) { const d2 = dist2(z.x, z.y, X, Y); if (d2 < 16) sc -= 1 / (d2 + .1); } if (sc > bs) { bs = sc; bx = dx / c; by = dy / c; } }
        const v = (s.stamina > 0 ? 2.3 : 0.9) * dt; if (danger) s.stamina -= dt; if (bs > -1e9) { s.x += bx * v; s.y += by * v; s.moving = true; }
      }
    } else s.stamina = Math.min(STAMINA, s.stamina + dt * .25);
    if (s.cd <= 0) shoot(g, s, gun, gun.range * (tw ? (ITEMS[tw.kind].boost || 1) + (tw.floors || 0) * RAISE.boost : 1), BLIND_RANGE);
    // teeth
    // On a structure only a zombie high enough on the pile can grab.
    let reach = false; if (tw) { for (const z of g.zombies) if (z.hp > 0 && dist2(z.x, z.y, s.x, s.y) < 1.15 && z.h + PILE.reach * (z.kind === "brute" ? 1.4 : 1) >= s.up) { reach = true; near = z; break; } } else reach = !!near && nd < .62 && near.h < .6 && clear(g, s.x, s.y, near.x, near.y);
    s.held = reach;
    if (reach) { s.contact += dt; if (s.contact > (tw ? PILE.grab : .4) && s.state === "ok") { s.state = "bitten"; s.turn = TURN_TIME; s.bittenAt = { day: g.day, t: g.t, clock: g.clock }; near.atk = .4; g.nightStats.bitten.push(s.name); g.events.push({ e: "bite", name: s.name, x: s.x, y: s.y, up: s.up, by: near.kind }); g.log.push({ day: g.day, t: +g.t.toFixed(1), what: "bitten", name: s.name }); } } else s.contact = Math.max(0, s.contact - dt);
  }
  // turrets
  for (const t of g.things.slice()) if (t.kind === "turret") { t.cd -= dt; if (t.cd <= 0) { const o = { x: t.x + .5, y: t.y + .5, kind: "turret", id: t.id, cd: g.rules > 2 ? t.cd : 0, kills: t.kills || 0 }; if (shoot(g, o, ITEMS.turret, ITEMS.turret.range, BLIND_RANGE)) t.face = o.face; t.cd = o.cd; t.kills = o.kills; } }

  // land bombs: one goes off at a time, so two do not waste themselves on the same crowd
  if (g.rules > 2 && alive(g).length) for (const t of g.things) if (t.kind === "bomb") t.near = Math.max(t.near || 0, bombLoad(g, t));      // rules 3: counted every step, also while another bomb goes off
  g.fuse = Math.max(0, (g.fuse || 0) - dt); if (!g.fuse && alive(g).length) for (const t of g.things) if (t.kind === "bomb") { const n = bombLoad(g, t); if (n > (t.near || 0)) t.near = n; if (t.press || n >= t.trigger) { detonate(g, t); break; } }   // near = the most it had in range that night, for the report

  // the dead
  const cells = new Map(); for (const z of g.zombies) if (z.hp > 0) { const k = idx(z.x | 0, z.y | 0); const c = cells.get(k); if (c) c.push(z); else cells.set(k, [z]); }
  const before = g.press || new Map(), press = g.press = new Map();      // how many are already pressing on each tile this step
  for (const z of g.zombies) {
    if (z.hp <= 0) continue; if (z.hit > 0) z.hit -= dt; if (z.burn > 0) { z.burn -= dt; hurtZombie(g, z, 9 * dt, null); if (z.hp <= 0) continue; }
    const Z = ZOMBIES[z.kind], cx = Math.min(N - 1, z.x | 0), cy = Math.min(N - 1, z.y | 0), ci = idx(cx, cy); let sp = z.speed; z.atk = Math.max(0, z.atk - dt); z.slow = 0;
    const tr = g.grid[ci], floor = topAt(g, ci) || g.bodies[ci], blocked = i => g.rock[i] === 1 || topAt(g, i) > z.h + PILE.step_up; let rise = floor;
    const settle = () => { z.h = z.h < rise ? Math.min(rise, z.h + 1.1 * dt) : Math.max(rise, z.h - 5 * dt); };
    if (tr && tr.hp > 0 && z.h < .5) {
      if (tr.kind === "wire") { sp *= .35; z.slow = 1; const d = 5 * dt; hurtZombie(g, z, d, null); hurtThing(g, tr, (z.kind === "brute" ? 5 : 1.3) * d); }
      else if (tr.kind === "spikes") { const d = 20 * dt; hurtZombie(g, z, d, null); hurtThing(g, tr, d); }
      else if (tr.kind === "mine") { tr.hp = 0; g.nightStats.lost.mine = (g.nightStats.lost.mine || 0) + 1; drop(g, tr); blast(g, z.x, z.y, 1.9, 170, null, 60); }
      if (z.hp <= 0) continue;
    }
    // straight at a survivor in the open, otherwise follow the field
    let tx, ty, prey = null, pd = 2.2 * 2.2; for (const s of g.survivors) if ((s.state === "ok" || s.state === "bitten") && !perchOf(g, s) && z.h < 1.3) { const d = dist2(z.x, z.y, s.x, s.y); if (d < pd && clear(g, z.x, z.y, s.x, s.y)) { pd = d; prey = s; } }
    let wall = null;
    if (prey) { tx = prey.x; ty = prey.y; if (pd < .4) sp = 0; }
    else {
      const F = z.kind === "brute" ? g.fieldB : g.fieldA; let bv = 1e9, bx = cx, by = cy;
      for (const [dx, dy, c] of DIRS) { const a = cx + dx, b = cy + dy; if (a < 0 || b < 0 || a >= N || b >= N) continue; const j = idx(a, b); if (g.rock[j]) continue; if (dx && dy && (solidAt(g, idx(a, cy)) || solidAt(g, idx(cx, b)) || solidAt(g, j))) continue;
        const t = g.grid[j], v = F[j] + c + (t && ITEMS[t.kind].solid ? t.hp * (z.kind === "brute" ? 1 / bruteDetour(g) : 1 / DETOUR.walk) : 0) - .35 * Math.min(6, before.get(j) || 0); if (v < bv) { bv = v; bx = a; by = b; } }
      const t = g.grid[idx(bx, by)]; if (t && ITEMS[t.kind].solid) wall = t; tx = bx + .5 + (wall ? 0 : z.ox); ty = by + .5 + (wall ? 0 : z.oy);
    }
    let dx = tx - z.x, dy = ty - z.y, d = Math.sqrt(dx * dx + dy * dy) || 1; z.face = Math.atan2(dx, dy);
    const held = wall && taken(g, wall), over = wall && !held && !blocked(idx(wall.x, wall.y));
    if (wall && !over && d < 1.05) {     // at a structure: the bottom layer smashes it, the rest climb on their backs
      const n = press.get(ci) || 0; press.set(ci, n + 1); let level = 0, room = PILE.layers[0]; while (n >= room && level < PILE.layers.length - 1) room += PILE.layers[++level];
      rise = floor + level * PILE.step; settle(); z.atk = .3; z.chew = wall.id; z.level = level;
      if (d > .62 + .3 / (1 + level)) { const m = Math.min(d - .6, .8 * dt), X = z.x + dx / d * m, Y = z.y + dy / d * m; if ((X | 0) === cx && (Y | 0) === cy) { z.x = X; z.y = Y; } }
      if (g.rules > 1 && z.kind === "brute") { z.wind = (z.wind ?? SMASH.every * .5) - dt; if (z.wind <= 0) { z.wind += SMASH.every; g.events.push({ e: "smash", kind: wall.kind, x: wall.x + .5, y: wall.y + .5, id: wall.id }); hurtThing(g, wall, smashHit(g.day) * (level ? .3 : 1)); } }
      else hurtThing(g, wall, Z.wall * dt * (level ? .3 : 1)); if (wall.lvl) hurtZombie(g, z, PLATE.spikes * wall.lvl * dt, null); if (z.kind === "bloater") hurtZombie(g, z, 1e4, null); continue;
    }
    if (g.rules > 2 && over) z.h = Math.max(z.h, rise); else settle(); z.level = 0;      // rules 3: whoever is high enough to climb over keeps that height until over the edge
    let vx = dx / d * sp, vy = dy / d * sp;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = cells.get(ci + j * N + i); if (c) for (let k = 0; k < c.length && k < 8; k++) { const o = c[k]; if (o === z || o.level > 0 || Math.abs(o.h - z.h) > .4) continue; const ex = z.x - o.x, ey = z.y - o.y, e2 = ex * ex + ey * ey, R = z.kind === "brute" || o.kind === "brute" ? .75 : .46; if (e2 < R * R && e2 > 1e-6) { const e = Math.sqrt(e2), f = (R - e) / R * (o.atk > 0 ? .5 : 2.2); vx += ex / e * f; vy += ey / e * f; } } }
    const X = Math.min(N - .05, Math.max(.05, z.x + vx * dt)), Y = Math.min(N - .05, Math.max(.05, z.y + vy * dt));
    if (!blocked(idx(X | 0, z.y | 0)) || (X | 0) === cx) z.x = X; if (!blocked(idx(z.x | 0, Y | 0)) || (Y | 0) === cy) z.y = Y;
  }
  if (g.zombies.some(z => z.hp <= 0)) g.zombies = g.zombies.filter(z => z.hp > 0);

  if (!g.survivors.some(s => s.state === "ok")) { if (!g.over) { g.over = true; g.result = { nights: g.day - 1, day: g.day, t: +g.t.toFixed(1), clock: +g.clock.toFixed(1), kills: g.kills }; g.events.push({ e: "over" }); } }
  if (!g.over && ((!g.queue.length && !g.zombies.length) || g.t >= NIGHT_MAX)) endNight(g);
  if (g.over && !g.survivors.some(s => s.state === "bitten")) g.phase = "over";
}
function endNight(g) {
  const st = g.nightStats; st.time = +g.t.toFixed(1); st.fled = g.zombies.length; g.log.push({ day: g.day, what: "survived", kills: st.kills, time: st.time });
  for (const s of g.survivors) { if (s.state === "bitten") { s.state = "turned"; g.events.push({ e: "turn", name: s.name, x: s.x, y: s.y, dawn: true }); } if (s.state === "ok") { s.up = 0; s.held = false; const own = at(g, s.px, s.py); if (!own || !ITEMS[own.kind].perch) { let best = null, bd = 1e9; for (const t of g.things) if (ITEMS[t.kind].perch && !g.survivors.some(o => o !== s && o.state === "ok" && o.px === t.px && o.py === t.py)) { const d = dist2(t.px, t.py, s.px, s.py); if (d < bd) { bd = d; best = t; } } if (best) { s.px = best.px; s.py = best.py; } } s.x = s.px + OFF + .5; s.y = s.py + OFF + .5; } }
  if (!alive(g).length) return;
  for (const z of g.zombies) g.events.push({ e: "ash", x: z.x, y: z.y, h: z.h });
  g.zombies = []; g.queue = []; g.day++; g.phase = "day"; g.scrap += income(g.day); if (g.day === ITEMS.bomb.from) g.stock.bomb += BOMB.gift; g.events.push({ e: "dawn", day: g.day });
}
export function runNight(g) { startNight(g); while (g.phase === "night") { step(g); g.events.length = 0; } return g; }

// ---- text view, for the AIs -------------------------------------------------
const CH = { wood: "w", concrete: "C", wire: "~", spikes: "^", mine: "o", bomb: "B", light: "L", platform: "P", tower: "T", turret: "U" };
export function asciiMap(g) {
  const rows = ["     " + Array.from({ length: PLOT }, (_, i) => String(i).padStart(2)).join(" ")];
  for (let y = 0; y < PLOT; y++) { let r = "y=" + String(y).padStart(2) + " "; for (let x = 0; x < PLOT; x++) { const s = g.survivors.find(s => s.state === "ok" && s.px === x && s.py === y), t = at(g, x, y); r += " " + (x === FIRE.x && y === FIRE.y ? "F" : s ? s.name[0].toLowerCase() : t ? CH[t.kind] : ".") + (s && t ? CH[t.kind] : t && t.hp < t.max * .6 ? "!" : " "); } rows.push(r); }
  return rows.join("\n");
}
