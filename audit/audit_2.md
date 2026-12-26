## 1. Equal treatment

**No Claude-specific advantage in the game code.** All four get the same simulation, starting resources, seeded waves, order processing and feedback. Claude's authorship does not establish that the playing instance knows anything extra.

- **High — `ai_run.mjs`, `kimi()` / `ask()`.** Kimi never checks why generation stopped. An interrupted or truncated answer returned with exit code zero can still become an empty move after three attempts. Require a confirmed normal completion from the CLI log; otherwise pause.
- **Medium — `ask()`, thinking and output limits.** Claude and GPT receive the requested effort; DeepSeek gets its default. Kimi receives neither `EFFORT` nor `MAX_OUT` through this runner, although both are recorded in the run metadata. Verify and record Kimi's actual settings separately. Disclose the unequal limits and reasoning settings.
- **Medium — `kimi()`, session history.** Kimi resumes a CLI session; the APIs receive reconstructed conversation text without previous thinking. The code does not establish that Kimi receives equivalent history. Verify the actual session context, including whether previous reasoning is retained.
- **High — `pause()`, `write()`, `--resume`.** Only completed nights are saved. An interruption during reply two discards an already valid first reply, allowing a fresh attempt at the entire day. Day-one interruptions can also discard naming. Checkpoint after each accepted reply and resume from there.
- **Low — runner loop.** The undisclosed 99-day default ceiling can truncate a surviving run. Remove it or declare it.

Anthropic, OpenAI and DeepSeek otherwise have appropriately distinct API handling with the same requested output ceiling. OpenRouter checks completion too. Ollama has separate limits and no completion check, but neither alternative participates here.

## 2. Remaining rules and reporting problems

- **High — `step()`, piles.** Ten is not the maximum number stacked. Additional zombies share the highest layer and continue attacking at 30% damage. State that height is capped, not attacker count. Also specify that feet rise at 1.1 tiles/second rather than reaching pile height instantly.
- **High — `field()` / `routes()`.** Route costs include the health of the occupied destination itself. Reinforcing a survivor's perch can redirect attackers elsewhere. The displayed route excludes that final structure from its smash list. Explicitly explain both facts.
- **Medium — `spawnFromSide()`.** The route preview starts three tiles outside, but actual zombies normally spawn 12.4 tiles beyond the boundary, spread across 45 tiles, sometimes farther back because of scenery. Give those distances; they matter considerably with a 90-second deadline.
- **Medium — `shoot()`.** Shotguns hit the first four qualifying zombies in spawn order, not necessarily the closest. Rifle penetration uses a 0.35-tile half-width. Secondary hits need no illumination. Specify all three.
- **Medium — `hurtThing()` / `blast()`.** Mines have one health and can be destroyed by nearby explosions without detonating. State this explicitly.
- **Medium — `step()`, survivor escape and biting.** Escape destinations incur a 0.7-tile penalty per zombie within approximately 1.58 tiles; they are not simply nearest. Bite contact decays rather than resetting when contact breaks. Stunned survivors cannot accumulate bite contact. Document these.
- **Medium — `report()`, bombs.** Maximum crowd counts are sampled only when the shared fuse permits checking, and checking stops after one detonation. The reported maximum can therefore be false. Measure every surviving bomb every step independently.
- **Low — `repairCost()` / `remove()`.** Repairs round up individually; refunds round down separately for structure and upgrades. State the rounding.
- **Low — `report()`.** “Ran out of ammo” can mean merely insufficient ammunition for one particular weapon. Change the wording.

The revised weapon rates, bomb radius, blast falloff, brute scaling, turret statistics, trap wear and upgrade numbers otherwise check out.

## 3. Strategy hints

**No explicit winning strategy remains.** The route previews provide useful information equally. Remove “long” and “short” from the opening description: every day actually allows two replies.

VERDICT:  
There is no demonstrated Claude-specific gameplay advantage. The comparison still has unequal execution conditions and several consequential inaccuracies in the rules. Fix the completion and checkpoint handling before publishing competitive results.