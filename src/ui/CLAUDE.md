# Interface

- The interface changes HTML through `patch` (`ui/patch.ts`), which keeps the elements that stay. With `innerHTML` a press is lost when its button is made anew before the release.
- What is new about the aliens (`.news` in `hud.ts`) goes with the first press and stays away; nothing may cover the board while the player builds.
- During a mission everything active is in the Modifiers panel (`modsHtml` in `hud.ts`, key `I`). The simulation knows relics only as `Mods`, so their names come through `HudRun.relics`.

## Menus

- `ui/screens.ts` draws everything outside a mission. After a mission it shows one thing at a time (`rewardSteps`: what it brought and what the aliens learned, after a boss the next act, then the relics); the steps are display only, the run knows just `reward` or `act`. These pages stay calm: few lines, colour only on genomes, damage types and what towers gain or lose. `newsOf` in `run.ts` says where a new mutation comes from.
- A mission card on the map answers what decides between two missions: name, waves, special wave, the map and the damage of every tower (`matchHtml` in `ui/swarm.ts`, always in the same order, so two cards can be compared). Mutations and aliens open with Details, on both cards at once. On phones held sideways both cards fit without scrolling; `phone.ts` checks it.

## Workshop

- The workshop (`ui/workshop.ts`) opens on the map and in camps, and by itself on the way to a mission when the player can pay for something (`opensShop`; not after a reload, not before a camp, not when it was open in the camp). `tryOn` gives the run as it would be with the chosen option; texts, values and model all come from it.
- The genome is a tower's big upgrade, so the Workshop shows its three cards (`.gene`) at all times, above the part slots and never as a slot among them. `openBench` opens it at the first tower without a genome that can be paid, then at parts. Every genome has one sign and one colour (`ui/genome.ts`: `genomeSign`, `genomeChip`, `genomeBadge`): cards, tower rack, build buttons, tower card and the frame on the board use the same. `graftShort` (`facts.ts`) is the effect in a few words, `graftText` the whole.

## Hints

- `ui/guide.ts` holds everything that is explained, as pure functions that return one `Hint` or none: `hintOf` in a mission (the first mission, a new builder, the first resistance, special cells, a boss, calling a wave early), `mapGuideOf`, `campGuideOf`, `shopGuideOf` and `twinGuideOf` (second genome) in the menus. Every hint has a `Topic`; each topic comes once per device, when it is needed, and can be skipped. `learn`, `knows` and `forget` in `run/storage.ts` keep them (`xeno:told`); "Show hints again" on the title forgets all of them and makes the next run a first one.
- Whoever does only what the hints of the first mission say must get through it: `guide.test.ts` plays it with every builder, `phone.ts -- guide` with fingers. So `guideOf` leads to a tower, a drill and a second tower before the first wave and goes on asking for towers while there is ore. A hint of the first mission that only explains has `next` and is remembered in `Seen.read`.
- Hints wait while the card of a tower or a window is open; two texts never lie on each other. A text beside one of two choices stands above or below it (`CHOICES` in `tour.ts`).
- Before the first wave a mission explains one topic at most, and nothing once the player builds. A step either explains (`next`: a button leads on) or is done by doing it.
- In a mission the text stands beside its field only while the player has time (`advise` in `hud.ts`): between waves, with no tool in hand, no tower selected and no window open. Otherwise, and for cells of the board, it stays in the `.guide` panel, so it covers nothing. Auto-start waits for a hint that wants to be read.
- `shopGuideOf` in `ui/guide.ts` is the tour of the first visit to the Workshop, one field after the other: genomes, towers, genome cards, values, buy button, part slots, way on. `Tour` (`ui/tour.ts`) lights the field, darkens the rest and puts the text beside it (`placeBy`); it only points, everything can still be pressed. `Bench.guide` turns it on while nothing was bought in the run and never on this device; the first purchase or Skip ends the topic `shop`. A field that is renamed needs its selector in `FIELDS`.

## Tabs and keyboard

- `ui/keymap.ts` says which key does what: `KEYS` holds every action with its text and usual key, `GROUPS` the page of the controls. A new key is an entry there and a case in `press` (`main.ts`), or in `steer` (`keyboard.ts`) when it works while it is held. Texts never name a key but through `label` (`html` inside markup), because players change them (`xeno:keys`). Two actions never share a key: `assign` lets them change places. Escape, Tab and the keys of the browser are not for actions.
- Everything on the board works without a mouse. `Hand.step` moves the cell the keyboard is on (`BoardView.mark` frames it, the camera follows), `enter` is a click there; the mouse takes over as soon as it moves to another cell. The keys for a selected tower press the button on its card (`Hud.press`), so they can do no more than the card offers.
- `Screens.draw` keeps the keyboard focus (`byKeys` in `ui/keys.ts`) on the same button or moves it to the way on. Buttons therefore need a `data-` attribute that names them.

## Phones

- Three states, decided by the same media queries in `ui/device.ts` and `ui/phone.css`: compact (sideways and at most 540 pixels high: the interface in two columns, `Hud.insets` tells the camera where the board goes), upright (menus in one column, a mission waits behind a request to turn), and everything else (desktop layout, also tablets; windows up to 780 pixels wide put the tools on a line of their own).
- `touching()` follows the last pointer used, independent of the layout. Texts say "tap" then, keys are hidden, and anything with a `title` explains itself on tap.
- `touch.ts` is the pure part (taps, moves, zooms, snapping to a cell), `input.ts` binds mouse and fingers to the board. Fingers build in two steps: the first tap shows the tower, the second or the check mark builds. A gesture never builds.
- In the compact layout `render/frame.ts` computes the camera from the space between the columns (`Hud.insets`), so the whole board just fits. A wider column makes the board smaller.
- Everywhere but in the compact layout the player can make the build menu small (`Hud.slim`, key `B`, flag `slim`): pictures and prices only. `Hud.covered` tells the camera what this menu and the panels at the top cover, and `clearOf` (`render/frame.ts`) moves the board between them, smaller only when it does not fit. The panels change with every wave: the board makes room for the highest so far.
- Buttons are at least 44 pixels in compact and upright layouts; distances to the screen edge include `--sl`, `--sr`, `--st`, `--sb` (notch and home bar). iPhones report the camera cutout on both sides; `watchNotch` names the real one (`data-notch`) and the other keeps a slim edge. After interface changes run `phone.ts`.
