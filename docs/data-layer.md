# Data layer

The game records what players do as events in a data layer, to find out later what to improve: balance, where players stop, handling and technology.

**Nothing leaves the device.** The game only fills `window.adobeDataLayer` in the memory of the page, and it is gone when the page closes. To collect data from players a tool has to be connected (see below).

It is the [Adobe Client Data Layer](https://github.com/adobe/adobe-client-data-layer), so Adobe Tags and every other tool that knows it can read it.

## Shape of an event

```js
{
  event: "tower.build",
  eventInfo: {
    time: 1798059600000,   // milliseconds since 1970
    input: "touch",        // mouse, touch or key; only where the player did something
    wave: 3, fighting: true, clock: 84.2, ore: 35, core: 20,   // "moment": every event during a mission
    tower: "mortar", x: 7, y: 4, price: 90, cell: "raised",
  },
  run: { core: 20 },       // state: only what changed since the last event, null when it is gone
}
```

- **Moment:** `wave` (started last), `fighting` (whether it is under way), `clock` (seconds of game time in the mission), `ore` and `core` after the event. Marked with *moment* below.
- Lengths called `seconds` or `waited` are real time, pauses included.
- Kinds, parts, relics and maps are named by their ids in `src/content/`.

### State

`adobeDataLayer.getState()` gives the whole state at any time:

| Key | Holds |
| --- | --- |
| `app` | `version`, `screen`, `quality` |
| `run` | `seed`, `builder`, `races` (one per act so far), `act`, `column`, `phase`, `difficulty`, `daily`, `core`, `maxCore`, `relics`, `genomes`, `mutations` (by tower, such as `chitin-2` or `chitin-1+spore`), `parts` |
| `mission` | `map`, `act`, `column`, `elite`, `boss`, `aliens` (their mutations and levels), `kinds` |

There is no ID for player or device, no name, no address and no name of the graphics card. Events of one run belong together through `run.seed`. Every loading of the page begins with `session.start` and an empty state.

## Events

### Where players stop

| Event | Details |
| --- | --- |
| `session.start` | The page was loaded: `schema`, `version`, `returning`, `runs` (finished ones, at most 10), `reload`, `installed` (from the home screen), `width`, `height`, `pixelRatio`, `touch`, `calm` (reduced motion), `quality` |
| `session.pause` | The page went into the background or was closed: `screen`, `seconds` on it. The last event of a visit says where the player left |
| `session.resume` | It is back: `screen`, `seconds` away |
| `screen.view` | A screen appeared: `screen`, `from`, `seconds` spent on the one before, without time in the background |
| `run.resume` | "Continue run" was pressed: `act`, `column`, `missions` played, `phase` |
| `run.abandon` | A new run replaced an open one: the same of the old run, `core` |

### Balance: runs, missions, waves

| Event | Details |
| --- | --- |
| `builder.view` | A builder was selected on the page for a new or daily run: `builder`, `offered`, `daily` |
| `run.start` | `seed`, `builder`, `difficulty`, `daily`, `first` (hints are shown) |
| `race.choose` | The race of the next act: `race`, `offered` (all to choose from), `act` |
| `run.end` | `won`, `builder`, `races` (one per act), `act`, `column`, `missions` won, `difficulty`, `daily`, `core`, `maxCore`, `relics`, `left` (genomes nobody used) |
| `mission.choose` | `stop` (`mission` or `camp`), `map`, `elite`, `wild` (mutation), `act`, `column`, `offered` (all stops to choose from) |
| `mission.start` | `map`, `act`, `column`, `elite`, `boss`, `waves`, `ore`, `core`, `again` (the game was updated while it was open). Not repeated after a reload |
| `mission.end` | *moment*, `won`, `map`, `waves`, `seconds` since it was opened on this page, `kills`, `mined`, `drills`, `dealt` (damage by type), `towers` (standing ones by kind: `count`, highest `level`, `damage`, `kills`) |
| `wave.start` | *moment*, `special`, `early`, `auto` (started by itself), `waited` since the last wave, `towers`, `drills` |
| `wave.end` | *moment*, `result` (`cleared`, `early`: the next one was called, `lost`), `kills`, `lost` (core HP), `dealt`, `income` (`drills`, `kills`, `bonus`), `partial` (the page was loaded during the wave, only what came after is counted). Exactly one for every wave, in the page that saw it end |
| `wave.early` | *moment*, `bonus` ore, `alive` aliens of the last wave |

### Balance: towers and drills

| Event | Details |
| --- | --- |
| `tower.build` | *moment*, `tower`, `x`, `y`, `price`, `cell` (`build`, `raised`, `vent`, `nerve`, `ice`, `ruin`) |
| `tower.upgrade` | *moment*, `tower`, `x`, `y`, `level` reached, `price` |
| `tower.sell` | *moment*, `tower`, `x`, `y`, `level`, `refund`, `damage` and `kills` it brought |
| `tower.priority` | *moment*, `tower`, `x`, `y`, `from`, `to` |
| `drill.build` | *moment*, `x`, `y`, `price`, `deposit` (ore left in it) |
| `drill.upgrade` | *moment*, `x`, `y`, `level` reached, `price` |
| `drill.repair` | *moment*, `x`, `y`, `level`, `price` |
| `drill.sell` | *moment*, `x`, `y`, `level`, `refund` |
| `drill.lost` | *moment*, `x`, `y` |

### Balance: choices between missions

| Event | Details |
| --- | --- |
| `relic.choose` | `relic`, `offered` (all to choose from), `strong` (between two acts), `act`, `column` |
| `part.buy` | `tower`, `part`, `slot`, `price`, `left` (genomes afterwards). A bought part is installed at once |
| `part.fit` | An owned part put in or taken out: `tower`, `part`, `slot`, `fitted` |
| `mutation.buy` | `tower`, `genome`, `step` (`mutate`, `replace`, `upgrade` to II, `add` a second one, `swap` the second one), `price`, `left` |
| `camp.use` | `used` (`repair`, `genomes`, `nothing`), `genome`, `core`, `maxCore` |

### Handling

| Event | Details |
| --- | --- |
| `build.refused` | *moment*, `what` (a tower or drill, or an action such as `upgrade mortar`), `reason` (such as `no-ore`, `occupied`), `x`, `y` |
| `hint.show` | A hint is on the screen: `hint` (its id in `src/ui/guide.ts`, such as `shop-buy`, `map-match`, `boss-matriarch`), `wave` (only in a mission) |
| `hint.skip` | The player wants no more hints of this kind: `hint` (the one on the screen) |
| `hint.reset` | All hints were asked for again on the title |
| `ui.click` | Any button: `button` (such as `menu`, `tool:mortar`), `screen` |
| `game.pause` | *moment*, `paused`. After a reload a wave waits for the player: the first one is then `paused: false` |
| `game.speed` | *moment*, `speed` |
| `workshop.open` | `screen` it was opened from, `auto` when it opened by itself on the way to a mission, `genomes` in hand |
| `workshop.preview` | An option was tried on: `tower`, `option` (part or genome), `affordable` |
| `workshop.close` | `seconds` inside, `previews`, `bought` |

### Technology

| Event | Details |
| --- | --- |
| `app.ready` | The first picture was drawn: `ms` since loading began, `quality` |
| `performance.summary` | Pictures while waves ran, up to the end of the mission, a change of the graphics or the page going into the background: `quality`, `frames`, `average` and `p95` in milliseconds, `worst`, most `aliens` and `towers` at once. The game draws at most 60 pictures a second, so about 17 is the best value |
| `quality.change` | `from`, `to` |
| `app.error` | `message`, `at` (file and line); each only once and at most 5 per visit, addresses removed |

Single shots, hits and mouse movements are left out on purpose; `wave.end` and `mission.end` hold their sums.

## Recording a play test

Open the game with `?telemetry`. A small button at the top shows how many events there are, and a press on it lists them.

- **Download** saves them as a file; on phones it opens the share menu.
- **Clear** starts over.
- Only with this switch are events also stored on the device (`xeno:telemetry`), so a recording goes on after a reload.

The file holds `schema`, `version`, `state` (before the first event) and `events`.

## Connecting a tool later

A script may come at any time and still hears everything from the start of the visit:

```js
window.adobeDataLayer = window.adobeDataLayer || [];
window.adobeDataLayer.push((layer) => {
  layer.addEventListener("adobeDataLayer:event", (e) => send(e.event, e.eventInfo, layer.getState()));
  layer.addEventListener("run.end", (e) => send("run", e.eventInfo)); // or a single event
});
```

Before anything is sent:

- Ask players for consent and offer a privacy page. In the EU this is needed as soon as data leaves the device or something is stored on it for this purpose.
- `run.seed`, screen size and time are harmless alone, but together with an ID or an address they belong to a person.

## Changing events

- Events and their types are in `src/telemetry/events.ts`; a test compares them with the tables here.
- `track` in `src/telemetry/layer.ts` is the only way in. The simulation knows nothing of it.
- New details can be added freely. Raise `SCHEMA` when an event or a detail changes its meaning.
