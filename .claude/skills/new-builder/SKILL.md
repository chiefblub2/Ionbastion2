---
name: new-builder
description: Add a whole builder (six towers with mutations, weapon parts, models, effects and sounds) or a single new tower to ION BASTION 2. Use when the user asks for a new builder, a new tower, or a new way of attacking. Not for changing values of existing towers and not for new aliens or landscapes (that is `new-race`).
---

# A new builder

Work in this order: `tsc` and the tests then name every place that is still missing. The example to copy from is the Trapper: `content/builders/trapper.ts`, `render/towers/trapper.ts`, `sim/traps.ts`. For things that move see `sim/drones.ts` and `sim/troops.ts`, for towers that affect each other `sim/links.ts`.

## 1. Fill in the sheet first

A builder is one idea that all six towers share, in one sentence ("Towers put traps on the path").

| Needs | Why |
|---|---|
| One tower each with kinetic, thermal, shock and acid damage | Mutations of the aliens make one damage type weak; genomes and relics count on types |
| One that only hits flyers, kinetic | Waves bring groups of flyers: it must reach several at once |
| One that slows, without damage | Slowed aliens take more damage (`expose`) |
| The first one is cheap (about 70) and good alone | Hints and the bot begin with it. If it cannot hit flyers, the bot saves for the fifth one |

Order in the kit: lead, thermal, shock, acid, air, slow. `scripts/bot.ts` (`roleOf`) reads the roles from type and targets.

For every tower write down: how it differs from the Gunner's tower of the same type, what limits it (a maximum of mines, drones, robots), what it does to bosses, and what happens when it is sold, stunned, or the wave ends.

## 2. Rules (`src/sim/`)

1. `types.ts`: tower ids, part ids, `BuilderId`, a member of `Attack` per new way to attack, events for what must be seen or heard, optional fields for the state.
2. `fire.ts`: an entry in `FIRE`. `count` handles stuns and double shots, so call it for everything that counts as one shot. Things that live on (traps, drones, robots) get their own file with a `move…` function called in `game.ts`, a list in `State`, and rules for wave end and sale.
3. Hurt aliens only through `strike` (one hit of a tower), `blast` (an area) or `damage`. `strike` also applies the genome; what deals no damage calls `infect`.
4. `fit.ts`: what every part value does to the new attack.
5. Everything must be the same after a reload: no `Math.random`, no transcendental functions, ids from `nextId`, positions derived from the distance on the path.
6. Nothing may hold an alien for ever. A balance run that never ends is the sign for it.

Tests for the rules and for every limit, relations instead of numbers. `scripts/golden.ts` must not change: the Gunner knows nothing of the new rules.

## 3. Data (`src/content/builders/<id>.ts`)

A `Kit`: towers with four levels, three genomes each (`crack`, `spores`, `stun` in `kit.ts`), four parts per tower (two `barrel`, two `power`), the name of the front slot. Add it to `ALL` in `content/builders.ts`.

- Prices per level like the Gunner's tower in the same role; damage per ore about doubles up to level 4.
- Texts like in other tower defense games, without the builder's idea explained again. A damage type is followed by "damage" or "resistance".
- `ui/facts.ts`: rows for the attack, the word for its pace (`PACE`), words for part values (`FIT`).

## 4. Look (`src/render/towers/<id>.ts`)

- One `Look` per tower: coat, gleam, foot, `design(level, coat)`. Outline and coat must tell it apart from the other five at normal zoom; every level changes the outline; gilt only at level 4.
- One piece per part, in `ALLOY` and `ORANGE`, large enough to be seen at levels 1 and 4.
- `turned` needs a closed profile: bottom from the inside out, up, back in on top. The other way round it is invisible.
- Drones and robots that wait in the tower: give the design `docks`, the view then draws the machine there instead of the barrel.
- A part must not hide behind the tower: put pieces on both sides.
- Dark smooth things need `grain: 0` and no metal, or they show scratches. Broad glowing areas turn white: use thin rings.
- `slow` is the tint of slowed aliens.
- `shows.ts`: an entry for each event (turn the head, kick, effect in `fx.ts`), a drawing for whatever lives in the state (one instanced mesh per kind, as in `traps.ts`).
- `npx vite-node scripts/parts.ts -- <tower> 1 2 3 4`, then `npx vite-node scripts/film.ts -- <builder>`, and look at the pictures.

## 5. Sound (`src/audio/`)

`SHOT` and `CUES` in `cues.ts`, recipes in `recipes.ts`, names in `sound-board.ts`. Dark and heavy, one strike and one body per sound. `npx vite-node scripts/sound-check.ts`.

## 6. Balance

1. `scripts/run-balance.ts -- 60 smart <builder>` (under a minute, all cores): as many wins as the Gunner within five of sixty.
2. `scripts/strength.ts -- swap <builder> <tower>` says how much stronger one tower is than the Gunner's in its role. Values near 0% do not mean that the six work together: play whole runs.
3. Look at what gets through before changing values. The Trapper lost to groups of flyers, bosses and to a bot that spent too much on flyers, not to weak damage. The Commander lost every boss fight because robots stood still in front of bosses; falling back while firing fixed what more damage did not.
   Attacks that need closeness reach their targets for a much shorter time than a gun does, so they need more damage per ore. Compare how long they fight, not the numbers in the data.
4. Plans with one damage type (`"only kinetic"`, `"only shock"`, `"acid air"`, `"thermal air"`) win clearly less than `smart`.
5. `scripts/strength.ts -- <tower>`: one part at most about +12%, a full set +30%.

## 7. Finish

`npm test`, `npm run build`, `playtest.ts`, `phone.ts -- mission 874` with the new builder, tables in README.md and docs/design.md, rules in the `CLAUDE.md` of the folder they are about.
