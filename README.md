# Sunset Strikers

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/hanifwidi/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/hanifwidi/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Five-a-side arcade soccer for the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600). Azure vs Crimson, two-minute matches, played in desktop Chrome from static files — no network, no build step.

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts` and visit http://localhost:8080), click or press Enter to kick off.

- **WASD / Arrow keys** — move the highlighted player (auto-switches to the Azure player nearest the ball)
- **Click** — pass to the teammate nearest the clicked spot
- **Space** — shoot at goal (aim with the mouse: up the pitch aims at the far post)
- **Shift** — sprint (drains stamina, shown under your player)
- **Tab** — switch player · **P** — pause · **M** — mute

First to the most goals when the 02:00 clock runs out wins. Arcade rules: the ball bounces off the touchlines, so play never stalls; shots rise over defenders; goalkeepers parry.

## Files

- `game/` — the game itself (`index.html` + `src/`: config, physics, AI, match state, rendering, screenshot scenes, sound, input)
- `screenshots/` — 1-goal (cover), 2-attack, 3-kickoff, 4-end, all 1280×480 renders of the game's own code
- `main.ts` — the entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `serve.ts` — a tiny static server for local play
- `shots.json` — the `?shot=` scenes each screenshot was taken from

## Build check

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
node selftest.mjs                                        # determinism + screenshot + headless play checks
```

See [BUILD-NOTES.md](BUILD-NOTES.md) for the self-test results and the submit steps.
