// Let one AI run one game.  node tools/ai_run.mjs ollama:qwen3.5:9b --seed 1 --name "Qwen 3.5 9B"
// Models: ollama:<model> (free, local), anthropic:<model>, openai:<model>, deepseek:<model>, openrouter:<model>. Keys come from the environment only.
// Paid models need --cap <US$> (for all paid games together) and --price <in,out> (US$ per million tokens). Every paid call is
// written to runs/spend.jsonl, and a call that could pass the cap is not made. Go on later with --resume.
import fs from "fs"; import path from "path"; import { spawn } from "child_process"; import { createHash } from "crypto"; import * as S from "../src/sim.js"; import { systemFor, state, report } from "../src/brief.js";
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf("--" + k); return i < 0 ? d : args[i + 1]; }, full = args[0], [prov, ...rest] = full.split(":"), model = rest.join(":");
const RULES = +opt("rules", 3), SYSTEM = systemFor(RULES), seed = +opt("seed", 1), maxDay = +opt("maxday", Infinity), name = opt("name", model), out = opt("out", `runs/${model.replace(/[^\w.-]+/g, "_")}_s${seed}_${Date.now()}.json`), t0 = Date.now();
const say = (...a) => console.log(new Date().toTimeString().slice(0, 8), `+${Math.round((Date.now() - t0) / 1000)}s`, ...a), use = { calls: 0, in: 0, out: 0, bad: 0 };
const paid = !["ollama", "kimi"].includes(prov), cap = +opt("cap", NaN), price = String(opt("price", "")).split(",").map(Number), LEDGER = opt("ledger", "runs/spend.jsonl"), MAX_OUT = +opt("maxout", 128000), EFFORT = opt("effort", "");   // --effort high: how hard Claude and GPT think; without it, their maker's default
if (paid && !(cap > 0 && price.length === 2 && price.every(p => p > 0))) { console.error("A paid model needs --cap <US$> and --price <in,out>. Nothing was sent."); process.exit(2); }
const spent = () => fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, "utf8").split("\n").filter(Boolean).reduce((a, l) => a + JSON.parse(l).usd, 0) : 0;
const usd = (i, o) => (i * price[0] + o * price[1]) / 1e6, log = (d, note) => fs.appendFileSync(LEDGER, JSON.stringify({ when: new Date().toISOString(), model: full, ...d, ...(note ? { note } : {}) }) + "\n");
const room = worst => { const s = spent(); if (s + worst > cap) { say(`STOPPED: $${s.toFixed(2)} of $${cap} spent, and the next call could pass the cap. Finished nights are saved in ${out}; go on with --resume.`); process.exit(3); } };
// A reply that did not finish is our problem, not the player's: the game stops there and goes on later with --resume. It never counts as a move.
const pause = why => { say(`PAUSED: ${why}. Finished nights are saved in ${out}; go on with --resume.`); process.exit(4); };
// Claude and GPT are streamed, so a long think does not run into a timeout. The pieces are put back into one whole reply.
async function whole(r) {
  let buf = "", msg = null; const d = new TextDecoder();
  for await (const c of r.body) { buf += d.decode(c, { stream: true }); let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith("data:") || l === "data: [DONE]") continue; const e = JSON.parse(l.slice(5));
    if (/^response\.(completed|incomplete|failed)$/.test(e.type)) msg = e.response;
    else if (e.type === "message_start") msg = { ...e.message, content: [] };
    else if (e.type === "content_block_start") msg.content[e.index] = { ...e.content_block };
    else if (e.type === "content_block_delta") { const b = msg.content[e.index], x = e.delta; if (x.type === "text_delta") b.text += x.text; else if (x.type === "thinking_delta") b.thinking += x.thinking; }
    else if (e.type === "message_delta") { msg.stop_reason = e.delta.stop_reason; Object.assign(msg.usage, e.usage); }
    else if (e.type === "message_stop") msg.done = true;
    else if (e.type === "error") throw Error("stream error: " + JSON.stringify(e).slice(0, 200)); } }
  if (!msg || (msg.type === "message" && !msg.done)) throw Error("the stream broke off"); return msg;
}
async function post(url, headers, body) { const worst = paid ? usd(JSON.stringify(body).length / 2.5, Math.min(MAX_OUT, 40000)) : 0; for (let i = 0; ; i++) { if (paid) room(worst); try { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(3600000) }); const j = r.ok && body.stream ? await whole(r) : await r.json(); if (!r.ok) throw Error(r.status + " " + JSON.stringify(j).slice(0, 300)); return j; } catch (e) { if (paid && !/^\d{3} /.test(e.message)) log({ in: 0, out: 0, usd: worst }, "no answer, counted at its highest price: " + e.message.slice(0, 80)); if (i >= 3) throw e; say("retry", e.message.slice(0, 160)); await new Promise(r => setTimeout(r, 3000 * (i + 1))); } } }
fs.mkdirSync("runs", { recursive: true });
let NAMES = null; const SYS = () => NAMES ? swap(SYSTEM, NAMES) : SYSTEM;
// What the AI thought before it answered, as far as its maker shares it: DeepSeek and Ollama give the thinking itself, the others a summary.
let LAST = null; const KIND = { ollama: "full", kimi: "as shown by Kimi Code", deepseek: "full", anthropic: "summary", openai: "summary", openrouter: "as sent by the provider" };
// kimi:<model alias, or default>: the Kimi Code command line tool, signed in with the owner's own plan. The rules are its system prompt, as
// for every other player: they are written into the agent file, which also takes every tool away. Like the
// others, it gets its first reply of the day back as text, without its earlier thinking: every message is a new session with the day so far in it.
// Only if that is too long for one Windows command line does it go on in the same session (saved as "kept"). It must run in an empty folder (--box), and a reply that used a tool, or whose log cannot be read, is not accepted.
let KS = null, SEEN = null; const BOX = opt("box");
function kimi(prompt, session) {
  if (!BOX || !fs.existsSync(BOX) || fs.readdirSync(BOX).some(n => n !== ".kimi-code")) throw Error("--box must name an empty folder");
  const agent = path.resolve(BOX, ".kimi-code", "player.md"); if (!fs.existsSync(agent)) throw Error("no " + agent);
  const head = fs.readFileSync(agent, "utf8").replace(/\r/g, "").match(/^---\n[\s\S]*?\n---\n/)?.[0]; if (!head || !/^tools:\s*\[\]\s*$/m.test(head)) throw Error("the agent file must start with a header that says tools: []");
  if (!session) fs.writeFileSync(agent, head + "\n" + SYS() + "\n");
  const a = [...(session ? ["-S", session] : ["--agent-file", agent]), ...(model !== "default" ? ["-m", model] : []), "-p", prompt, "--output-format", "stream-json"];
  // Kimi Code 0.43.1 has no --stdin, so the prompt is an argument, given to the program without a shell. Windows allows 32,767 characters in all.
  if (process.platform === "win32" && a.reduce((n, x) => n + x.length + 3 + (x.match(/["\\]/g) || []).length, 200) > 32700) throw Error("this prompt is too long for one Windows command line (" + prompt.length + " characters). Nothing was sent.");
  return new Promise((ok, no) => { const c = spawn(opt("kimi", "kimi"), a, { cwd: path.resolve(BOX), stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, NO_COLOR: "1" } }); let o = "", e = ""; c.stdout.setEncoding("utf8").on("data", d => o += d); c.stderr.setEncoding("utf8").on("data", d => e += d); c.on("error", no); c.on("close", code => {
    const th = e.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replace(/^Warning: .*$/gm, "").trim(); if (code) return no(Error("kimi stopped with code " + code + ": " + (th + " " + o).slice(-600)));
    const L = o.split("\n").map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean), txt = c => typeof c === "string" ? c : (c || []).filter(p => p.type === "text").map(p => p.text).join("");
    if (L.some(l => l.role === "tool" || l.tool_calls?.length)) return no(Error("kimi used a tool, so this reply does not count: " + o.slice(0, 600)));
    const said = L.filter(l => l.role === "assistant"), inner = said.flatMap(l => Array.isArray(l.content) ? l.content.filter(p => p.type === "think" || p.type === "thinking").map(p => p.think || p.thinking || p.text || "") : [l.reasoning_content || ""]).join("\n").trim();
    const id = (o + e).match(/session_id"?\s*[:=]\s*"?([\w-]+)/)?.[1] || session;
    // -p does not print the thinking, but Kimi Code keeps it in its own log of this session: read the part after the last prompt, and check there too that no tool was on offer or used.
    let own = "", seen = null; const root = path.join(process.env.USERPROFILE || process.env.HOME, ".kimi-code", "sessions"), log = id && fs.readdirSync(root).map(d => path.join(root, d, id, "agents", "main", "wire.jsonl")).find(p => fs.existsSync(p));
    if (!log) return no(Error("kimi left no log of this session, so nobody can check it: " + id)); { const W = fs.readFileSync(log, "utf8").split("\n").map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean), W1 = W.slice(W.findLastIndex(l => l.type === "turn.prompt") + 1);
      if (W.some(l => l.type === "llm.tools_snapshot" && l.tools?.length) || W1.some(l => /^tool\./.test(l.event?.type || "") || l.message?.message?.toolCalls?.length)) return no(Error("kimi had tools in this session, so this reply does not count: " + id));
      const end = W1.findLast(l => l.event?.type === "step.end")?.event; if (end?.finishReason !== "end_turn" || end.rawFinishReason !== "stop") return ok({ stop: end ? end.finishReason + "/" + end.rawFinishReason : "no end in the log", session: id });
      const q = W1.findLast(l => l.type === "llm.request") || {}; seen = { model: q.model, effort: q.thinkingEffort, maxTokens: q.maxTokens, kept: !!session, added: W1.filter(l => l.message?.origin?.kind === "injection").map(l => l.message.origin.variant) };
      own = W1.filter(l => l.type === "context.append_loop_event" && l.event?.part?.type === "think").map(l => l.event.part.think).join("\n").trim(); }
    ok({ text: said.map(l => txt(l.content)).join(""), think: own || inner || th, session: id, seen });
  }); });
}
async function ask(messages) {
  if (NAMES) messages = messages.map(m => m.role === "user" ? { ...m, content: swap(m.content, NAMES) } : m);
  use.calls++; let text, i, o, th = "", rt, stop = ""; LAST = null;
  if (prov === "ollama") { const j = await post((process.env.OLLAMA_HOST || "http://localhost:11434") + "/api/chat", {}, { model, stream: false, format: "json", think: { yes: true, no: false }[opt("think", "")], options: { num_ctx: 32768, temperature: .7, num_predict: 16000 }, messages: [{ role: "system", content: SYS() }, ...messages] }); text = j.message.content; th = j.message.thinking; i = j.prompt_eval_count; o = j.eval_count; }
  else if (prov === "kimi") { const day = messages.map((m, n) => n === 0 && messages.length === 1 ? m.content : `=== ${m.role === "user" ? "MESSAGE TO YOU" : "YOUR REPLY"} ===\n${m.content}`).join("\n\n"), long = messages.length > 1 && process.platform === "win32" && KS && day.length + (day.match(/["\\]/g) || []).length > 31500; const j = await kimi(long ? messages.at(-1).content : day, long ? KS : null); if (j.stop) pause("Kimi's reply did not finish (" + j.stop + ")"); SEEN = j.seen; { const { model: m, effort: e, maxTokens: x } = SEEN || {}, now = JSON.stringify([m, e, x]); if (!m || e !== "high" || !x || (run.kimi && run.kimi !== now)) pause("Kimi's settings are missing or have changed: " + now); run.kimi = now; } if (!j.session) throw Error("kimi gave no session id"); KS = j.session; text = j.text; th = j.think; }
  else if (prov === "anthropic") { const j = await post("https://api.anthropic.com/v1/messages", { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, { model, max_tokens: MAX_OUT, thinking: { type: "adaptive", display: "summarized" }, ...(EFFORT ? { output_config: { effort: EFFORT } } : {}), system: SYS(), messages, stream: true }); if (j.stop_reason !== "end_turn") stop = j.stop_reason || "no reason given"; text = j.content.filter(c => c.type === "text").map(c => c.text).join(""); th = j.content.filter(c => c.type === "thinking").map(c => c.thinking).join("\n\n"); i = j.usage.input_tokens; o = j.usage.output_tokens; }
  else if (prov === "openrouter") { const j = await post("https://openrouter.ai/api/v1/chat/completions", { authorization: "Bearer " + process.env.OPENROUTER_API_KEY }, { model, max_tokens: MAX_OUT, messages: [{ role: "system", content: SYS() }, ...messages] }); if (j.choices[0].finish_reason !== "stop") stop = j.choices[0].finish_reason || "no reason given"; text = j.choices[0].message.content; th = j.choices[0].message.reasoning_content || j.choices[0].message.reasoning; i = j.usage?.prompt_tokens; o = j.usage?.completion_tokens; }
  else if (prov === "openai") { const j = await post("https://api.openai.com/v1/responses", { authorization: "Bearer " + process.env.OPENAI_API_KEY }, { model, max_output_tokens: MAX_OUT, instructions: SYS(), input: messages, reasoning: { summary: "auto", ...(EFFORT ? { effort: EFFORT } : {}) }, store: false, stream: true }); if (j.status !== "completed") stop = j.incomplete_details?.reason || j.error?.message || j.status || "no reason given"; text = j.output.filter(x => x.type === "message").flatMap(x => x.content).filter(c => c.type === "output_text").map(c => c.text).join(""); th = j.output.filter(x => x.type === "reasoning").flatMap(x => x.summary || []).map(c => c.text).join("\n\n"); i = j.usage?.input_tokens; o = j.usage?.output_tokens; rt = j.usage?.output_tokens_details?.reasoning_tokens; }
  else if (prov === "deepseek") { const j = await post("https://api.deepseek.com/chat/completions", { authorization: "Bearer " + process.env.DEEPSEEK_API_KEY }, { model, max_tokens: MAX_OUT, messages: [{ role: "system", content: SYS() }, ...messages] }); if (j.choices[0].finish_reason !== "stop") stop = j.choices[0].finish_reason || "no reason given"; text = j.choices[0].message.content; th = j.choices[0].message.reasoning_content || j.choices[0].message.reasoning; i = j.usage?.prompt_tokens; o = j.usage?.completion_tokens; }
  else throw Error("unknown provider " + prov); use.in += i || 0; use.out += o || 0; if (paid) { const d = usd(i || 0, o || 0); use.usd = (use.usd || 0) + d; log({ in: i || 0, out: o || 0, usd: d }); } LAST = { kind: KIND[prov], text: th || "", out: o || 0, reasoning: rt, ...(prov === "kimi" ? { kimi: SEEN } : {}) }; if (stop) pause("the reply did not finish (" + stop + ")"); return text || "";
}
function parse(t) { t = t.replace(/<think>[\s\S]*?<\/think>/g, ""); const a = t.indexOf("{"), b = t.lastIndexOf("}"); if (a < 0) throw Error("no JSON"); const j = JSON.parse(t.slice(a, b + 1)); if (!Array.isArray(j.actions)) throw Error("no actions list"); return j; }
// Every AI names its team and its four survivors before the first day. The rules know the survivors as S.CAST, so names are swapped on
// the way out (everything the AI reads) and back again (its orders); its notes stay exactly as it wrote them.
const swap = (text, map) => String(text).replace(new RegExp(`\\b(${Object.keys(map).map(k => k.replace(/[^\p{L}\p{N}]/gu, "\\$&")).join("|")})\\b`, "gu"), k => map[k]);
const ban = new Set([..."build trigger reinforce raise remove move gun ammo repair wall concrete survivor survivors dead zombie bodies body pile".split(" "), ...Object.keys(S.ITEMS), ...Object.keys(S.GUNS), ...Object.keys(S.ZOMBIES), ...S.CAST, "north", "south", "east", "west", "campfire", "scrap", "kit", "you", "the", "day", "night"].map(x => x.toLowerCase()));
async function naming(r) {
  const m = [{ role: "user", content: `${state(S.newGame(r.seed, r.rules || 1))}\n\nBefore the game starts, name your team and give each of your four survivors a new name (one short word each, not the ones they have now). This time answer only with this JSON object: {"team": "at most 4 words", "motto": "one short sentence", "names": {${S.CAST.map(n => `"${n}": "new name"`).join(", ")}}}` }];
  for (let k = 0; ; k++) {
    const t = await ask(m); let j = null; try { const u = t.replace(/<think>[\s\S]*?<\/think>/g, ""); j = JSON.parse(u.slice(u.indexOf("{"), u.lastIndexOf("}") + 1)); } catch { }
    const team = typeof j?.team === "string" ? j.team.trim() : "", motto = typeof j?.motto === "string" ? j.motto.trim() : "", names = S.CAST.map(n => typeof j?.names?.[n] === "string" ? j.names[n].trim() : "");
    const wrong = !team || team.length > 36 ? "The team name must have 1 to 4 words." : names.some(n => !/^\p{L}{2,12}$/u.test(n)) ? "Each survivor needs a new name of one word, 2 to 12 letters." : new Set(names.map(n => n.toLowerCase())).size < 4 ? "The four names must be different." : names.find(n => ban.has(n.toLowerCase())) ? `"${names.find(n => ban.has(n.toLowerCase()))}" is already used in the game.` : "";
    if (!wrong) { Object.assign(r, { team, motto: motto.slice(0, 120), names: Object.fromEntries(S.CAST.map((n, i) => [n, names[i]])), namingRaw: t, namingThinking: LAST }); say("TEAM", r.model, "|", team, "|", motto, "|", names.join(", ")); return; }
    say("names not usable:", wrong, t.slice(0, 200).replace(/\s+/g, " ")); if (k >= 3) throw Error("no usable names after 4 tries");
    m.push({ role: "assistant", content: t || "(empty)" }, { role: "user", content: "That did not work. " + wrong + " Answer with the same JSON object." });
  }
}
// --names <run.json>: name the team of a game that is already finished. The game itself is not touched.
if (opt("names")) { const f = opt("names"), r = JSON.parse(fs.readFileSync(f)); if (r.id !== full) throw Error("that run is by " + r.id); await naming(r); r.namedAfter = true; fs.writeFileSync(f, JSON.stringify(r, null, 1)); say("names saved in", f, JSON.stringify(use)); process.exit(0); }
const g = S.newGame(seed, RULES), run = { model: name, id: full, seed, rules: RULES, effort: prov === "kimi" ? "set in Kimi Code, saved with every reply" : EFFORT || "default", maxout: prov === "kimi" ? "set by Kimi Code" : MAX_OUT, code: Object.fromEntries(["src/sim.js", "src/brief.js", "tools/ai_run.mjs"].map(f => [f, createHash("md5").update(fs.readFileSync(new URL("../" + f, import.meta.url))).digest("hex")])), by: "", when: new Date().toISOString(), days: [], result: null, use }, diary = [], remember = d => diary.push(`Day ${d.day}: ${RULES > 1 && d.diary ? d.diary + " [Told the survivors: " + d.note + "]" : d.note}`);
// Models write the same order in different shapes: one long flat list, {"action":"build",...}, or without the word "build". Read them all.
const OPS = ["build", "trigger", "reinforce", "raise", "remove", "move", "gun", "ammo", "repair"];
function tidy(list) {
  const out = []; let flat = null;
  for (const a of list) {
    if (typeof a === "string" || typeof a === "number") { if (OPS.includes(a) || (S.ITEMS[a] && !(flat && flat.length === 1 && flat[0] === "build"))) out.push(flat = [a]); else if (flat) flat.push(a); else out.push(a); continue; }
    flat = null; if (Array.isArray(a) || !a) { out.push(a); continue; }
    const op = a.action ?? a.op ?? a.type ?? a.do, x = a.x ?? a.x1, y = a.y ?? a.y1, who = a.name ?? a.who ?? a.survivor;
    out.push(op === "build" ? [op, a.item, x, y, ...(a.x2 != null ? [a.x2, a.y2 ?? y] : [])] : op === "remove" || op === "reinforce" || op === "raise" ? [op, x, y] : op === "trigger" ? [op, x, y, a.n ?? a.count ?? a.number ?? a.trigger] : op === "move" ? [op, who, x, y] : op === "gun" ? [op, who, a.gun ?? a.weapon ?? a.item] : op === "ammo" ? [op, a.packs ?? a.amount ?? 1] : op === "repair" ? [op] : a);
  }
  return out.map(a => Array.isArray(a) && S.ITEMS[a[0]] ? ["build", ...a] : a);
}
let BACK = null; const back = a => BACK && Array.isArray(a) && (a[0] === "move" || a[0] === "gun") && typeof a[1] === "string" ? [a[0], BACK[a[1].trim().toLowerCase()] || a[1], ...a.slice(2)] : a;
function apply(j, day) { const errs = []; for (const a of tidy(j.actions).map(back)) { if (!Array.isArray(a)) { errs.push(JSON.stringify(a) + ": not a list"); continue; } const e = S.act(g, a); if (e) errs.push(JSON.stringify(a) + ": " + e); day.actions.push(a); } day.errors.push(...errs); return errs; }
// Every reply is saved the moment it arrives, so a stop in the middle of a day never gives a player a second go at something it already answered.
let SAVED = [];
async function reply(msgs, day) { const s = SAVED.shift(); if (s) LAST = s.thinking; const t = s ? s.raw : await ask(msgs); day.raw.push(t); day.thinking.push(LAST); run.pending = { day: day.day, raw: [...day.raw, ...SAVED.map(s => s.raw)], thinking: [...day.thinking, ...SAVED.map(s => s.thinking)], session: KS }; write(); return t; }
async function turn(msgs, day) { for (let k = 0; k < 3; k++) { const t = await reply(msgs, day); try { const j = parse(t); msgs.push({ role: "assistant", content: t }); return j; } catch (e) { use.bad++; say("bad reply:", e.message, t.slice(0, 120).replace(/\s+/g, " ")); msgs.push({ role: "assistant", content: t || "(empty)" }, { role: "user", content: "That was not valid. Answer with one JSON object with a note and an actions list." }); } } return { note: "", actions: [] }; }
const write = () => { fs.writeFileSync(out + ".new", JSON.stringify(run, null, 1)); fs.renameSync(out + ".new", out); };      // whole or not at all
// --resume <run.json>: play a stopped run back to where it was, then go on from there
if (opt("resume")) { const old = JSON.parse(fs.readFileSync(opt("resume"))); if (old.id !== full || old.seed !== seed || (old.rules || 1) !== RULES) throw Error("that run is another model, seed or rules"); if (RULES > 2 && ["effort", "maxout", "code"].some(k => JSON.stringify(old[k]) !== JSON.stringify(run[k]))) throw Error("the code, the effort or the reply limit has changed since that run started"); for (const d of old.days) { for (const a of d.actions) S.act(g, a); remember(d); S.runNight(g); run.days.push(d); } if ((old.result?.nights || 0) !== g.day - 1) throw Error("the replay does not match"); run.resumed = [...(old.resumed || []), g.day]; run.when = old.when; for (const k of ["kimi", "team", "motto", "names", "namingRaw", "namingThinking"]) if (old[k]) run[k] = old[k]; if (old.pending?.day === g.day) { SAVED = old.pending.raw.map((raw, i) => ({ raw, thinking: old.pending.thinking[i] })); KS = old.pending.session; } run.result = old.result; Object.assign(use, old.use); say("resumed at day", g.day); }
if (!run.names && (run.rules > 2 || !opt("resume"))) { await naming(run); write(); }
if (run.names) { NAMES = run.names; BACK = Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [v.toLowerCase(), k])); }
while (!g.over && g.day <= maxDay) {
  const late = run.days.at(-1)?.late || [];
  const day = { day: g.day, note: "", actions: [], errors: [], raw: [], thinking: [] }, msgs = [{ role: "user", content: [diary.length ? (RULES > 1 ? "Your diary so far:\n" + diary.join("\n") : "Your notes so far:\n" + diary.slice(-8).join("\n")) + "\n" : "", g.nightStats ? report(g) + (late.length ? "\nYesterday these orders in your second reply did not work:\n" + late.join("\n") : "") : "This is the first day. Everyone starts with the same kit.", "", state(g)].join("\n") }];
  const j = await turn(msgs, day), e = apply(j, day); day.note = String(j.note || "").slice(0, 1000); if (RULES > 1) day.diary = String(j.diary || "").slice(0, 3000);
  // one look at the result before dark, so a typo does not decide the run
  msgs.push({ role: "user", content: `${e.length ? "These did not work:\n" + e.join("\n") : "All done."}\n\n${state(g)}\n\nLast chance to change anything before dark. Same JSON format; use an empty actions list if you are happy.` });
  const j2 = await turn(msgs, day); day.late = apply(j2, day); run.days.push(day); delete run.pending; remember(day);
  S.runNight(g); const s = g.nightStats; day.night = { kills: s.kills, bitten: s.bitten, lost: s.lost, dry: s.dry, time: s.time }; run.result = g.result || { nights: g.day - 1, day: g.day, t: 0, kills: g.kills, unfinished: true }; write();
  say(`night ${s.day}: ${s.kills} down, bitten ${s.bitten.join(",") || "-"}, ${day.actions.length} actions, ${day.errors.length} errors, ${Math.floor(g.scrap)} scrap, ${Math.floor(g.ammo)} rounds | ${day.note.slice(0, 140)}`);
}
write(); say("DONE", name, JSON.stringify(run.result), JSON.stringify(use), out);
