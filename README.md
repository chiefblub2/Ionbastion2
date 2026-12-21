# ION BASTION 2: XENO

A single-player roguelite tower defense in 3D, in the browser. The swarm adapts to the damage you deal, and what it leaves behind lets you splice its evolution into your own towers.

> Early development: one complete act is playable (a vertical slice). See [docs/design.md](docs/design.md) for the design and progress.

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

1. Hold the Ion Core through four missions. Build beside the path, drill ore, spend it.
2. After each mission the swarm grows resistant to the damage type that hurt it most. The act map shows what comes next.
3. Mutated aliens leave genomes. In a camp, repair the core or splice genomes and Xenite into hybrid towers.
4. Core damage stays with you. If the core falls, the run is over.

The game saves on its own, also in the middle of a wave.

## Controls

| Input | Action |
| --- | --- |
| `1`–`7`, click a cell | Pick and build; Shift+click builds several |
| Click a tower or drill | Upgrade, repair, sell, target priority (`U` upgrades) |
| `N` · Space · `X` | Start the wave · pause · speed 1–3× |
| Drag, `WASD` · right drag, `Q` `E` · wheel · `R` | Move · turn · zoom · reset the camera |
| Right click, Esc | Cancel |
| `F` | Frame rate |

Built with TypeScript, Three.js and Vite. Every model is generated in code. Notes for contributors are in [CLAUDE.md](CLAUDE.md).
