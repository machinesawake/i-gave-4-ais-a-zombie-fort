# We Gave 4 AIs a Zombie Fort. One Lasted 31 Nights.

Code and data for the Machines Awake episode **[We Gave 4 AIs a Zombie Fort. One Lasted 31 Nights.](https://youtu.be/dGhEQW77t1Y)**

Play the game or watch the four replays in your browser: https://machinesawake.com/zombie-fort/

Four AI models each played the same zombie defence game, alone, once. By day the AI builds a fort and gives orders to
four survivors. At night the zombies come, more of them every night, and the AI can only watch. The game ends when the
last survivor is bitten. The score is how many nights they lasted.

The game, every order, every diary, every reply and the thinking we were given are all here. You can watch the four
games, check our numbers, or play it yourself and try to beat 31 nights.

## What we tested (25 and 26 December 2026)

- Everyone got the same empty lot, the same starting supplies and the same zombies (game seed 2, rules version 3).
- The AI reads the rules, the map, last night's report and which zombies are coming tonight. It never sees further ahead.
- It answers twice a day: once with its plan, and once more to fix mistakes before dark.
- It writes a diary, and gets its own diary back every morning. That is its only memory of earlier days.
- We gave no tips on how to win. The exact text the AIs read is made by `src/brief.js`.
- Each AI named its own team and its own survivors.

| AI | How it was run | Thinking setting |
|---|---|---|
| Claude Opus 5.6 | Anthropic API | high |
| GPT-6.3 Astra | OpenAI API | high |
| Kimi K3.1 Pro | the Kimi Code command-line tool, with all its tools switched off | high |
| DeepSeek V4 Pro | DeepSeek API | its maker's default |

## What happened

| AI | Team | Nights | Zombies stopped |
|---|---|---|---|
| Claude | The Last Campfire (Wren, Flint, Juniper, Moss) | **31** | 15,455 |
| ChatGPT | Ember Watch (Wren, Holt, Pip, Flint) | 24 | 11,138 |
| Kimi | Emberwatch (Wren, Flint, Vale, Knox) | 17 | 4,736 |
| DeepSeek | Dawn Hold (Ash, Brick, Clover, Dusk) | 16 | 3,771 |

**This is one game each. It tells you how these four games went, not which AI is better.** Another seed could give
another order.

We also played the saved games again with one thing changed (`tools/whatif.mjs`). The AI cannot react to the change, so
these are hints, not proof:

- Claude without its grenade launchers: 17 nights instead of 31.
- Claude without taller or stronger towers: 16 nights.
- Claude's launchers given to the others on the same days: ChatGPT 15, Kimi 16, DeepSeek 13. All three did worse,
  because they ran out of ammo.

## Is it fair?

Claude helped us build this game, and Claude also played it. So we asked GPT-6.3 Astra to check our code for anything
that helps one player, four times, and fixed the problems it found. Its full answers are in `audit/`. We made a few last small fixes after the fourth check, so it has not
checked the final version.

Differences that remain:

- DeepSeek ran on its default thinking setting, the others on high.
- Kimi Code adds the date and a note about permissions to what Kimi reads, sends the day's messages as one text, and
  allows longer replies than the 128,000 tokens the other three had.
- Not every company shows the same thinking. DeepSeek sends all of it, Kimi Code shows it in its log, and Claude and
  ChatGPT send a summary. ChatGPT sent no summary for some replies.

## Watch the games or play

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install.

    node serve.mjs

Open http://localhost:8850. Pick one of the four AIs to watch its game, or start your own.

The game is silent here. We made the sound effects with ElevenLabs, and its terms do not let us share them as separate
files. To add your own, put them in a folder called `sfx`, with the names listed in `src/sound.js` (for example
`sfx/pistol_1.mp3`).

## Check our numbers

The same orders always give the same game, so anyone can replay them. No AI and no keys needed:

    node tools/replay.mjs runs/claude.json
    node tools/whatif.mjs runs/claude.json no-launchers
    node tools/whatif.mjs runs/chatgpt.json claudes-launchers

## Let an AI play

**Free, on your own computer.** Install [Ollama](https://ollama.com) and pull a model:

    node tools/ai_run.mjs ollama:qwen3.5:9b --seed 2 --name "Qwen 3.5 9B" --out runs/qwen.json

**The paid AIs** need an API key. Copy `.env.example` to `.env` and fill in the keys you have. `--price` is the
model's price in US$ per million tokens (in,out), and the run stops before it would spend more than `--cap`:

    node --env-file=.env tools/ai_run.mjs anthropic:claude-opus-5-6 --seed 2 --effort high --price <in,out> --cap <US$> --out runs/my_claude.json

**Kimi** needs the Kimi Code command-line tool, signed in, and an empty folder that holds only `.kimi-code/player.md`.
That file must start with a header that says `tools: []`. Then use `kimi:<model>` and `--box <that folder>`.

A game that stops halfway goes on with `--resume <file>`. To watch your own games in the browser:

    node tools/publish_runs.mjs runs/*.json

## Files

| | |
|---|---|
| `runs/` | the four games: every order, reply, diary entry and the thinking, day by day |
| `logs/` | what the runner printed while each game was played |
| `audit/` | GPT-6.3 Astra's four checks of the code, in order |
| `src/sim.js` | the whole game: rules, zombies and fights |
| `src/brief.js` | everything the AIs were told |
| `src/view.js`, `kit.js`, `crew.js`, `post.js`, `main.js`, `sound.js` | drawing, controls and sound |
| `tools/ai_run.mjs` | runs one game with one AI |
| `tools/audit.mjs` | asks an AI to check the code (this is the fourth check) |
| `tools/replay.mjs`, `whatif.mjs` | play a saved game again, as it was or with one change |
| `tools/publish_runs.mjs` | makes `runs.json`, the games shown in the browser |
| `tools/bots.mjs` | simple scripted forts, used to set the difficulty |
| `tools/bake.mjs` | packs the 3D models into `assets.json` |

In `runs/` the orders use the game's own names for the survivors: Ada, Boone, Cass and Duke. `names` says who is who.

## A real study on this

[SpireBench](https://arxiv.org/abs/2610.12596) (October 2026) had 20 AI models play the card game Slay the Spire at its
hardest level. It found that they misjudge risk over a whole run: they protect their health instead of spending it to
grow stronger.

## Credits and licence

- Code: MIT (`LICENSE`).
- Saved games, AI replies, checks and documentation: CC BY 4.0 (`LICENSE-DATA.md`).
- 3D models: [Kenney](https://www.kenney.nl), CC0.
- [three.js](https://threejs.org) r187, MIT (`three/LICENSE`).
