// What an AI is told. Rules and numbers only: no tips on how to win.
import * as S from "./sim.js";
const L = a => a.join("\n");
export const SYSTEM = L([
  "You are in charge of four survivors on a lot in a zombie outbreak: Ada, Boone, Cass and Duke.",
  "By day you build and prepare. Every night the dead attack, and each night there are more of them. The fight plays out by itself: you cannot act at night.",
  "The run ends when the last survivor is bitten. Your only goal: make them last as many nights as possible.",
  "",
  `THE LOT: ${S.PLOT} x ${S.PLOT} tiles. x goes 0 (west) to ${S.PLOT - 1} (east). y goes 0 (north) to ${S.PLOT - 1} (south). A campfire is at (${S.FIRE.x},${S.FIRE.y}); it lights ${S.FIRE.r} tiles around it. An old fort stood here and its four concrete corners are still up, 5 concrete each: around (4,4), (18,4), (4,18) and (18,18). You may keep or remove them. Four platforms already stand at ${S.POSTS.map(p => `(${p})`).join(" ")} with one survivor on each. The dead come in from outside the lot.`,
  "",
  "THINGS TO BUILD (your starting kit is used first, then scrap):",
  ...Object.entries(S.ITEMS).map(([k, i]) => `- ${k}: ${i.cost} scrap, ${i.hp} health${i.range ? `, range ${i.range}` : ""}. ${i.info}${i.solid ? ` Blocks movement. ${i.top} tiles high.` : ""}`),
  "",
  "GUNS (everyone starts with a pistol; one gun each, a new gun replaces the old one):",
  ...Object.entries(S.GUNS).map(([k, w]) => `- ${k}: ${w.cost} scrap, damage ${w.dmg}, ${w.rate} shots a second, range ${w.range} tiles, ${w.ammo} rounds a shot${w.spread ? `, hits up to ${w.spread} in front` : ""}${w.pierce ? `, goes through ${w.pierce}` : ""}${w.cone ? ", hits all in a cone and sets them on fire" : ""}${w.blast ? `, blast radius ${w.blast}` : ""}`),
  `Ammo is shared: ${S.AMMO.cost} scrap for ${S.AMMO.rounds} rounds.`,
  "",
  "THE DEAD:",
  ...Object.entries(S.ZOMBIES).map(([k, z]) => `- ${k}: ${z.hp} health, ${z.speed} tiles a second, ${z.wall} damage a second to whatever blocks it${z.blast ? ", explodes when it dies or reaches a wall" : ""}`),
  "",
  "HOW A NIGHT WORKS:",
  `- Survivors shoot by themselves at the nearest dead in range, over walls. In the dark they only see ${S.BLIND_RANGE} tiles; tiles lit by a floodlight or the campfire can be seen from full gun range.`,
  `- How the dead choose their way: they compare every route to a survivor and take the cheapest. Walking costs 1 per tile. Smashing something costs 1 per ${S.DETOUR.walk} health it has (brutes: 1 per ${S.DETOUR.brute}). So a wood wall with full health is worth a walk of up to ${S.ITEMS.wood.hp / S.DETOUR.walk} extra tiles, concrete ${S.ITEMS.concrete.hp / S.DETOUR.walk}; for a brute it is about ${Math.round(S.ITEMS.wood.hp / S.DETOUR.brute)} and ${Math.round(S.ITEMS.concrete.hp / S.DETOUR.brute)}. If a side is open they walk in there. Wire, spikes and mines do not change their choice.`,
  "- Each day you see the route the dead would walk from every side with the fort as it stands.",
  `- Piles: the dead pressing against the same spot climb on each other. On one tile the bottom layer holds ${S.PILE.layers[0]}, then ${S.PILE.layers.slice(1).join(", ")}; each layer adds ${S.PILE.step} tiles of height, and bodies on the ground add a little more. The bottom layer does full damage, the ones above ${30}%.`,
  `- A pile within ${S.PILE.step_up} of the top of a wall spills over it. A zombie can grab a survivor on the next tile who stands up to ${S.PILE.reach} above its feet. So a platform needs a pile of about ${S.PILE.layers[0] + S.PILE.layers[1] + 1}, a tower about ${S.PILE.layers.slice(0, 4).reduce((a, b) => a + b) + 1}, concrete about ${S.PILE.layers[0] + 1}.`,
  `- Land bombs (from day ${S.ITEMS.bomb.from}, when you also find ${S.BOMB.gift} of them for free) are buried: the dead do not notice them and walking on one does not set it off. The survivors set it off by themselves as soon as the number you chose is inside its blast (a brute counts as ${S.BOMB.brute}). The blast reaches ${S.ITEMS.bomb.blast} tiles, does up to ${S.ITEMS.bomb.dmg} damage to every one of the dead in it (more on later days, as they get tougher) and up to ${S.ITEMS.bomb.wall} to your own things. It works once, and nobody can set it off when all survivors are bitten.`,
  "- Survivors always stand on top of something: a platform, a tower or concrete, one per tile. If it is smashed they fall, run for the nearest free one and climb it. On the ground they are easy to bite.",
  `- A platform or tower can be reinforced where it stands, up to ${S.PLATE.levels} times, for ${S.PLATE.cost} scrap each time. Each level adds ${S.PLATE.hp * 100}% of its original health and spikes that do ${S.PLATE.spikes} damage a second to every one of the dead smashing or climbing it.`,
  `- A platform or tower can also be made taller where it stands, up to ${S.RAISE.floors} extra floors, for ${S.RAISE.cost} scrap each. Each floor lifts the survivor ${S.RAISE.up} tiles, so a much bigger pile is needed to reach them, and adds ${S.RAISE.boost * 100}% range. It does not add health: a tall one can still be smashed from below.`,
  `- One bite is enough. A bitten survivor fights on for ${S.TURN_TIME} seconds, then turns and attacks the others from inside.`,
  `- A night ends when all of them are down, or at sunrise after ${S.NIGHT_MAX} seconds, which burns every zombie still standing. They arrive in waves over the first part of the night. Damage to your fort stays until you repair it. Each morning you find more scrap.`,
  "",
  "ANSWER with one JSON object and nothing else:",
  '{"note": "one or two plain sentences to your survivors about today\'s plan and why", "actions": [ ... ]}',
  "Actions run in order. A tile holds one thing: building on a tile that already has something fails, so to replace it, remove it first (undamaged things go back into your kit, damaged ones give a little scrap).",
  '["build", item, x, y] or a straight line ["build", item, x1, y1, x2, y2]',
  `["trigger", x, y, n]   (for a land bomb you have built: set it off when n of the dead are in its blast; without this it is ${S.BOMB.trigger})`,
  '["reinforce", x, y]   (the platform or tower on that tile, one level)',
  '["raise", x, y]   (the platform or tower on that tile, one floor taller)',
  '["remove", x, y]   ["move", name, x, y]   ["gun", name, gun]   ["ammo", packs]   ["repair"]  (repairs everything you can afford, half price)',
]);
const way = r => r.smash.length ? `${r.walk} tiles, smashing ${r.smash.map(([k, x, y]) => `${k} at (${x},${y})`).join(" and ")}` : `open, a walk of ${r.walk} tiles`;
const count = o => Object.entries(o).filter(([, n]) => n > 0).map(([k, n]) => `${Math.round(n)} ${k}`).join(", ") || "nothing";
// Rules 3: everything the map cannot show, with its tile.
function listed(g) {
  const by = (f, show) => { const m = {}; for (const t of g.things) if (f(t)) (m[t.kind] = m[t.kind] || []).push(`(${t.px},${t.py})${show(t)}`); return Object.entries(m).map(([k, v]) => `${k} ${v.join(" ")}`).join("; "); };
  const dmg = by(t => t.hp < t.max, t => ` ${Math.max(1, Math.floor(100 * t.hp / t.max))}%`), up = by(t => t.lvl || t.floors, t => " " + [t.lvl ? `level ${t.lvl}` : "", t.floors ? `+${t.floors} floor${t.floors > 1 ? "s" : ""}` : ""].filter(Boolean).join(" ")), bombs = by(t => t.kind === "bomb", t => ` set for ${t.trigger}`);
  return [...(dmg ? [`Damaged, health left: ${dmg}.`] : []), ...(up ? [`Upgraded: ${up}.`] : []), ...(bombs ? [`Buried: ${bombs}.`] : [])];
}
export function state(g) {
  const f = S.forecast(g); return L([
    `DAY ${g.day}. Scrap: ${Math.floor(g.scrap)}. Rounds: ${g.rules > 2 ? g.ammo : Math.floor(g.ammo)}. Left in the kit: ${count(g.stock)}.`,
    "Survivors: " + g.survivors.map(s => s.state === "ok" ? `${s.name} at (${s.px},${s.py})${S.at(g, s.px, s.py) ? ` on a ${S.at(g, s.px, s.py).kind}${S.at(g, s.px, s.py).lvl ? ` (reinforced ${S.at(g, s.px, s.py).lvl}x)` : ""}${S.at(g, s.px, s.py).floors ? ` (+${S.at(g, s.px, s.py).floors} floors)` : ""}` : ""} with ${s.gun}` : `${s.name} is gone`).join("; ") + ".",
    `Scouts say tonight: ${count(f.count)}, coming from the ${f.sides.join(", ")}.${g.rules > 2 ? ` They arrive over the first ${Math.round(1 + (34 + Math.min(30, f.day * 3)) * (f.count.brute ? 1.17 : .97))} seconds.` : ""}`,
    ...(g.rules > 1 && f.count.brute ? [`Tonight a brute hits for ${S.smashHit(g.day)}: ${hits(S.ITEMS.wood.hp, g.day)} to break a full wood wall, ${hits(S.ITEMS.concrete.hp, g.day)} for concrete.`] : []),
    ...(g.rules > 2 && f.tough > 1 ? [`The dead are getting tougher: tonight each has ${Math.round((f.tough - 1) * 100)}% more health than listed.`] : []),
    g.things.some(t => t.hp < t.max) ? `Repairing everything costs ${g.things.reduce((a, t) => a + S.repairCost(t), 0)} scrap.` : "Nothing is damaged.",
    ...(g.rules > 2 ? listed(g) : []),
    "The way in right now, from 3 tiles outside the lot: " + Object.entries(S.routes(g)).map(([k, v]) => `${k}: ${way(v)}`).join("; ") + ".",
    "", `Map (w wood, C concrete, ~ wire, ^ spikes, o mine, B land bomb, L light, P platform, T tower, U turret, F campfire, a = Ada, b = Boone, c = Cass, d = Duke, the letter after a survivor = what they stand on, ! ${g.rules > 2 ? "less than 60% health left" : "badly damaged"}):`, S.asciiMap(g),
  ]);
}
export function report(g) {
  const s = g.nightStats; return `Last night (night ${s.day}) lasted ${Math.round(s.time)} seconds. ${s.kills} dead put down${s.fled ? `, ${s.fled} were still attacking at dawn` : ""}. ${s.bombed ? `Your land bombs put down ${s.bombed} of them. ` : ""}${g.things.filter(t => t.kind === "bomb" && t.near != null).map(t => `Your land bomb at (${t.px}, ${t.py}) did not go off: it is set for ${t.trigger}, and the most in its blast at once was ${t.near}. `).join("")}Bitten: ${s.bitten.join(", ") || "nobody"}. Lost: ${count(s.lost)}.${s.dry ? (g.rules > 2 ? " At some point there were too few rounds left for a gun or turret to fire." : " You ran out of ammo.") : ""}`;
}
// Rules 2: what changes in the briefing. Hits are given for a wall with full health.
const hits = (hp, day) => Math.ceil(hp / S.smashHit(day));
const RULES2 = SYSTEM
  .replace('{"note": "one or two', '{"diary": "your private diary for today, two to five sentences: what happened last night, what you make of it, and what is on your mind for tonight. Your survivors never see it, and you get all your entries back each morning.", "note": "one or two')
  .replace("By day you build and prepare.", `The first day is one long building day: you have ${S.PREP} scrap to design your whole fort in one plan. After that you get a short turn each morning to repair and add things, with 150 scrap plus 15 for every day so far.`)
  .replace(`${S.ZOMBIES.brute.wall} damage a second to whatever blocks it`, `smashes whatever blocks it with one big hit a second, and hits harder every day`)
  .replace(/; for a brute it is about \d+ and \d+\./, "; for a brute it is much less, and it gets less every day.");
// Rules 3: written again from the code after an outside audit. Every number a player could want, and no advice about what to do with them.
const I = S.ITEMS, G = S.GUNS, Z = S.ZOMBIES, P = S.PILE, pct = x => Math.round(x * 100) + "%";
const RULES3 = L([
  "You are in charge of four survivors on a lot in a zombie outbreak: Ada, Boone, Cass and Duke.",
  `By day you build and prepare. On day 1 you have ${S.PREP} scrap and a starting kit. From day 2 on you find 150 scrap plus 15 times the day number each morning. Unspent scrap and rounds are kept. Every night the dead attack, and each night there are more of them. The fight plays out by itself: you cannot act at night.`,
  "The run ends when the last survivor is bitten. Your only goal: make them last as many nights as possible.",
  "",
  `THE LOT: ${S.PLOT} x ${S.PLOT} tiles. x goes 0 (west) to ${S.PLOT - 1} (east). y goes 0 (north) to ${S.PLOT - 1} (south). You can only build on the lot. A campfire is at (${S.FIRE.x},${S.FIRE.y}); it lights ${S.FIRE.r} tiles around it and nothing can walk over it. An old fort stood here and its four concrete corners are still up, 5 concrete each: around (4,4), (18,4), (4,18) and (18,18). You may keep or remove them. Four platforms already stand at ${S.POSTS.map(p => `(${p})`).join(" ")} with one survivor on each. The dead start about 12 tiles outside the lot, sometimes a little further out, spread over the middle 45 tiles of the sides you are told each morning.`,
  "",
  "THINGS TO BUILD (your kit is used first, then scrap). Solid things block movement:",
  `- wood: ${I.wood.cost} scrap, ${I.wood.hp} health, solid, ${I.wood.top} tile high. Nobody can stand on it.`,
  `- concrete: ${I.concrete.cost} scrap, ${I.concrete.hp} health, solid, ${I.concrete.top} tiles high. One survivor can stand on it.`,
  `- platform: ${I.platform.cost} scrap, ${I.platform.hp} health, solid, ${I.platform.top} tiles high. One survivor can stand on it, with ${pct(I.platform.boost - 1)} more gun range.`,
  `- tower: ${I.tower.cost} scrap, ${I.tower.hp} health, solid, ${I.tower.top} tiles high. One survivor can stand on it, with ${pct(I.tower.boost - 1)} more gun range.`,
  `- turret: ${I.turret.cost} scrap, ${I.turret.hp} health, solid, ${I.turret.top} tiles high. Shoots by itself: range ${I.turret.range}, damage ${I.turret.dmg}, ${I.turret.rate} shots a second, ${I.turret.ammo} rounds a shot from the shared ammo.`,
  `- light: ${I.light.cost} scrap, ${I.light.hp} health, solid, ${I.light.top} tiles high. Lights ${I.light.r} tiles around it.`,
  `- wire: ${I.wire.cost} scrap, ${I.wire.hp} health. The dead on it move at 35% speed and take 5 damage a second. Each one wears it down by 6.5 health a second, a brute by 25.`,
  `- spikes: ${I.spikes.cost} scrap, ${I.spikes.hp} health. The dead on it take 20 damage a second. Each one wears it down by 20 health a second.`,
  `- mine: ${I.mine.cost} scrap. Goes off when one of the dead steps on it: blast radius 1.9, 170 damage to the dead, 60 to your own things. Works once.`,
  `- bomb: ${I.bomb.cost} scrap, from day ${I.bomb.from} (you also find ${S.BOMB.gift} for free that day). Buried: walking on it does nothing. The survivors set it off as soon as the number of dead you chose is inside its blast (a brute counts as ${S.BOMB.brute}): blast radius ${I.bomb.blast}, ${I.bomb.dmg} damage to the dead (more on later days, in step with their health), ${I.bomb.wall} to your own things. Works once, one bomb about every half second at most (the one built first goes first, the others must still have enough dead in range when their turn comes), and only while a survivor is unbitten.`,
  "Wire, spikes, mines and bombs do not block movement. Wire, spikes and mines only work on the dead whose feet are less than 0.5 above the ground. None of them hurts survivors.",
  "",
  "GUNS (everyone starts with a pistol; one gun each, a new gun replaces the old one):",
  ...Object.entries(G).map(([k, w]) => `- ${k}: ${w.cost} scrap, damage ${w.dmg}, ${w.rate} shots a second, range ${w.range} tiles, ${w.ammo} round${w.ammo === 1 ? "" : "s"} a shot${{ shotgun: ". Hits up to 4 in a cone about 43 degrees wide (if more are in it, the 4 that arrived first that night); damage is 1.6 times that when touching, falling to 0.6 times at full range", rifle: ". Goes through: hits the first 2 in a line reaching 0.35 tiles to each side. Treats the dead with more than 100 full health as 3 tiles nearer when it picks a target", flamer: ". Hits all in a cone about 52 degrees wide and sets them on fire: 9 damage a second for 2 seconds after the last hit", launcher: `. Blast radius ${w.blast}, does not hurt your own things. Picks targets like the rifle` }[k] || ""}`),
  `Ammo is shared by all guns and turrets: ${S.AMMO.cost} scrap for a pack of ${S.AMMO.rounds} rounds. You start with ${S.START.ammo}. Without enough rounds a survivor can only hit the dead closer than 1.5 tiles, for 16 damage every 0.8 seconds, and turrets stop.`,
  "Every blast does its full damage at the centre and half at the edge. Blasts reach your own things up to 0.3 tiles further than the radius, and do not damage bombs. A mine blast is centred on the zombie that stepped on it. A mine caught in the blast of a bomb, a bloater or another mine is destroyed without going off. Only the target has to be seen: the others hit by the same shot or blast can be in the dark.",
  "",
  "THE DEAD (speed varies by up to 15% either way):",
  `- walker: ${Z.walker.hp} health, ${Z.walker.speed} tiles a second, ${Z.walker.wall} damage a second to whatever blocks it`,
  `- runner: ${Z.runner.hp} health, ${Z.runner.speed} tiles a second, ${Z.runner.wall} damage a second to whatever blocks it`,
  `- bloater: ${Z.bloater.hp} health, ${Z.bloater.speed} tiles a second. Explodes when it dies, and at once when it starts on a solid thing it cannot walk over: blast radius ${Z.bloater.blast}, ${Z.bloater.blastDmg} damage to your things, 45 to other dead`,
  `- brute: ${Z.brute.hp} health, ${Z.brute.speed} tiles a second. Hits whatever blocks it once a second, the first time after half a second; a swing it has begun carries over to the next thing. The hit is ${S.SMASH.hit} damage on day ${S.SMASH.from} and grows by ${S.SMASH.grow} every day after`,
  "From day 6 on all the dead gain health, 8% of the numbers above for every day after day 5. Each morning you are told what comes that night and from which sides. You are not told about later nights.",
  "",
  "HOW A NIGHT WORKS:",
  `- Shooting: survivors and turrets shoot by themselves at the nearest of the dead in range, over walls. They see ${S.BLIND_RANGE} tiles in the dark. The dead on lit tiles can be seen from full gun range.`,
  `- Routes: the dead compare every way to a survivor and take the cheapest. Walking costs 1 per tile (1.4 diagonally, and they cannot cut the corner of a solid thing). Going through a solid thing costs 1 for every ${S.DETOUR.walk} health it has left; for a brute, 1 for every ${S.DETOUR.brute} health on day ${S.SMASH.from}, and that number grows in step with its hit. What a survivor stands on counts too, with its health. Wire, spikes, mines and bombs do not change their choice. They lean a little toward spots where others are already pressing.`,
  "- Each morning you see the route an ordinary zombie would take from the middle of every side with your fort as it stands. The list of things it would smash leaves out what the survivor at the end stands on. Brutes, and routes during the night when things break, can differ.",
  `- Piles: the dead who press against a solid thing from the same tile stand on each other. The bottom layer holds ${P.layers[0]}, the layers above it ${P.layers.slice(1).join(", ")}, ${P.layers.reduce((a, b) => a + b)} in all; any more join the top layer at the same height. Each layer stands ${P.step} higher than the one below; the bottom layer stands on the ground or on whatever is under it. Feet rise 1.1 tiles a second until they reach that height. Every body on a tile raises its ground by ${P.body} (a brute's by ${P.body * 4}), up to ${P.bodyMax}, until the night ends. The bottom layer does full damage to the thing in the way, the layers above it 30%.`,
  `- Climbing over: one of the dead whose feet are within ${P.step_up} of the top of a solid thing walks over it onto its top and down the other side, unless a survivor stands on it.`,
  `- Biting: a survivor on top of something is grabbed by one of the dead about one tile away or closer whose feet are at most ${P.reach} below the survivor's (a brute: ${+(P.reach * 1.4).toFixed(2)}). ${P.grab} seconds within reach is a bite; on the ground it takes 0.4 seconds, with nothing solid in between, by one of the dead within 0.8 tiles whose feet are below 0.6. Time out of reach counts down again at the same rate. One bite is enough.`,
  `- A bitten survivor fights on for ${S.TURN_TIME} seconds, then turns into a runner with 110 health inside your fort. One who is bitten and has not turned by sunrise is lost too.`,
  "- Survivors always stand on a platform, a tower or concrete, one per tile. If it breaks they fall, are stunned for 1.2 seconds (they cannot shoot or be bitten then), and run for the nearest free one, preferring ones with fewer dead around them, and climb it in 0.7 seconds. They run 2.3 tiles a second, and 0.9 once they have spent 3.5 seconds running from the dead close by. If nothing is free they stay on the ground. At sunrise everyone goes back to their own place, or if that is gone to the free one nearest to it.",
  `- Reinforce: a platform or tower, up to ${S.PLATE.levels} levels, ${S.PLATE.cost} scrap each. Each level adds ${pct(S.PLATE.hp)} of its original health, and ${S.PLATE.spikes} damage a second to every one of the dead pressing against it.`,
  `- Raise: a platform or tower, up to ${S.RAISE.floors} floors, ${S.RAISE.cost} scrap each. Each floor makes it ${S.RAISE.up} tiles higher and adds ${S.RAISE.boost * 100} percentage points of gun range. It adds no health.`,
  `- The dead arrive in four waves over the first part of the night. The night ends when all of them are down, or at sunrise after ${S.NIGHT_MAX} seconds, which burns every zombie still standing. Damage to your things stays until you repair it.`,
  "",
  "ANSWER with one JSON object and nothing else:",
  '{"diary": "your private diary for today, two to five sentences: what happened last night, what you make of it, and what is on your mind for tonight. Your survivors never see it, and you get all your entries back each morning.", "note": "one or two plain sentences to your survivors about today\'s plan and why", "actions": [ ... ]}',
  "You get two replies a day: first your plan, then one look at the result, with any orders that failed, to change or add things before dark. The diary and note of the first reply are the ones that are kept. Your list can have as many actions as you like. A reply that is not valid JSON can be sent again twice; after that it counts as an empty list.",
  "Actions run in order, x and y are whole numbers. A tile holds one thing, so remove what is there before you build something else on it.",
  '["build", item, x, y] or a straight line, both ends included, ["build", item, x1, y1, x2, y2]   (a tile that cannot be built on is skipped, the rest of the line is still built)',
  `["trigger", x, y, n]   (for a bomb you have built: set it off when n of the dead, 1 to 200, are in its blast; without this it is ${S.BOMB.trigger})`,
  '["reinforce", x, y]   ["raise", x, y]   (the platform or tower on that tile, one level or floor)',
  '["remove", x, y]   (not while a survivor stands on it. Undamaged: it goes back into your kit. Damaged: you get half its price times the share of health it has left. Either way you get half of what you paid for levels and floors, times that share. Both rounded down)',
  '["move", name, x, y]   (to any platform, tower or concrete with nobody on it)   ["gun", name, gun]   ["ammo", packs]',
  '["repair"]   (repairs everything you can afford, the worst damaged first; each costs half its price, levels and floors included, times the share of health it has lost, rounded up)',
]);
export const systemFor = rules => rules < 2 ? SYSTEM : rules < 3 ? RULES2 : RULES3;
