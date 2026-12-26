## 1. Fairness and runner

- **High — Kimi settings (`ask`, `--resume`).** Actual settings are recorded but never validated. Missing settings are accepted, and resume compares placeholder strings rather than Kimi’s actual model, effort and token limit. Require all three and reject changes.
- **Medium — Kimi session fallback (`ask`).** Long Windows prompts reuse a session, potentially retaining previous thinking or an interrupted answer unavailable to competitors. Otherwise Kimi receives flattened conversation history rather than native message roles. Use fresh sessions throughout, on a system without the Windows command-line constraint. Disclose the formatting difference.
- **Medium — checkpointing (`write`).** Overwriting the save directly risks corrupting it during interruption. Resume also defaults to a new filename, leaving an older checkpoint available for accidental reuse. Write atomically and resume into the same file by default.
- **Low — Ollama (unused).** Forced JSON, a 16,000-token limit and no completion check. Align these before including it.

Claude, GPT, DeepSeek and OpenRouter have appropriate completion checks. No Claude-specific gameplay advantage found. The disclosed effort and output-limit differences remain real, but their effect is unknown.

## 2. Rules versus simulation

- **Medium — bombs (`step`).** When several qualify simultaneously, the earliest-built qualifying bomb fires first. Others must still qualify after the cooldown; their triggers are not queued. State both facts. The actual cooldown is 0.55 seconds because of floating-point subtraction.
- **Medium — biting (`step`).** Ground bites check only the nearest zombie, even if another qualifies. Contact accumulated before falling freezes during stun and carries into the shorter ground-bite threshold. Explain both; alternatively reset contact on falling.
- **Medium — escape (`endNight`).** Survivors do not necessarily retain their escape positions at dawn. If their original perch broke, they are reassigned to the nearest available perch measured from their original position. State this.
- **Low — bloaters (`step`).** They explode when blocked, not when climbing over an obstacle they can clear. Change “reaches a solid thing” to “starts smashing a solid thing.”

The remaining advertised costs, statistics and major mechanics check out.

## 3. Strategy hints

**Low — `report`.** Bombs alone receive kill attribution and peak-load diagnostics, drawing attention to that weapon. Remove the special diagnostics or provide comparable feedback for other defences. No explicit winning strategy is supplied.

VERDICT:  
No evidence of preferential treatment for Claude. Kimi’s settings and session handling still need tightening before publication. One game each supports a comparison of these runs, not a reliable ranking of the models.