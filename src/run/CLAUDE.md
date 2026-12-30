# Runs and saves

- `src/run/run.ts` is pure: every step takes a `Run` and returns the next one. The stops of an act (`actOf(seed, act)`) follow from the seed and are never stored. `content/act.ts` holds the tuning and the acts.
- A run stores its builder (`Run.builder`, `content/builders.ts`) and the race of every act (`Run.races`). Before each act the phase is `race`: `racesFor` offers two, `meet` takes one; the first run on a device skips the first choice. Runs of another format (`v`) are dropped, results are kept. Which towers exist here is `towersOf(run or mission)`, never `TOWER_KINDS`.
- `run/waves.ts` picks the wave list of a stop and puts the special wave in (`SPECIALS`). The lists of a mission (`others` in `content/races/`) keep the same health wave by wave (`waves.test.ts`). `Run.first` marks the first run on a device: usual waves and hints in its first mission.
- From the third act on the workshop adds another genome as a second one (`Run.twins`, `Mission.twins`, level I) instead of replacing the first; `stepOf` in `run.ts` names the step. Ask `graftsOf` for all effects of a tower and `genesOf` for its look; `graftOf` is only the first.

## What is saved

- `run/journal.ts`: commands with their tick rebuild a mission after a reload; a differing hash starts it over. Changing the rules therefore resets open missions, not runs.
- `parseRun` drops a damaged run as a whole (`isWhole`): what the screens read without asking has to be checked there. `parseRecord` keeps what is sound, and there is a best result whenever there are runs. When something cannot be stored, `losing()` is true: the game goes on, says so once in a mission and on the title.
- `parseRun` puts lost relic offers back (`mendOffers`): the draw follows from the seed, the stop and the relics in hand (`drawOffers`). `Run.pool` tells whether the relics are still those it was drawn from; if not and no offer is left, the page asks the player to go on with `renewOffers`.
- Whoever acts in one tab takes the run over: `elsewhere` in `session.ts` sends the other tab to the title, where it reads the run again. Both may finish the same run: the ledger counts it once, and refuses another outcome.

## Finished runs

- `run/record.ts` is the history of finished runs (`xeno:record`). `settle` works out what a run adds and leaves `Run.counted` on it; `openTo` says which difficulties a player may choose. A daily run is an ordinary run with the seed of its day (`Run.daily`, UTC); `begin` in `session.ts` drops the journal, because a second try has the same seed and mission ids.
- `run/ledger.ts` counts finished runs in IndexedDB: receipt (by `runId`), record and counted run in one transaction, so a run counts once however often it is tried. `Results` (`run/results.ts`) holds the record of the page: `close` notes the day (`Run.ended`) and puts the run into `xeno:pending`, `balance` takes it from there; until then the result page and the title say that it is being saved or offer Retry. `xeno:record` is a copy for the start of the page and for older versions; one without `rev` was written by such a version and is taken over (`absorb`).
