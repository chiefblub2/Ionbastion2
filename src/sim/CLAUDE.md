# Rules of a fight

- The map sketch is the only source of the path. Aliens store their distance along it; positions are derived.
- Randomness comes from `streamOf(seed, purpose, …)`, one stream per purpose.

## Damage and mutations

- `damage` in `sim/combat.ts` is the only way to hurt an alien. It asks one step after the other: `chip` (blocked hits), `worth` (what is left of the hit), `passOn` (Binders), `wound`, then `rise` or `die`. A new attack is a member of `Attack`, an entry in `FIRE` and its rows in `ui/facts.ts`; texts about values are always derived from the data.
- `damage` calls itself (shares of a Binder, bursts, spores), so the alien it hits may be dead when such a call returns: check `hp` again before going on.
- What can be hit goes through `canHit` (layer, underground); armor through `armorOf`.
- What the swarm makes of a damage type is `damageFactor` / `towerFactor` in `sim/mutation.ts`. The interface shows it only through `ui/swarm.ts` (`verdictOf`, `towersHtml`, `damageBar` with `damageShares` in words, because nobody has to tell colours apart), so no place can say something else.
- What a tower cuts through depends on its genome and its cell (`pierceOf`: nerve cells, the Nerve Bypass on raised cells), so ask `towerFactor` with the tower's position when it stands.
- `Run.potent` / `Mission.potent` are the towers whose genome is at level II. Read a tower's genome through `graftOf`, never `HYBRIDS` directly.
- `sim/mutation.ts` turns mutations into factors and applies a hybrid's genome. `MUTATIONS`, `HYBRIDS` and `RELICS` are data.

## Attacks and time

- Attacks live in `sim/fire.ts` (`FIRE`), choosing targets in `aim.ts`. Whatever outlives a shot has its own file and a list in `State`: `traps.ts` (mines, blades, clouds), `drones.ts`, `troops.ts` (robots); `links.ts` derives who is linked with whom (`relink` after every build and sale). Each has a maximum per tower, a rule for the end of a wave and one for the sale.
- Every wait counts down through `countDown` (`sim/timer.ts`) and starts again with `+= interval`, never `=`: what it ran over shortens the next one, so a tower fires as often as its card says and not only every whole tick.
- A tower built during a wave starts with a full cooldown, a Shock Gate without charges; otherwise selling and building it again would fire at will (`timer.test.ts` tries it with every tower).
- Nothing may hold an alien for ever: `PATIENCE` for robots, `RECOVERY` for stuns, a pause after being dragged back. Bosses are hardly moved and walk through robots.
- Which tower gains from a special cell is `groundOf` / `boostsFor` in `sim/ground.ts`. While a tower is in hand the board rings and labels only those cells, and the cell under the pointer says its bonus or that it has none (`groundLabels` in `hand.ts`). A new kind of cell needs its case there and its texts in `cellText` and `cellShort`.
- `deepen` in `sim/mining.ts` opens more of a deposit per drill level (`DRILL[].depth`, `Deposit.depth`); whatever makes drills faster must open as much, or it only empties deposits sooner.

## Waves and bosses

- `wave` may come early (`canCallEarly`): it settles the bonus of the wave under way and lets both walk at once. `State.wave` is always the last one started and `State.since` the first of those still walking (`wave-clear` names both). Every alien keeps the wave it came with (`Alien.wave`), and its offspring grow with that. Auto-start (`play.ts`) sends the same command, so journals know nothing about it.
- The phase of a boss follows from its HP (`phaseOf`), so nothing may heal it past the threshold it has crossed.
- `veilOn` (Shade), `linkedTo` (Binder: shares are passed on with `shared` and never spread again) and `Alien.guard` (Hive Mind) all act inside `damage`.

## The mission and speed

- A mission gets everything from the run through optional `Mission` fields (`swarm`, `hybrids`, `mods`, `coreLeft`, `toughness`); the simulation knows nothing about runs.
- Levels come from the data up to `topLevel(mission)`: `LEVELS`, or `Mission.maxLevel`.
- Speed of the simulation: an absent field of an alien, tower, robot or drone is set to `undefined`, never deleted, and `spawn` lists them all (`BLANK`); objects that lose fields are read several times slower. What every hit asks about all aliens is looked up once per list (`helpersOf` in `aliens.ts`), and so is their order along the path (`ranksOf`): robots look only at those near their post (`standingNear` in `troops.ts`). Nobody moves after `moveAliens`, so from `settle` to the end of the tick `linkedTo` remembers who stands near whom; whatever moves aliens belongs before it. Read a standing tower's values through `statsOf`, which remembers them.
