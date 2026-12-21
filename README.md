# ION BASTION 2: XENO

A single-player roguelite tower defense in 3D, in the browser. The swarm adapts to the damage you deal, and what it leaves behind lets you splice its evolution into your own towers.

> Early development: the first goal is one complete act (a vertical slice). See [docs/design.md](docs/design.md) for the design and progress.

## Quick start

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev      # game on http://localhost:4180
npm test         # unit tests
npm run build    # production build to dist/
```

## Controls

| Input | Action |
| --- | --- |
| `1`–`3`, click a cell | Pick and build; Shift+click builds several |
| Click a tower or drill | Upgrade, repair, sell, target priority (`U` upgrades) |
| `N` · Space · `X` | Start the wave · pause · speed 1–3× |
| Drag, `WASD` · right drag, `Q` `E` · wheel · `R` | Move · turn · zoom · reset the camera |
| Right click, Esc | Cancel |
| `F` | Frame rate |

Built with TypeScript, Three.js and Vite. Every model is generated in code. Notes for contributors are in [CLAUDE.md](CLAUDE.md).
