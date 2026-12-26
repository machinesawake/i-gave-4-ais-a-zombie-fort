// Ask an outside AI to audit the game for fairness. Key from the environment only.
// node tools/audit.mjs gpt-6.3-astra --cap <US$> --price 8,40 --ledger <file> [--check]   (--check sends nothing)
import fs from "fs"; import * as S from "../src/sim.js"; import { systemFor, state } from "../src/brief.js";
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf("--" + k); return i < 0 ? d : args[i + 1]; }, model = args[0], [pi, po] = opt("price", "").split(",").map(Number), cap = +opt("cap", NaN), LEDGER = opt("ledger"), MAX = 32000;
const g = S.newGame(2, 3);
const file = f => `=== ${f} ===\n${fs.readFileSync(new URL("../" + f, import.meta.url), "utf8")}`;
const prompt = `Four AI models each play this zombie defence game alone, one game each, and we publish how many nights each one lasts: Claude Opus 5.6, GPT-6.3 Astra, DeepSeek V4 Pro and Kimi K3.1 Pro. Claude helped write the game and its rules, and Claude is also a player. We want an independent audit before we publish.

You have audited this three times. The third time you found that the dead lost their height just before climbing over a wall, that a second stop during a resume could lose saved replies, that a resume did not check code and settings, missing completion reasons, and four small gaps in the rules (first brute swing, ground bites, mine blasts). The time before you asked for: a completion check and a record of the real settings for Kimi, saving every reply so that a stopped game never gives a second try, no day limit, and rules on pile overflow, the cost of a survivor's own perch, spawn distance, shotgun and rifle hits, mines caught in blasts, escape, bite contact, bomb counts and rounding. All of that has been changed. This is the check of the final version (games with rules 3; rules 1 and 2 only replay old games).

Below are the full game code, the code that writes what a player is told, the runner that talks to each model, the exact rules text a player gets, and an example of the first morning. We will disclose these settings with the results: one game each with the same seed; thinking effort "high" for Claude, GPT and Kimi, DeepSeek at its maker's default; a reply limit of 128,000 tokens for the three on an API and a higher one set by Kimi Code for Kimi; Kimi runs through the Kimi Code command line tool, which adds the date and a note about its permission mode to each message and nothing about the game.

Answer briefly, 400 words at most:
1. Anything left that treats one player differently, or gives one an advantage. Look at every provider branch.
2. Anything the rules text still gets wrong, or leaves out, that would change a sensible player's decisions. Compare the numbers with the code. Skip trivia: name only what would plausibly change a result.
3. Any remaining hint at a winning strategy.
For each problem: how serious (high, medium, low), where, and the smallest fix. If a part is fine, say so. Do not soften your findings and do not invent any.
4. End with a line "VERDICT:" and at most three plain sentences that we can quote.

${["src/sim.js", "src/brief.js", "tools/ai_run.mjs"].map(file).join("\n\n")}

=== THE RULES TEXT A PLAYER GETS ===
${systemFor(3)}

=== EXAMPLE: THE FIRST MORNING ===
${state(g)}`;
const spent = fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, "utf8").split("\n").filter(Boolean).reduce((a, l) => a + JSON.parse(l).usd, 0) : NaN, worst = (prompt.length / 2.8 * pi + MAX * po) / 1e6;
console.log("prompt", prompt.length, "characters, worst price $" + worst.toFixed(2), "ledger so far $" + spent.toFixed(2), "cap $" + cap);
if (args.includes("--check")) process.exit(0);
if (!(spent + worst <= cap)) { console.error("Would pass the cap. Nothing was sent."); process.exit(3); }
const body = { model, max_output_tokens: MAX, reasoning: { effort: "high", summary: "auto" }, input: prompt, store: false };
const r = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + process.env.OPENAI_API_KEY }, body: JSON.stringify(body), signal: AbortSignal.timeout(1800000) }), j = await r.json();
if (!r.ok) { console.error(r.status, JSON.stringify(j).slice(0, 400)); process.exit(1); }
const usd = (j.usage.input_tokens * pi + j.usage.output_tokens * po) / 1e6; fs.appendFileSync(LEDGER, JSON.stringify({ when: new Date().toISOString(), model: "openai:" + model, in: j.usage.input_tokens, out: j.usage.output_tokens, usd, note: "fairness audit" }) + "\n");
const text = j.output.filter(x => x.type === "message").flatMap(x => x.content).filter(c => c.type === "output_text").map(c => c.text).join(""), thinking = j.output.filter(x => x.type === "reasoning").flatMap(x => x.summary || []).map(c => c.text).join("\n\n");
fs.mkdirSync("audit", { recursive: true }); const f = `audit/audit_${model}_${Date.now()}`; fs.writeFileSync(f + ".json", JSON.stringify({ model, status: j.status, incomplete: j.incomplete_details, usage: j.usage, usd, prompt, thinking, text }, null, 1)); fs.writeFileSync(f + ".md", text);
console.log("DONE", j.status, "$" + usd.toFixed(3), f + ".md");
