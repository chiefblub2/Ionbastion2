# ION BASTION 2: XENO

A single-player roguelite tower defense in 3D, in the browser. Choose one of five builders with towers of their own and fight three of five alien races. The aliens become resistant to the damage type you use most, and the genomes they drop let you mutate your own towers.

**[Play it](https://chiefblub2.github.io/Ionbastion2/)** on a computer or phone. It needs WebGL 2, saves on your device and also starts offline after the first visit.

![A battle in the first act: towers and drills beside the path, aliens on their way to the core](docs/images/battle.webp)

| Choose one of five builders | Choose your enemy before every act |
| --- | --- |
| ![The page for choosing a builder, with the six towers of the Gunner](docs/images/builders.webp) | ![Two alien races to choose from: Dune and Ember](docs/images/races.webp) |
| **Trapper against Frost** | **Commander against Dune** |
| ![Mines and acid clouds on a frozen path](docs/images/frost.webp) | ![Robots block the path in the desert](docs/images/dune.webp) |
| **Grid Engineer against the Hive** | **Drone Pilot against Ember** |
| ![Linked towers between plates of bone](docs/images/hive.webp) | ![Drones attack aliens on a path of lava](docs/images/ember.webp) |

## Builders

Each has six towers, 18 mutations and 24 weapon parts of its own. All are available from the start.

| Builder | Towers |
| --- | --- |
| **Gunner** | Shoot at aliens in range |
| **Trapper** | Put saw blades, mines, shock gates and acid clouds on the path |
| **Drone Pilot** | Send drones that follow their targets |
| **Grid Engineer** | Link to each other and get stronger with every link |
| **Commander** | Build robots that block the path and fight |

## Alien races

Before each act you choose one of two.

| Race | Landscape | Aliens |
| --- | --- | --- |
| **Colony** | Jungle | Swarms and armor, some heal others, some burrow |
| **Ember** | Lava with heat vents | Stun towers, block hits, shield each other |
| **Hive** | Flesh and bone with nerve cells | Get faster when hurt, share damage |
| **Frost** | Ice and snow | Slow towers, leap forward, come back once |
| **Dune** | Desert with ruins | Limit damage per hit, reduce range, switch between ground and air |

## How to play

- **Defend the Ion Core** through three acts of four missions each. Core damage stays for the whole run.
- **Build** towers beside the path and drills on ore deposits. Start each wave yourself, or call the next one early for extra ore.
- **Mix damage types.** After each mission the aliens become more resistant to the one you used most.
- **Upgrade towers** in the Workshop before every mission: genomes pay for weapon parts and mutations.

  ![The Workshop with a mutated tower and its weapon parts](docs/images/workshop.webp)

- **Play again:** five builders, five races, five difficulty levels, a daily run with the same choice of races and missions for everyone, and waves that change from run to run.

## Controls

| Input | Action |
| --- | --- |
| `1`–`7`, click a cell | Pick and build |
| Arrow keys · `Enter` | Move from cell to cell · build or select |
| Click a tower or drill | Upgrade (`U`), repair (`H`), sell (`Del`), target priority (`P`) |
| `N` · `T` | Start the next wave · Auto-start |
| `Space` · `X` | Pause · speed 1–3× |
| Drag · right drag · wheel · `R` | Move (`WASD`) · turn (`Q` `E`) · zoom (`PgUp` `PgDn`) · reset the camera |
| `B` | Minimize or expand the build menu |
| `I` | Active mutations, mutated towers and relics |

Every key can be changed under Controls on the title.

On a phone, hold it sideways and tap a cell twice to build.

## Development

Needs Node.js 22.12 or newer.

```sh
npm ci
npm run dev      # http://localhost:4180
npm test
npm run build    # into dist/
```

Built with TypeScript, Three.js and Vite; every model is generated in code. Design and progress are in [docs/design.md](docs/design.md), notes for contributors in [CLAUDE.md](CLAUDE.md). The game keeps a [data layer](docs/data-layer.md) for later improvements; nothing of it leaves your device.

## License

© 2026 chiefblub2, all rights reserved: play it and read the code, but ask before you reuse any of it ([LICENSE](LICENSE)). Third-party software and the font keep [their own licenses](public/licenses.txt).
