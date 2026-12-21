# CLAUDE.md

Notes for agents working on ION BASTION 2: XENO. Design and progress: `docs/design.md`.

## Commands

```sh
npm run dev      # game on :4180
npm test         # unit tests
npm run build    # tsc --noEmit && vite build
```

Run `npm test` and `npm run build` before every push. `three` stays below 0.188 until `postprocessing` supports it.

## Rules that must hold

- `src/sim/` is pure: no DOM, no Three.js. Fixed step 1/30 s, no `Math.random`, no wall clock, no transcendental functions (`sin`, `atan2`, `hypot`, `pow`) in decisions. State changes only through `Game.command` and `Game.tick`.
- The map sketch is the only source of the path. Aliens store their distance along it; positions are derived.
- Rendering and UI only read the state and interpolate between ticks. Render-side memory never flows back.
- Randomness comes from `streamOf(seed, purpose, …)`, one stream per purpose.
- Content is data in `src/content/`; tuning numbers live there, not in the systems.
- Everything is English: code, comments, docs and player-facing text.
- Tests assert rules and relations, not tuning numbers.
