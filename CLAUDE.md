# CLAUDE.md

Notes for agents working on ION BASTION 2: XENO. Design and progress: `docs/design.md`.

This file holds what applies everywhere. Every folder has notes of its own; read them before changing anything there:

| Notes | What they are about |
|---|---|
| `src/sim/CLAUDE.md` | The rules of a fight: damage, waits, waves, attacks, bosses, special cells, speed |
| `src/content/CLAUDE.md` | Data and balance: races, builders, weapon parts, relics, difficulty |
| `src/run/CLAUDE.md` | A run from mission to mission, what is saved, finished runs, two tabs |
| `src/ui/CLAUDE.md` | Interface, menus, Workshop, hints, keyboard, phones |
| `src/render/CLAUDE.md` | Everything drawn: models, landscapes, light, effects |
| `src/audio/CLAUDE.md` | Sounds |
| `src/telemetry/CLAUDE.md` | Data layer |
| `scripts/CLAUDE.md` | Every script with its options: bot, balance, browser checks, pictures, benchmarks |
| `docs/offline.md` | `public/sw.js`: how the game starts without a network and changes versions |

A new rule goes into the notes of the folder it is about, and only into this file when it applies to all of them.

## Commands

```sh
npm run dev      # game on :4180
npm test         # unit tests
npm run build    # tsc --noEmit && vite build
npx vite-node scripts/playtest.ts                # real mouse and keyboard plays a whole run through the interface, then a wave with every builder, the boss of every race and what once went wrong; `acts` (`act1` to `act3` for one of them), `builders`, `races`, `faults`, `saves` (finished runs with a storage that fails, two tabs), `keys` (without a mouse, with a changed key), `events` (data layer) for one part, a minute or two each
```

URL switches: `?mission=<id>` (one mission outside a run; `&builder=<id>`, `&act=2` as it is in that act), `?act=2`, `?act=3` (a prepared run at the way into that act, `&seed=<n>`, `&builder=<id>`; it replaces the stored run with the first choice), `?quality=low|medium|high`, `?fps` or the `F` key (frame meter), `?telemetry` (shows and records the data layer). The page exposes `window.__xeno` (`game`, `view`) for scripts.

Run `npm test` and `npm run build` before every push. Every push to a branch runs the tests and the game in Chrome (`.github/workflows/ci.yml`, one job per part of `playtest.ts`, `phone.ts`, `offline.ts`, `landing.ts`; `browser.yml` is one such job). A push to `main` runs the same and only then deploys to GitHub Pages (`pages.yml`, base path from `VITE_BASE`). `weekly.yml` runs every phone size, `bench.ts -- leak` and `sound-check.ts` on Mondays. A new part of a script needs its line in one of them. `three` stays below 0.188 until `postprocessing` supports it.

## Rules that must hold

- `src/sim/` is pure: no DOM, no Three.js. Fixed step 1/30 s, no `Math.random`, no wall clock, no transcendental functions (`sin`, `atan2`, `hypot`, `pow`) in decisions. State changes only through `Game.command` and `Game.tick`.
- No file may import itself through others while the game runs (`imports.test.ts`; types alone may). So what an alien is (`sim/alien.ts`: `canHit`, `armorOf`, `phaseOf`, `veilOn`), how it moves (`move.ts`) and what a tower can do (`stats.ts`: `towerStats`, `statsOf`, `buildPrice`) stand apart from the systems that use them.
- Rendering and UI only read the state and interpolate between ticks. Render-side memory never flows back.
- Content is data in `src/content/`; tuning numbers live there, not in the systems.
- Everything is English: code, comments, docs and player-facing text.
- Tests assert rules and relations, not tuning numbers.

## Texts

- Write what other tower defense games write: *stunned, slowed, resistance, weak to, HP, armor, range, upgrade, max level, boss*. Short and direct, like a tooltip: "Every 4th shot stuns the target for 0.9 s". No headlines, no mood lines where something is explained, and no explaining of common words either.
- A damage type is always followed by "damage" or "resistance" (`ui/texts.test.ts`); only the legend of the damage bar and names stand alone.
- Players read *aliens, mutation, mutated tower, Workshop, weapon part, genome*. "Swarm", "hybrid" and "splice" are names in the code only.
- Mutations: the effect first (`mutationText`), the name as a small label (`mutationName`).

## The page

- `main.ts` starts the page and joins its parts; it holds nothing of the game itself. `play.ts` is the mission on the board and its clock (`command`, `advance`: real time into ticks, auto-start), `session.ts` the player's run, the journal and what is stored of both (`go` takes every step of a run), `cockpit.ts` what is seen of a mission (view, interface, quality, the tower of the workshop). `Play` and `Session` know no page and no graphics and tell others through their actions, so `play.test.ts` and `session.test.ts` try them without a browser.
- Beside them: `hand.ts` (what the player holds, points at and has selected), `advisor.ts` (hints of a mission), `keyboard.ts`, `run/results.ts` (finished runs), `loop.ts` (one picture after the other, frame meter, giving up), `input.ts`, `offline.ts`. State that belongs to one of them goes there, not into `main.ts`.

## Release

- The version is in `package.json` (`0.5.0-beta`); the title shows it in short (`versionText`: "0.5 Beta"), the data layer as it is.
- `public/licenses.txt` holds the licenses of everything the built game contains; a test fails when a dependency is missing in it.
- `index.html` names the live address for link previews (`public/preview.jpg`, 1200 × 630).
- `Loop` (`loop.ts`) stops after five failed pictures in a row and shows `giveUp`. A mission that breaks while it is rebuilt starts over (`replay`).
