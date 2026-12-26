// Play a saved game again with one thing changed. The AI does not get to react to the change, so this is a hint, not proof.
//   node tools/whatif.mjs runs/claude.json no-launchers
//   node tools/whatif.mjs runs/kimi.json claudes-launchers
import fs from "fs"; import * as S from "../src/sim.js";
const [file, change] = process.argv.slice(2), run = JSON.parse(fs.readFileSync(file)), g = S.newGame(run.seed, run.rules);
const LEAVE_OUT = {
  "no-launchers": a => a[0] === "gun" && a[2] === "launcher",
  "no-taller-towers": a => a[0] === "raise" || a[0] === "reinforce",
  "claudes-launchers": () => false
}[change];
if (!LEAVE_OUT) { console.error("Pick a change: no-launchers, no-taller-towers or claudes-launchers"); process.exit(2); }
// The days on which Claude bought its four grenade launchers
const GIVE = change === "claudes-launchers" ? { 13: "Boone", 14: "Cass", 15: "Ada", 17: "Duke" } : {};
for (const d of run.days) {
  if (g.over) break;
  if (GIVE[d.day]) S.act(g, ["gun", GIVE[d.day], "launcher"]);
  for (const a of d.actions) if (!LEAVE_OUT(a)) S.act(g, a);
  S.runNight(g);
}
console.log(`${run.model}, ${change}: ${g.over ? g.result.nights + " nights" : "still alive after " + (g.day - 1) + " nights, when the saved orders ran out"} (real game: ${run.result.nights})`);
