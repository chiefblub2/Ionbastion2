# CLAUDE.md

Notes for agents working on ION BASTION 2: XENO. Design and progress: `docs/design.md`.

## Commands

```sh
npm run dev      # game on :4180
npm test         # unit tests
npm run build    # tsc --noEmit && vite build
npx vite-node scripts/run-balance.ts -- 60 smart builders   # bot plays whole runs on all cores: 60 with each builder, under two minutes; without `smart` every plan (single damage types, no drills …); `trapper pilot` for some builders, `41-80` for other seeds; `act2` and `act3` start at the way into that act, `level3` sets the difficulty, `frost dune` the races act by act, `once` stops after one act
npx vite-node scripts/balance.ts                 # the same for single missions without mutations
npx vite-node scripts/strength.ts -- mortar flak   # how much tougher aliens may be with one part, a full set or one relic (a builder for all its towers, `relics`, `strong`, a relic's id); `swap <builder> [tower]` compares its towers with the Gunner's, `swap whole <builder>` all six at once; about 15 s per tower
npx vite-node scripts/wave-lists.ts -- 1-34      # how hard each wave list and special wave is; `act2`, `act3` for the later acts; about a minute, start several ranges at once
# with `npm run dev` running (headless Chrome, software WebGL):
npx vite-node scripts/playtest.ts                # real mouse and keyboard plays a whole run through the interface, then a wave with every builder, the boss of every race and what once went wrong; `acts` (`act1` to `act3` for one of them), `builders`, `races`, `faults`, `saves` (finished runs with a storage that fails, two tabs), `keys` (without a mouse, with a changed key), `events` (data layer) for one part, a minute or two each
npx vite-node scripts/phone.ts -- mission 874     # touch input and layout on phones: `mission`, `guide` (the first mission by its hints) or `menus`, sizes 667, 874 (three heights, cutout left, right and unknown), 956, 402 (menus upright), tablets (1180, 820) and narrow windows (744, 610); about 30 s each
npx vite-node scripts/offline.ts                 # `sw.js` with the built game (`npm run build` before; no server needed): without a network, new versions that break off, come late, do not start or find no room, two tabs with two versions; about two minutes
npx vite-node scripts/landing.ts                 # builds the game for its live address in a folder of its own and opens it there with files from the script: campaign, page and a start without graphics; about 30 s
npx vite-node scripts/golden.ts                  # fingerprint of the first act: save it before a change of the rules, diff it after
npx vite-node scripts/drawn.ts                  # fingerprint of everything on the board in a fight of every builder: save it before a change of the renderer that must not be seen, diff it after; about 30 s
npx vite-node scripts/screens.ts -- map camp     # run screens, hybrids and mutants into shots/, checks overflow
npx vite-node scripts/parts.ts -- mortar flak 1 3  # towers with each of their parts into shots/; `all` for full sets, a genome name for the mutation; about 20 s per tower
npx vite-node scripts/shots.ts -- high board     # screenshots into shots/, names in SHOTS; about 20 s each
npx vite-node scripts/film.ts -- commander 3      # a builder's six towers in a fight, four pictures in a row
npx vite-node scripts/land.ts -- dune             # the landscape of a race
npx vite-node scripts/bench.ts -- high           # script time, draw calls and triangles at 200 aliens and 40 towers; `high commander dune` for a builder and a race
npx vite-node scripts/bench.ts -- leak           # 18 switches of quality, mission, builder and landscape; fails if GPU objects pile up; about 150 s. Run after renderer changes
npx vite-node scripts/sound-check.ts             # a battle through the real mixer at 44.1, 48 and 96 kHz, then the output of the running game with mouse and touch; `GAME=<url>` for a built page
# /sounds.html plays every sound and that battle (development only)
```

URL switches: `?mission=<id>` (one mission outside a run; `&builder=<id>`, `&act=2` as it is in that act), `?act=2`, `?act=3` (a prepared run at the way into that act, `&seed=<n>`, `&builder=<id>`; it replaces the stored run with the first choice), `?quality=low|medium|high`, `?fps` or the `F` key (frame meter), `?telemetry` (shows and records the data layer). The page exposes `window.__xeno` (`game`, `view`) for scripts.

Run `npm test` and `npm run build` before every push. Every push to a branch runs the tests and the game in Chrome (`.github/workflows/ci.yml`, one job per part of `playtest.ts`, `phone.ts`, `offline.ts`, `landing.ts`; `browser.yml` is one such job). A push to `main` runs the same and only then deploys to GitHub Pages (`pages.yml`, base path from `VITE_BASE`). `weekly.yml` runs every phone size, `bench.ts -- leak` and `sound-check.ts` on Mondays. A new part of a script needs its line in one of them. `three` stays below 0.188 until `postprocessing` supports it.

## Rules that must hold

- `src/sim/` is pure: no DOM, no Three.js. Fixed step 1/30 s, no `Math.random`, no wall clock, no transcendental functions (`sin`, `atan2`, `hypot`, `pow`) in decisions. State changes only through `Game.command` and `Game.tick`.
- No file may import itself through others while the game runs (`imports.test.ts`; types alone may). So what an alien is (`sim/alien.ts`: `canHit`, `armorOf`, `phaseOf`, `veilOn`), how it moves (`move.ts`) and what a tower can do (`stats.ts`: `towerStats`, `statsOf`, `buildPrice`) stand apart from the systems that use them.
- The map sketch is the only source of the path. Aliens store their distance along it; positions are derived.
- Rendering and UI only read the state and interpolate between ticks. Render-side memory never flows back.
- Randomness comes from `streamOf(seed, purpose, …)`, one stream per purpose.
- Content is data in `src/content/`; tuning numbers live there, not in the systems.
- `damage` in `sim/combat.ts` is the only way to hurt an alien. It asks one step after the other: `chip` (blocked hits), `worth` (what is left of the hit), `passOn` (Binders), `wound`, then `rise` or `die`. A new attack is a member of `Attack`, an entry in `FIRE` and its rows in `ui/facts.ts`; texts about values are always derived from the data.
- `deepen` in `sim/mining.ts` opens more of a deposit per drill level (`DRILL[].depth`, `Deposit.depth`); whatever makes drills faster must open as much, or it only empties deposits sooner.
- What the swarm makes of a damage type is `damageFactor` / `towerFactor` in `sim/mutation.ts`. The interface shows it only through `ui/swarm.ts` (`verdictOf`, `towersHtml`, `damageBar` with `damageShares` in words, because nobody has to tell colours apart), so no place can say something else.
- `wave` may come early (`canCallEarly`): it settles the bonus of the wave under way and lets both walk at once. `State.wave` is always the last one started and `State.since` the first of those still walking (`wave-clear` names both). Every alien keeps the wave it came with (`Alien.wave`), and its offspring grow with that. Auto-start (`play.ts`) sends the same command, so journals know nothing about it.
- The interface changes HTML through `patch` (`ui/patch.ts`), which keeps the elements that stay. With `innerHTML` a press is lost when its button is made anew before the release.
- What is new about the aliens (`.news` in `hud.ts`) goes with the first press and stays away; nothing may cover the board while the player builds.
- What a tower cuts through depends on its genome and its cell (`pierceOf`: nerve cells, the Nerve Bypass on raised cells), so ask `towerFactor` with the tower's position when it stands.
- Attacks live in `sim/fire.ts` (`FIRE`), choosing targets in `aim.ts`. Whatever outlives a shot has its own file and a list in `State`: `traps.ts` (mines, blades, clouds), `drones.ts`, `troops.ts` (robots); `links.ts` derives who is linked with whom (`relink` after every build and sale). Each has a maximum per tower, a rule for the end of a wave and one for the sale.
- Nothing may hold an alien for ever: `PATIENCE` for robots, `RECOVERY` for stuns, a pause after being dragged back. Bosses are hardly moved and walk through robots.
- Every wait counts down through `countDown` (`sim/timer.ts`) and starts again with `+= interval`, never `=`: what it ran over shortens the next one, so a tower fires as often as its card says and not only every whole tick.
- A tower built during a wave starts with a full cooldown, a Shock Gate without charges; otherwise selling and building it again would fire at will (`timer.test.ts` tries it with every tower).
- `damage` calls itself (shares of a Binder, bursts, spores), so the alien it hits may be dead when such a call returns: check `hp` again before going on.
- The phase of a boss follows from its HP (`phaseOf`), so nothing may heal it past the threshold it has crossed.
- `veilOn` (Shade), `linkedTo` (Binder: shares are passed on with `shared` and never spread again) and `Alien.guard` (Hive Mind) all act inside `damage`.
- Which tower gains from a special cell is `groundOf` / `boostsFor` in `sim/ground.ts`. While a tower is in hand the board rings and labels only those cells, and the cell under the pointer says its bonus or that it has none (`groundLabels` in `hand.ts`). A new kind of cell needs its case there and its texts in `cellText` and `cellShort`.
- What can be hit goes through `canHit` (layer, underground); armor through `armorOf`.
- Everything is English: code, comments, docs and player-facing text.
- Tests assert rules and relations, not tuning numbers.

## Texts

- Write what other tower defense games write: *stunned, slowed, resistance, weak to, HP, armor, range, upgrade, max level, boss*. Short and direct, like a tooltip: "Every 4th shot stuns the target for 0.9 s". No headlines, no mood lines where something is explained, and no explaining of common words either.
- A damage type is always followed by "damage" or "resistance" (`ui/texts.test.ts`); only the legend of the damage bar and names stand alone.
- Players read *aliens, mutation, mutated tower, Workshop, weapon part, genome*. "Swarm", "hybrid" and "splice" are names in the code only.
- Mutations: the effect first (`mutationText`), the name as a small label (`mutationName`).
- During a mission everything active is in the Modifiers panel (`modsHtml` in `hud.ts`, key `I`). The simulation knows relics only as `Mods`, so their names come through `HudRun.relics`.

## Run

- `src/run/run.ts` is pure: every step takes a `Run` and returns the next one. The stops of an act (`actOf(seed, act)`) follow from the seed and are never stored. `content/act.ts` holds the tuning and the acts.
- A run stores its builder (`Run.builder`, `content/builders.ts`) and the race of every act (`Run.races`). Before each act the phase is `race`: `racesFor` offers two, `meet` takes one; the first run on a device skips the first choice. Runs of another format (`v`) are dropped, results are kept. Which towers exist here is `towersOf(run or mission)`, never `TOWER_KINDS`.
- `content/races/<race>.ts` holds what a race brings: maps, wave lists, special waves, boss. `ACTS` in `content/act.ts` holds what the act decides: ore, growth, toughness, max level. `stageOf(act, race, stage)` puts both together and evens out how much health the lists carry; `match` in a race is what is left to correct per act and stage, measured with `scripts/match.ts`. The race an act was tuned with (`HOMES`) needs none. `homeRun` in `run/sample.ts` is a run against those.
- New builders and towers follow the skill `.claude/skills/new-builder`, new races and aliens `.claude/skills/new-race`.
- `scripts/golden.ts` shows any drift of the first act.
- `run/sample.ts` plays runs on paper for `?act=…` and the scripts.
- `run/waves.ts` picks the wave list of a stop and puts the special wave in (`SPECIALS`). The lists of a mission (`others` in `content/races/`) keep the same health wave by wave (`waves.test.ts`). `Run.first` marks the first run on a device: usual waves and hints in its first mission.
- `Run.potent` / `Mission.potent` are the towers whose genome is at level II. Read a tower's genome through `graftOf`, never `HYBRIDS` directly.
- A mission gets everything from the run through optional `Mission` fields (`swarm`, `hybrids`, `mods`, `coreLeft`, `toughness`); the simulation knows nothing about runs.
- `sim/mutation.ts` turns mutations into factors and applies a hybrid's genome. `MUTATIONS`, `HYBRIDS` and `RELICS` are data.
- `run/journal.ts`: commands with their tick rebuild a mission after a reload; a differing hash starts it over. Changing the rules therefore resets open missions, not runs.
- Weapon parts are data in `content/parts.ts` (`PARTS`, each a few factors of `Fit`); `fitOf` in `sim/fit.ts` adds up what is fitted and `towerStats` applies it, so shots, prices, card and bot agree. `Run.owned` is what was bought, `Run.parts` what is fitted. Prices rise with the parts a tower has (`partPrice`), any genome pays (`billOf`). Mutations need at least one genome of their type, others fill in (`spliceBill`). A single part should stay under about +12% in `strength.ts`, a full set under +30%.
- The workshop (`ui/workshop.ts`) opens on the map and in camps, and by itself on the way to a mission when the player can pay for something (`opensShop`; not after a reload, not before a camp, not when it was open in the camp). `tryOn` gives the run as it would be with the chosen option; texts, values and model all come from it.
- The genome is a tower's big upgrade, so the Workshop shows its three cards (`.gene`) at all times, above the part slots and never as a slot among them. `openBench` opens it at the first tower without a genome that can be paid, then at parts. Every genome has one sign and one colour (`ui/genome.ts`: `genomeSign`, `genomeChip`, `genomeBadge`): cards, tower rack, build buttons, tower card and the frame on the board use the same. `graftShort` (`facts.ts`) is the effect in a few words, `graftText` the whole.
- From the third act on the workshop adds another genome as a second one (`Run.twins`, `Mission.twins`, level I) instead of replacing the first; `stepOf` in `run.ts` names the step. Ask `graftsOf` for all effects of a tower and `genesOf` for its look; `graftOf` is only the first.
- Strong relics (`strong`, offered only between the acts, `after` the boss that brings them) are optional fields of `Mods`; the Field Crew is the only one that lives in the run itself.
- Levels come from the data up to `topLevel(mission)`: `LEVELS`, or `Mission.maxLevel`.
- Difficulty is data in `content/difficulty.ts`: each level changes a few `Rules` and keeps those before it. Ask `rulesOf(run.difficulty)`; the simulation only sees `toughness` and `bossHp`. `Run.difficulty` is absent at normal.
- `run/record.ts` is the history of finished runs (`xeno:record`). `settle` works out what a run adds and leaves `Run.counted` on it; `openTo` says which difficulties a player may choose. A daily run is an ordinary run with the seed of its day (`Run.daily`, UTC); `begin` in `session.ts` drops the journal, because a second try has the same seed and mission ids.
- `run/ledger.ts` counts finished runs in IndexedDB: receipt (by `runId`), record and counted run in one transaction, so a run counts once however often it is tried. `Results` (`run/results.ts`) holds the record of the page: `close` notes the day (`Run.ended`) and puts the run into `xeno:pending`, `balance` takes it from there; until then the result page and the title say that it is being saved or offer Retry. `xeno:record` is a copy for the start of the page and for older versions; one without `rev` was written by such a version and is taken over (`absorb`).
- `parseRun` puts lost relic offers back (`mendOffers`): the draw follows from the seed, the stop and the relics in hand (`drawOffers`). `Run.pool` tells whether the relics are still those it was drawn from; if not and no offer is left, the page asks the player to go on with `renewOffers`.
- `ui/screens.ts` draws everything outside a mission. After a mission it shows one thing at a time (`rewardSteps`: what it brought and what the aliens learned, after a boss the next act, then the relics); the steps are display only, the run knows just `reward` or `act`. These pages stay calm: few lines, colour only on genomes, damage types and what towers gain or lose. `newsOf` in `run.ts` says where a new mutation comes from.
- A mission card on the map answers what decides between two missions: name, waves, special wave, the map and the damage of every tower (`matchHtml` in `ui/swarm.ts`, always in the same order, so two cards can be compared). Mutations and aliens open with Details, on both cards at once. On phones held sideways both cards fit without scrolling; `phone.ts` checks it.
- `parseRun` drops a damaged run as a whole (`isWhole`): what the screens read without asking has to be checked there. `parseRecord` keeps what is sound, and there is a best result whenever there are runs. When something cannot be stored, `losing()` is true: the game goes on, says so once in a mission and on the title.
- `ui/guide.ts` holds everything that is explained, as pure functions that return one `Hint` or none: `hintOf` in a mission (the first mission, a new builder, the first resistance, special cells, a boss, calling a wave early), `mapGuideOf`, `campGuideOf`, `shopGuideOf` and `twinGuideOf` (second genome) in the menus. Every hint has a `Topic`; each topic comes once per device, when it is needed, and can be skipped. `learn`, `knows` and `forget` in `run/storage.ts` keep them (`xeno:told`); "Show hints again" on the title forgets all of them and makes the next run a first one.
- Whoever does only what the hints of the first mission say must get through it: `guide.test.ts` plays it with every builder, `phone.ts -- guide` with fingers. So `guideOf` leads to a tower, a drill and a second tower before the first wave and goes on asking for towers while there is ore. A hint of the first mission that only explains has `next` and is remembered in `Seen.read`.
- Hints wait while the card of a tower or a window is open; two texts never lie on each other. A text beside one of two choices stands above or below it (`CHOICES` in `tour.ts`).
- Before the first wave a mission explains one topic at most, and nothing once the player builds. A step either explains (`next`: a button leads on) or is done by doing it.
- In a mission the text stands beside its field only while the player has time (`advise` in `hud.ts`): between waves, with no tool in hand, no tower selected and no window open. Otherwise, and for cells of the board, it stays in the `.guide` panel, so it covers nothing. Auto-start waits for a hint that wants to be read.
- `shopGuideOf` in `ui/guide.ts` is the tour of the first visit to the Workshop, one field after the other: genomes, towers, genome cards, values, buy button, part slots, way on. `Tour` (`ui/tour.ts`) lights the field, darkens the rest and puts the text beside it (`placeBy`); it only points, everything can still be pressed. `Bench.guide` turns it on while nothing was bought in the run and never on this device; the first purchase or Skip ends the topic `shop`. A field that is renamed needs its selector in `FIELDS`.
- `scripts/crew.ts` spreads the jobs of `scripts/jobs.ts` over all cores, so start one balance script at a time. Nothing can hang: `play` in `bot.ts` stops with an error after ten minutes of game time in one wave, and a job that takes over 60 s is ended and reported (`FAILED …`, exit code 1). Such a report is a mistake in the rules, usually something that holds aliens for ever.
- Speed of the simulation: an absent field of an alien, tower, robot or drone is set to `undefined`, never deleted, and `spawn` lists them all (`BLANK`); objects that lose fields are read several times slower. What every hit asks about all aliens is looked up once per list (`helpersOf` in `aliens.ts`), and so is their order along the path (`ranksOf`): robots look only at those near their post (`standingNear` in `troops.ts`). Nobody moves after `moveAliens`, so from `settle` to the end of the tick `linkedTo` remembers who stands near whom; whatever moves aliens belongs before it. Read a standing tower's values through `statsOf`, which remembers them.
- Balance goal: a mixed defense wins far more runs than any single damage type, and neither drills first nor no drills is best. Of the runs that reach a later act the mixed one wins about half of that act. Every difficulty wins less than the one before, the highest still sometimes.

## Data layer

- `docs/data-layer.md` explains every event; `src/telemetry/events.ts` holds their types, and a test compares the two. Nothing leaves the device, and `playtest.ts` fails on any request to another host. Sending anything needs a consent question and a privacy page first.
- `Publisher.track` in `telemetry/layer.ts` is the only way into `window.adobeDataLayer`. It notes event and state at once, lets an event wait that a listening tool sets off, and sends the whole state after a failed push. Adobe's library loads after the start and merges state: lists are replaced, whatever is gone from an object must be `null` (`delta`).
- IDs come from `newId` (`telemetry/id.ts`), never from the seeds. `Run.runId` and `Journal.attempt` are given by `session.ts` and stored with the game; the rules never read them. `alone` there means a mission outside any run (`?mission=`): the player's stored run must not show in its events.
- `telemetry/contract.ts` holds the check of every detail of all events, for tests, `playtest.ts`, development and `?telemetry`; players only get the check of IDs in `diagnostics.ts`. Faults name a path, never a value, and never become events.
- `campaign.ts` and `page.ts` read the address; parameters that are not on their lists never get into the data layer. Campaign values are taken as they are: no check of spelling, case or length, anywhere.
- `Telemetry` is made and `session.start` told before `device()` in `main.ts`, so nothing in it may need a `Game` or graphics before `mission`. `fail` tells the one failure that ends the page; nothing is told after it.
- The queue in `layer.ts` is bounded (`CAPACITY`, `BATCH`, `DEEPEST`); `weightOf` in `events.ts` says what is lost first. A new event that says how something ended belongs into `OUTCOMES`.
- `telemetry/collector.ts` is how a tool would be connected; the game uses it nowhere. `redact` in `panel.ts` cleans everything that is stored or handed on; a new detail that says who the player is or where he came from belongs into `PRIVATE`.
- `telemetry/snapshot.ts` is pure and turns differences into events: `runEvents` compares two runs, `commandEvent` a command with what was before it, `Battle` sums up the waves from the drained events. So a new choice of a run or a new command needs its event there, and nothing in the simulation.
- `Telemetry` (`telemetry.ts`) is what `main.ts` and its parts call, through `harmless`: an error in it is only logged, and `playtest.ts` fails on it. A mission rebuilt after a reload is `restored` and repeats nothing.
- `?telemetry` shows and records the events (`panel.ts`); only then are they stored.

## The page

- `main.ts` starts the page and joins its parts; it holds nothing of the game itself. `play.ts` is the mission on the board and its clock (`command`, `advance`: real time into ticks, auto-start), `session.ts` the player's run, the journal and what is stored of both (`go` takes every step of a run), `cockpit.ts` what is seen of a mission (view, interface, quality, the tower of the workshop). `Play` and `Session` know no page and no graphics and tell others through their actions, so `play.test.ts` and `session.test.ts` try them without a browser.
- Beside them: `hand.ts` (what the player holds, points at and has selected), `advisor.ts` (hints of a mission), `keyboard.ts`, `run/results.ts` (finished runs), `loop.ts` (one picture after the other, frame meter, giving up), `input.ts`, `offline.ts`. State that belongs to one of them goes there, not into `main.ts`.

## Tabs and keyboard

- `ui/keymap.ts` says which key does what: `KEYS` holds every action with its text and usual key, `GROUPS` the page of the controls. A new key is an entry there and a case in `press` (`main.ts`), or in `steer` (`keyboard.ts`) when it works while it is held. Texts never name a key but through `label` (`html` inside markup), because players change them (`xeno:keys`). Two actions never share a key: `assign` lets them change places. Escape, Tab and the keys of the browser are not for actions.
- Everything on the board works without a mouse. `Hand.step` moves the cell the keyboard is on (`BoardView.mark` frames it, the camera follows), `enter` is a click there; the mouse takes over as soon as it moves to another cell. The keys for a selected tower press the button on its card (`Hud.press`), so they can do no more than the card offers.
- Whoever acts in one tab takes the run over: `elsewhere` in `session.ts` sends the other tab to the title, where it reads the run again. Both may finish the same run: the ledger counts it once, and refuses another outcome.
- `Screens.draw` keeps the keyboard focus (`byKeys` in `ui/keys.ts`) on the same button or moves it to the way on. Buttons therefore need a `data-` attribute that names them.

## Rendering

- `render/xeno.ts`: `grow` lets a genome take over a tower (roots, organs, something that holds the barrel; the coat turns to hide), `mutate` dyes an alien's hide in bands and grows marks on its back. Both show more with every level.

- `render/surface.ts` is the kit: `Parts` merges shapes with a `Finish` (colour, metal, roughness, glow) into one geometry per model, drawn with the shared materials `SOLID`, `PLANT` (wind) or `CHITIN` (aliens). Colours come from `palette.ts`: human technology is steel with cyan and orange, everything xeno violet with magenta light. Every weapon has its own coat (`COAT` in `models.ts`) and outline: both must tell it apart at the normal zoom, and every level must change the outline.
- A new tower is a `Look` with a `Design` in `render/towers/<builder>.ts` (base, turning head, pitching barrel, muzzle; the Gunner's are in `render/models.ts`); a new alien a body in `render/bodies/<race>.ts` (older ones in `render/aliens.ts`) looking along +x, whose legs and jaws move through `limb` vertex weights. One instanced mesh per kind.
- A tower stays on its cell: `keepToCell` in `models.ts` measures a finished model and makes base (`FOOT`), head (`WIDE`) and barrel smaller when they reach over the edge, genome growth and parts included; `cell.test.ts` checks every tower by itself (with `fittings.test.ts` in the test project `geometry`, two workers at most; `modelClock` tells how long the models took). `CellView` (`overlay.ts`) draws the frame of the cell: line in the colour of the weapon, corners in the colour of its genome. `overgrown` tints the coat only a little, because the colour of the weapon tells neighbours apart.
- The drill (`render/drill.ts`) is a crown bit around the crystals. It has `gears` instead of a head and a barrel: pieces that move by themselves after the seconds of work, the `pace` (it starts and stops slowly) and the ore left in the ground. It fills the square of its cell, motors in the corners; `cell.test.ts` checks that.
- `render/fittings.ts` puts the pieces of weapon parts on a `Design` before `grow` lets the genome take over; `FITTINGS` is total, so a new part needs its piece. It places them by `bores` and `bulk` of the design, so they follow every level. `render/showcase.ts` is the workshop's own scene with the same renderer, freed on leaving. A picture of a tower is asked for with its own genes only: parts belong to one tower.
- There is one `WebGLRenderer` for the session (`render/stage.ts`); a view is rebuilt per mission and quality change. `Stage.dispose` frees everything in the scene except what is marked with `shared` (`render/shared.ts`): materials and cached models that outlive a view. Textures in custom uniforms are freed by their material's `dispose` event.
- `render/biome.ts` holds what makes a landscape (light, ground, air, lava) per `GameMap.biome`; `colony` when absent. `scenery.ts` picks its models by it. Cells `v` in a map sketch are heat vents: a tower there fires faster (`VENT_PACE`). `?mission=cinder-gate` shows the Ember Rifts.
- `render/bake.ts` paints tiling surfaces (`SKINS`: concrete, soil, flesh, metal …) on the graphics card once per session; `Finish.skin` picks one, `Parts` lays it on and finds the worn edges. They belong to the one renderer, so icons are drawn by it too.
- `render/ground.ts` paints the whole ground of a mission once (colour, slopes, own light) and gathers its light into a small picture that every material reads (`WORLD.uGlow`, `atmosphere` in `surface.ts`, which also adds mist). `render/terrain.ts` holds the heights and shows the pictures.
- The nest is a wound in the ground: `nestOf` in `terrain.ts` says where, the terrain digs its throat, `ground.ts` spreads its flesh and `createNest` builds the maw.
- Shadows are not redrawn in every picture: `Stage.render` asks for them in every second one while something moves, in every tenth otherwise.
- Pictures of towers (`render/icons.ts`) are framed by what is visible in a small trial picture (`framing.ts`), so all look equally large.
- What stands far outside the board gets a simple model (`far` in `scenery.ts`), and the ground mesh is fine only on and around the board (`lines` in `terrain.ts`).
- The hive (`hive` in `BiomeLook`): the ground shader lays plates of bone on flesh and turns the way into a gullet; its pieces and the ribs around the board are in `render/hive.ts`. `PIECES` in `scenery.ts` lists the models of every landscape. `?mission=gullet` shows it.
- Frost and Dune have their pieces in `render/frost.ts`, `render/dune.ts`, both use `rock.ts`; `ice.ts` draws frozen towers and ground.
- `render/traps.ts`, `drones.ts`, `links.ts` and `robots.ts` draw what the towers of the other builders put on the board, one instanced mesh per kind. Drones and robots waiting in their tower stand at its `docks`.
- Ore is drawn with `GLASS` (`surface.ts`), glass with light inside; `matrix` in `scenery.ts` is what it grows from in each landscape. It must stay easy to find at the normal zoom.
- There are no point lights. `render/fx.ts` paints every short light (shots, blasts, deaths) and the lamps of towers, nest and core into a small picture seen from above (`Glare`, `WORLD.uFlash`), and every material reads it. A new light is `flash` or `lamp`.
- Effects are pools of instances, one draw call each: `light` (sparks, streaks, fire), `smoke` (also splinters), stains, shock rings, beams. Blood, haze and the glow in which bodies dissolve come from `ichor` in `biome.ts`.
- What an effect does now and then goes through `Beats` (`render/beats.ts`: 60 beats a second of game time, `airs` for the air), never through a chance per picture or tick, so the board looks the same at 30 and 60 pictures a second and at every speed. Only `lamp` is called for every picture.
- Alien legs go through `jointed` (hip, knee, foot) in `aliens.ts`. The view rolls heavy kinds from foot to foot and calls `fx.step` for every footfall. Glowing skin of aliens is an organ: the shader gives it veins, depth and a slow beat.
- `Parts.build` welds equal corners into an indexed mesh; `build(true)` makes hard faces. Do not compute normals on a finished model.
- `render/view.ts` holds the scene and the order of a picture; who draws what: `crowd.ts` aliens, `units.ts` towers and drills, `helpers.ts` traps, robots, drones and links. They share a `Board` (`board.ts`: game, effects, beats, clock).
- `render/shows.ts` lists what every `GameEvent` looks like; `silent` means nothing on purpose. A new event fails `tsc` until it is decided.
- `Quality.coarse` (low only) gives aliens, plants and rocks simpler models: `coarse` (`render/coarse.ts`) lets corners that lie close, look alike and move alike become one, and remembers the result per model. A new attribute of a model keeps its values unless `MEAN` names it.
- Many copies of one model are a `Flock` (`flock.ts`), which makes room by itself.
- Interpolation steps back from the current tick by `speed * pace`, so no snapshots are kept.
- `render/pace.ts` limits the frame rate: 60 while playing, 30 at rest (`resting` in `main.ts`). The frame meter therefore never shows more than 60.
- Effects (`render/fx.ts`) and dissolving bodies run on a clock that stops with the pause but not with the end of a wave (`after` in `view.ts`); the result waits for them (`END_DELAY` in `hud.ts`); particles move in the vertex shader.

## Phones

- Three states, decided by the same media queries in `ui/device.ts` and `ui/phone.css`: compact (sideways and at most 540 pixels high: the interface in two columns, `Hud.insets` tells the camera where the board goes), upright (menus in one column, a mission waits behind a request to turn), and everything else (desktop layout, also tablets; windows up to 780 pixels wide put the tools on a line of their own).
- `touching()` follows the last pointer used, independent of the layout. Texts say "tap" then, keys are hidden, and anything with a `title` explains itself on tap.
- `touch.ts` is the pure part (taps, moves, zooms, snapping to a cell), `input.ts` binds mouse and fingers to the board. Fingers build in two steps: the first tap shows the tower, the second or the check mark builds. A gesture never builds.
- In the compact layout `render/frame.ts` computes the camera from the space between the columns (`Hud.insets`), so the whole board just fits. A wider column makes the board smaller.
- Everywhere but in the compact layout the player can make the build menu small (`Hud.slim`, key `B`, flag `slim`): pictures and prices only. `Hud.covered` tells the camera what this menu and the panels at the top cover, and `clearOf` (`render/frame.ts`) moves the board between them, smaller only when it does not fit. The panels change with every wave: the board makes room for the highest so far.
- Buttons are at least 44 pixels in compact and upright layouts; distances to the screen edge include `--sl`, `--sr`, `--st`, `--sb` (notch and home bar). iPhones report the camera cutout on both sides; `watchNotch` names the real one (`data-notch`) and the other keeps a slim edge. After interface changes run `phone.ts`.

## Release

- The version is in `package.json` (`0.5.0-beta`); the title shows it in short (`versionText`: "0.5 Beta"), the data layer as it is.
- `public/licenses.txt` holds the licenses of everything the built game contains; a test fails when a dependency is missing in it.
- `index.html` names the live address for link previews (`public/preview.jpg`, 1200 × 630).
- `Loop` (`loop.ts`) stops after five failed pictures in a row and shows `giveUp`. A mission that breaks while it is rebuilt starts over (`replay`).

## Offline

`public/sw.js` keeps the built game, every build in a store of its own (`xeno-build-…`), and notes in `xeno-notes` which one is on. The page comes from the network whenever there is one, files with a hash in their name from the stores. The build writes the names of all files into the page (`files` in `vite.config.ts`); a new build is only switched on when all of them are there and checked, and whatever fails before that removes only the new one. After three seconds of waiting the stored version starts and the new one is used at the next start.

- `keepOffline` tells the worker how the page has started: `ok` with the first picture, `failed` when it broke before, `blocked` without WebGL. The build before stays until `ok` and while a page runs on it.
- A build that was opened and never said `ok` makes way for the one before at the next start and is left alone for an hour. A late `ok` puts it back.
- It goes back only to a build that reads the same saves: raise `<meta name="saves">` in `index.html` together with `Run.v`.
- Workers of older builds read the same page, so the list in `files` stays a plain list of names.
- Three.js and `postprocessing` are a file of their own (`engine`, `vite.config.ts`), so a new version of the game does not load them again. `n8ao` loads only when the high quality asks for it (`loadOcclusion` in `render/stage.ts`); the picture goes on without it until then. The worker stores both like every other file.
- Development has no worker. After changing any of it run `offline.ts`.

## Sound

- Only effects, no music and no background. Direction: dark and heavy.
- `audio/synth.ts` computes samples without browser functions; `audio/recipes.ts` mixes each effect from layers (strike, body, bass, tail) in several versions. `finish` gives all of them the same loudness, so `level` alone decides how loud an effect is.
- `audio/cues.ts` lists every `GameEvent`; an empty list is silent on purpose. A new event or tower kind fails `tsc` until it is decided.
- `audio/mixer.ts` plays them: buses (`shot`, `body`, `big`, `near`), echo, ducking under `big`, limiter. `Crowd` makes frequent sounds quieter, so forty towers are hardly louder than four.
- A worker computes all sounds after the first gesture (about two seconds); until then a missing sound is skipped.
- Devices run at 44.1, 48 or 96 kHz. The browser converts ordinary buffers, but the echo of a `ConvolverNode` must have the rate of the context (`resample`). Sound starts and wakes on every kind of gesture, because Safari only accepts a lifted finger.
- After changing a sound run `npm test` and `sound-check.ts`, then listen on `/sounds.html`: measurements do not tell whether it sounds good.
