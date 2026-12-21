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

Built with TypeScript, Three.js and Vite. Every model is generated in code. Notes for contributors are in [CLAUDE.md](CLAUDE.md).
