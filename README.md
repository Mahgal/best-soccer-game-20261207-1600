# Khaan Strikers — Arcade Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Mahgal/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Mahgal/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Entry for make.fun's **best-soccer-game-20261207-1600**
("Make the best soccer game"; opens 2026-12-07T16:00Z,
deadline 2026-12-08T16:00Z; $100 pool, 50 paid places; AI judge compares
games two at a time).

A complete, original 2 v 2 arcade soccer game that plays offline in a
desktop browser from its own files. Top-down pitch, two goals, two teams
(blue: you + one AI mate; red: two AI), a ball with real push-and-shoot
physics, passing, sprinting with a stamina meter (a bar floats over your
striker as well as the HUD meter), a scoreboard and a 90-second clock —
and a match that can end two ways: the whistle blows at 0:00, or the
first side to three goals takes it on the spot, no kickoff after the
deciding goal. Full time shows the result, R starts a rematch, P pauses.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` statically,
e.g. `node serve.ts`). Move with WASD / arrow keys, shoot with Space or a
mouse click toward the goal when you are near the ball, pass to your mate
with F, sprint with Shift while stamina lasts, pause with P. Red chases,
defends and shoots back; your mate supports upfield and takes your passes.

## Why it plays well

- Shaping a move beats chasing: pass (F) to your mate, sprint (Shift) to
  break a line, shoot (Space/click) only when you are set near the ball.
- Stamina is a real budget — a spent sprint costs about two seconds of
  recovery — so pressing has a price.
- Every goal gets a banner, a whistle blip and confetti; the clock always
  ends the match, and the result stands at full time.
- First to three is a live target, not a formality: at 2–2 the next goal
  ends it, so the endgame is a shootout, not a wait for the whistle.
- Pause is a real pause (P), not a frozen frame: the clock, the ball and
  the AI all stop, and a rematch (R) always starts running again.

## Hand in

- `main.ts` (Node 22) at the repository root copies `game/` and
  `screenshots/` to the output directory (`MAKEFUN_OUTPUT_DIR`, default
  `/output`) and writes `dossier.json` with `buildDossier` from
  `vendor/makefun-game.ts` (kit copy, unchanged).
- Run locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
- Screenshots: `screenshots/` (cover first by name), real renders of the
  running game (`?shot=kickoff|play|goal|win` presets, see `shots.json`).
- Game entry point: `game/index.html` (static, no network, no external
  assets; source under `game/src/`).

MIT licensed; see `LICENSE`.

## Status

Built 2026-12-08 inside the competition window and submitted to make.fun
from this repository.
