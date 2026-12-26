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
    schemaVersion: 2,
    sessionId: "5f0c…", sequence: 42, eventId: "5f0c….42",
    runId: "a91e…", missionInstanceId: "77b3…",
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

### IDs

IDs are chance and say nothing about the player. There is none for a player or a device.

| Field | Says | Lives |
| --- | --- | --- |
| `schemaVersion` | How to read the event (`SCHEMA`). Recordings of version 1 have none of these fields | |
| `sessionId` | Which loading of the page it comes from. Not the session of an analytics tool | Until the page is closed or loaded again |
| `sequence` | Its place among the events of that page, from 1 on. Never compare it between two pages | |
| `eventId` | `sessionId.sequence`. The same event delivered twice has the same one, so it can be counted once | |
| `runId` | Which run it belongs to. Two runs with the same seed, such as two tries at a daily run, differ | In the saved run |
| `missionInstanceId` | Which attempt at a mission. The same after a reload; a new one when the mission starts over (`again`) | In the saved mission |
| `test` | `true`: a mission or run opened with `?mission=` or `?act=`. Leave these out of any count. A mission alone has no `runId`, and a run from `?act=` no `run.start` | |

- `runId` and `missionInstanceId` are only there where they apply. On the title and the pages for a new run, the daily run and the history, events about the page (`session.*`, `screen.view`, `ui.click`, `builder.view`, `hint.*`, `app.*`) belong to no run.
- Runs and missions saved by an older version get their IDs when they are loaded.
- A reload during a mission brings a new `sessionId`, then `run.resume` and events with the same `missionInstanceId`, but no second `mission.start`.

### State

`adobeDataLayer.getState()` gives the whole state at any time:

| Key | Holds |
| --- | --- |
| `app` | `version`, `screen`, `quality` |
| `page` | The page that loaded the game: `fullUrl`, `hostname`, `pathname`, `queryString`, `referrerDomain`, `title`. The same until it is loaded again; `screen.view` tells where the player is |
| `run` | `seed`, `builder`, `races` (one per act so far), `act`, `column`, `phase`, `difficulty`, `daily`, `core`, `maxCore`, `relics`, `genomes`, `mutations` (by tower, such as `chitin-2` or `chitin-1+spore`), `parts` |
| `mission` | `map`, `act`, `column`, `elite`, `boss`, `aliens` (their mutations and levels), `kinds` |

There is no name, no e-mail or IP address and no name of the graphics card. Every loading of the page begins with `session.start` and an empty state.

`page` is put together only from known pieces (`src/telemetry/page.ts`): the address the game is published at, accepted campaign parameters and `quality`. Everything else in the address is left out. `referrerDomain` names a site only when it is in the list there. On an unknown address `page` is absent.

### Campaigns

Only `session.start` has `campaign`, and only when the link the player came with names one:

| Parameter | Field |
| --- | --- |
| `utm_source` | `source` |
| `utm_medium` | `medium` |
| `utm_campaign` | `name` |
| `utm_id` | `id` |
| `utm_content` | `content` |
| `utm_term` | `term` |
| all accepted ones together | `utmQuery`, always in this order, up to 548 characters |

A value may have 1 to 80 letters, digits, dots, underscores and hyphens. Anything else, and a parameter that comes twice, is left out everywhere. The campaign is not stored: a visit without it has none.

## Events

### Where players stop

| Event | Details |
| --- | --- |
| `session.start` | The page was loaded: `schema`, `version`, `returning`, `runs` (finished ones, at most 10), `reload`, `installed` (from the home screen), `width`, `height`, `pixelRatio`, `touch`, `calm` (reduced motion), `quality`, `campaign` (see above) |
| `session.pause` | The page went into the background or was closed: `screen`, `seconds` on it. The last event of a visit says where the player left |
| `session.resume` | It is back: `screen`, `seconds` away |
| `screen.view` | A screen appeared: `screen`, `from`, `seconds` spent on the one before, without time in the background |
| `run.resume` | "Continue run" was pressed: `act`, `column`, `missions` played, `phase` |
| `run.abandon` | A new run replaced an open one: `act`, `column`, `missions`, `phase` and `core` of the old run. State and IDs are still those of the old run |

### Balance: runs, missions, waves

| Event | Details |
| --- | --- |
| `builder.view` | A builder was selected on the page for a new or daily run: `builder`, `offered`, `daily` |
| `run.start` | `seed`, `builder`, `difficulty`, `daily`, `first` (hints are shown) |
| `race.choose` | The race of the next act: `race`, `offered` (all to choose from), `act` |
| `run.end` | `won`, `builder`, `races` (one per act), `act`, `column`, `missions` won, `difficulty`, `daily`, `core`, `maxCore`, `relics`, `left` (genomes nobody used) |
| `mission.choose` | `stop` (`mission` or `camp`), `map`, `elite`, `wild` (mutation), `act`, `column`, `offered` (all stops to choose from) |
| `mission.start` | `map`, `act`, `column`, `elite`, `boss`, `waves`, `ore`, `core`, `again` (the game was updated while it was open, so it starts over). Not repeated after a reload |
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
- Only with this switch are events also stored on the device (`xeno:telemetry-2`), so a recording goes on after a reload.
- Recordings of an older version stay as they are and have their own **Download** and **Delete** in the list.
- `page`, `campaign` and the `message` of errors are never stored.

The file holds `schema`, `version`, `state` (before the first event) and `events`.

## Connecting a tool later

The data layer is always filled; consent decides whether a tool may send what is in it. So connect the tool only after the player has agreed (CMP). It still hears of the landing, because Adobe's library keeps past events:

```js
// After the player has agreed:
window.adobeDataLayer.push((layer) => {
  const { page } = layer.getState();
  layer.addEventListener("session.start", (e) => send(e.event, e.eventInfo, page)); // the past one, with its campaign
  layer.addEventListener("adobeDataLayer:event", (e) => {
    if (e.event === "session.start") return;
    const { page: _, ...state } = layer.getState(); // the address belongs to the landing only
    send(e.event, e.eventInfo, state);
  }, { scope: "future" });
});
```

- When the player withdraws, remove the listeners.
- Do not push `session.start` again after consent, or the visit counts twice.
- Look whether the tool sends the raw address of the page by itself, and turn that off.

Before anything is sent:

- Ask players for consent and offer a privacy page. In the EU this is needed as soon as data leaves the device or something is stored on it only for this purpose.
- `run.seed`, screen size and time are harmless alone, but together with an ID or an address they belong to a person.

## Changing events

- Events and their types are in `src/telemetry/events.ts`; a test compares them with the tables here.
- `src/telemetry/contract.ts` checks every detail of every event in the tests and in `playtest.ts`; a new detail needs its check there, or `tsc` fails.
- `Publisher.track` in `src/telemetry/layer.ts` is the only way in. The simulation knows nothing of it.
- New details can be added freely. Raise `SCHEMA` when an event or a detail changes its meaning.
