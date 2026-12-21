# CLAUDE.md

Notes for agents working on ION BASTION 2: XENO. Design and progress: `docs/design.md`.

## Commands

```sh
npm run dev      # game on :4180
npm test         # unit tests
npm run build    # tsc --noEmit && vite build
npx vite-node scripts/balance.ts                 # bot plays every mission with different build orders
# with `npm run dev` running (headless Chrome, software WebGL):
npx vite-node scripts/playtest.ts                # real mouse and keyboard through the interface, about 15 s
npx vite-node scripts/shots.ts -- high board     # screenshots into shots/, names in SHOTS; about 20 s each
npx vite-node scripts/bench.ts -- high           # script time, draw calls and triangles at 200 aliens and 40 towers
```

URL switches: `?mission=<id>`, `?quality=low|medium|high`, `?fps` or the `F` key (frame meter). The page exposes `window.__xeno` (`game`, `view`) for scripts.

Run `npm test` and `npm run build` before every push. `three` stays below 0.188 until `postprocessing` supports it.

## Rules that must hold

- `src/sim/` is pure: no DOM, no Three.js. Fixed step 1/30 s, no `Math.random`, no wall clock, no transcendental functions (`sin`, `atan2`, `hypot`, `pow`) in decisions. State changes only through `Game.command` and `Game.tick`.
- The map sketch is the only source of the path. Aliens store their distance along it; positions are derived.
- Rendering and UI only read the state and interpolate between ticks. Render-side memory never flows back.
- Randomness comes from `streamOf(seed, purpose, …)`, one stream per purpose.
- Content is data in `src/content/`; tuning numbers live there, not in the systems.
- `damage` in `sim/combat.ts` is the only way to hurt an alien. A new attack is a member of `Attack`, an entry in `FIRE` and its rows in `ui/facts.ts`; texts about values are always derived from the data.
- What can be hit goes through `canHit` (layer, underground); armor through `armorOf`.
- Everything is English: code, comments, docs and player-facing text.
- Tests assert rules and relations, not tuning numbers.

## Rendering

- `render/surface.ts` is the kit: `Parts` merges shapes with a `Finish` (colour, metal, roughness, glow) into one geometry per model, drawn with the shared materials `SOLID`, `PLANT` (wind) or `CHITIN` (aliens). Colours come from `palette.ts`: human technology is steel with cyan and orange, everything xeno violet with magenta light.
- A new tower is a `Design` in `render/models.ts` (base, turning head, pitching barrel, muzzle); a new alien a body in `render/aliens.ts` looking along +x, whose legs and jaws move through `limb` vertex weights. One instanced mesh per kind.
- `render/terrain.ts` paints the ground in a shader from a board texture (distance to the path, along the path, cell kinds) and tiling noise.
- `render/view.ts` maps state and events to all of it. Interpolation steps back from the current tick by `speed * pace`, so no snapshots are kept.
- Effects (`render/fx.ts`) run on a clock that stops with the pause; particles move in the vertex shader.
