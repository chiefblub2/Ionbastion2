# ION BASTION 2: XENO

A single-player roguelite tower defense in 3D, in the browser. The aliens become resistant to the damage type you use most, and the genomes they drop let you mutate your own towers.

> In development: a complete run of three acts is playable. See [docs/design.md](docs/design.md) for the design and progress.

**Play it:** https://chiefblub2.github.io/Ionbastion2/ (desktop browser with WebGL 2)

## Quick start

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev      # game on http://localhost:4180
npm test         # unit tests
npm run build    # production build to dist/
```

## How a run works

1. Hold the Ion Core through three acts of four missions each. Build beside the path, drill ore, spend it.
2. After each mission the aliens become resistant to the damage type you used most. The act map shows what comes next.
3. Mutated aliens drop genomes. In a camp, repair the core or use genomes to mutate towers. In the second act, mutated towers can be raised to mutation II, in the third they can take a second genome.
4. Core damage stays with you. If the core falls, the run is over.

The waves differ from run to run. From the second mission on, one of them is special, for example all flying; the mission card says which.

Once all aliens of a wave are on the board, you can call the next wave early for extra ore.

Every win opens the next of five difficulty levels, and each level adds a rule. After your first finished run there is also a daily run, with the same maps and waves for everyone, and a history of your last runs. All of it is stored on your device only.

The game saves on its own, also in the middle of a wave. After the first visit it also starts without a network.

## Controls

| Input | Action |
| --- | --- |
| `1`–`7`, click a cell | Pick and build; Shift+click builds several |
| Click a tower or drill | Upgrade, repair, sell, target priority (`U` upgrades) |
| `N` · Space · `X` | Start the wave · pause · speed 1–3× |
| `T` | Auto-start: the next wave comes 5 seconds after the last one |
| Drag, `WASD` · right drag, `Q` `E` · wheel · `R` | Move · turn · zoom · reset the camera |
| Right click, Esc | Cancel |
| `I` | Modifiers: active mutations, mutated towers and relics |
| `F` | Frame rate |

Built with TypeScript, Three.js and Vite. Every model is generated in code. Notes for contributors are in [CLAUDE.md](CLAUDE.md).
