// Scripted forts, to check the difficulty.  node tools/bots.mjs [seeds]
import * as S from "../src/sim.js";
const { act } = S, posts = S.POSTS;
const box = (g, item, a, b, c, d) => { act(g, ["build", item, a, b, c, b]); act(g, ["build", item, a, d, c, d]); act(g, ["build", item, a, b + 1, a, d - 1]); act(g, ["build", item, c, b + 1, c, d - 1]); };
const again = (g, kind = "platform") => { posts.forEach(([x, y], i) => { act(g, ["build", kind, x, y]); act(g, ["move", S.CAST[i], x, y]); }); };
const L4 = (g, r) => [[11, 11 - r], [11, 11 + r], [11 - r, 11], [11 + r, 11]].forEach(([x, y]) => act(g, ["build", "light", x, y]));
const fill = (g, n) => { for (const [x, y] of [[11, 5], [11, 17], [5, 11], [17, 11], [7, 7], [15, 15], [15, 7], [7, 15], [11, 6], [11, 16], [6, 11], [16, 11], [8, 5], [14, 17], [5, 14], [17, 8], [14, 5], [8, 17], [5, 8], [17, 14], [8, 6], [14, 16], [6, 14], [16, 8], [14, 6], [8, 16], [6, 8], [16, 14]]) if (n > 0 && g.scrap >= 100 + 45 && !S.at(g, x, y)) { act(g, ["build", "turret", x, y]); n--; } };
const guns = g => ["rifle", "rifle", "rifle", "rifle"].forEach((w, i) => act(g, ["gun", S.CAST[i], w]));
const ring = (g, k = "wood") => box(g, k, 4, 4, 18, 18);
const gap = (g) => { for (const y of [10, 11, 12]) if (S.at(g, 18, y)) act(g, ["remove", 18, y]); };
const ammoFor = g => act(g, ["ammo", Math.min(14, 2 + Math.floor(g.day * .8))]);
const bombs = g => { if (g.day < 5) return; for (const s of S.forecast(g).sides) { const [x, y] = { north: [11, 2], south: [11, 20], west: [2, 11], east: [20, 11] }[s]; if (g.scrap > 160 || g.stock.bomb) { act(g, ["build", "bomb", x, y]); act(g, ["trigger", x, y, 14]); } } };
const bots = {
  nothing(g) { act(g, ["ammo", 1]); },
  gunsOnly(g) { again(g); guns(g); act(g, ["repair"]); while (g.scrap >= 15) act(g, ["ammo", 1]); },
  closed(g) { again(g); act(g, ["repair"]); ring(g); if (g.day === 1) L4(g, 4); ammoFor(g); guns(g); fill(g, 3); },
  gapped(g) { again(g); act(g, ["repair"]); ring(g); gap(g); if (g.day === 1) L4(g, 4); act(g, ["build", "wire", 19, 10, 19, 12]); ammoFor(g); guns(g); fill(g, 3); },
  bombs(g) { again(g); act(g, ["repair"]); ring(g); gap(g); if (g.day === 1) L4(g, 4); act(g, ["build", "wire", 19, 10, 19, 12]); ammoFor(g); guns(g); if (g.day >= 5) { for (const [x, y] of [[21, 11], [16, 11]]) { act(g, ["build", "bomb", x, y]); act(g, ["trigger", x, y, 14]); } } fill(g, 3); },
};
bots.plates = g => { again(g); act(g, ["repair"]); ring(g); gap(g); if (g.day === 1) L4(g, 4); act(g, ["build", "wire", 19, 10, 19, 12]); guns(g); ammoFor(g); if (g.day > 2) for (const [x, y] of posts) act(g, ["reinforce", x, y]); fill(g, 3); };
bots.platesOnly = g => { again(g); guns(g); act(g, ["repair"]); act(g, ["ammo", 2 + (g.day >> 1)]); for (let i = 0; i < 3; i++) for (const [x, y] of posts) act(g, ["reinforce", x, y]); };
bots.tall = g => { again(g); act(g, ["repair"]); ring(g); gap(g); if (g.day === 1) L4(g, 4); act(g, ["build", "wire", 19, 10, 19, 12]); guns(g); ammoFor(g); if (g.day > 2) for (const [x, y] of posts) act(g, ["raise", x, y]); fill(g, 3); };
bots.both = g => { again(g); act(g, ["repair"]); ring(g); gap(g); if (g.day === 1) L4(g, 4); act(g, ["build", "wire", 19, 10, 19, 12]); guns(g); ammoFor(g); if (g.day > 2) for (const [x, y] of posts) act(g, [g.day % 2 ? "raise" : "reinforce", x, y]); fill(g, 3); };
const seeds = +process.argv[2] || 4;
for (const [k, b] of Object.entries(bots).filter(([k]) => !process.argv[3] || k === process.argv[3])) {
  const out = [], t0 = Date.now(), end = { up: 0, ground: 0 }; const blown = []; let top = 0, over = 0, lost = {};
  for (let s = +process.env.FROM || 1; s <= seeds; s++) {
    const g = S.newGame(s, +process.env.RULES || 1); while (!g.over && g.day < 30) { b(g); S.startNight(g); while (g.phase === "night") { S.step(g); for (const z of g.zombies) if (z.h > top) top = z.h; for (const e of g.events) { if (e.e === "bomb") blown.push(e.n); if (e.e === "bite") end[e.up ? "up" : "ground"]++; } g.events.length = 0; } for (const [q, n] of Object.entries(g.nightStats.lost)) lost[q] = (lost[q] || 0) + n; }
    out.push((g.day - 1) + (g.over ? ":" + g.result.t : "+") + " k" + g.kills);
  }
  console.log(k.padEnd(10), out.join(" | "), " bitten up/ground", end.up, end.ground, " tallest", top.toFixed(2), " bombs", blown.length, "avg", (blown.reduce((a, b) => a + b, 0) / (blown.length || 1)).toFixed(1), " lost", JSON.stringify(lost), Date.now() - t0 + "ms");
}
