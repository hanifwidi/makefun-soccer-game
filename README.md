# Sunset Strikers

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/hanifwidi/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/hanifwidi/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Sunset Strikers is a two-minute, five-a-side arcade match for the [make.fun soccer bounty](https://make.fun/bounty/best-soccer-game-20261207-1600). When dusk turns on the floodlights, both teams recover sprint stamina faster near the goals than in midfield. Save your run for the break or move toward the light to recover.

## Play

Run `node serve.ts` with Node 22 and open [the game on localhost](http://localhost:8080) in desktop Chrome. The server reads static files from `game/` over loopback, so it works without internet access or a build step. The game's ES modules use that local origin.

- **Enter or click** starts the match.
- **WASD / arrows** move the highlighted Azure player. **Tab** temporarily switches the selection.
- **Click** aims a pass at the teammate nearest the pointer. **Space** shoots, with the pointer setting the aim up or down the goal mouth.
- **Shift** sprints. Check the active player's stamina and recovery rate along the bottom of the screen.
- **P** pauses, **M** toggles sound, and **R**, **Enter**, or a click starts a rematch at full time.

The lights begin warming up with 45 seconds left. Once they reach full intensity, a resting runner recovers 18 stamina per second near either goal and 12 per second at midfield. The score stays one point per goal. The momentum meter tracks possession, shots and goals.

## Files

- `game/index.html` hosts the canvas and the game module.
- `game/src/main.js` wires browser input, audio, live play, capture mode and the browser self-test.
- `game/src/config.js` defines match settings, teams and formations.
- `game/src/world.js` advances possession, scoring, the match clock and each phase of play.
- `game/src/roster.js` defines player roles, kick-off placement and control switching.
- `game/src/last-light.js` links the match clock, pitch lighting and stamina recovery.
- `game/src/momentum.js` measures how possession, shots and goals shift match momentum.
- `game/src/match-actions.js` translates player input into passes and shots and records the last kick.
- `game/src/ai.js` supplies pressing, supporting runs, shooting and keeper decisions.
- `game/src/physics.js` handles movement, ball flight, contact and rebounds.
- `game/src/match-effects.js` seeds crowd placement and updates match particles.
- `game/src/input.js`, `audio.js` and `random.js` handle controls, Web Audio synthesis and seeded randomness.
- `game/src/stadium-camera.js` projects the pitch and maps live pointer input back to it.
- `game/src/render.js` draws the frame by composing the stadium, pitch, athletes, effects and HUD.
- `game/src/render-stadium.js`, `render-pitch.js` and `render-players.js` draw the terraces, lighting, field and player poses.
- `game/src/render-effects.js`, `render-hud.js` and `render-overlays.js` draw ball trails, aim lines, match information and phase-specific graphics.
- `shots.json` maps each capture URL to its JPEG filename.
- `screenshots/` contains the four 1280×480 match captures.
- `main.ts` copies `game/` and `screenshots/` and writes `dossier.json`.
- `serve.ts` serves the game locally. `selftest.mjs` checks the build, JPEGs and headless browser behavior.

## Build check

Start the local server with `node serve.ts --port 8123`, then run `node selftest.mjs`. Set `CHROME_BIN` to your Chrome executable if the default path differs. See the [build notes](BUILD-NOTES.md) for the capture and verification checklist.
