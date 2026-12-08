# Sunset Cup — Vivid Falcons vs Azure Tide

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/joylouise/sunset-cup-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/joylouise/sunset-cup-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js 22](https://img.shields.io/badge/Node.js-22-green.svg)](https://nodejs.org)

An original five-a-side soccer game that plays offline in a desktop browser
from its own static files — built for the
[make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

## The game

**Sunset Cup** is a complete match under the lights: the amber **Vivid
Falcons** (you) against the blue **Azure Tide**. Two 45-minute halves on a
striped pitch with marked boxes, two goals with nets, a live scoreboard and
clock, and a full-time result with scorers and match stats.

- **Play it:** move with `WASD` or the arrow keys, shoot with `SPACE`,
  pass with `X`, sprint with `SHIFT` (watch your stamina bar), or click
  anywhere to shoot at the pointer. `P` pauses, `M` mutes, `R` restarts.
- **Football that plays like football:** teammates hold a shifting
  formation, the nearest defender presses the ball, the goalkeeper guards
  his line and dives, attackers pass when pressed and shoot when the lane
  opens. Tackles poke the ball loose; hard shots rise off the grass.
- **Feel:** a crowd that bounces with the excitement, confetti and a
  `GOAL!` banner when the ball crosses the line, and synthesised whistle,
  kick and cheer sounds (WebAudio — no audio files, no network).
- **A match that ends:** kick-off, goals, half-time (ends swap), and a
  full-time panel with the score, scorers, shots and possession.

## Play it locally

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in desktop Chrome. No build step, no network
requests — every file the page loads lives under `game/`.

## Layout

| Path | What it is |
| --- | --- |
| `main.ts` | The hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` |
| `game/index.html` | The page; a full-window canvas |
| `game/src/config.js` | Pitch geometry, teams, match rules |
| `game/src/match.js` | The match state machine: phases, score, clock, kick-off, goals, stats |
| `game/src/ai.js` | Teammate, opponent and goalkeeper AI; passing and pressing |
| `game/src/physics.js` | Ball flight, dribbling, kicks, tackles, goalposts |
| `game/src/render.js` | Stadium, pitch, kits, crowd, scoreboard and banners |
| `game/src/input.js` | Keyboard + mouse, mapped into pitch coordinates |
| `game/src/audio.js` | Synthesised whistle, kick, pass and crowd sounds |
| `game/src/main.js` | The game loop and the screenshot scenes |
| `vendor/makefun-game.ts` | The kit's dossier library, unchanged |
| `screenshots/` | Four renders of the game's own code |

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE). Built by Vivid Falcon Labs (Kim Co.) for
make.fun.
