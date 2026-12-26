// Play a saved game again and print what happened each night. No AI is asked anything.
//   node tools/replay.mjs runs/claude.json
import fs from "fs"; import * as S from "../src/sim.js";
const run = JSON.parse(fs.readFileSync(process.argv[2])), g = S.newGame(run.seed, run.rules), real = n => run.names[n] || n;
console.log(`${run.model}, team ${run.team}`);
for (const d of run.days) {
  for (const a of d.actions) S.act(g, a);
  S.runNight(g); const n = g.nightStats;
  console.log(`night ${d.day}: ${n.kills} zombies down, bitten: ${n.bitten.map(real).join(", ") || "nobody"}${n.dry ? ", ran out of ammo" : ""}`);
}
const same = JSON.stringify(g.result) === JSON.stringify(run.result);
console.log(`${g.result.nights} nights, ${g.result.kills} zombies. ${same ? "Same result as the recorded game." : "DIFFERENT from the recorded game: " + JSON.stringify(run.result)}`);
if (!same) process.exitCode = 1;
