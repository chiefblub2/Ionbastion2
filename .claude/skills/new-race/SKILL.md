---
name: new-race
description: Add an alien race (six aliens, a boss, a landscape, four maps with wave lists) or a single new alien to ION BASTION 2. Use when the user asks for a new race, new enemies, a new boss, a new landscape or biome, or new maps. Not for new towers or builders (that is `new-builder`).
---

# A new race

Work in this order: `tsc` and the tests then name every place that is still missing. The examples to copy from are Frost and Dune: `content/races/frost.ts`, `render/bodies/frost.ts`, `render/frost.ts`.

## 1. Fill in the sheet first

A race is one idea that the player has to answer, in one sentence ("Aliens slow towers, leap forward and come back once"). That sentence is `Race.text`.

| Needs | Why |
|---|---|
| A runner (about 35 HP, fast) | Opens every mission; the first waves of an act have only 340 to 700 health |
| One flyer | Special wave "all flying"; every builder has a tower for it |
| One armored or hard to hurt (about 300 HP) | Special wave "all armored" |
| Two or three in the middle (100 to 200 HP), each with one rule of its own | Carry the idea |
| One helper that changes others or towers around it | Comes in small numbers, see `HELPERS` in `content/race.ts` |
| A boss with three phases and a brood | Uses the rules of its race |
| One special cell for towers | Gives a reason to build there; about five per map |

Every rule needs an answer that every builder has: another damage type, slowing, more towers, another place. Never "this tower does nothing". A swarm that leaks one core point each may not open the first act.

## 2. Rules (`src/sim/`)

1. `types.ts`: `AlienKind`, `RaceId`, optional fields of `AlienDef` and `BossPhase` for each rule, optional fields of `Alien` for its state, events for what must be seen or heard.
2. `content/aliens.ts`: the definitions. `content/economy.ts`: numbers of the special cell; `content/maps.ts`: its letter.
3. The rule itself: how an alien moves in `moveAliens` (`sim/move.ts`), what hurts it in `damage`, what can hit it in `canHit` and `layerOf` (`sim/alien.ts`), what it does to towers in `hardshipOf` (`sim/aliens.ts`). What holds an alien goes through `hold` in `sim/mutation.ts`.
4. Tests in `sim/races.test.ts`: one per rule, relations instead of numbers. `scripts/golden.ts` must not change.

## 3. Maps and waves (`src/content/races/<id>.ts`)

- Four maps of 20 × 13 with a way of 45 to 62 cells, eight or nine deposits, four or five raised cells and special cells. `maps.test.ts` checks them.
- `CASTS`: three lists per stage, written as who comes in each wave. `cast` fills them with the health of `HEALTH`; `escorts` walk with the boss.
- `FLOW` in `content/race.ts` sets the pace of each kind. `worth` counts what an alien leaves behind or comes back with.
- `specials` (flying, armored, fast), `news` (the special cell in one sentence), `text`.
- Add the race to `RACES` in `content/races.ts`. Every race can come in every act: `stageOf` gives its waves the health of the act.

## 4. Look

- Aliens: one body per kind in `render/bodies/<id>.ts`, looking along +x, ground at 0, legs through `leg` (`bodies/kit.ts`), an entry in `BODIES` and `STRIDE` (`render/aliens.ts`). Two dark colours for hide and plates, one glow for the whole race, which no tower and no other race has. The runner, the helper and the armored one must differ in outline at normal zoom.
- Landscape: an entry in `BIOMES` (`render/biome.ts`), pieces for trees, rocks and small things in `render/<id>.ts` (`createPieces`), a line in `PIECES` and `matrix` (`scenery.ts`), the platform of the special cell in `terrain.ts` and its spot of light in `CELL_LIGHT` (`ground.ts`).
- The way must stand out from the ground in brightness, the aliens from the way, the ore from everything.
- `npx vite-node scripts/land.ts -- <map> <aliens a,b,c> <boss>` and look at all four pictures. Then the picture on its card: `… high <race>`, copied from `shots/` to `src/assets/races/`.
- Effects for the events in `render/shows.ts` and `fx.ts`; `npx vite-node scripts/film.ts -- gunner 3 <map> <aliens>` shows them in a fight.

## 5. Sound and texts

`BODY` and `CUES` in `audio/cues.ts`, recipes in `recipes.ts`, names in `sound-board.ts`. `alienTraits` and `cellText` in `ui/facts.ts`: like in other tower defense games, values from the data.

## 6. Balance

1. `npx vite-node scripts/match.ts -- 1 <race>` (also 2 and 3): how tough its aliens may be until the bot loses, against the race the act was tuned with. Multiply `Race.match` by it, run it again until it shows about 1.
2. `npx vite-node scripts/run-balance.ts -- 1-30 smart once <race>`, with `act2` and `act3`: how often the bot beats it. Within an act all races should lie within about ten points of the average.
3. If one mission needs less than half the health, its waves are wrong, not its health: look at who gets through.

## 7. Finish

`npm test`, `npm run build`, `sound-check.ts`, `bench.ts -- high`, `playtest.ts`, the tables in README.md and docs/design.md, rules in the `CLAUDE.md` of the folder they are about.
