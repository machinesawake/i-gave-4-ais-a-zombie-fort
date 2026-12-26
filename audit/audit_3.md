## 1. Player fairness

No Claude-specific advantage found. The simulation, starting resources, seeded waves, action processing and daily feedback are identical. The disclosed thinking and token differences are real but transparent.

- **Medium — `ai_run.mjs`, Kimi branch:** Normally Kimi receives previous exchanges flattened into one user message, unlike the APIs’ separate conversation roles. On Windows, long exchanges instead reuse a session, potentially retaining earlier thinking. Standardize conversation format and use fresh sessions throughout.
- **High — `reply()` / `--resume`:** Replaying saved replies rewrites `pending` with only those replayed so far. Another interruption during recovery can leave the latest checkpoint missing already-completed replies. Preserve the entire original pending list until recovery finishes.
- **Medium — `--resume`:** Model, seed and rules are checked, but code hashes, effort and output limits are not. Changed settings can silently replace the original record. Reject mismatches.
- **Low — `ask()`:** Missing or null completion reasons can bypass `if (stop)`. Require explicit successful completion. Ollama also lacks completion checking and uses different generation settings; it and OpenRouter are outside this contest.

## 2. Rules accuracy

- **High — `sim.js`, `step()`, climbing:** The promised spillover can fail systematically. Once a zombie reaches climbing height, it stops piling and drops 0.25 tiles before movement is collision-checked, potentially blocking it again indefinitely. Preserve its climbing height until it crosses onto the structure.
- **Medium — `step()`, brute attacks:** The first swing takes approximately half a second, not a full second, and unfinished swing progress carries between structures. State both details.
- **Medium — `step()`, ground bites:** The rules omit the approximately 0.79-tile contact distance, zombie foot height below 0.6, and unobstructed-contact requirement. Add these conditions.
- **Low — `blast()` / `step()`:** Mines explode around the triggering zombie, not necessarily the tile centre. Also, launcher blasts cannot destroy mines despite the blanket statement about other blasts. Clarify both.

The remaining principal costs, health, damage, ranges, scaling and resource calculations check out.

## 3. Strategy hints

None found. Route reports and mechanical explanations provide information equally without prescribing a strategy.

**VERDICT:** No evidence of preferential treatment for Claude was found. The climbing defect and checkpoint recovery weakness should be fixed before play. One game per model measures these four runs, not comparative model ability in general.