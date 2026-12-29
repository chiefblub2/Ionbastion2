# Design

**You breed your enemy, then harvest it.**

1. Defend the Ion Core beside a fixed path and mine the map's deposits.
2. After each mission the swarm adapts to the damage type that hurt it most.
3. Mutated aliens drop the matching genome.
4. Genomes splice towers into hybrids that stay ahead of the swarm.

## Rules

- **Path:** every map has one fixed path from the nest to the core. Ground aliens and flyers both follow it; only anti-air towers hit flyers. Path and obstacles cannot be built on.
- **Waves:** the player starts them, or lets them start by themselves. Once a wave is completely on the board the next one may be called early for extra ore; both then walk at once.
- **Wave lists:** every mission has three lists of equal health, and the seed of the run picks one. From the second mission on one wave of the second half is special (all flying, armored, fast or burrowing), with the health of the wave it replaces, and it is announced before the mission. The first mission of the first run always has the same waves.
- **Position:** bends, chokepoints and a few raised cells (more range) make cells differ. The build preview shows range and covered path.
- **Building during a wave** works at any time, but the new tower has to load before its first shot. Between waves it is ready at once.
- **Mining:** drills stand on deposits and work only during waves; every deposit is finite. Each drill level digs faster and reaches deeper, so it opens more of the deposit instead of only emptying it sooner; what is open stays open, also after a sale. Rich deposits lie near the path. Some aliens bite drills in passing; damaged drills can be repaired.
- **Ore** pays for towers, upgrades and drills and lasts one mission. Kills pay little. It is the only thing drills bring, and it is useful at once.
- **Workshop**, open before every mission: each tower type takes one genome, its big upgrade, and has a slot for its barrel, its power and its base. A part applies to all towers of the type for the rest of the run, stays with the player and is switched for free. The large model shows it before it is bought.
- **Genomes** stay with the run and pay for hybrids and parts; every won mission brings one, mutated aliens more. In the second act more genomes raise a hybrid to level II: one of its own type is needed, others fill in; another genome starts at level I again. In the third act a tower carries two genomes at once.
- **Damage types:** Kinetic, Thermal, Shock, Acid.
- **Mutation:** the interface shows what the swarm is learning while the player deals the damage, and the next mutation before the route choice. Resistances are capped, and every mutation has a weakness.
- **Run:** core damage carries over between missions; a loss ends the run.

## Builders

A run is played with one builder. Each has six towers for the same six roles (one per damage type, one against flyers, one that slows), so genomes, relics and resistances mean the same for all of them. What differs is one idea:

| Builder | Idea | Limits |
| --- | --- | --- |
| Gunner | Towers shoot at aliens in range | |
| Trapper | Blades, mines, gates and clouds on the path | A maximum of mines per tower; whoever was dragged back cannot be dragged again for a while |
| Drone Pilot | Drones follow their targets | Only within a wide range around the tower; drones return to reload |
| Grid Engineer | Towers near each other link and get stronger with every link | Three links per tower, one more with a weapon part |
| Commander | Robots block the path and fight | A robot holds few aliens and only for some seconds; bosses walk through and destroy it, so robots fall back in front of them |

All builders are open from the start: players should find the one they like, not earn it.

## Races

Before every act the player takes one of two races; none comes twice in a run. The first run on a device always starts with the Colony, because the hints belong to it. The act decides how much ore there is, how tough the aliens are and the highest tower level. The race decides maps, waves, boss and special cells. `match` in each race evens out how hard it is in each act.

## Three acts, five races

Every act has four missions against the chosen race, the last one with its boss.

- **Colony:** overgrown colony, the Hive Matriarch.
- **Ember:** burning ground with heat vents (a tower on one fires faster), the Pyre Tyrant.
- **Hive:** a trench of flesh between plates of bone, with nerve cells (a tower on one ignores alien resistances), the Hive Mind.
- **Frost:** ice and snow, with ice cells (hits of a tower on one slow aliens), the Frost Warden.
- **Dune:** desert with ruins (kills of a tower on one give more ore), the Sandworm.

Between them the core gets back part of what it lost, the player takes one of three strong relics, and with the second act towers and drills open level four. Strong relics change a rule instead of a value.

Ember:

| | |
| --- | --- |
| Cinderling | runner; its death stuns nearby towers |
| Slagback | tank; its crust swallows a number of hits, so fast towers break it |
| Emberwing | flyer that cold does not slow |
| Ashweaver | shields the others around it until it dies |
| Sparkmite | swarm |
| Magmaw | eats drills |
| Pyre Tyrant | crust that grows again, then dives into the lava, then heat waves against towers and drills |
| Carapace | mutation: armor for every alien |
| Overbrood | mutation: more, but weaker aliens |

Hive:

| | |
| --- | --- |
| Ravager | gets faster as it loses HP |
| Shade | takes much less damage unless slowed or stunned |
| Hive Carrier | flyer that drops Mites when it dies |
| Binder | aliens near it share the damage they take until it dies |
| Larva | swarm |
| Boneguard | armored |
| Hive Mind | armor and brood, then resistance to whatever damage type hurt it most, then speed and stunned towers |
| Cold Blood | mutation: slows and stuns are weaker |
| Bloodlust | mutation: aliens below half their HP are faster |

Frost:

| | |
| --- | --- |
| Frostling | runner |
| Ice Stalker | leaps forward once when half its HP is gone |
| Revenant | comes back once with half its HP |
| Rimecaller | towers near it fire slower |
| Frostwing | flyer; the cold it leaves behind slows towers |
| Glacierback | tank whose armor breaks at half its HP |
| Frost Warden | armor, then blizzards that slow towers, then leaps |

Dune:

| | |
| --- | --- |
| Sandling | runner |
| Stone Scarab | takes only a limited amount of damage per hit |
| Locust | switches between ground and air |
| Dustcaller | towers near it have less range |
| Skimmer | flyer that is fast until it takes damage |
| Delver | armored, travels underground |
| Sandworm | burrows, then sandstorms that shorten range, then a limit on damage per hit |

## Difficulty

Every win opens the next level. A level keeps the rules of those before it.

| Level | New rule |
| --- | --- |
| 1 | Aliens have more HP |
| 2 | Aliens start with a mutation at level III |
| 3 | Camps repair less and give fewer genomes |
| 4 | Two special waves per mission, with more HP |
| 5 | Bosses have more HP |

The daily run takes its seed from the date (UTC) and is always at normal difficulty. The player chooses the builder, and the result names it. The first finished run of a day counts. There is no server: the result can only be copied as text.

## Content

| Area | Scope |
| --- | --- |
| Builders | 5, with 6 towers, 18 mutations and 24 weapon parts each |
| Races | 5, with a landscape, 4 maps and a boss each; any race can come in any act |
| Each act | 4 missions (two normal, one normal or elite, a boss) with two camps in between |
| Towers | 30; three levels each, a fourth in the second act |
| Mining | one drill with as many levels; ore deposits, the richest beside the path |
| Aliens | the Colony has eight kinds, every other race six |
| Bosses | one per race: three phases each, lay brood, carry the run's mutations |
| Mutations | 6: one per damage type, plus speed and regeneration; two more in each later act |
| Genomes | Chitin, Spore, Synapse: 18 hybrids for every builder |
| Relics | 12, and 9 strong ones; 4 more after the second boss |

Not included: multiplayer, editor, campaign, permanent progression, music.

## Progress

- [x] 1 Scaffold
- [x] 2 Simulation: path, waves, drills, Railgun, Mortar, Skitter, Gnawer
- [x] 3 Look, on the first map (checkpoint: review before the remaining models are built)
- [x] 4 Content: six towers, eight aliens and the mites they carry, the Hive Matriarch, four maps
- [x] 5 Xeno systems: mutations with forecast, genomes, Splice Lab, 18 hybrids with their own looks
- [x] 6 Run: act map, relics, camps, save and resume inside a wave, result
- [x] 7 Polish: sound effects, hints in the first mission, bot balance, play feedback
- [x] 8 Phones: touch, sideways missions, upright menus
- [x] 9 Second act
- [x] 10 Clearer for new players, after a first user test: one resource, drills and adaptation that explain themselves, one step at a time after a mission
- [x] 11 Variety: wave lists, special waves, mutation level II, stronger Flak and Cryo Field
- [x] 12 Third act
- [x] 13 Reasons for the next run: difficulty 1 to 5, daily run, history
- [x] 14 Workshop: weapon parts for every tower, shown on the model
- [x] 15 Data layer for later improvements
- [x] 16 Five builders and five races

Measured on the author's computer: 120 FPS on every quality level. The laptop ran hot at that rate, so the game draws at most 60 frames per second, and 30 while it rests (menu, pause, quiet build phase, window in the background).

## Decided while building

- There was a second resource, Xenite, that drills mined for the camps. New players did not see what it was for, because it did nothing during the mission. Its deposits hold ore now and hybrids cost genomes alone; drills became about 15% slower to make up for the richer ground.
- After a mission one calm page says what it brought; the Workshop then opens by itself when there is something to pay for, because players did not find it behind its button.
- The genome was one of four equal slots in the Workshop, so players did not see that it is by far the strongest upgrade. Its three choices are now always open above the parts, with their effect in large letters, and every genome has a sign and a colour that return on the build buttons and on the board.
- The mission cards showed every mutation, alien and tower at once. Now they show the map and how much damage each tower does there; the rest opens with Details.
- Mutated towers reached almost a whole cell from their middle and all turned the same violet, so three in a row grew into one heap. Every tower now stays on its cell, keeps the colour of its weapon and has a frame around it.
- What the swarm makes of a tower is shown wherever the tower is: in the tool bar, on its card, before and after a mission, all from one function.
- The first texts sounded like headlines ("Kinetic hurt it most"), and testers could not tell what they meant. Texts now use the common words of the genre; the rules are in `CLAUDE.md`.
- On phones missions are played sideways: the boards are 20 by 13 cells, and held upright a cell would be about half as large.
- Fingers cover what they touch, so building takes a second tap.
- The act has two camps, one before the third mission and one before the boss. With one camp a run saw too few hybrids.
- A camp gives repairs or genomes, not both.
- The bot won as often without Flak and Cryo Field as with them. Flak now hits harder and wider, and slowed aliens take more damage; without either tower the bot wins clearly less.
- Each stop adds its own wild mutation, so the route decides part of what the swarm becomes and which genomes it leaves.
- Hybrids ignore part of the swarm's resistances.
- Balance of the second act: of the bot runs that reach it, a mixed defense wins about half and a single damage type almost never. The third act follows the same rule; a mixed defense wins about a quarter of all whole runs.
- Weapon parts are small steps: one is worth a few percent more alien HP, a full set about a fifth (`scripts/strength.ts`). When every part cost one genome, the bot had bought all of them early in the second act and genomes piled up; now the second part of a tower costs 2 and the third 3. Level II and second genomes needed four or five of one type, so runs ended with six to eight genomes nobody could use; now one of the type is enough and others fill in. Alien HP rose by up to 13% to make up for the parts.
- The look is dark and cinematic, and still all code: surfaces and ground are painted once by the graphics card, so the picture costs about as much as before the overhaul.
- Shots light up the ground and every body near them through one small picture of all lights. Real point lights cost every pixel on the screen, lit or not.
- One renderer serves the whole session. A new one per mission or quality change stayed in memory, held by the shared materials.
- Sounds are computed from layers in the code, like the models. The first version, one tone plus noise per effect, sounded cheap.
- Builders and races (60 bot runs each, normal difficulty, all damage types): the Gunner wins 13, the Trapper 22, the Drone Pilot 21, the Grid Engineer 18, the Commander 22. A single damage type won one of 600 runs. Within an act, the five races are at most 11 percentage points apart. The Gunner kept its values; it was the reference for everything else.
- The difficulty levels lay too close together once there were five builders: the mutation of level 2 brings a genome in every mission, which paid for much of the harm. Now the first level is gentler, the second starts with a mutation at level III and the special waves of the fourth have 80% more HP.
- The strength of a part was first measured from a toughness some teams could not hold at all, and every part of the Fighter Bay looked useless. Now it starts where the weakest team still wins.
- A tower used to be ready the moment it was built. With the Salvage Contract (full refund) selling and building it again cost nothing and fired at once, several times the damage of a tower left alone. Now a tower built during a wave loads first.
- Fire intervals were rounded up to whole steps of 1/30 s, so fast towers fired up to 6% less often than their card said, and a part worth 20% gave between 16% and 23%. The rest of a step now counts towards the next shot.
- A boss with Regrowth could heal back over a threshold and change phase again with the next hit, up to seven times in a fight. It now regenerates only up to the threshold it has crossed.
- The arrow keys used to move the camera like W, A, S and D. Now they go from cell to cell, so the whole game can be played without a mouse; whoever wants the old way changes the keys.
- The Workshop was meant to load later than the rest, but it is only 6 kB. The weight is in Three.js, post-processing and the soft shadows of the high quality: they are files of their own now, the last one only for whoever uses it.
- The low quality drew the same models as the high one. Aliens, plants and rocks have fewer triangles there now, about a fifth less for a full board in all; from the height of the camera nobody sees it.
- An alien that hatched after the next wave was called early got the HP of that later wave. It now has the HP of the wave its parent came with.
