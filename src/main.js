import * as T from "three";
import * as S from "./sim.js";
import { View, LOOK } from "./view.js";
import * as snd from "./sound.js";
const $ = id => document.getElementById(id), V = new View($("c")), store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const MID = S.OFF + S.FIRE.x + .5, ONCE = new URLSearchParams(location.search);
let g = S.newGame(1), mode = "title", tool = null, sel = null, drag = null, undo = [], days = [], today = [], speed = 1, acc = 0, runs = [], watch = null, hush = 0, ui = {}, overAt = 0;
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), clock = t => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");

// ---- text on screen ----
function banner(a, b = "", ms = 2200) { $("bt").textContent = a; $("bs").textContent = b; $("ban").classList.add("on"); clearTimeout(banner.t); banner.t = setTimeout(() => $("ban").classList.remove("on"), ms); }
const list = f => Object.entries(f.count).filter(([, n]) => n).map(([k, n]) => `${n} ${S.ZOMBIES[k].name.toLowerCase()}${n > 1 ? "s" : ""}`).join(", ");
const sides = f => f.sides.length === 4 ? "every side" : f.sides.length === 1 ? "the " + f.sides[0] : "the " + f.sides.slice(0, -1).join(", ") + " and " + f.sides.at(-1);
function hint(t) { $("tip").textContent = t || (tool ? S.ITEMS[tool]?.info + (S.ITEMS[tool]?.drag ? " Drag to lay a line." : "") : sel != null ? `Tap a platform, tower or concrete to post ${S.CAST[sel]} on it.` : `Tonight: ${list(S.forecast(g))} from ${sides(S.forecast(g))}. The dots show their way in.`); }
function hud() {
  const day = g.phase === "day"; $("night").textContent = (day ? "Day " : "Night ") + g.day; $("scrap").textContent = Math.floor(g.scrap); $("ammo").textContent = Math.floor(g.ammo);
  const left = g.zombies.length + (g.queue ? g.queue.length : 0); $("sub").textContent = day ? (watch ? watch.run.model + " is building" : "Build before dark") : `${left} still out there, sunrise in ${clock(Math.max(0, S.NIGHT_MAX - g.t))}`; if (!day && g.wave) $("mt").style.width = 100 * left / g.wave.total + "%";
  const wh = g.survivors.map(s => `<button class="sv ${sel === s.i ? "on" : ""} ${s.state === "bitten" ? "bit" : s.state === "turned" ? "gone" : ""}" data-s="${s.i}" style="--c:${LOOK[s.name][1]}"><i></i><div><b>${esc(nm(s.name))}</b><span>${s.state === "bitten" ? "bitten!" : s.state === "turned" ? "turned" : S.GUNS[s.gun].name}</span></div></button>`).join(""); if (wh !== hud.w) $("who").innerHTML = hud.w = wh;      // only when it changed, so a tap never lands on a replaced button
  $("fight").hidden = day && !watch; $("shop").hidden = $("acts").hidden = $("tip").hidden = !day || !!watch; $("card").hidden = !watch || !watch.card; $("skip").hidden = !watch; $("mt").parentNode.style.visibility = day ? "hidden" : ""; if (day && !watch) shop();
}
const ICON = { erase: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13"/></svg>', raise: '<svg viewBox="0 0 24 24"><path d="M12 20V5M6 11l6-6 6 6M5 21h14"/></svg>', reinforce: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM12 8v7M8.500 11.500h7"/></svg>' }; let thumbs = {};
function shop() {
  const key = [tool, sel, g.scrap | 0, JSON.stringify(g.stock), g.things.length, undo.length, sel != null && g.survivors[sel].gun].join(); if (key === shop.k) return; shop.k = key; const sx = $("shop").scrollLeft;
  if (sel != null) $("shop").innerHTML = Object.entries(S.GUNS).map(([k, w]) => { const own = g.survivors[sel].gun === k; return `<button class="it gun ${own ? "on" : ""} ${!own && w.cost > g.scrap ? "poor" : ""}" data-g="${k}"><b>${w.name}</b><span>range ${w.range}</span><em>${own ? "carrying" : w.cost ? w.cost + " scrap" : "free"}</em></button>`; }).join("");
  else $("shop").innerHTML = Object.entries(S.ITEMS).filter(([, w]) => !(w.from > g.day)).map(([k, w]) => `<button class="it ${tool === k ? "on" : ""} ${!g.stock[k] && w.cost > g.scrap ? "poor" : ""}" data-t="${k}"><img alt="" src="${thumbs[k]}">${w.name}<em class="${g.stock[k] ? "free" : ""}">${g.stock[k] ? g.stock[k] + " in kit" : w.cost + " scrap"}</em></button>`).join("") + `<button class="it ${tool === "reinforce" ? "on" : ""} ${g.scrap < S.PLATE.cost ? "poor" : ""}" data-t="reinforce">${ICON.reinforce}Reinforce<em>${S.PLATE.cost} scrap</em></button><button class="it ${tool === "raise" ? "on" : ""} ${g.scrap < S.RAISE.cost ? "poor" : ""}" data-t="raise">${ICON.raise}Taller<em>${S.RAISE.cost} scrap</em></button>` + `<button class="it ${tool === "erase" ? "on" : ""}" data-t="erase">${ICON.erase}Take down</button>`;
  $("shop").scrollLeft = sx; const rc = g.things.reduce((a, t) => a + (t.hp < t.max ? S.repairCost(t) : 0), 0); $("rep").innerHTML = "Repair all<br>" + rc + " scrap"; $("rep").disabled = !rc; $("undo").disabled = !undo.length; $("buy").disabled = g.scrap < S.AMMO.cost; hint();
}

// ---- actions: the player goes through exactly the same door as the AIs ----
function act(a, quiet) {
  const snap = S.save(g), before = snap; const err = S.act(g, a), changed = S.save(g) !== before; if (changed) { if (!watch) { undo.push(snap); today.push(a); } else watch.did.push(a); if (!watch || !V.crew.on) snd.play("place"); } if (err && !quiet) { hint(err[0].toUpperCase() + err.slice(1) + "."); snd.play("no"); hint.hold = V.time + 2; } hud(); if (err && !quiet) $("tip").textContent = err[0].toUpperCase() + err.slice(1) + "."; return err;
}
function night() { if (g.phase !== "day") return; tool = sel = null; days.push(today); today = []; undo = []; S.startNight(g); acc = 0; snd.play("night"); banner("Night " + g.day, `${g.wave.total} dead from ${sides(g.wave)}`); hud(); }
function events() {
  for (const e of g.events) {
    V.event(e, g); if (e.e === "shot") snd.play(e.gun); else if (["boom", "die", "break", "smash", "bite"].includes(e.e)) snd.play(e.e); if (e.e === "bomb" && e.n > 2) banner("Boom", e.n + " down with one land bomb", 1500);
    if (e.e === "bite") { const n = S.alive(g).length; banner(e.up ? "They reached " + nm(e.name) : nm(e.name) + " is bitten", n ? `${n} left. ${nm(e.name)} turns in ${S.TURN_TIME} seconds.` : "That was the last one.", 2600); if (speed > 2 && !n) setSpeed(1); }
    if (e.e === "turn" && !g.over) banner(nm(e.name) + " has turned", "", 1400); if (e.e === "climb") hud(); if (e.e === "dry") banner("Out of ammo", "They are swinging the guns now.", 2000);
    if (e.e === "dawn") { snd.play("dawn"); const s = g.nightStats; banner("Night " + (g.day - 1) + " survived", `${s.kills} down. You find ${S.income(g.day)} scrap.`.replace("You find", watch ? who(watch.run) + " finds" : "You find"), 2600); if (!watch) store.set("lob4.save", { g: S.save(g), days }); else plan(); }
    if (e.e === "over") { snd.play("over"); overAt = V.time; }
  } if (g.events.length) hud(); g.events.length = 0;
}
function setSpeed(n) { speed = n; $("spd").textContent = n + "x"; }

// ---- start, watch, end ----
function show(id) { for (const k of ["title", "end", "load"]) $(k).hidden = k !== id; $("hud").hidden = !!id; }
function fresh(seed, rules = 3) { g = S.newGame(seed, rules); V.reset(); V.litV = -1; undo = []; days = []; today = []; tool = sel = null; watch = null; overAt = 0; shop.k = ""; V.want.set(MID, 0, MID); V.turn = 0; V.userZoom = false; V.resize(); setSpeed(1); }
function play(cont) { snd.unlock(); const s = cont && store.get("lob4.save"); fresh(1); mode = "play"; if (s) { g = S.load(s.g); days = s.days; V.litV = -1; } show(null); hud(); if (!s) banner("Day 1", "Same lot, same kit as the AIs. Hold out as long as you can.", 3200); }
export function watchRun(run) { snd.unlock(); fresh(run.seed, run.rules || 1); mode = "watch"; watch = { run, did: [], card: null }; setSpeed(+ONCE.get("speed") || 2); show(null); plan(); hud(); if (run.motto) banner(run.team, run.motto, 3200); }
// An AI can rename its survivors; the rules keep the first names, so the page swaps them wherever they are shown.
const nm = t => { const m = watch && watch.run.names; return m ? String(t).replace(/\b(Ada|Boone|Cass|Duke)\b/g, k => m[k] || k) : t; };
const who = r => r.team || r.model;
function plan() { const d = watch.run.days[g.day - 1]; watch.q = d ? d.actions.slice() : []; watch.wait = d ? 2.2 : .5; watch.card = d; watch.home = false; if (d) V.crew.start(g, d.actions); $("ctitle").textContent = who(watch.run) + ", day " + g.day; $("ctext").textContent = d ? nm(d.note || "") : ""; $("cdo").textContent = ""; $("ctext").hidden = !(d && d.note); $("cdiary").hidden = !(d && d.diary); $("cdiary").textContent = ""; if (d && d.diary) { const b = document.createElement("b"); b.textContent = "Private diary"; $("cdiary").append(b, nm(d.diary)); } }
const verb = a => a[0] === "build" ? `${S.ITEMS[a[1]]?.name || a[1]}${a[4] != null && (a[4] !== a[2] || a[5] !== a[3]) ? ", " + ((Math.max(Math.abs(a[4] - a[2]), Math.abs(a[5] - a[3])) || 0) + 1) + " tiles" : ""}` : a[0] === "gun" ? `${a[1]} takes a ${S.GUNS[a[2]]?.name.toLowerCase() || a[2]}` : a[0] === "move" ? `${a[1]} to (${a[2]}, ${a[3]})` : a[0] === "ammo" ? `${(a[1] || 1) * S.AMMO.rounds} rounds` : a[0] === "trigger" ? `Bomb set to go off at ${a[3]} dead` : a[0] === "repair" ? "Repairs" : a[0] === "reinforce" ? "plates and spikes on a platform" : a[0] === "raise" ? "one more floor on a platform" : "Takes something down";
function director(dt) {      // plays an AI's day, action by action
  if (g.phase !== "day" || g.over) return; const C = V.crew, m = Math.max(1, speed / 2); V.crewSpeed = m; camera(); if (C.on && C.busy) return; watch.wait -= dt * m * C.pace; if (watch.wait > 0) return;
  if (watch.q.length) {
    const a = watch.q.shift(), o = C.order(g, a, () => act(a, true)); if (o.who.length) $("cdo").textContent = nm(`${names(o.who)}: ${a[0] === "repair" ? "repairs" : verb(a).toLowerCase()}`); else if (!o.err) $("cdo").textContent = nm(verb(a));
    watch.wait = o.who.length ? .15 : o.err ? .05 : .7;
  } else if (C.on && !watch.home) { watch.home = true; C.goHome(); $("cdo").textContent = "Everyone back up before dark"; watch.wait = .3; }
  else if (C.on && !C.atHome(g)) return;
  else if (C.on) { C.finish(); watch.wait = .9; }
  else { watch.card = null; if (!V.userZoom) V.tz = V.fit; if (!V.userPan) V.want.set(MID, 0, MID); night(); }
}
const names = l => l.length > 3 ? "Everyone" : l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l.at(-1) : l[0];
function camera() {        // follow the work, unless the viewer has moved the camera
  const C = V.crew; if (!C.on) return; const ps = Object.values(C.people).filter(p => p.q.length); if (!V.userZoom) V.tz = V.fit * (V.w < V.h ? .86 : .68); if (V.userPan) return;
  let x = MID, z = MID; if (ps.length) { x = ps.reduce((a, p) => a + p.x, 0) / ps.length; z = ps.reduce((a, p) => a + p.z, 0) / ps.length; } V.want.x += ((x + MID) / 2 - V.want.x) * .02; V.want.z += ((z + MID) / 2 - V.want.z) * .02;
}
function finish() {
  const r = g.result, was = mode; mode = "end"; const me = watch ? (watch.run.team ? `${watch.run.team} (${watch.run.model})` : watch.run.model) : "You"; $("et").textContent = `${r.nights} night${r.nights === 1 ? "" : "s"}`; $("ex").textContent = `${me} lasted ${clock(r.t)} into night ${r.day} and put down ${r.kills} of them.`;
  if (was === "play") { const b = store.get("lob4.best"); if (!b || r.nights > b.nights || (r.nights === b.nights && r.t > b.t)) store.set("lob4.best", r); store.set("lob4.save", null); store.set("lob4.last", { seed: g.seed, days }); }
  const best = store.get("lob4.best"), rows = runs.map(x => [who(x), x.result, x.team ? x.model : ""]); if (best) rows.push(["Your best", best]); rows.sort((a, b) => b[1].nights - a[1].nights || b[1].t - a[1].t); $("eb").innerHTML = rows.map(([n, x, m]) => `<button disabled><div>${esc(n)}${m ? `<small>${esc(m)}</small>` : ""}</div><span>${x.nights} nights + ${clock(x.t)}</span></button>`).join(""); show("end");
}
function title() { fresh(1); mode = "title"; const s = store.get("lob4.save"); $("cont").hidden = !s; $("runs").innerHTML = runs.map((r, i) => `<button data-r="${i}"><div>${r.team ? esc(r.team) : `Watch ${esc(r.model)}'s fort`}<small>${r.team ? `${esc(r.model)}: "${esc(r.motto)}"` : esc(r.by || "")}</small></div><span>${r.result.nights} nights</span></button>`).join(""); if (runs[0]) for (const a of runs[0].days[0].actions) S.act(g, a); V.want.set(MID + .5, 0, MID + (V.w < V.h ? 9 : 4)); show("title"); }

// ---- pointer ----
const P = new Map(); const cv = $("c"); let pin = 0, moved = 0;
const canBuild = () => mode === "play" && g.phase === "day", line = (a, b) => { let [x, y] = b; if (Math.abs(x - a[0]) >= Math.abs(y - a[1])) y = a[1]; else x = a[0]; const c = v => Math.max(0, Math.min(S.PLOT - 1, v)); return [a[0], a[1], c(x), c(y)]; };
cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (P.size === 2) { drag = null; ghost(); pin = 0; return; } const t = V.tile(e.clientX, e.clientY); if (canBuild() && tool && e.button === 0 && t.every(v => v >= 0 && v < S.PLOT)) { drag = { a: t, b: t }; ghost(t); } });
cv.addEventListener("pointermove", e => {
  const p = P.get(e.pointerId); if (!p) { if (e.pointerType === "mouse" && canBuild()) ghost(V.tile(e.clientX, e.clientY)); return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); p[0] = e.clientX; p[1] = e.clientY;
  if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pin) V.zoomBy(pin / d); pin = d; V.pan(dx / 2, dy / 2); } else if (drag) { drag.b = V.tile(e.clientX, e.clientY); ghost(drag.b); } else if (moved > 6 && mode !== "title") V.pan(dx, dy);
});
const up = e => { const had = P.delete(e.pointerId); if (!had) return; if (mode === "play" && g.phase === "night" && moved < 8 && e.type === "pointerup") { const [x, y] = V.ground(e.clientX, e.clientY); for (const t of g.things) if (t.kind === "bomb" && Math.hypot(t.x + .5 - x, t.y + .5 - y) < 1) t.press = true; return; }   // tap a land bomb at night to set it off yourself
  if (drag && e.type === "pointerup") { const [a, b, c, d] = S.ITEMS[tool]?.drag || tool === "erase" ? line(drag.a, drag.b) : [...drag.b.map(v => Math.max(0, Math.min(S.PLOT - 1, v))), ...drag.b.map(v => Math.max(0, Math.min(S.PLOT - 1, v)))]; if (tool === "erase") { const n = Math.max(Math.abs(c - a), Math.abs(d - b)); for (let i = 0; i <= n; i++) { const x = a + Math.sign(c - a) * i, y = b + Math.sign(d - b) * i; if (S.at(g, x, y)) act(["remove", x, y], true); } } else if (tool === "reinforce" || tool === "raise") act([tool, a, b]); else act(a === c && b === d ? ["build", tool, a, b] : ["build", tool, a, b, c, d]); }
  else if (canBuild() && moved < 8 && e.type === "pointerup") { const [x, y] = V.tile(e.clientX, e.clientY); let s = null, sd = 34; for (const o of g.survivors) if (o.state === "ok") { const t = S.at(g, o.px, o.py), [a, b] = V.screen(o.x, (t ? S.topOf(t) : 0) + .6, o.y), d = Math.hypot(a - e.clientX, b - e.clientY); if (d < sd) { sd = d; s = o; } }   // they stand high up, so pick by where they are on screen
    if (sel != null && s && s.i !== sel && S.at(g, x, y) && !g.survivors.some(o => o.state === "ok" && o.px === x && o.py === y)) s = null; if (s) { sel = sel === s.i ? null : s.i; tool = null; } else if (sel != null && x >= 0 && y >= 0 && x < S.PLOT && y < S.PLOT) act(["move", S.CAST[sel], x, y]); hud(); } drag = null; ghost(); };
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("wheel", e => { e.preventDefault(); V.zoomBy(e.deltaY > 0 ? 1.1 : .9); }, { passive: false });
function ghost(t) { ui.ghost = null; ui.ring = null; if (!t || !canBuild()) return; const [a, b, c, d] = drag && (S.ITEMS[tool]?.drag || tool === "erase") ? line(drag.a, t) : [...t, ...t]; if (a < 0 || b < 0 || a > S.PLOT - 1 || b > S.PLOT - 1) return; if (tool) { ui.ghost = []; const n = Math.max(Math.abs(c - a), Math.abs(d - b)); for (let i = 0; i <= n; i++) { const x = a + Math.sign(c - a) * i, y = b + Math.sign(d - b) * i; ui.ghost.push([x, y, tool === "erase" ? !S.at(g, x, y) : tool === "reinforce" ? !S.canReinforce(g, x, y) : tool === "raise" ? !S.canRaise(g, x, y) : !S.canPlace(g, tool, x, y)]); } const r = tool === "bomb" ? S.ITEMS.bomb.blast : tool === "light" ? S.ITEMS.light.r : tool === "turret" ? S.ITEMS.turret.range : 0; if (r) ui.ring = [c, d, r]; } }

$("shop").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.t) { tool = tool === b.dataset.t ? null : b.dataset.t; shop.k = ""; hud(); } else act(["gun", S.CAST[sel], b.dataset.g]); };
$("who").onclick = e => { const b = e.target.closest("button"); if (!b || !canBuild()) return; const i = +b.dataset.s; if (g.survivors[i].state !== "ok") return; sel = sel === i ? null : i; tool = null; $("shop").scrollLeft = 0; hud(); };
$("undo").onclick = () => { if (!undo.length) return; const keep = g.events; g = S.load(undo.pop()); g.events = keep; today.pop(); V.litV = -1; hud(); }; $("rep").onclick = () => act(["repair"]); $("buy").onclick = () => act(["ammo", 1]); $("go").onclick = night; $("turn").onclick = () => V.turn++; $("snd").onclick = () => { snd.unlock(); $("snd").style.opacity = snd.toggle() ? 1 : .4; }; $("menu").onclick = title; $("home").onclick = title; $("again").onclick = () => play(); $("play").onclick = () => play(); $("cont").onclick = () => play(true);
$("spd").onclick = () => setSpeed({ 1: 2, 2: 4, 4: 8, 8: 1 }[speed] || 1); $("skip").onclick = () => { if (g.phase === "day") { for (const a of watch.q) act(a, true); watch.q = []; watch.wait = 0; V.crew.finish(); } else { while (g.phase === "night" && !g.over) { S.step(g); g.events = g.events.filter(e => ["bite", "over", "dawn"].includes(e.e)); } } };
$("runs").onclick = e => { const b = e.target.closest("button"); if (b) watchRun(runs[b.dataset.r]); };
addEventListener("keydown", e => { if (mode !== "play" && mode !== "watch") return; const n = +e.key; if (n >= 1 && n <= 9 && canBuild()) { tool = Object.keys(S.ITEMS)[n - 1]; sel = null; shop.k = ""; hud(); } else if (e.key === "Escape") { tool = sel = null; hud(); } else if (e.key === "q") V.turn--; else if (e.key === "e") V.turn++; else if (e.key === "z" && canBuild()) $("undo").click(); else if (e.key === "Enter" && canBuild()) night(); }); addEventListener("resize", () => V.resize());

// ---- loop. window.LOB.tick(dt) steps it by hand for video capture ----
let hudT = 0;
export function tick(dt) {
  if (mode === "watch" || mode === "play") { if (watch) director(dt); if (g.phase === "night") { acc += dt * speed; let n = 0; while (acc >= S.DT && n++ < 40) { acc -= S.DT; S.step(g); if (g.phase !== "night") break; } if (n >= 40) acc = 0; if (Math.random() < dt * Math.min(3, g.zombies.length / 14)) snd.play("groan"); if (g.zombies.some(z => z.atk > 0)) snd.play("chew"); events(); } if (g.over && !overAt) overAt = V.time; if (g.over && overAt && V.time - overAt > 3.2 && mode !== "end") finish(); if (g.over && overAt && !P.size) { const s = g.log.filter(l => l.what === "bitten").at(-1), v = s && g.survivors.find(o => o.name === s.name); if (v) { V.want.set(v.x, 0, v.y); V.tz = Math.min(V.tz, 11); } } }
  hudT -= dt; if (hudT <= 0 && mode !== "title" && !$("hud").hidden) { hudT = .25; if (!(drag || (V.time < (hint.hold || 0) && g.phase === "day"))) hud(); } ui.sel = sel; ui.quiet = mode === "title"; V.offY = mode === "play" && g.phase === "day" ? -.14 : -.04; if (mode === "title") V.ang += 0; V.draw(g, dt, 0, ui);
}
function shots() {      // shop pictures, drawn from the real 3D pieces
  const rt = V.r, sc = new T.Scene(), cam = new T.OrthographicCamera(-.75, .75, .69, -.69, .1, 20); cam.position.set(4, 3.4, 5); sc.add(new T.HemisphereLight("#fff", "#456", 1.6)); const d = new T.DirectionalLight("#FFD9A0", 2.4); d.position.set(3, 5, 1); sc.add(d); const mat = new T.MeshLambertMaterial({ vertexColors: true }), pr = rt.getPixelRatio(); rt.setPixelRatio(1); rt.setSize(156, 144, false); rt.setClearColor(0, 0); const E = { wood: ["woodPost", "woodArm"], concrete: ["concPost", "concArm"], turret: ["turret", "turretTop"] };
  for (const k in S.ITEMS) { const o = new T.Group(); for (const id of E[k] || [k]) { o.add(new T.Mesh(V.F[id].m.geometry, mat)); if (id.includes("Arm")) { const m = new T.Mesh(V.F[id].m.geometry, mat); m.rotation.y = Math.PI; o.add(m); } } sc.add(o); const h = { light: 2.2, platform: 1.95, tower: 3.0 }[k] || 1.1, z = Math.max(1, h / 1.25); cam.zoom = 1 / z; cam.updateProjectionMatrix(); cam.lookAt(0, h / 2 - .05, 0); rt.render(sc, cam); thumbs[k] = V.r.domElement.toDataURL(); sc.remove(o); } rt.setPixelRatio(pr); V.resize();
}
(async () => {
  try { const r = await fetch("./runs.json"); if (r.ok) runs = await r.json(); } catch { /* no recorded runs yet */ }
  await V.init("./assets.json", p => $("lb").style.width = p * 100 + "%"); shots(); title();
  V.onhammer = () => snd.play("place"); window.LOB = { go(run, day) { watchRun(run); for (let d = 1; d < day; d++) { for (const a of run.days[d - 1].actions) S.act(g, a); S.startNight(g); this.ff(999); } V.litV = -1; plan(); hud(); }, ff(s) { for (let t = 0; t < s && g.phase === "night"; t += S.DT) S.step(g); g.events.length = 0; }, tick, V, S, get g() { return g; }, watchRun, runs, play, act, night, setSpeed, get mode() { return mode; } }; if (ONCE.has("manual")) return;
  let last = performance.now(); const loop = n => { requestAnimationFrame(loop); const dt = Math.min(.05, (n - last) / 1000); last = n; tick(dt); }; requestAnimationFrame(loop);
})();
