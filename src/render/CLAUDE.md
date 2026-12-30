# Rendering

## The picture

- `render/view.ts` holds the scene and the order of a picture; who draws what: `crowd.ts` aliens, `units.ts` towers and drills, `helpers.ts` traps, robots, drones and links. They share a `Board` (`board.ts`: game, effects, beats, clock).
- There is one `WebGLRenderer` for the session (`render/stage.ts`); a view is rebuilt per mission and quality change. `Stage.dispose` frees everything in the scene except what is marked with `shared` (`render/shared.ts`): materials and cached models that outlive a view. Textures in custom uniforms are freed by their material's `dispose` event.
- Interpolation steps back from the current tick by `speed * pace`, so no snapshots are kept.
- `render/pace.ts` limits the frame rate: 60 while playing, 30 at rest (`resting` in `main.ts`). The frame meter therefore never shows more than 60.
- Effects (`render/fx.ts`) and dissolving bodies run on a clock that stops with the pause but not with the end of a wave (`after` in `view.ts`); the result waits for them (`END_DELAY` in `hud.ts`); particles move in the vertex shader.
- Shadows are not redrawn in every picture: `Stage.render` asks for them in every second one while something moves, in every tenth otherwise.
- `render/shows.ts` lists what every `GameEvent` looks like; `silent` means nothing on purpose. A new event fails `tsc` until it is decided.

## Models

- `render/surface.ts` is the kit: `Parts` merges shapes with a `Finish` (colour, metal, roughness, glow) into one geometry per model, drawn with the shared materials `SOLID`, `PLANT` (wind) or `CHITIN` (aliens). Colours come from `palette.ts`: human technology is steel with cyan and orange, everything xeno violet with magenta light. Every weapon has its own coat (`COAT` in `models.ts`) and outline: both must tell it apart at the normal zoom, and every level must change the outline.
- `Parts.build` welds equal corners into an indexed mesh; `build(true)` makes hard faces. Do not compute normals on a finished model.
- `Quality.coarse` (low only) gives aliens, plants and rocks simpler models: `coarse` (`render/coarse.ts`) lets corners that lie close, look alike and move alike become one, and remembers the result per model. A new attribute of a model keeps its values unless `MEAN` names it.
- Many copies of one model are a `Flock` (`flock.ts`), which makes room by itself.

## Towers, drills and aliens

- A new tower is a `Look` with a `Design` in `render/towers/<builder>.ts` (base, turning head, pitching barrel, muzzle; the Gunner's are in `render/models.ts`); a new alien a body in `render/bodies/<race>.ts` (older ones in `render/aliens.ts`) looking along +x, whose legs and jaws move through `limb` vertex weights. One instanced mesh per kind.
- A tower stays on its cell: `keepToCell` in `models.ts` measures a finished model and makes base (`FOOT`), head (`WIDE`) and barrel smaller when they reach over the edge, genome growth and parts included; `cell.test.ts` checks every tower by itself (with `fittings.test.ts` in the test project `geometry`, two workers at most; `modelClock` tells how long the models took). `CellView` (`overlay.ts`) draws the frame of the cell: line in the colour of the weapon, corners in the colour of its genome. `overgrown` tints the coat only a little, because the colour of the weapon tells neighbours apart.
- The drill (`render/drill.ts`) is a crown bit around the crystals. It has `gears` instead of a head and a barrel: pieces that move by themselves after the seconds of work, the `pace` (it starts and stops slowly) and the ore left in the ground. It fills the square of its cell, motors in the corners; `cell.test.ts` checks that.
- `render/fittings.ts` puts the pieces of weapon parts on a `Design` before `grow` lets the genome take over; `FITTINGS` is total, so a new part needs its piece. It places them by `bores` and `bulk` of the design, so they follow every level. `render/showcase.ts` is the workshop's own scene with the same renderer, freed on leaving. A picture of a tower is asked for with its own genes only: parts belong to one tower.
- Pictures of towers (`render/icons.ts`) are framed by what is visible in a small trial picture (`framing.ts`), so all look equally large.
- `render/xeno.ts`: `grow` lets a genome take over a tower (roots, organs, something that holds the barrel; the coat turns to hide), `mutate` dyes an alien's hide in bands and grows marks on its back. Both show more with every level.
- Alien legs go through `jointed` (hip, knee, foot) in `aliens.ts`. The view rolls heavy kinds from foot to foot and calls `fx.step` for every footfall. Glowing skin of aliens is an organ: the shader gives it veins, depth and a slow beat.
- `render/traps.ts`, `drones.ts`, `links.ts` and `robots.ts` draw what the towers of the other builders put on the board, one instanced mesh per kind. Drones and robots waiting in their tower stand at its `docks`.

## Landscapes

- `render/biome.ts` holds what makes a landscape (light, ground, air, lava) per `GameMap.biome`; `colony` when absent. `scenery.ts` picks its models by it. Cells `v` in a map sketch are heat vents: a tower there fires faster (`VENT_PACE`). `?mission=cinder-gate` shows the Ember Rifts.
- `render/bake.ts` paints tiling surfaces (`SKINS`: concrete, soil, flesh, metal …) on the graphics card once per session; `Finish.skin` picks one, `Parts` lays it on and finds the worn edges. They belong to the one renderer, so icons are drawn by it too.
- `render/ground.ts` paints the whole ground of a mission once (colour, slopes, own light) and gathers its light into a small picture that every material reads (`WORLD.uGlow`, `atmosphere` in `surface.ts`, which also adds mist). `render/terrain.ts` holds the heights and shows the pictures.
- The nest is a wound in the ground: `nestOf` in `terrain.ts` says where, the terrain digs its throat, `ground.ts` spreads its flesh and `createNest` builds the maw.
- What stands far outside the board gets a simple model (`far` in `scenery.ts`), and the ground mesh is fine only on and around the board (`lines` in `terrain.ts`).
- The hive (`hive` in `BiomeLook`): the ground shader lays plates of bone on flesh and turns the way into a gullet; its pieces and the ribs around the board are in `render/hive.ts`. `PIECES` in `scenery.ts` lists the models of every landscape. `?mission=gullet` shows it.
- Frost and Dune have their pieces in `render/frost.ts`, `render/dune.ts`, both use `rock.ts`; `ice.ts` draws frozen towers and ground.
- Ore is drawn with `GLASS` (`surface.ts`), glass with light inside; `matrix` in `scenery.ts` is what it grows from in each landscape. It must stay easy to find at the normal zoom.

## Light and effects

- There are no point lights. `render/fx.ts` paints every short light (shots, blasts, deaths) and the lamps of towers, nest and core into a small picture seen from above (`Glare`, `WORLD.uFlash`), and every material reads it. A new light is `flash` or `lamp`.
- Effects are pools of instances, one draw call each: `light` (sparks, streaks, fire), `smoke` (also splinters), stains, shock rings, beams. Blood, haze and the glow in which bodies dissolve come from `ichor` in `biome.ts`.
- What an effect does now and then goes through `Beats` (`render/beats.ts`: 60 beats a second of game time, `airs` for the air), never through a chance per picture or tick, so the board looks the same at 30 and 60 pictures a second and at every speed. Only `lamp` is called for every picture.
