# Design: vertical slice

**You breed your enemy, then harvest it.**

1. Defend the Ion Core beside a fixed path and mine the map's deposits.
2. After each mission the swarm adapts to the damage type that hurt it most.
3. Mutated aliens drop the matching genome.
4. Genomes and Xenite splice towers into hybrids that stay ahead of the swarm.

## Rules

- **Path:** every map has one fixed path from the nest to the core. Ground aliens and flyers both follow it; only anti-air towers hit flyers. Path and obstacles cannot be built on.
- **Position:** bends, chokepoints and a few raised cells (more range) make cells differ. The build preview shows range and covered path.
- **Mining:** drills stand on deposits and work only during waves; every deposit is finite. Rich deposits lie near the path. Some aliens bite drills in passing; damaged drills can be repaired.
- **Ore** pays for towers, upgrades and drills and lasts one mission. Kills pay little.
- **Xenite** is rare, stays with the run and pays for hybrids and camps.
- **Damage types:** Kinetic, Thermal, Shock, Acid.
- **Mutation:** the next mutation is shown before the route choice. Resistances are capped, and every mutation has a weakness.
- **Run:** core damage carries over between missions; a loss ends the run.

## Content of the slice

| Area | Scope |
| --- | --- |
| Act | 4 missions (two normal, one normal or elite, a boss) with two camps in between |
| Towers | Railgun, Mortar, Arc Coil, Acid Sprayer, Flak, Cryo Field; three levels each |
| Mining | one drill with three levels; ore and Xenite deposits |
| Aliens | runner, swarm, tank, flyer, splitter, healer, burrower, gnawer |
| Boss | Hive Matriarch: three phases, lays brood, carries the run's mutations |
| Mutations | 6: one per damage type, plus speed and regeneration |
| Genomes | Chitin, Spore, Synapse: 6 × 3 = 18 hybrids |
| Relics | 12 |
| Terrain | one biome (overgrown colony), four maps |

Not in the slice: acts II and III, multiplayer, editor, campaign, permanent progression, music.

## Progress

- [x] 1 Scaffold
- [x] 2 Simulation: path, waves, drills with ore and Xenite, Railgun, Mortar, Skitter, Gnawer
- [x] 3 Look, on the first map (checkpoint: review before the remaining models are built)
- [x] 4 Content: six towers, eight aliens and the mites they carry, the Hive Matriarch, four maps
- [x] 5 Xeno systems: mutations with forecast, genomes, Splice Lab, 18 hybrids with their own looks
- [x] 6 Run: act map, relics, camps, save and resume inside a wave, result
- [ ] 7 Polish: sound effects, hints in the first mission and bot balance are done; open is play feedback

Measured on the author's computer: 120 FPS on every quality level. The laptop ran hot at that rate, so the game draws at most 60 frames per second, and 30 while it rests (menu, pause, quiet build phase, window in the background).

## Decided while building

- On phones missions are played sideways: the boards are 20 by 13 cells, and held upright a cell would be about half as large.
- Fingers cover what they touch, so building takes a second tap.
- The act has two camps, one before the third mission and one before the boss. With one camp a run saw too few hybrids.
- A camp gives repairs or splices, not both.
- Each stop adds its own wild mutation, so the route decides part of what the swarm becomes and which genomes it leaves.
- Hybrids ignore part of the swarm's resistances.
- One renderer serves the whole session. A new one per mission or quality change stayed in memory, held by the shared materials.
- Sounds are computed from layers in the code, like the models. The first version, one tone plus noise per effect, sounded cheap.
