# Scripts

`playtest.ts`, the one that plays the game in a browser, is in the main `CLAUDE.md`.

```sh
npx vite-node scripts/run-balance.ts -- 60 smart builders   # bot plays whole runs on all cores: 60 with each builder, under two minutes; without `smart` every plan (single damage types, no drills …); `trapper pilot` for some builders, `41-80` for other seeds; `act2` and `act3` start at the way into that act, `level3` sets the difficulty, `frost dune` the races act by act, `once` stops after one act
npx vite-node scripts/balance.ts                 # the same for single missions without mutations
npx vite-node scripts/strength.ts -- mortar flak   # how much tougher aliens may be with one part, a full set or one relic (a builder for all its towers, `relics`, `strong`, a relic's id); `swap <builder> [tower]` compares its towers with the Gunner's, `swap whole <builder>` all six at once; about 15 s per tower
npx vite-node scripts/wave-lists.ts -- 1-34      # how hard each wave list and special wave is; `act2`, `act3` for the later acts; about a minute, start several ranges at once
# with `npm run dev` running (headless Chrome, software WebGL):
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

- `scripts/golden.ts` shows any drift of the first act.
- `run/sample.ts` plays runs on paper for `?act=…` and the scripts.
- `scripts/crew.ts` spreads the jobs of `scripts/jobs.ts` over all cores, so start one balance script at a time. Nothing can hang: `play` in `bot.ts` stops with an error after ten minutes of game time in one wave, and a job that takes over 60 s is ended and reported (`FAILED …`, exit code 1). Such a report is a mistake in the rules, usually something that holds aliens for ever.
