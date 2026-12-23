# ION BASTION 2: XENO

A single-player roguelite tower defense in 3D, in the browser. The aliens become resistant to the damage type you use most, and the genomes they drop let you mutate your own towers.

**[Play it](https://chiefblub2.github.io/Ionbastion2/)** on a computer or phone. It needs WebGL 2, saves on your device and also starts offline after the first visit.

## How to play

- **Defend the Ion Core** through three acts of four missions each. Core damage stays for the whole run.
- **Build** towers beside the path and drills on ore deposits. Start each wave yourself, or call the next one early for extra ore.
- **Mix damage types.** After each mission the aliens become more resistant to the one you used most.
- **Upgrade towers** in the Workshop before every mission: genomes pay for weapon parts and mutations.
- **Play again:** five difficulty levels, a daily run that is the same for everyone, and waves that change from run to run.

## Controls

| Input | Action |
| --- | --- |
| `1`–`7`, click a cell | Pick and build |
| Click a tower or drill | Upgrade (`U`), repair, sell, target priority |
| `N` · `T` | Start the next wave · Auto-start |
| `Space` · `X` | Pause · speed 1–3× |
| Drag · right drag · wheel · `R` | Move · turn · zoom · reset the camera |
| `I` | Active mutations, mutated towers and relics |

On a phone, hold it sideways and tap a cell twice to build.

## Development

Needs Node.js 22.12 or newer.

```sh
npm ci
npm run dev      # http://localhost:4180
npm test
npm run build    # into dist/
```

Built with TypeScript, Three.js and Vite; every model is generated in code. Design and progress are in [docs/design.md](docs/design.md), notes for contributors in [CLAUDE.md](CLAUDE.md).
