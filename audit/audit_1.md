# Independent audit: Zombie Defence AI competition

**Overall finding: the game simulation is model-neutral, but the proposed competition is not yet a controlled comparison of the four models.** There are material differences in how the models are run, several consequential discrepancies between the rules and the simulation, and some hidden limitations in the runner that could affect the results.

I found **no evidence in the supplied code of a deliberate advantage for Claude**, or of special treatment for any named model inside the game simulation. Claude's involvement in designing the game is nevertheless a legitimate concern about the independence of the experiment.

This is a static audit of the supplied source code, not an execution test. I have not independently verified the provider APIs, actual model versions, Kimi configuration, or completed game records.

### Severity scale

- **High:** Could materially change the competition result or undermine the main claim made about it.
- **Medium:** Could affect decisions, performance, comparability or interpretation in a meaningful way.
- **Low:** A limited discrepancy, edge case, reporting problem or reproducibility issue.

Where I say **all players**, I mean the problem applies equally in the code. It may still reward some models more than others in practice.

---

# 1. Fairness of the game and runner

## 1.1 The game simulation itself

**Finding: Fine, with one important qualification about randomness.**

`src/sim.js` does not receive a model name, provider, thinking effort or team identity.

All players get the same:

- Starting resources and equipment.
- Map and starting positions.
- Building prices and health.
- Weapons and combat mechanics.
- Zombie generation formulas.
- Daytime income.
- Available actions.
- Survival and scoring conditions.

There is no Claude-specific bonus, GPT-specific penalty, hidden difficulty adjustment based on provider, or model-dependent interpretation of combat.

The game also does not reward writing style, diary quality, explanations or token expenditure. These cannot directly influence the score.

### Finding 1 — The same seed does not guarantee completely identical enemy behaviour

**Severity: Low**  
**Location:** `sim.js` — `startNight()`, `spawn()`, `step()`  
**Affected:** All players; no predetermined beneficiary.

The forecast and scheduled arrivals for a particular day are generated from the same seed and day number. That is good.

However, the random number generator is also used when bitten survivors turn into runners. Those extra spawns consume random numbers, potentially changing the speed and movement offsets of subsequently spawned scheduled zombies.

Consequently, two players reaching the same night can face slightly different individual enemy characteristics after their games diverge.

This is not evidence of unfair manipulation. It is a consequence of sharing one random stream between scheduled enemies and gameplay-generated enemies.

**Smallest fix:** Give scheduled enemies and turned survivors separate random streams, or generate each scheduled enemy's attributes when constructing the night's queue.

Alternatively, describe the games as having **the same seeded wave schedule**, rather than claiming every individual enemy is identical.

---

## 1.2 Every provider branch

Here is what the runner actually does, regardless of what its comments or command-line options suggest.

| Provider | Where the rules go | Thinking control | Reply limit | Other differences |
|---|---|---|---|---|
| Anthropic | System prompt | Adaptive thinking; `--effort` forwarded | `MAX_OUT`, default 16,000 | Requests summarized thinking |
| OpenAI | Instructions | `--effort` forwarded | `MAX_OUT`, default 16,000 | Requests automatic reasoning summary; `store:false` |
| DeepSeek | System message | No explicit thinking effort or mode sent | `MAX_OUT`, default 16,000, configurable | Collects reasoning content if returned |
| Kimi | First user message in a Kimi Code session | **No effort parameter sent** | **No runner-enforced reply limit** | Additional agent instructions, session history and CLI environment |
| OpenRouter | System message | No explicit effort sent | `MAX_OUT`, default 16,000 | Provider-specific defaults and routing |
| Ollama | System message | Separate `--think yes/no` option | Hard-coded 16,000 | JSON mode, temperature 0.7, context 32,768 |

The planned four-player competition uses the first four branches.

### Finding 2 — Kimi is not being run through an equivalent interface

**Severity: High**  
**Location:** `ai_run.mjs` — `kimi()` and the `prov === "kimi"` branch of `ask()`  
**Affected:** Kimi specifically; direction uncertain.

Claude, GPT and DeepSeek receive the game rules as high-priority instructions through their respective APIs.

Kimi receives them as part of a **user message**, beneath Kimi Code's own agent instructions.

The supplied code does not establish what those additional instructions say. The contents of `.kimi-code/player.md` are not supplied either.

Kimi may therefore have:

- Additional instructions competing with the game rules.
- Different output-format expectations.
- Different context-management behaviour.
- Different handling of reasoning and conversation history.
- Additional behaviour inherited from a coding-agent environment.

Kimi also receives subsequent messages through a resumed CLI session, whereas the other three providers receive an explicitly reconstructed message list.

This could help or hurt Kimi. It is not possible to determine the direction from this code.

**Smallest fix:** Use Kimi's direct model API with the same logical message structure as the other three.

If that is impossible, publish the exact agent file, CLI version, model configuration and additional system instructions, and describe the entrant as **Kimi running through Kimi Code**, not simply the underlying model.

### Finding 3 — The runner does not set Kimi to high thinking effort

**Severity: High**  
**Location:** `ai_run.mjs` — `EFFORT`, `kimi()`, `ask()`, and the saved `run.effort` field  
**Affected:** Kimi; also the credibility of the comparison.

The planned settings say:

> High thinking effort for Claude, GPT and Kimi.

The code forwards `EFFORT` to Anthropic and OpenAI.

It never forwards that value to Kimi.

Nevertheless, the saved run records:

```js
effort: EFFORT || "default"
```

This means a Kimi run launched with `--effort high` can be recorded as high effort even though the runner did not request it.

Kimi could independently be configured to high effort through its external configuration, but the supplied runner neither establishes nor verifies that.

**Smallest fix:** Explicitly configure and verify Kimi's supported effort setting, and save both the requested and effective configuration. If it cannot be verified, label it **provider/CLI default or externally configured**, not high.

### Finding 4 — Different and unenforced reasoning/reply budgets

**Severity: High for an equal-budget comparison; Medium for a demonstration of each configuration**  
**Location:** `ai_run.mjs` — `MAX_OUT` and provider request bodies  
**Affected:** DeepSeek potentially benefits from additional room; Kimi's effective allowance is unknown.

DeepSeek's larger planned reply limit is a genuine difference in the experimental conditions.

There is a reasonable justification for it: a model that produces much more reasoning may otherwise lose its final JSON answer to truncation.

But a larger limit can also allow more reasoning and planning before answering. It is not automatically a neutral accommodation.

Additionally:

- The three API providers do not necessarily account for internal reasoning and visible output identically.
- Kimi's branch does not use `MAX_OUT` at all.
- A high setting across different providers does not imply an equal amount of computation.
- DeepSeek's default thinking behaviour is not established by the source code.

**Smallest fix:** Decide which experiment you are conducting:

1. **Equal nominal budget:** apply comparable supported controls, acknowledging that tokens and effort are not perfectly equivalent.
2. **Each model in a chosen practical configuration:** retain the different settings but publish them, including limits, usage and truncations.

The second design is defensible. Calling it an equal-compute contest is not.

### Finding 5 — Kimi's no-tools enforcement is incomplete

**Severity: Medium, potentially High if tool access actually occurred**  
**Location:** `ai_run.mjs` — `kimi()`  
**Affected:** Kimi could benefit from unintended access.

There are sensible precautions:

- An otherwise empty working directory is required.
- Tool calls in CLI output cause rejection.
- Available session logs are inspected for tool availability and use.

However:

- The runner checks that the agent file exists, not that its contents actually specify `tools: []`.
- The `.kimi-code` directory itself is exempted from the empty-directory check.
- If a relevant session log cannot be found, the additional verification is skipped.
- An empty working directory is not, by itself, a filesystem sandbox.

There is **no evidence that Kimi actually used tools**. The problem is that the code does not conclusively establish that it could not.

**Smallest fix:** Validate the agent configuration, require the relevant audit log to exist and pass verification, and fail closed if verification is unavailable. Prefer a direct model API with no tools supplied.

### Finding 6 — Kimi has a unique prompt-length failure condition

**Severity: Medium**  
**Location:** `ai_run.mjs` — Windows command-line check in `kimi()`  
**Affected:** Kimi only.

Kimi's prompt is passed as a command-line argument. On Windows the runner rejects prompts approaching the command-line length limit of 32,767 characters.

Under rules 3, the entire accumulated diary and notes are sent every morning. This can eventually exceed that limit.

In the worst case the runner preserves 1,500 diary characters and 600 note characters per day, before formatting, rules and map information. Accordingly, the Windows limit could become relevant well before the 40-day game limit.

The other providers submit their prompts over HTTP and do not have this particular restriction.

**Smallest fix:** Use a direct API or a supported input mechanism without the command-line restriction. An infrastructure failure must result in a pause and continuation, not an elimination.

---

## 1.3 The two unused provider branches

### Finding 7 — Ollama and OpenRouter are not equivalent drop-in competitors

**Severity: Medium if subsequently included; no effect on the planned four games**  
**Location:** `ai_run.mjs` — Ollama and OpenRouter branches.

**Ollama** uniquely receives:

- Enforced JSON output mode.
- Temperature 0.7.
- A fixed 32,768-token context.
- A fixed 16,000-token generation allowance.
- A separate thinking switch.

JSON mode could help avoid invalid replies, while the context limit could hurt longer runs.

**OpenRouter** receives the general chat-completions format but no explicit thinking configuration or routing controls. Its actual backend behaviour may depend on the routed provider.

**Smallest fix:** If either is added to a later competition, establish its effective settings and include it in the same configuration audit.

Neither branch affects the proposed four-player result while unused.

### Parts that are fine

The Anthropic and OpenAI branches both genuinely forward the requested effort setting. Their different API field names are appropriate adaptations to different interfaces.

The DeepSeek branch genuinely leaves thinking configuration to the provider's default.

The different methods of collecting reasoning information are not themselves gameplay advantages: the runner does not feed the separately collected `LAST` reasoning records back to the API players.

However, those records should not be presented as equivalent measurements of how much each model thought. Some are summaries, some may contain provider-returned reasoning, and Kimi's records come from a different mechanism.

---

# 2. Problems shared by the runner

These issues are not explicitly targeted at any provider, but can still affect which model wins.

| Severity | Location and finding | Who could be affected | Smallest fix |
|---|---|---|---|
| **High** | `apply()` silently executes only the first **120 actions per reply**, through `.slice(0,120)`. The rules never disclose this. | Models producing longer or more detailed construction plans. | State the limit explicitly and report every discarded action, or remove the limit. |
| **Medium** | The rules describe one long first turn and short later turns, but the runner allows **two planning opportunities every day**, with the same configured output allowance and action limit. | Models that discover and exploit the second planning opportunity benefit. | Explain the exact two-stage turn structure before day 1. |
| **Medium** | `turn()` permits up to three attempts per planning opportunity. After three invalid answers the runner silently substitutes an empty action list. | Models prone to formatting problems or truncation. | Disclose the retry policy and distinguish malformed answers from infrastructure or truncation failures. |
| **Medium** | Provider completion status and finish reasons are not checked for output truncation. A truncated JSON answer can be treated as a model formatting failure. | Especially models producing long reasoning or action lists. | Record and check provider-specific completion status before scoring a reply as invalid. |
| **Medium** | `tidy()` accepts several undocumented alternate action formats, but not consistently. For example, a `trigger` action written as an object is not normalized like the other supported object actions. | Models that naturally use the accepted alternate formats benefit; others may be penalized. | Use one published action schema, or fully document and consistently implement the accepted alternatives. |
| **Medium** | `act()` uses integer coercion such as `q \| 0`. Missing or malformed coordinates can become zero, and fractional coordinates are truncated rather than rejected. | Models making formatting mistakes may accidentally perform unintended actions. | Validate action types, required arguments and integer coordinates before execution. |
| **Medium** | `back()` substitutes survivor names in **every string position** of an action, rather than only survivor arguments. The naming ban does not include action names such as `Build`, `Move`, `Ammo` and `Repair`. | A model choosing one of those valid survivor names can inadvertently break its own commands. | Restrict name conversion to the survivor field of `move` and `gun`; reserve all action keywords. |
| **Medium** | `naming()` asks for a different JSON format while the system instructions still demand the game-answer JSON format. | Models that follow higher-priority formatting instructions particularly strictly may struggle. | Use a separate naming prompt without the gameplay answer schema, or name the teams after the game. |
| **Medium** | The diary promise is not fully honoured. Only the **first** response's diary and note are saved; the second response's diary and note are discarded. Saved texts are also truncated to 1,500 and 600 characters respectively. | Models putting their final reasoning or intended memory in the second response. | Explicitly state what is retained, or preserve the final diary and note. |
| **Medium** | Errors in the second planning opportunity are saved to the run record but are never directly reported to the player next morning. | Models making last-minute construction changes or mistakes. | Include the previous day's final action errors in the next morning's report. |
| **Medium** | The shared spending cap applies to Anthropic, OpenAI, DeepSeek and OpenRouter, but not Kimi or Ollama. A more expensive configuration can reach the cap earlier. | Later or more expensive paid entrants could be interrupted. | Guarantee funding for every run and treat cap stops as pauses, never game results. |
| **Low** | `--resume` checks model ID, seed, rules and reconstructed night count, but not effort, output limit, code version or complete reconstructed game state. | Any resumed player. | Save and verify the effective configuration, source revision and a game-state checksum. |
| **Low** | The saved run records effort but not the configured maximum output limit or all provider-specific settings. | All; particularly important for DeepSeek and Kimi. | Save the complete effective configuration with each run. |

## 2.1 An especially important hidden limit

The 120-action limit deserves emphasis.

This is not a maximum of 120 constructions. A single line-build action can construct many tiles.

A model using compact line commands therefore has a substantial practical advantage over one that lists individual tile placements.

That might be acceptable if compact planning is intentionally part of the challenge. It is not acceptable to silently discard valid, properly formatted orders without telling the player that the limit exists.

There are two replies per day, so the actual maximum is **240 processed action entries per day**, provided each reply stays within its respective limit.

## 2.2 Naming and the map

The name-swapping mechanism is broadly reasonable.

The map continues to use `a`, `b`, `c`, `d`, but the accompanying legend is also passed through the name substitution. Therefore, the map letters still identify the intended survivors.

The fact that a renamed survivor's name may not start with the displayed letter is not inherently a bug.

The dangerous part is the overly broad reverse substitution described above.

## 2.3 Spending and retries

The shared HTTP retry mechanism is materially the same across the API providers: an initial attempt and up to three retries for request failures.

Kimi does not use that HTTP retry mechanism.

Also, the spending estimator uses character length divided by 2.5 as an estimate of input tokens. That is not a guaranteed upper bound on actual token usage, despite the stronger claim in the comments.

**Severity: Low for gameplay, Medium for financial controls.**  
**Affected:** Paid-provider runs.  
**Smallest fix:** Treat this as an estimate, use actual provider usage reporting and maintain a sufficient reserve.

---

# 3. Numerical audit of the rules

The runner defaults to rules version 3. That is the correct version to compare against the supplied rules text.

The distinction matters: the original simulation defaults to rules version 1 if called directly, but the supplied runner explicitly passes its selected rules version.

## 3.1 Starting conditions

| Quantity | Rules/example | Code | Finding |
|---|---:|---:|---|
| Buildable plot | 23 × 23 | 23 × 23 | Correct |
| Coordinate range | 0–22 | 0–22 | Correct |
| Campfire position | 11,11 | 11,11 | Correct |
| Campfire light radius | 5 | 5 | Correct |
| Concrete ruins | 4 × 5 | 20 total | Correct |
| Starting platforms | 4 | 4 | Correct |
| Platform positions | (9,9), (13,9), (9,13), (13,13) | Same | Correct |
| Starting scrap | 1,000 | 1,000 | Correct |
| Starting ammunition | 300 | 300 | Correct |
| Wood kit | 48 | 48 | Correct |
| Concrete kit | 4 | 4 | Correct |
| Wire kit | 8 | 8 | Correct |
| Spike kit | 4 | 4 | Correct |
| Mines | 2 | 2 | Correct |
| Lights | 3 | 3 | Correct |
| Towers | 1 | 1 | Correct |
| Spare platforms, bombs and turrets | None | None | Correct |
| Ammunition purchase | 15 for 200 | 15 for 200 | Correct |
| Daily income after day 1 | 150 + 15 per day | `150 + 15 × day` | Correct, but clarify wording |

Day 2 income is **180**, day 3 is **195**, and day 4 is **210**.

The first-night count of 25 walkers is correct.

The west direction in the example is seed-dependent. The example does not identify its seed, so it cannot be checked against the planned seed from that information alone. If it is intended to represent the runner's default seed of 1, the supplied forecast algorithm selects east, not west.

**Severity: Low.**  
**Smallest fix:** Label the example with its actual seed and generate the example directly from the selected competition configuration.

The initial map, ruins, survivor positions and displayed route lengths are otherwise consistent with the supplied state.

---

## 3.2 Buildings and equipment

All the following base costs and health values agree with the code.

| Item | Scrap | Health | Height | Other listed numerical facts |
|---|---:|---:|---:|---|
| Wood | 5 | 150 | 1.0 | Correct |
| Concrete | 14 | 500 | 1.15 | Correct |
| Wire | 6 | 260 | — | 5 damage/s correct; speed wording slightly wrong |
| Spikes | 10 | 480 | — | 20 damage/s correct |
| Mine | 12 | 1 | — | 170 damage, radius 1.9, 60 structure damage correct |
| Land bomb | 45 | 1 | — | Day 5, 300 base damage, radius 2.6, 90 structure damage correct |
| Floodlight | 25 | 70 | 1.9 | Radius 7 correct |
| Platform | 30 | 650 | 1.7 | +15% range correct |
| Tower | 60 | 800 | 2.6 | +35% range correct |
| Turret | 100 | 160 | 0.9 | Range 7, damage 13, nominal rate 2.4, ammunition 0.5 correct |

The important discrepancies are in how these numbers are applied.

### Finding 8 — Trap effects and durability are incompletely described

**Severity: Medium**  
**Location:** `sim.js` — trap handling inside `step()`  
**Affected:** All players; especially trap-heavy strategies.

The rules say wire slows enemies to a third. The actual multiplier is **0.35**, not exactly one third.

More importantly, trap durability is not explained.

| Trap | Actual effect per exposed enemy | Durability lost |
|---|---|---|
| Wire | 5 damage/s, movement ×0.35 | 6.5 health/s normally; 25 health/s against a brute |
| Spikes | 20 damage/s | 20 health/s |
| Mine | One explosion | Consumed |

These effects accumulate when several zombies occupy the same trap.

The code also requires a zombie's feet to be below height **0.5** before wire, spikes or mines affect it. Elevated zombies can bypass them.

Finally, spikes do not hurt “everything that walks over it.” The trap code affects zombies, not survivors running across them.

**Smallest fix:** State the movement multiplier, damage, wear rates, height restriction and exemption for survivors.

### Finding 9 — Explosion damage, radius and friendly damage are misleadingly described

**Severity: High**  
**Location:** `sim.js` — `blast()`, `hurtThing()`, `hurtZombie()`  
**Affected:** All players, especially those using explosives or positioning structures around bloaters.

Every explosion uses distance-based damage falloff.

For zombies:

\[
\text{damage}=D\left(1-\frac{0.5d}{r}\right)
\]

inside radius \(r\).

For destructible objects the effective radius is **0.3 tiles larger**.

| Explosion | Zombie radius | Maximum zombie damage | Structure radius | Maximum structure damage |
|---|---:|---:|---:|---:|
| Mine | 1.9 | 170 | **2.2** | 60 |
| Land bomb | 2.6 | 300 × toughness | **2.9** | 90 |
| Bloater | 1.7 | 45 | **2.0** | 170 |
| Grenade launcher | 1.7 | 80 | None | 0 |

The rules explicitly describe a bloater damaging buildings within 1.7 tiles. The actual structure-damage radius is 2.0.

Explosions can damage much more than walls: lights, towers, platforms, turrets and ordinary traps are also vulnerable.

Land bombs are an exception. `hurtThing()` explicitly ignores them, despite their listed one health.

Ordinary mines destroyed by another explosion disappear without necessarily detonating themselves.

Survivors do not take direct blast damage in this simulation.

**Smallest fix:** Add the table above and one sentence describing falloff, immunity and the absence of direct survivor blast damage.

### Finding 10 — Land bombs trigger at a smaller radius than advertised

**Severity: High**  
**Location:** `sim.js` — `bombLoad()`, `detonate()`, `step()`; `brief.js` — `report()`  
**Affected:** All players using land bombs.

This is one of the clearest consequential errors in the rules.

The rules say the bomb goes off when the chosen number of enemies are inside its blast radius of 2.6 tiles.

The code counts enemies only when:

```js
distanceSquared < 2.6 * 2.6 * 0.8
```

The actual counting radius is therefore:

\[
2.6\sqrt{0.8}\approx 2.326
\]

The counting area is only **80% of the nominal blast area**.

There are further undisclosed mechanics:

- Trigger settings must be between **1 and 200**.
- The default is 6.
- A brute counts as 4.
- Only one land bomb can detonate at a time.
- There is a shared approximately half-second cooldown between detonations.
- Another bomb reaching its threshold during that cooldown may not fire if enemies disperse before it is checked again.
- The reported maximum number of enemies near an unexploded bomb is based on the smaller counting radius, and checks are skipped during cooldown.

The day-5 unlock, two free bombs, default threshold, brute weighting and base damage are correct.

**Smallest fix:** Either change `bombLoad()` to count the full blast radius or accurately describe the 2.326-tile sensor radius, cooldown and valid settings. Correct the report to refer to the sensor area rather than the blast area.

---

## 3.3 Weapons

The listed base specifications match `GUNS`.

| Weapon | Cost | Damage | Nominal shots/s | Range | Rounds/shot | Base values |
|---|---:|---:|---:|---:|---:|---|
| Pistol | 0 | 15 | 1.2 | 6 | 1 | Correct |
| Shotgun | 30 | 26 | 0.6 | 4.5 | 2 | Correct |
| SMG | 45 | 10 | 4.8 | 6 | 0.5 | Correct |
| Rifle | 50 | 65 | 0.6 | 10 | 2 | Correct |
| Flamethrower | 80 | 9 | 3 | 4 | 1 | Correct |
| Grenade launcher | 110 | 80 | 0.27 | 8.5 | 6 | Correct |

However, the effective performance differs significantly from what those numbers alone suggest.

### Finding 11 — Actual sustained firing rates are lower than the advertised rates

**Severity: High**  
**Location:** `sim.js` — `DT`, `shoot()`, and cooldown handling in `step()`  
**Affected:** All players; especially models comparing weapon damage and ammunition efficiency.

The simulation advances in 0.05-second steps. When a weapon shoots, its cooldown is set to `1 / rate`.

The next shot cannot occur until a later simulation step makes that cooldown non-positive. Excess time is not carried forward.

With a continuously available target, the approximate effective rates are:

| Weapon | Advertised shots/s | Effective shots/s | Reduction |
|---|---:|---:|---:|
| Pistol | 1.2 | 1.176 | 2.0% |
| Shotgun | 0.6 | 0.588 | 2.0% |
| SMG | 4.8 | **4.000** | **16.7%** |
| Rifle | 0.6 | 0.588 | 2.0% |
| Flamethrower | 3.0 | 2.857 | 4.8% |
| Grenade launcher | 0.27 | 0.267 | 1.2% |
| Turret | 2.4 | 2.222 | 7.4% |

The largest discrepancy is the SMG. Its advertised single-target damage per second is 48. Its actual sustained rate produces approximately 40.

That is enough to alter weapon purchasing decisions.

**Smallest fix:** Publish the effective firing rates, or change cooldown handling so the advertised rates are achieved on average. The latter changes game balance and must be applied before all four runs.

### Finding 12 — Survivors do not always shoot the nearest zombie

**Severity: High**  
**Location:** `sim.js` — `pickTarget()`, `GUNS.rifle`, `GUNS.launcher`  
**Affected:** All players selecting rifles or grenade launchers.

The rules say:

> Survivors shoot by themselves at the nearest dead in range.

Rifles and grenade launchers actually subtract three tiles from a target's selection score when its maximum health exceeds 100:

```js
if (big) sc -= z.max > 100 ? 3 : 0;
```

Consequently, these weapons preferentially select high-health enemies, even when another enemy is closer.

This is determined by maximum health, not simply by zombie type. As health scaling increases, additional enemy types can qualify.

**Smallest fix:** State that rifles and launchers treat enemies with more than 100 maximum health as three tiles closer for targeting purposes.

### Finding 13 — Weapon-specific damage behaviour is omitted

**Severity: Medium**  
**Location:** `sim.js` — `shoot()`  
**Affected:** All players.

| Weapon | Behaviour not adequately stated |
|---|---|
| Shotgun | Damage is multiplied by `1.6 − distance/range`, ranging approximately from 41.6 at point-blank range to 15.6 at maximum range. |
| Shotgun | Hits up to four eligible zombies in a roughly 43° full cone, in internal zombie-list order, not necessarily the nearest four. |
| Rifle | Hits at most two zombies total, using a narrow line with lateral tolerance 0.35 tiles. |
| Flamethrower | Hits every eligible zombie in a roughly 52° full cone. Burning lasts two seconds at 9 damage/s, but repeated hits reset the duration rather than stacking independent burns. |
| Launcher | Explosion damage falls with distance. It does not directly damage friendly structures, unlike mines, land bombs and bloaters. |
| Turret | Uses the same darkness restriction of four tiles as survivors and shoots over obstructions. |

Affected secondary targets can also be hit by area or penetrating attacks without independently satisfying the initial target's lighting check.

The advertised base damage values are not fabricated, but they are insufficient to describe actual weapon effectiveness.

**Smallest fix:** Add a short mechanical-effects line for each relevant weapon.

### Finding 14 — Running out of ammunition does not completely stop survivors fighting

**Severity: Medium**  
**Location:** `sim.js` — `shoot()`; `brief.js` — `report()`  
**Affected:** All players.

When there is insufficient ammunition for a shot, a survivor can instead deliver:

- 16 melee damage.
- At less than 1.5 tiles.
- With an approximately 0.8-second cooldown.

Turrets cannot do this.

The report also says “You ran out of ammo” when ammunition is insufficient for a particular attempted shot. A launcher requiring six rounds can trigger this message while several rounds remain.

Additionally, `state()` rounds ammunition down, concealing a possible remaining half-round usable by an SMG or turret.

**Smallest fix:** Explain melee fallback, display ammunition to half-round precision, and report “insufficient ammunition for at least one shot.”

---

## 3.4 Zombies and waves

The following base values are correct.

| Zombie | Health | Base speed | Structure damage | Finding |
|---|---:|---:|---:|---|
| Walker | 60 | 0.7 | 10/s | Correct |
| Runner | 42 | 1.9 | 9/s | Correct |
| Bloater | 120 | 0.6 | 8/s | Base value correct, practical behaviour misleading |
| Brute | 520 | 0.55 | Growing hits | Correct under rules 3, with omissions |

The `65` structure damage value for brutes in `ZOMBIES` is not the active brute damage mechanism in rules 3. The briefing correctly replaces it with the growing-hit description.

### Finding 15 — Predictable enemy progression is not fully disclosed

**Severity: Medium**  
**Location:** `sim.js` — `forecast()`, `spawn()`, `startNight()`  
**Affected:** All players planning purchases and long-term construction.

The code contains a precise progression schedule.

| Mechanic | Actual value |
|---|---|
| Nights 1–2 | One attacking side |
| Nights 3–4 | Two attacking sides |
| Nights 5–7 | Three attacking sides |
| Night 8 onward | All four sides |
| First runners | Night 2 |
| First bloaters | Night 3 |
| First brutes | Night 4 |
| Health scaling | +8% of base health per day after day 5 |
| Individual normal zombie speeds | Randomly 85%–115% of listed speed |
| Arrival span parameter | `34 + min(30, 3 × day)` seconds |
| Arrival pattern | Four randomized pulses; brutes are delayed further |

The main wave budget is:

\[
P=\operatorname{round}(14+9d+2.4d^2)
\]

The counts are then derived from that budget, with brutes, bloaters and runners subtracted at different point costs and the remainder allocated to walkers.

The rules provide an accurate current-night forecast, and rules 3 also displays that night's increased health percentage. That is good.

However, the predictable future progression is hidden. Whether a player knows that all four sides start attacking on night 8 could materially affect long-term building plans.

It is legitimate to make future progression a discovery mechanic, but it should be an intentional choice rather than an accidental omission.

**Smallest fix:** Disclose at least the enemy introductions, attacking-side schedule, speed variation and linear health scaling. If exact future wave composition is intentionally hidden, say so.

### Finding 16 — Brute damage and pathfinding costs are incompletely described

**Severity: High**  
**Location:** `sim.js` — `SMASH`, `smashHit()`, `bruteDetour()`; `brief.js` — `RULES2` replacements  
**Affected:** All players designing barriers.

A brute's full-strength hit is:

\[
H(d)=60+8\max(0,d-4)
\]

Its base attack interval is one second, with its first attack beginning after approximately half a second of pressing against a structure.

The cost of smashing through structures in its pathfinding is:

\[
\text{one extra tile per }40\frac{H(d)}{60}\text{ health}.
\]

The rules still explicitly state:

> brutes: 1 per 40

That is correct only on day 4.

| Day | Full brute hit | Health equivalent to one extra walking tile |
|---|---:|---:|
| 4 | 60 | 40.0 |
| 5 | 68 | 45.3 |
| 8 | 92 | 61.3 |
| 10 | 108 | 72.0 |
| 15 | 148 | 98.7 |
| 20 | 188 | 125.3 |

The rules later say that the detour becomes smaller each day, which is directionally correct but contradicts the earlier fixed numerical description.

The daily state correctly gives the current hit damage and the number of full-strength hits needed to destroy full-health wood and concrete.

**Smallest fix:** Replace the fixed brute cost with the actual formula, or show the current health-per-tile cost in each morning's state.

### Finding 17 — Bloater wall damage is misleading

**Severity: Low**  
**Location:** `sim.js` — structure-contact handling in `step()`  
**Affected:** All players.

The bloater's listed structure damage is eight per second, but once it begins attacking a structure it immediately inflicts lethal damage on itself and explodes.

At ground level it generally applies only one simulation step of ordinary structure damage, approximately 0.4, before exploding.

The explosion is overwhelmingly the relevant effect.

Also, zombies burned away at dawn do not pass through `hurtZombie()`, so surviving bloaters do not produce a final death explosion at sunrise.

**Smallest fix:** Describe bloaters as exploding on death or attacking a blocking structure, and clarify that sunrise removal does not cause explosions.

---

## 3.5 Pathfinding and route reports

### Finding 18 — The stated pathfinding rule and route preview overstate their accuracy

**Severity: High**  
**Location:** `sim.js` — `field()`, `routes()`, `step()`; `brief.js` — route descriptions  
**Affected:** All players relying on zombie routing.

The normal structure costs are correctly calculated:

- Wood: 150 / 5 = **30 extra tiles**.
- Concrete: 500 / 5 = **100 extra tiles**.

But the rules imply a more exact and predictable routing system than the actual one.

The simulation also includes:

- Diagonal movement costing 1.414.
- Restrictions on diagonal movement around solid objects.
- Current structure health rather than original health.
- A cost for entering the survivor's own occupied structure.
- A movement preference for tiles where other zombies are pressing.
- Local pursuit of nearby survivors on the ground.
- Periodically refreshed pathfinding fields.
- Different path costs for brutes.
- Physical crowd movement and collisions.
- Climbing over unoccupied structures.

The claim that an open side means zombies will walk through it is not universally true. They can prefer a shorter route involving destruction if its calculated cost is lower.

The route report is particularly important. `routes()` computes:

- One representative starting point per side.
- Three tiles outside the plot.
- Using ordinary zombie detour costs.
- With the current static fort.
- Without simulating the actual crowd or spawned positions.

It does not give a separate brute route or routes for the full distribution of spawn positions.

An “open” route also does not mean the survivor's supporting structure is safe; the final occupied structure is deliberately excluded from the displayed list of structures to smash.

**Smallest fix:** Label these as representative ordinary-zombie route estimates, not predictions of every zombie's actual route. Explain the treatment of occupied perches and optionally display brute route estimates separately.

---

## 3.6 Piles, climbing and biting

The base pile numbers are mostly correct.

| Quantity | Rules | Code | Finding |
|---|---:|---:|---|
| Layer capacities | 3, 2, 2, 1, 1, 1 | Same | Correct, but height eventually caps |
| Height per layer | 0.45 | 0.45 | Correct |
| Step-over allowance | 0.3 | 0.3 | Correct |
| Normal grab reach | 0.9 | 0.9 | Correct |
| Upper-layer structure damage | 30% | 30% | Correct |
| Approximate normal pile for concrete | 4 | 4 | Correct under simplified conditions |
| Approximate normal pile for platform | 6 | 6 | Correct under simplified conditions |
| Approximate normal pile for tower | 9 | 9 | Correct under simplified conditions |

### Finding 19 — Brute reach, corpse height and maximum pile height are omitted

**Severity: High**  
**Location:** `sim.js` — `PILE`, `hurtZombie()`, survivor reach checks and pile handling in `step()`  
**Affected:** All players choosing height upgrades and defensive structures.

The rules imply that every zombie reaches 0.9 above its feet.

Brutes actually reach:

\[
0.9\times1.4=1.26.
\]

This changes the number of attackers needed to threaten a survivor.

On level ground without corpses, after the pile has settled, the approximate thresholds differ as follows:

| Occupied structure | Normal zombie at relevant pile level | Brute at relevant pile level |
|---|---:|---:|
| Concrete | 4 | 1 |
| Platform | 6 | 4 |
| Tower | 9 | 8 |

Actual thresholds also depend on which zombie occupies the relevant level.

Other omitted numerical mechanics:

- Each ordinary corpse adds 0.05 height to its tile.
- A brute corpse adds 0.20.
- Corpse height is capped at 0.70.
- Corpse height resets each night.
- The pile layer index caps at five, giving at most 2.25 additional pile height.
- Further zombies do not create indefinitely higher layers.
- Zombies rise toward the applicable height over time rather than appearing at full height instantly.

These are especially consequential because the player is explicitly offered paid height upgrades.

**Smallest fix:** Disclose brute reach, corpse increments, the corpse cap and the maximum pile layer. Qualify the existing pile examples as ordinary-zombie estimates on clear ground.

### Finding 20 — Bite and fall mechanics are materially underspecified

**Severity: Medium**  
**Location:** `sim.js` — `hurtThing()` and survivor handling in `step()`  
**Affected:** All players deciding where survivors should stand and where fallback positions should exist.

The code contains a substantial automatic survival system:

| Mechanic | Actual value |
|---|---:|
| Stun after supporting structure breaks | 1.2 seconds |
| Contact required for a bite on a structure | More than 0.8 seconds |
| Contact required on the ground | More than 0.4 seconds |
| Ground sprint speed | 2.3 tiles/s |
| Exhausted movement speed | 0.9 tiles/s |
| Starting stamina | 3.5 seconds |
| Climbing time | More than 0.7 seconds |
| Stamina recovery while perched | 0.25 per second |

Contact also decreases when reach is lost rather than always resetting immediately.

The survivor's fallback choice is not simply the nearest free structure. The selection adds a penalty for zombies close to prospective fallback structures.

Survivors can remain on the ground if no free structure exists. At dawn the code tries to assign a replacement if the original support was destroyed, but cannot guarantee one exists.

Therefore, the statement that survivors “always stand on top of something” is false.

**Smallest fix:** Explain the fall stun, bite-contact timings, approximate movement/climbing behaviour and the possibility of remaining without a perch.

### Finding 21 — Turning at dawn differs from the nine-second rule

**Severity: Medium**  
**Location:** `sim.js` — `step()`, `endNight()`  
**Affected:** All players.

The rules say a bitten survivor continues fighting for nine seconds and then turns.

Normally that is correct. A turned survivor becomes a runner with:

- 110 health.
- Speed 1.9.

However, if the night ends before the nine seconds expire, the bitten survivor is immediately removed from the team at dawn. No attacking runner is created for the following morning.

The competition score is also finalized when no unbitten survivors remain, not when everyone has finished turning.

**Smallest fix:** Say that bitten survivors fight for up to nine seconds, turn during the night if time permits, and are permanently lost at dawn otherwise.

---

## 3.7 Upgrades, repairing, removing and building

The explicit upgrade numbers are correct.

| Upgrade detail | Code and rules |
|---|---:|
| Reinforcement cost | 25 scrap |
| Maximum reinforcement levels | 3 |
| Additional health per level | 60% of original health |
| Retaliatory damage per level | 10 per second |
| Added platform health per level | 390 |
| Added tower health per level | 480 |
| Additional floor cost | 30 scrap |
| Maximum additional floors | 2 |
| Added height per floor | 0.9 |
| Range bonus per floor | 10 percentage points |

The range bonus is additive relative to base weapon range. For example, a tower with two extra floors has a total range multiplier of 1.55, not `1.35 × 1.1 × 1.1`.

Reinforcing a damaged structure increases current health and maximum health by the same amount. It does not remove pre-existing damage.

### Finding 22 — Repair and refund rules omit important economic details

**Severity: Medium**  
**Location:** `sim.js` — `repairCost()`, `repairAll()`, `remove()`, `extras()`  
**Affected:** All players managing scarce resources.

“Repairs everything you can afford, half price” is a rough summary, not the actual rule.

The repair cost is:

\[
\left\lceil
\frac{\text{base cost + upgrade costs}}{2}
\left(1-\frac{\text{current health}}{\text{maximum health}}\right)
\right\rceil.
\]

The repair command:

1. Sorts damaged structures by lowest remaining health fraction.
2. Uses construction ID to break ties.
3. Fully repairs each affordable structure in order.
4. Skips any it cannot afford and continues.
5. Does not partially repair an individual structure.

Removal is also more consequential than described:

- An undamaged base item returns to the kit.
- Paid upgrades do not return to the kit.
- Upgrade value is refunded at half value, scaled by remaining health.
- A damaged base item gives half its purchase price scaled by remaining health, rounded down.
- A survivor must be moved before their supporting structure can be removed.

**Smallest fix:** Publish the repair formula, priority order and refund mechanics, including the treatment of upgrades.

### Finding 23 — Build and move commands have undisclosed constraints and partial-success behaviour

**Severity: Medium**  
**Location:** `sim.js` — `act()`, `canPlace()`, `moveSurvivor()`, `remove()`  
**Affected:** All players.

The rules should explicitly state:

- Line construction is inclusive of both endpoints.
- Only horizontal or vertical lines are allowed.
- A line is processed one tile at a time.
- A failed tile does **not** cancel the rest of the line.
- Available kit items are used before scrap.
- Survivors can be moved only to existing, unoccupied concrete, platforms or towers.
- Supporting structures cannot be removed while occupied.
- The campfire tile cannot be built on or used as a survivor position.

Partial construction matters because a model might otherwise assume an unsuccessful command was rolled back.

**Smallest fix:** Add these command semantics to the action reference.

### Finding 24 — The daily state hides strategically important information

**Severity: Medium**  
**Location:** `brief.js` — `state()`, `report()`; `sim.js` — `asciiMap()`  
**Affected:** All players, particularly those making complex long-term modifications.

The map does not provide complete structure information.

Specifically:

- Exact remaining health per structure is not shown.
- `!` means below 60% health, but that threshold is not explained.
- An occupied structure's display is used for the survivor and supporting structure letters, hiding the damage marker.
- Reinforcement levels and added floors are displayed for occupied structures, not consistently for unoccupied structures.
- Existing bomb trigger settings are not included in the ordinary map/state representation.
- Exact prior actions and final-stage action errors are not carried forward automatically.

This matters because the player may have several spare or upgraded structures and cannot reliably reconstruct their current condition from the map.

**Smallest fix:** Add a concise list of damaged structures, upgraded structures and bomb settings with coordinates and exact values.

---

# 4. Other simulation and reporting issues

These are less important to the planned comparison but are genuine code issues.

### Finding 25 — The general save/load functions lose the rules version

**Severity: Low for this competition; High if these functions are used for gameplay restoration**  
**Location:** `sim.js` — `KEEP`, `save()`, `load()`  
**Affected:** Any player restored through those functions.

`KEEP` does not include `rules`, while `load()` uses:

```js
newGame(o.seed, o.rules || 1)
```

A saved rules-3 game restored through this function would therefore default to rules 1, including the old brute behaviour.

The supplied AI runner does not use `save()` and `load()` for resume. It reconstructs the game from recorded actions, so this defect does not currently affect its normal resume path.

**Smallest fix:** Include `rules` in `KEEP`.

### Finding 26 — SMG shots are labelled as pistol shots in simulation events

**Severity: Low**  
**Location:** `sim.js` — `shoot()`  
**Affected:** Replay viewers; not the actual game score.

The event-type selection uses:

```js
gun.rate > 5 ? "smg" : "pistol"
```

The SMG rate is 4.8. It therefore falls through to `"pistol"`.

Damage, ammo consumption and actual firing logic still use the SMG's statistics.

**Smallest fix:** Identify the weapon by its actual gun key or object identity, not a rate threshold.

### Finding 27 — A fatal night can continue internally after the score is final

**Severity: Low**  
**Location:** `sim.js` — end of `step()`, `runNight()`; `ai_run.mjs` — night recording  
**Affected:** All players; presentation and statistics rather than survival ranking.

The score is correctly frozen when the last healthy survivor is bitten.

The simulation can then continue until remaining bitten survivors turn. Additional combat events and kills may occur after the recorded result.

Also, `nightStats.time` is normally populated by `endNight()`, which is not called on a fatal night.

This means the final night's recorded statistics can be incomplete or differ from the frozen final result.

**Smallest fix:** Snapshot the competition statistics at the moment of defeat and record subsequent animation events separately.

---

# 5. Does the rules text hint at a winning strategy?

**Yes. It contains strategic hints, although it does not provide a complete solution or establish that any particular strategy wins.**

There is a distinction between explaining mechanics and doing tactical reasoning for the player.

## 5.1 Clear strategic guidance

| Severity | Location | Strategic guidance supplied | Smallest fix for a neutral briefing |
|---|---|---|---|
| **Medium** | Pathfinding paragraph | Calculates that wood and concrete correspond to 30 and 100 extra walking tiles. | Give the cost formula without solving the examples. |
| **Medium** | Pathfinding paragraph | Explicitly connects open routes, obstacle avoidance and traps that do not change route selection. | State the routing costs and which items are solid without narrating the tactical consequence. |
| **Medium** | Pile paragraph | Calculates the approximate enemy numbers required to reach each occupied structure. | Supply the layer, reach and height mechanics, including the missing exceptions, and let the player calculate thresholds. |
| **Low** | Item descriptions | Calls wood “Cheap,” compares concrete favourably with wood and emphasizes the tower's larger required pile. | Use numerical descriptions without comparative evaluation. |
| **Low** | Upgrade descriptions | Explains the tactical distinction between height and resistance to structural destruction. | State the numerical effects of each upgrade without evaluating them. |

The route and pile paragraphs are the strongest examples. They perform reasoning that an entrant could otherwise be expected to carry out.

## 5.2 What I would not call a strategic hint

The following are legitimate mechanical information:

- Weapons' costs and ammunition usage.
- The range and darkness rules.
- Building health and height.
- The effect of reinforcement and additional floors.
- Trap damage and trigger conditions.
- Tonight's visible forecast, if forecasting is part of the intended game.
- The current map and inventory.

Likewise, providing a route-preview feature is not inherently unfair. It is a feature of this particular game interface. It does, however, reduce the amount of independent pathfinding reasoning being tested.

## 5.3 Does the guidance specifically favour Claude?

**There is no evidence that it does.**

Every player receives the same generated strategic explanations, except for the provider-interface differences already identified.

The guidance may favour a player that is better at recognizing and applying the implied tactics. It may also steer weaker players toward approaches they would not otherwise discover.

That changes what the game measures. It does not establish Claude-specific preferential treatment.

If you want to advertise the briefing as “rules and numbers only, no strategy tips,” the present version does not meet that description.

---

# 6. Claude's involvement in creating the game

### Finding 28 — The designer is also a contestant

**Severity: High for claims of independent comparative superiority**  
**Location:** Experimental design and provenance, not a particular line of code  
**Potential beneficiary:** Claude, but no demonstrated benefit.

Claude helped design the game and write its briefing.

There are several distinct concerns:

1. **Design bias:** The task may naturally reflect the kinds of reasoning and presentation that Claude tends to produce or handle well.
2. **Prompt compatibility:** The wording and structure may be particularly compatible with Claude's instruction-following behaviour.
3. **Selection bias:** If the game, balance, seed or briefing was repeatedly revised after observing trial performances, that could favour a particular entrant.
4. **Prior exposure:** If the competing Claude instance has access to any earlier design conversation, retained context, retrieved files or project memory, that would constitute an actual information advantage.

The fourth concern is the most direct, but it is not demonstrated in the supplied runner. The Anthropic branch constructs fresh requests from the game briefing and supplied message history. It does not explicitly inject the earlier Claude development conversation.

Importantly, **using the same model family to design and later play a game does not by itself establish that the playing instance remembers the design session**.

There is also no basis in this source for claiming that Claude already knows a winning solution.

**Smallest fix:**

- Have an independent person finalize the rules and balance.
- Freeze the source and configuration before running any scored games.
- Select the seed independently after that freeze.
- Use fresh, isolated model sessions.
- Disclose Claude's contribution.
- Do not adjust the game after seeing an entrant's scored performance.

If previous trial results influenced design decisions, disclose that as well.

---

# 7. What one game each can and cannot establish

### Finding 29 — One run per model cannot establish a reliable model ranking

**Severity: High**  
**Location:** Experimental design  
**Affected:** All players.

One game each produces exactly four observations.

It can establish:

- How many nights each particular run completed.
- Which of those four recorded runs lasted longest.
- What decisions those runs made.
- Which mistakes or successful decisions occurred.
- Whether the models managed the particular game's rules and interface.
- How those specific configurations behaved on the selected seed.

It cannot establish:

- Which model has the highest expected survival time.
- Which model would usually beat another.
- Which model is generally the best strategist.
- Which model is more consistent.
- Whether a one-night or several-night lead is statistically meaningful.
- Whether the ordering would persist on another seed.
- Whether the ordering would persist on the same seed with fresh model responses.
- Whether differences arose from reasoning quality, token budgets, provider behaviour or formatting reliability.
- Whether Claude benefits from involvement in the game's creation.

A model that survives 14 nights in one run has unquestionably outlasted a model that survives 12 in another recorded run.

It has not thereby demonstrated that it is generally better at this game.

## 7.1 Why using the same seed is helpful but insufficient

The same seed controls an important source of variation: the scheduled enemy waves.

It does not control:

- Variation in model-generated answers.
- Unspecified provider sampling defaults.
- Different quantities of reasoning.
- Different API or agent behaviour.
- Truncation and formatting errors.
- Strategy-dependent changes in the simulation.
- Whether the selected seed happens to favour a particular approach.

The game simulation is deterministic given its seed, rules and executed actions. The generation of those actions is not established to be deterministic.

These are different things.

## 7.2 The 40-night limit must be handled correctly

### Finding 30 — A run can finish without the player being defeated

**Severity: High if a capped run is reported as an ordinary elimination**  
**Location:** `ai_run.mjs` — `maxDay`, main loop and `run.result`  
**Affected:** Any player reaching the cap.

The default maximum day is 40.

A player surviving night 40 receives an unfinished result. That is not the same as dying on night 41.

A player eliminated during night 41 and a player administratively stopped after surviving 40 nights cannot automatically be considered equivalent.

The code already provides:

```js
unfinished: true
```

That is good. The publication must respect it.

**Smallest fix:** Display a capped run as **“40+ nights, still alive at the competition limit”**, or continue every surviving run under the same extended limit.

The same principle applies to funding stops, API failures, CLI failures and other infrastructure interruptions. None should be counted as a gameplay defeat.

---

# 8. What I would require before publication

## Minimum standard for a four-run entertainment comparison

You can publish one game each honestly without turning this into a large scientific benchmark.

I would require the following first:

1. **Fix or disclose Kimi's different interface and actual effort configuration.**
2. **Record and publish the effective output limits and thinking settings for every entrant.**
3. **Correct the material rules errors**, particularly firing rates, targeting, bomb triggering, explosion radii, brute routing and brute reach.
4. **Disclose the two-stage daily turn, 120-action limit, retry policy and diary limitations.**
5. **Prevent naming collisions and validate malformed action coordinates.**
6. **Separate truncation and infrastructure failures from gameplay mistakes.**
7. **Freeze the code, briefing and settings before running the scored games.**
8. **Choose and record the seed independently.**
9. **Publish the original action histories, configuration records, errors and final scores.**
10. **Disclose Claude's role in designing the game and explicitly state that there was only one run per model.**

Preserve the source revision, but redact credentials, private logs and any other information that was not intended for public release.

## Recommended standard for a genuine benchmark

If the intended claim is that one model is better at this task, I would instead use:

- Multiple independently selected seeds shared by all entrants.
- Multiple fresh runs per model on each seed.
- Fixed, documented model versions and configurations.
- A common tool-access policy.
- A preregistered retry, interruption and truncation policy.
- No changes after scored testing starts.
- Paired comparisons across the same seeds.
- Reported distributions, medians, means and uncertainty, rather than just the best run.
- Proper treatment of runs still alive at the maximum day.

A practical first study could use 10 shared seeds and three fresh runs per model per seed, for 120 games total. That is a starting design, not a guarantee of statistical power.

If that is prohibitively expensive, even several shared seeds would produce substantially better evidence than one.

---

# 9. Bottom-line assessment

| Question | Assessment |
|---|---|
| Is there