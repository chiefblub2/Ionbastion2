import { BUILDER_IDS } from "./content/builders";
import { ACTS } from "./content/act";
import { HOMES, PLACES, stageOf, stagesOf } from "./content/races";
import "@fontsource/chakra-petch/latin-400.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "./style.css";
import "./ui/screens.css";
import "./ui/workshop.css";
import "./ui/phone.css";
import { Advisor } from "./advisor";
import { Hand } from "./hand";
import { bindBoard } from "./input";
import { Keyboard } from "./keyboard";
import { Loop } from "./loop";
import { keepOffline } from "./offline";
import { Sound } from "./audio/sound";
import { modelIcons } from "./render/icons";
import { QUALITY, type QualityLevel, loadQuality, saveQuality } from "./render/quality";
import { Showcase } from "./render/showcase";
import { device } from "./render/stage";
import { BoardView } from "./render/view";
import { UNSAVED, adaptText, earlyText, incomeText } from "./ui/facts";
import { type Journal, newJournal, replay } from "./run/journal";
import { type Run, actOf, buyPart, choose, chooseRace, finishMission, fitPart, gather, leaveCamp, missionOf, newRun, newsOf, renewOffers, repair, splice, stopOf, takeRelic } from "./run/run";
import { Conflict, Unavailable, conclude, openRecord } from "./run/ledger";
import { KEPT_RUNS, type RunRecord, dailySeed, dayOf, isOver, newRecord, settle } from "./run/record";
import { JOURNAL_KEY, RECORD_KEY, RUN_KEY, addPending, copyRecord, dropJournal, dropPending, forget, hinted, knows, loadJournal, loadRecord, loadRun, learn, losing, pendingRuns, readFlag, saveJournal, saveRecord, saveRun, untrained, writeFlag } from "./run/storage";
import { Game, STEP } from "./sim/game";
import { genesOf, towerFactor } from "./sim/mutation";
import type { Command, GameEvent, Point } from "./sim/types";
import { CALM, COMPACT, UPRIGHT, explainOnTap, touching, watchNotch } from "./ui/device";
import { wayInto } from "./run/sample";
import { newId } from "./telemetry/id";
import { Telemetry, harmless } from "./telemetry/telemetry";
import { Hud, type Tool, toolsOf } from "./ui/hud";
import { type Saving, Screens } from "./ui/screens";

const app = document.querySelector<HTMLElement>("#app")!;
/** Takes the place of the game when it cannot go on. */
function sorry(text: string, way = "") {
  app.innerHTML = `<main class="screen title"><div class="name"><p>Ion Bastion 2</p><h1>Xeno</h1><p class="pitch">${text}</p>${way}</div></main>`;
}

const query = new URLSearchParams(location.search);
/** For scripts and testing: `?mission=<id>` opens one mission outside any run, `&builder=<id>` with the towers of that builder. */
const builder = BUILDER_IDS.find((b) => b === query.get("builder"));
const wanted = PLACES[query.get("mission") ?? ""];
const asked = wanted && stageOf(+(query.get("act") ?? HOMES.indexOf(wanted.race) + 1) || 1, wanted.race, wanted.stage);
const single = asked && { ...asked, ...(builder && { builder }) };
/** Whether a mission stands alone on the page (`?mission=`), until the player goes into a run. */
let alone = !!single;
/** Runs of older versions have no ID yet. */
const named = (r: Run): Run => (r.runId ? r : { ...r, runId: newId() });
const stored = () => {
  const r = loadRun();
  return r && named(r);
};
let run = stored();
/** The copy in the local storage; the ledger may know more (`balance`). */
let record = loadRecord() ?? newRecord();
const today = () => dayOf(new Date());
let journal: Journal | undefined;
let level: QualityLevel = loadQuality();
let game: Game;
let view: BoardView;
/** Stands in for the board while the workshop is open. */
let showcase: Showcase | undefined;
let shown = "";
let hud!: Hud;
let paused = false;
let speed = 1;
let debt = 0;
/** Waves that start by themselves: whether the player wants it, and how long this pause has lasted. */
let auto = readFlag("auto") === "on";
let waited = 0;
/** Whether the player has made the build menu small. */
let slim = readFlag("slim") === "on";
const AUTO_DELAY = 5;
/** Whether the wave about to start was not the player's doing. */
let unasked = false;
/** Fills the data layer (`docs/data-layer.md`); nothing leaves the device. */
const telemetry = harmless(() => new Telemetry(() => ({ game, run: alone ? undefined : run, quality: level, test: alone }), query));
/** Whether the first picture was drawn, and whether the game had to stop for good. */
let ready = false;
let gone = false;
let halt = () => {};
// Only what breaks in the game itself, not in an extension of the browser.
addEventListener("error", (e) => {
  if (!e.filename.startsWith(location.origin)) return;
  telemetry.error(e.error ?? e.message);
  if (!ready && !gone) giveUp();
});
addEventListener("unhandledrejection", (e) => String(e.reason?.stack).includes(location.origin) && telemetry.error(e.reason));

/** How the results of finished runs get on. */
let saving: Saving | undefined;
/** A run that has just ended, or has ended before there was a record: from now on it waits for the ledger. */
function close(r: Run): Run {
  if (!isOver(r) || r.counted) return r;
  const ended = { ...r, ended: r.ended ?? today() };
  addPending(ended);
  saving = "saving";
  return ended;
}
if (run) saveRun((run = close(run)));
const act = Number(query.get("act"));
/** Testing: a run as this act usually finds it. Kept out of the way of the player's own run until a choice is made. */
const trial: Run | undefined = act > 1 && ACTS[act - 1] ? { ...wayInto(act, Number(query.get("seed") ?? 1), { builder }), counted: {}, runId: newId(), test: true } : undefined;
if (trial) run = trial;
// The landing counts even when the graphics below fail.
telemetry.start(Math.min(KEPT_RUNS, record.runs.length + pendingRuns().length), !!run, query.has("telemetry"));

try {
  device();
} catch (error) {
  gone = true;
  sorry("The game can't start because 3D graphics (WebGL) are not available. Turn on hardware acceleration in your browser settings, update your browser, or try another one.");
  telemetry.fail(error, "WEBGL_UNAVAILABLE", "graphics_init");
  keepOffline("blocked");
  throw error;
}
const board = document.createElement("div");
board.className = "board";
app.append(board);
const sound = new Sound();
const advisor = new Advisor(telemetry);
const hand = new Hand({
  game: () => game,
  view: () => view,
  touching,
  command,
  refused: (c, why) => {
    telemetry.after(c, why);
    hud.refuse(why);
  },
});
const keyboard = new Keyboard(() => !screens.open, press);
const loop = new Loop({
  draw,
  resting: (still) => (screens.open && (still || !showcase)) || (still && (paused || game.state.status !== "wave") && !keyboard.busy),
  note: () => level,
  giveUp,
});
halt = () => loop.stop();
/** Whether the player knows that nothing can be saved here. */
let warned = false;

const screens = new Screens(app, {
  start: (difficulty, builder) => {
    writeFlag("difficulty", String(difficulty));
    writeFlag("builder", builder);
    // The seed is the one place where chance enters; everything after follows from it.
    begin(newRun(crypto.getRandomValues(new Uint32Array(1))[0], { first: untrained(run), difficulty, builder }));
  },
  daily: (builder) => {
    writeFlag("builder", builder);
    begin(newRun(dailySeed(today()), { daily: today(), builder }));
  },
  viewBuilder: (builder, daily) => telemetry.tell("builder.view", { builder, offered: BUILDER_IDS, daily }),
  race: (race) => {
    go(chooseRace(run!, race));
    // The first act begins with a single mission and nothing to spend.
    if (run!.act === 1) go(choose(run!, 0));
  },
  copy: (text) => Promise.resolve(navigator.clipboard?.writeText(`${text}\n${location.origin}${location.pathname}`)).then(() => !!navigator.clipboard, () => false),
  resume: () => {
    join();
    telemetry.resume(run!);
    enter();
  },
  choose: (lane) => go(choose(run!, lane)),
  relic: (relic) => go(takeRelic(run!, relic)),
  renew: () => go(renewOffers(run!)),
  retry: () => void balance(),
  splice: (tower, genome) => {
    learn("shop");
    go(splice(run!, tower, genome));
  },
  buy: (tower, part) => {
    learn("shop");
    go(buyPart(run!, tower, part));
  },
  fit: (tower, part) => go(fitPart(run!, tower, part)),
  gather: (genome) => go(gather(run!, genome)),
  preview: (tower, option, affordable) => telemetry.tell("workshop.preview", { tower, option, affordable }),
  exhibit: (what) => {
    if (!what) {
      showcase?.dispose();
      showcase = undefined;
      return;
    }
    showcase ??= new Showcase(board, QUALITY[level], () => app.querySelector(".turntable")?.getBoundingClientRect(), CALM.matches);
    // The same tower again, just paid for, keeps standing as it is.
    const next = JSON.stringify([what.kind, what.level, what.genes]);
    if (next !== shown || !showcase.filled) showcase.show(what);
    shown = next;
  },
  turn: (by) => showcase?.turn(by),
  hinted: (id) => telemetry.hinted(id),
  learn,
  skip: advisor.skip,
  again: () => {
    forget();
    telemetry.tell("hint.reset", {});
  },
  repair: () => go(repair(run!)),
  leave: () => go(leaveCamp(run!)),
  title: () => title(),
}, (kind, genes) => modelIcons([[kind, genes]])(kind, genes), () => ({ record, saving, unsaved: losing(), knows, hinted: hinted(), touch: touching(), today: today(), difficulty: Number(readFlag("difficulty")) || 0, builder: BUILDER_IDS.find((b) => b === readFlag("builder")) ?? "gunner" }));

/** A daily run may be played again with the same seed, so nothing of the last mission may be left. */
function begin(next: Run) {
  join();
  if (run && !isOver(run)) telemetry.abandon(run, run.phase === "mission" ? (journal ?? loadJournal())?.attempt : undefined);
  journal = undefined;
  dropJournal();
  run = named(next);
  telemetry.begin(run);
  go(run.phase === "race" ? run : choose(run, 0));
}

/** The page is about the player's run from now on. */
function join() {
  if (!alone) return;
  alone = false;
  telemetry.leave();
}

let balancing = false;
/** What the page says about results. */
const standing = () => JSON.stringify([record.wins, record.runs, saving]);
/** Counts the finished runs that still wait for it, each one once (`run/ledger.ts`). What fails goes on waiting, with its ID and its day. */
async function balance() {
  if (balancing) return;
  balancing = true;
  let shown = standing();
  if (saving) saving = "saving";
  const show = () => {
    if (standing() === shown) return;
    shown = standing();
    screens.update(alone ? undefined : run);
  };
  show();
  try {
    record = await openRecord(today());
    for (let ended = pendingRuns()[0]; ended; ended = pendingRuns()[0]) {
      try {
        const settled = await conclude(ended, record);
        copyRecord(settled.record);
        counted(settled);
      } catch (error) {
        if (!(error instanceof Conflict)) throw error;
        counted({ record, run: { ...ended, counted: {} } });
        saving = "other";
      }
    }
  } catch (error) {
    if (error instanceof Unavailable) {
      // Then the copy is all there is.
      for (const ended of pendingRuns()) {
        const settled = settle(loadRecord() ?? record, ended, ended.ended!);
        saveRecord(settled.record);
        counted(settled);
      }
    } else if (pendingRuns().length) saving = "failed";
  }
  balancing = false;
  show();
}

/** A run has its place in the record. */
function counted(settled: { record: RunRecord; run: Run }) {
  record = settled.record;
  dropPending(settled.run);
  saving = pendingRuns().length ? "saving" : undefined;
  if (run?.runId === settled.run.runId) run = settled.run;
  // The player may have begun another one, here or in another tab.
  if (loadRun()?.runId === settled.run.runId) saveRun(settled.run);
}

function go(next: Run) {
  join();
  const was = run!;
  run = close(named(next));
  saveRun(run);
  telemetry.step(was, run);
  enter();
  if (saving === "saving") void balance();
}

/** Shows whatever the run stands at. A wave under way waits until the player is ready. */
function enter() {
  if (run!.phase !== "mission") return screens.show("run", run);
  open();
  if (game.state.status !== "wave") return;
  paused = true;
  hud.toast(touching() ? "Paused. Tap ▶ to continue" : "Paused. Press Space to continue", false, Infinity);
}

function open() {
  const mission = missionOf(run!);
  if (game?.mission.id === mission.id && journal && game.state.status !== "won" && game.state.status !== "lost") return play();
  const saved = loadJournal();
  const restored = saved && replay(mission, saved);
  journal = restored ? { ...saved, attempt: saved.attempt ?? newId() } : newJournal(mission, newId());
  load(restored ?? new Game(mission));
  // From now on a reload goes on with this attempt.
  keep();
  const again = saved?.mission === mission.id && !restored;
  telemetry.mission(restored ? "restored" : again ? "again" : "new", journal.attempt!);
  play();
  if (again && saved.entries.length) hud.toast("The game was updated. This mission restarts", true);
}

function play() {
  screens.hide();
  hud.hide(false);
  fit();
  view.camera.reset();
}

function title() {
  keep();
  hand.pick(undefined);
  hud.hide(true);
  fit();
  screens.show("title", run);
}

/** Leaves an ended mission. */
function finish() {
  if (!run || !journal) {
    load(new Game(game.mission));
    return telemetry.mission("new", newId());
  }
  journal = undefined;
  if (game.state.status === "won") writeFlag("trained", "yes");
  hud.hide(true);
  fit();
  hand.pick(undefined);
  telemetry.leave();
  go(finishMission(run, game.state));
}

/** Stores the mission under way, so a reload picks it up at the same tick. */
function keep() {
  if (!journal) return;
  journal.tick = game.state.tick;
  journal.hash = game.hash();
  saveJournal(journal);
}
/** Whoever played last in another tab goes on there; this one lets go of the run, so the two never overwrite each other. */
addEventListener("storage", (e) => {
  if (single || e.newValue === e.oldValue) return;
  if (e.key === RECORD_KEY) record = loadRecord() ?? record;
  else if (e.key === RUN_KEY || e.key === null || (e.key === JOURNAL_KEY && journal && e.newValue)) {
    journal = undefined;
    // The mission of this tab does not belong to that run.
    telemetry.leave();
    run = stored();
    title();
  }
});
addEventListener("pagehide", keep);
document.addEventListener("visibilitychange", () => document.hidden && keep());
setInterval(() => game.state.status === "wave" && !paused && !screens.open && keep(), 4000);

function command(c: Command) {
  const tick = game.state.tick;
  telemetry.before(c);
  const result = game.command(c);
  if (result.ok && journal) {
    journal.entries.push([tick, c]);
    keep();
  }
  telemetry.after(c, result.ok ? undefined : result.reason);
  if (!result.ok) hud.refuse(result.reason);
  // What the tower in hand does was said when it was picked up.
  else if ((c.type === "build" || c.type === "drill") && !paused) hud.quiet();
  hand.refresh();
  return result;
}

/** Hints lead through the first mission, until it has been won once. */
const guided = () => !!journal && !!run?.first && run.act === 1 && run.column === 0;

/** Gives the board the room the interface leaves. */
const fit = () => {
  view.resize(hud.insets(), hud.covered());
  showcase?.resize();
};

function show() {
  const hidden = hud?.hidden ?? false;
  view?.dispose();
  hud?.dispose();
  view = new BoardView(board, game, QUALITY[level]);
  hud = new Hud(app, game, {
    command,
    pick: (tool) => hand.pick(tool),
    deselect: () => hand.pick(undefined),
    pause,
    speed: faster,
    next: finish,
    place: () => hand.confirm(),
    whole: () => view.camera.reset(),
    heed: advisor.heed,
    skip: advisor.skip,
    menu: title,
    sound: () => sound.toggle(),
    auto: toggleAuto,
    slim: toggleSlim,
    grown: () => fit(),
    quality: () => {
      const from = level;
      telemetry.performance();
      level = level === "high" ? "low" : level === "low" ? "medium" : "high";
      telemetry.tell("quality.change", { from, to: level });
      saveQuality(level);
      show();
    },
  }, (tool) => {
    const look = (t: Tool): Parameters<typeof modelIcons>[0][number] => (t === "drill" ? [t] : [t, genesOf(game.mission, t)]);
    return modelIcons(toolsOf(game.mission).map(look))(...look(tool));
  }, journal && run ? {
    guide: guided(),
    learns: run.act < ACTS.length || run.column < actOf(run).length - 1,
    news: newsOf(run, stopOf(run)),
    relics: run.relics,
    difficulty: run.difficulty,
  } : {});
  hud.slim(slim);
  hud.hide(hidden);
  fit();
  // A new view knows nothing yet of what the player holds or has selected.
  hand.refresh();
  Object.assign(window, { __xeno: { game, view, command, pick: (tool?: Tool) => hand.pick(tool), enter, load, go, exhibit: () => showcase } });
}

function pause() {
  paused = !paused;
  if (!paused) hud.quiet();
  telemetry.pause(paused);
}

function faster() {
  speed = speed === 3 ? 1 : speed + 1;
  telemetry.speed(speed);
}

function toggleAuto() {
  auto = !auto;
  writeFlag("auto", auto ? "on" : "off");
}

function toggleSlim() {
  slim = !slim;
  writeFlag("slim", slim ? "on" : "off");
  hud.slim(slim);
  fit();
}

/** The first wave of a mission waits for the player, and so does the first mission of all. */
const starting = () => auto && !guided() && !advisor.hint?.next && !paused && !screens.open && !document.hidden && !UPRIGHT.matches && game.state.status === "ready" && game.state.wave > 0;

function load(next: Game) {
  game = next;
  advisor.reset();
  hand.empty();
  paused = false;
  debt = 0;
  show();
}

bindBoard(board, {
  view: () => view,
  hover: (at) => hand.point(at),
  click: (at, again) => {
    hud.fold();
    hand.click(at, again);
  },
  tap: (at) => {
    hud.fold();
    hand.tap(at);
  },
  cancel: () => hand.pick(undefined),
});

function press(key: string, e: KeyboardEvent) {
  const { hint } = advisor;
  const { selected } = hand;
  const next = toolsOf(game.mission)[Number(key) - 1];
  if (next) return hand.pick(hand.tool === next ? undefined : next);
  if (e.code === "Space") {
    e.preventDefault();
    pause();
  } else if (key === "escape") {
    hud.fold();
    hand.pick(undefined);
  } else if (key === "i") hud.modifiers();
  else if (key === "n") command({ type: "wave" });
  else if (key === "x") faster();
  else if (key === "b" && !COMPACT.matches) toggleSlim();
  else if (key === "t" && !guided()) toggleAuto();
  else if (key === "enter" && hint?.next && !(e.target as Element).closest("button")) advisor.heed(hint);
  else if (key === "u" && selected) command({ type: "upgrade", id: selected.id });
  else if (key === "r") view.camera.reset();
  else if (key === "f") loop.meter.hidden = !loop.meter.hidden;
}

/** The run is stored after every step and a mission every few seconds, so a reload goes on from there. */
function giveUp() {
  gone = true;
  halt();
  if (!ready) keepOffline("failed");
  sorry("Something went wrong. Reload the page to continue your run.", '<div class="main-ways"><button class="go" data-a="reload">Reload</button></div>');
  app.querySelector("button")!.onclick = () => location.reload();
}

function draw(now: number, passed: number) {
  const real = Math.min(0.1, passed / 1000);
  if (game.state.status === "wave" && !paused && !screens.open) telemetry.frame(passed);
  if (screens.open) view.camera.turn(CALM.matches ? 0 : real * 0.03);
  else keyboard.steer(view.camera, real);
  const waits = paused || (UPRIGHT.matches && !hud.hidden);
  waited = starting() ? waited + real : 0;
  if (waited >= AUTO_DELAY) {
    unasked = true;
    command({ type: "wave" });
  }
  const dt = waits || screens.open || game.state.status !== "wave" ? 0 : real * speed;
  debt += dt;
  while (debt >= STEP) {
    game.tick();
    debt -= STEP;
  }
  if (game.state.status !== "wave") debt = 0;
  const events = game.drain();
  telemetry.read(events, unasked);
  unasked = false;
  telemetry.see(screens.open ? screens.name : "mission", screens.auto);
  view.consume(events);
  sound.play(events, game, waits, (at) => (view.project(at).x / board.clientWidth) * 2 - 1);
  announce(events);
  if (!warned && losing() && !hud.hidden && !screens.open) {
    warned = true;
    hud.toast(UNSAVED, true, 6000);
  }
  if (showcase) showcase.render(real);
  else view.render(debt / STEP, dt, real);
  if (!ready) {
    ready = true;
    telemetry.tell("app.ready", { ms: Math.round(performance.now()), quality: level });
    keepOffline("ok");
  }
  const { hint } = advisor.look(now, game, hand, { on: !!journal, away: screens.open || UPRIGHT.matches, guided: guided() });
  hud.update({
    hint,
    spotlight: hint?.cells?.length ? view.box(hint.cells) : undefined,
    tool: hand.tool,
    selected: hand.selected,
    paused,
    speed,
    quality: level,
    auto,
    countdown: waited ? Math.max(1, Math.ceil(AUTO_DELAY - waited)) : undefined,
    sound: sound.volume,
    labels: hand.labels(),
    zoomed: view.camera.moved,
    spot: hand.spot(),
  });
}

/** What the interface says about events. */
function announce(events: GameEvent[]) {
  for (const e of events) {
    if (e.type === "mine") hud.float(view.project(e.at, 0.9), `+${e.amount}`, "ore");
    if (e.type === "hit" && e.factor < 1) resisted(e.at);
    if (e.type === "spray" && towerFactor(game.mission, game.state.towers.find((t) => t.id === e.tower)!) < 1) resisted(e.to);
    if (e.type === "adapt") hud.toast(adaptText(e.damage), true, 3000);
    if (e.type === "shielded") hud.toast(`Core Shield: ${e.left} left`, false, 2600);
    if (e.type === "early") hud.toast(earlyText(e), false, 3600);
    if (e.type === "wave-clear") hud.toast(incomeText(e), false, 3600);
    if (e.type === "drill-lost") {
      hud.toast("Drill destroyed", true);
      if (!hand.selected) hand.refresh();
    }
  }
}

/** Says now and then that a shot was resisted: often enough to be seen, never a rain of words. */
let said = 0;
function resisted(at: Point) {
  if (performance.now() - said < 2000) return;
  said = performance.now();
  hud.float(view.project(at, 0.8), "Resisted", "resisted");
}

loop.meter.hidden = !query.has("fps");
app.append(loop.meter);
explainOnTap(app);
load(new Game(single ?? stagesOf(1)[0]));
new ResizeObserver(fit).observe(board);
watchNotch(fit);
// Safari zooms the page with two fingers unless every such gesture is refused.
for (const type of ["gesturestart", "gesturechange"]) addEventListener(type, (e) => e.preventDefault(), { passive: false });
// Phones take the graphics chip away from pages in the background; starting over is the reliable way back.
board.querySelector("canvas")!.addEventListener("webglcontextrestored", () => {
  keep();
  location.reload();
});
if (trial) {
  screens.show("run", trial);
  hud.hide(true);
} else if (!single) title();
if (single) telemetry.mission("new", newId());
loop.start();
void balance();
