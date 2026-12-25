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
import { bindBoard } from "./input";
import { snap } from "./touch";
import { Sound } from "./audio/sound";
import { modelIcons } from "./render/icons";
import { IDLE_RATE, PLAY_RATE, Pace } from "./render/pace";
import { QUALITY, type QualityLevel, loadQuality, saveQuality } from "./render/quality";
import { Showcase } from "./render/showcase";
import { device } from "./render/stage";
import { cellHeight } from "./render/space";
import { BoardView } from "./render/view";
import { drillPrice, drillRate } from "./sim/mining";
import { UNSAVED, adaptText, cellShort, earlyText, groundText, incomeText } from "./ui/facts";
import { type Journal, newJournal, replay } from "./run/journal";
import { type Run, actOf, buyPart, choose, chooseRace, finishMission, fitPart, gather, leaveCamp, missionOf, newRun, newsOf, repair, splice, stopOf, takeRelic } from "./run/run";
import { dailySeed, dayOf, isOver, newRecord, settle } from "./run/record";
import { JOURNAL_KEY, RECORD_KEY, RUN_KEY, dropJournal, forget, hinted, knows, loadJournal, loadRecord, loadRun, learn, losing, readFlag, saveJournal, saveRecord, saveRun, untrained, writeFlag } from "./run/storage";
import { Game, STEP } from "./sim/game";
import { genesOf, towerFactor } from "./sim/mutation";
import { boostsFor, groundOf } from "./sim/ground";
import { dist } from "./sim/path";
import type { Command, Drill, Point, Tower, TowerKind } from "./sim/types";
import { type Hint, type Seen, hintOf } from "./ui/guide";
import type { Box } from "./ui/tour";
import { CALM, UPRIGHT, explainOnTap, touching, watchNotch } from "./ui/device";
import { wayInto } from "./run/sample";
import { Telemetry, harmless } from "./telemetry/telemetry";
import { Hud, type Label, type Tool, toolsOf } from "./ui/hud";
import { Screens } from "./ui/screens";

const app = document.querySelector<HTMLElement>("#app")!;
/** Takes the place of the game when it cannot go on. */
function sorry(text: string, way = "") {
  app.innerHTML = `<main class="screen title"><div class="name"><p>Ion Bastion 2</p><h1>Xeno</h1><p class="pitch">${text}</p>${way}</div></main>`;
}
try {
  device();
} catch (error) {
  sorry("The game can't start because 3D graphics (WebGL) are not available. Turn on hardware acceleration in your browser settings, update your browser, or try another one.");
  throw error;
}
const board = document.createElement("div");
board.className = "board";
app.append(board);

const query = new URLSearchParams(location.search);
/** For scripts and testing: `?mission=<id>` opens one mission outside any run, `&builder=<id>` with the towers of that builder. */
const builder = BUILDER_IDS.find((b) => b === query.get("builder"));
const wanted = PLACES[query.get("mission") ?? ""];
const asked = wanted && stageOf(+(query.get("act") ?? HOMES.indexOf(wanted.race) + 1) || 1, wanted.race, wanted.stage);
const single = asked && { ...asked, ...(builder && { builder }) };
const sound = new Sound();
let run = loadRun();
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
let tool: Tool | undefined;
let selected: number | undefined;
let hover: Point | undefined;
let paused = false;
let speed = 1;
let debt = 0;
/** Waves that start by themselves: whether the player wants it, and how long this pause has lasted. */
let auto = readFlag("auto") === "on";
let waited = 0;
const AUTO_DELAY = 5;
/** Whether the wave about to start was not the player's doing. */
let unasked = false;
/** Fills the data layer (`docs/data-layer.md`); nothing leaves the device. */
const telemetry = harmless(new Telemetry(() => ({ game, run, quality: level })));
/** Whether the first picture was drawn, and whether the game had to stop for good. */
let ready = false;
let gone = false;
/** Whether the player knows that nothing can be saved here. */
let warned = false;
// Only what breaks in the game itself, not in an extension of the browser.
addEventListener("error", (e) => {
  if (!e.filename.startsWith(location.origin)) return;
  telemetry.error(e.error ?? e.message);
  if (!ready && !gone) giveUp();
});
addEventListener("unhandledrejection", (e) => String(e.reason?.stack).includes(location.origin) && telemetry.error(e.reason));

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
    telemetry.resume(run!);
    enter();
  },
  choose: (lane) => go(choose(run!, lane)),
  relic: (relic) => go(takeRelic(run!, relic)),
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
  skip: skipHint,
  again: () => {
    forget();
    telemetry.tell("hint.reset", {});
  },
  repair: () => go(repair(run!)),
  leave: () => go(leaveCamp(run!)),
  title: () => title(),
}, (kind, genes) => modelIcons([[kind, genes]])(kind, genes), () => ({ record, unsaved: losing(), knows, hinted: hinted(), touch: touching(), today: today(), difficulty: Number(readFlag("difficulty")) || 0, builder: BUILDER_IDS.find((b) => b === readFlag("builder")) ?? "gunner" }));

/** A daily run may be played again with the same seed, so nothing of the last mission may be left. */
function begin(next: Run) {
  journal = undefined;
  dropJournal();
  const open = run && !isOver(run) ? run : undefined;
  run = next;
  telemetry.begin(next, open);
  go(next.phase === "race" ? next : choose(next, 0));
}

/** Enters a run that has ended into the record. */
function count(ended: Run) {
  // Another tab may have finished a run since.
  record = loadRecord() ?? record;
  const settled = settle(record, ended, today());
  if (settled.record !== record) saveRecord((record = settled.record));
  return settled.run;
}

function go(next: Run) {
  const was = run!;
  run = count(next);
  saveRun(run);
  telemetry.step(was, run);
  enter();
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
  journal = restored ? saved : newJournal(mission);
  load(restored ?? new Game(mission));
  const again = saved?.mission === mission.id && !!saved.entries.length && !restored;
  telemetry.mission(restored ? "restored" : again ? "again" : "new");
  play();
  if (again) hud.toast("The game was updated. This mission restarts", true);
}

function play() {
  screens.hide();
  hud.hide(false);
  fit();
  view.camera.reset();
}

function title() {
  keep();
  pick(undefined);
  hud.hide(true);
  fit();
  screens.show("title", run);
}

/** Leaves an ended mission. */
function finish() {
  if (!run || !journal) {
    load(new Game(game.mission));
    return telemetry.mission("new");
  }
  journal = undefined;
  if (game.state.status === "won") writeFlag("trained", "yes");
  hud.hide(true);
  fit();
  pick(undefined);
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
    run = loadRun();
    title();
  }
});
addEventListener("pagehide", keep);
document.addEventListener("visibilitychange", () => document.hidden && keep());
setInterval(() => game.state.status === "wave" && !paused && !screens.open && keep(), 4000);

const unitAt = (p: Point): Tower | Drill | undefined => [...game.state.towers, ...game.state.drills].find((u) => u.x === p.x && u.y === p.y);
const selectedUnit = () => [...game.state.towers, ...game.state.drills].find((u) => u.id === selected);
const refusal = (t: Tool, p: Point) => (t === "drill" ? game.drillBlocked(p.x, p.y) : game.blocked(p.x, p.y));

function refresh() {
  if (tool) view.preview(tool, hover, !!hover && !refusal(tool, hover));
  else {
    view.preview(undefined);
    view.select(selectedUnit());
  }
}

function pick(next: Tool | undefined) {
  tool = next;
  if (touching()) hover = undefined;
  selected = undefined;
  refresh();
}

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
  refresh();
  return result;
}

/** Hints lead through the first mission, until it has been won once. */
const guided = () => !!journal && !!run?.first && run.act === 1 && run.column === 0;

/** What is explained now, and since when. */
let hint: Hint | undefined;
let since = 0;
let seen: Seen = { selected: false, read: [] };
/** Seconds after which a hint counts as read, though nobody pressed its button. */
const READING = 3;

function advise(now: number) {
  const away = screens.open || UPRIGHT.matches;
  const unit = selectedUnit();
  if (unit && "kind" in unit) seen.selected = true;
  seen.tool = tool;
  const next = journal && !away ? hintOf(game, seen, knows, { guided: guided(), touch: touching() }) : undefined;
  if (next?.topic !== hint?.topic) {
    // Whoever went on without the button has had the time to read it, or will see it again another time.
    if (hint && hint.topic !== "first" && !away && now - since > READING * 1000) learn(hint.topic);
    since = now;
  }
  if (next && next.topic !== "first" && !game.state.wave) seen.opened = next.topic;
  hint = next;
  if (hint) telemetry.hinted(hint.id, game.state.wave);
}

function heed({ id, topic, step, of }: Hint) {
  if (step === of) learn(topic);
  else seen.read.push(id);
}

function skipHint({ id, topic }: Hint) {
  telemetry.tell("hint.skip", { hint: id });
  learn(topic);
}

/** The place of some cells on the screen. */
function boxOf(cells: Point[]): Box {
  const { map } = game.mission;
  const corners = cells.flatMap(({ x, y }) => [-0.5, 0.5].flatMap((dx) => [-0.5, 0.5].map((dy) => view.project({ x: x + dx, y: y + dy }, cellHeight(map, x, y)))));
  const [xs, ys] = [corners.map((p) => p.x), corners.map((p) => p.y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

/** Gives the board the room the interface leaves. */
const fit = () => {
  view.resize(hud.insets());
  showcase?.resize();
};

function show() {
  const hidden = hud?.hidden ?? false;
  view?.dispose();
  hud?.dispose();
  view = new BoardView(board, game, QUALITY[level]);
  hud = new Hud(app, game, {
    command,
    pick,
    deselect: () => pick(undefined),
    pause,
    speed: faster,
    next: finish,
    place: () => hover && place(hover),
    whole: () => view.camera.reset(),
    heed,
    skip: skipHint,
    menu: title,
    sound: () => sound.toggle(),
    auto: toggleAuto,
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
  hud.hide(hidden);
  fit();
  // A new view knows nothing yet of what the player holds or has selected.
  refresh();
  Object.assign(window, { __xeno: { game, view, command, pick, enter, load, go, exhibit: () => showcase } });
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

/** The first wave of a mission waits for the player, and so does the first mission of all. */
const starting = () => auto && !guided() && !hint?.next && !paused && !screens.open && !document.hidden && !UPRIGHT.matches && game.state.status === "ready" && game.state.wave > 0;

function load(next: Game) {
  game = next;
  seen = { selected: false, read: [] };
  hint = undefined;
  tool = selected = undefined;
  paused = false;
  debt = 0;
  show();
}

const same = (a?: Point, b?: Point) => a?.x === b?.x && a?.y === b?.y;

function place(at: Point, again = false) {
  const result = command(tool === "drill" ? { type: "drill", ...at } : { type: "build", tower: tool!, ...at });
  if (result.ok && !again) pick(undefined);
}

/** Fingers cover what they touch: the first tap shows the tower on the cell, the second or the check mark builds it. */
function tap(at: Point | undefined) {
  hud.fold();
  const { map } = game.mission;
  if (!tool) {
    selected = at && unitAt(snap(map, at, (p) => !!unitAt(p)))?.id;
    return refresh();
  }
  if (!at) return;
  const t = tool;
  const cell = snap(map, at, (p) => !refusal(t, p), t === "drill" ? 1.5 : undefined);
  const why = refusal(t, cell);
  if (why) {
    telemetry.after(t === "drill" ? { type: "drill", ...cell } : { type: "build", tower: t, ...cell }, why);
    hud.refuse(why);
  }
  else if (same(cell, hover)) return place(cell);
  hover = cell;
  refresh();
}

bindBoard(board, {
  view: () => view,
  hover: (at) => {
    if (same(at, hover)) return;
    hover = at;
    if (tool) refresh();
  },
  click: (at, again) => {
    hud.fold();
    if (tool && at) return place(at, again);
    selected = at && unitAt(at)?.id;
    refresh();
  },
  tap,
  cancel: () => pick(undefined),
});

const held = new Set<string>();
addEventListener("keydown", (e) => {
  if (screens.open) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  held.add(e.code);
  if (e.repeat) return;
  // With Caps Lock on the same keys send capitals.
  const key = e.key.toLowerCase();
  const digit = Number(key);
  const next = toolsOf(game.mission)[digit - 1];
  if (next) return pick(tool === next ? undefined : next);
  if (e.code === "Space") {
    e.preventDefault();
    pause();
  } else if (e.key === "Escape") {
    hud.fold();
    pick(undefined);
  } else if (key === "i") hud.modifiers();
  else if (key === "n") command({ type: "wave" });
  else if (key === "x") faster();
  else if (key === "t" && !guided()) toggleAuto();
  else if (key === "enter" && hint?.next && !(e.target as Element).closest("button")) heed(hint);
  else if (key === "u" && selected) command({ type: "upgrade", id: selected });
  else if (key === "r") view.camera.reset();
  else if (key === "f") meter.hidden = !meter.hidden;
});
addEventListener("keyup", (e) => held.delete(e.code));
addEventListener("blur", () => held.clear());


function steer(dt: number) {
  const axis = (minus: string[], plus: string[]) => Number(plus.some((k) => held.has(k))) - Number(minus.some((k) => held.has(k)));
  const right = axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]);
  const down = axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]);
  if (right || down) view.camera.pan(right * dt * 12, down * dt * 12);
  const turn = axis(["KeyQ"], ["KeyE"]);
  if (turn) view.camera.turn(turn * dt * 1.6);
}

let last = performance.now();
const pace = new Pace();
/** The last sign of the player; without one a resting board draws fewer frames. */
let touched = last;
for (const type of ["pointermove", "pointerdown", "wheel", "keydown"]) addEventListener(type, () => (touched = performance.now()), { passive: true, capture: true });
const resting = (now: number) => !document.hasFocus() || (screens.open && (!showcase || now - touched > 2000)) || ((paused || game.state.status !== "wave") && now - touched > 2000 && !held.size);

const rates: number[] = [];
const meter = app.appendChild(Object.assign(document.createElement("div"), { className: "fps", hidden: !query.has("fps") }));

/** A single picture may fail and the next one go well; after this many in a row nothing moves any more. */
const FAILURES = 5;
let failed = 0;
function frame(now: number) {
  if (gone) return;
  requestAnimationFrame(frame);
  if (!pace.due(now, resting(now) ? IDLE_RATE : PLAY_RATE)) return;
  try {
    draw(now);
    failed = 0;
  } catch (error) {
    if (++failed === FAILURES) giveUp();
    throw error;
  }
}

/** The run is stored after every step and a mission every few seconds, so a reload goes on from there. */
function giveUp() {
  gone = true;
  sorry("Something went wrong. Reload the page to continue your run.", '<div class="main-ways"><button class="go" data-a="reload">Reload</button></div>');
  app.querySelector("button")!.onclick = () => location.reload();
}

function draw(now: number) {
  const real = Math.min(0.1, (now - last) / 1000);
  if (!meter.hidden) {
    rates.push(now - last);
    if (rates.length >= 30) {
      const ms = rates.reduce((a, b) => a + b) / rates.length;
      meter.textContent = `${Math.round(1000 / ms)} fps · worst ${Math.round(Math.max(...rates))} ms · ${level}`;
      rates.length = 0;
    }
  }
  if (game.state.status === "wave" && !paused && !screens.open) telemetry.frame(now - last);
  last = now;
  if (screens.open) view.camera.turn(CALM.matches ? 0 : real * 0.03);
  else steer(real);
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
      if (!selectedUnit()) refresh();
    }
  }
  if (!warned && losing() && !hud.hidden && !screens.open) {
    warned = true;
    hud.toast(UNSAVED, true, 6000);
  }
  if (showcase) showcase.render(real);
  else view.render(debt / STEP, dt, real);
  if (!ready) {
    ready = true;
    telemetry.tell("app.ready", { ms: Math.round(performance.now()), quality: level });
  }
  advise(now);
  hud.update({ hint, spotlight: hint?.cells?.length ? boxOf(hint.cells) : undefined, tool, selected: selectedUnit(), paused, speed, quality: level, auto, countdown: waited ? Math.max(1, Math.ceil(AUTO_DELAY - waited)) : undefined, sound: sound.volume, labels: tool === "drill" ? depositLabels() : tool ? groundLabels(tool) : [], zoomed: view.camera.moved, spot: tool && hover && touching() && !refusal(tool, hover) ? view.project(hover) : undefined });
}

/** Says now and then that a shot was resisted: often enough to be seen, never a rain of words. */
let said = 0;
function resisted(at: Point) {
  if (performance.now() - said < 2000) return;
  said = performance.now();
  hud.float(view.project(at, 0.8), "Resisted", "resisted");
}

/** While a drill is being placed, every free deposit says what it holds, and the chosen one how soon the drill has paid for itself. */
function depositLabels(): Label[] {
  const price = drillPrice(game.state);
  const seconds = Math.round(price / drillRate(game.mission, 1));
  return game.state.deposits
    .filter((d) => !game.drillBlocked(d.x, d.y))
    .map((d) => {
      const near = same(d, hover);
      // Away from the edges of the board, where the panels are.
      const below = d.y < game.mission.map.height / 2;
      return { at: view.project({ x: d.x, y: d.y + (below ? 0.6 : 0) }, below ? 0 : 0.75), near, below, text: near ? `${d.left} ore · ${d.left > price ? `pays off after ${seconds} s` : "less than the drill costs"}` : `${d.left} ore` };
    });
}

/** While a tower is in hand, the cells that would make it better say how, and the one below the pointer says it in full. */
function groundLabels(kind: TowerKind): Label[] {
  const { map, mods } = game.mission;
  const label = (p: Point, text: string, rest: Pick<Label, "near" | "boost">): Label => {
    const below = p.y < map.height / 2;
    return { at: view.project({ x: p.x, y: p.y + (below ? 0.6 : 0) }, cellHeight(map, p.x, p.y) + (below ? 0 : 0.5)), text, below, ...rest };
  };
  const under = hover && !refusal(kind, hover) ? groundOf(game.mission, { kind, ...hover }) : undefined;
  const labels = boostsFor(game, kind).filter(({ at }) => !(under && at.some((p) => same(p, hover)))).map(({ cell, at }) => {
    // One for all neighbours, at the cell in their middle.
    const off = (p: Point) => at.reduce((sum, o) => sum + dist(p, o), 0);
    return label(at.reduce((a, b) => (off(b) < off(a) ? b : a)), cellShort(cell, mods), { near: false, boost: "yes" });
  });
  return under ? [...labels, label(hover!, groundText(under, mods), { near: true, boost: under.helps ? "yes" : "no" })] : labels;
}

explainOnTap(app);
// A run that ended before there was a record counts too.
if (run) saveRun((run = count(run)));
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
const act = Number(query.get("act"));
if (act > 1 && ACTS[act - 1]) {
  // Testing: a run as this act usually finds it. Kept out of the way of the player's own run until a choice is made.
  run = { ...wayInto(act, Number(query.get("seed") ?? 1), { builder }), counted: {} };
  screens.show("run", run);
  hud.hide(true);
} else if (!single) title();
telemetry.start(record.runs.length, query.has("telemetry"));
if (single) telemetry.mission("new");
requestAnimationFrame(frame);

// The built game also works without a network. The page tells the worker what it has already loaded.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then(() => navigator.serviceWorker.ready)
    .then(({ active }) => active?.postMessage(performance.getEntriesByType("resource").map((e) => e.name)))
    .catch(() => {});
}
