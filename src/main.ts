import "@fontsource/chakra-petch/latin-400.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "./style.css";
import "./ui/screens.css";
import "./ui/workshop.css";
import "./ui/phone.css";
import { Advisor } from "./advisor";
import { Sound } from "./audio/sound";
import { Cockpit } from "./cockpit";
import { ACTS } from "./content/act";
import { BUILDER_IDS } from "./content/builders";
import { HOMES, PLACES, stageOf, stagesOf } from "./content/races";
import { Hand } from "./hand";
import { bindBoard } from "./input";
import { Keyboard } from "./keyboard";
import { Loop } from "./loop";
import { keepOffline } from "./offline";
import { Play } from "./play";
import { modelIcons } from "./render/icons";
import { device } from "./render/stage";
import { KEPT_RUNS, dailySeed } from "./run/record";
import { type Run, buyPart, choose, chooseRace, fitPart, gather, leaveCamp, newRun, renewOffers, repair, splice, takeRelic } from "./run/run";
import { wayInto } from "./run/sample";
import { forget, hinted, knows, learn, losing, pendingRuns, readFlag, untrained, writeFlag } from "./run/storage";
import { Session, today } from "./session";
import { Game } from "./sim/game";
import { newId } from "./telemetry/id";
import { Telemetry, harmless } from "./telemetry/telemetry";
import { CALM, COMPACT, UPRIGHT, explainOnTap, touching, watchNotch } from "./ui/device";
import { type Tool, toolsOf } from "./ui/hud";
import { type Action, Keymap } from "./ui/keymap";
import { Screens } from "./ui/screens";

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
const act = Number(query.get("act"));
/** Testing: a run as this act usually finds it. */
const trial: Run | undefined = act > 1 && ACTS[act - 1] ? { ...wayInto(act, Number(query.get("seed") ?? 1), { builder }), counted: {}, runId: newId(), test: true } : undefined;

/** Whether the first picture was drawn, and whether the game had to stop for good. */
let ready = false;
let gone = false;
let halt = () => {};

/** Fills the data layer (`docs/data-layer.md`); nothing leaves the device. */
const telemetry = harmless(() => new Telemetry(() => ({ game: play.game, run: session.mine, quality: cockpit.level, test: session.alone }), query));
// Only what breaks in the game itself, not in an extension of the browser.
addEventListener("error", (e) => {
  if (!e.filename.startsWith(location.origin)) return;
  telemetry.error(e.error ?? e.message);
  if (!ready && !gone) giveUp();
});
addEventListener("unhandledrejection", (e) => String(e.reason?.stack).includes(location.origin) && telemetry.error(e.reason));

const keymap = new Keymap(readFlag("keys"), (text) => {
  writeFlag("keys", text);
  cockpit.hud.keys();
});
const play: Play = new Play(telemetry, {
  loaded: () => {
    advisor.reset();
    hand.empty();
    cockpit.show();
  },
  done: (tick, c) => session.note(tick, c),
  answered: (c, result) => {
    if (!result.ok) cockpit.hud.refuse(result.reason);
    // What the tower in hand does was said when it was picked up.
    else if ((c.type === "build" || c.type === "drill") && !play.paused) cockpit.hud.quiet();
    hand.refresh();
  },
});
const session: Session = new Session(play, telemetry, {
  show: (screen, run) => screens.show(screen, run),
  play: () => {
    screens.hide();
    cockpit.hide(false);
    cockpit.view.camera.reset();
  },
  leave: () => {
    hand.pick(undefined);
    cockpit.hide(true);
  },
  away: () => screens.open,
  held: () => cockpit.hud.toast(touching() ? "Paused. Tap ▶ to continue" : `Paused. Press ${keymap.label("pause")} to continue`, false, Infinity),
  restarted: () => cockpit.hud.toast("The game was updated. This mission restarts", true),
  changed: () => screens.update(session.mine),
}, { single: !!single, trial });
const cockpit: Cockpit = new Cockpit(app, keymap, telemetry, {
  game: () => play.game,
  about: () => session.about,
  shown: () => {
    hand.refresh();
    Object.assign(window, { __xeno: {
      game: play.game, view: cockpit.view, command: play.command.bind(play), pick: (tool?: Tool) => hand.pick(tool), enter: () => session.enter(),
      load: (next: Game) => play.load(next), go: (run: Run) => session.go(run), exhibit: () => cockpit.showcase,
    } });
  },
  command: (c) => play.command(c),
  pick: (tool) => hand.pick(tool),
  deselect: () => hand.pick(undefined),
  pause,
  speed: () => play.faster(),
  next: () => session.finish(),
  place: () => hand.confirm(),
  heed: (hint) => advisor.heed(hint),
  skip: (hint) => advisor.skip(hint),
  menu: () => session.title(),
  sound: () => sound.toggle(),
  auto: () => play.toggleAuto(),
});
// The landing counts even when the graphics below fail.
telemetry.start(Math.min(KEPT_RUNS, session.results.record.runs.length + pendingRuns().length), !!session.run, query.has("telemetry"));

try {
  device();
} catch (error) {
  gone = true;
  sorry("The game can't start because 3D graphics (WebGL) are not available. Turn on hardware acceleration in your browser settings, update your browser, or try another one.");
  telemetry.fail(error, "WEBGL_UNAVAILABLE", "graphics_init");
  keepOffline("blocked");
  throw error;
}
app.append(cockpit.board);
const sound = new Sound();
const advisor = new Advisor(telemetry);
const hand = new Hand({
  game: () => play.game,
  view: () => cockpit.view,
  touching,
  command: (c) => play.command(c),
  refused: (c, why) => {
    telemetry.after(c, why);
    cockpit.hud.refuse(why);
  },
});
const keyboard = new Keyboard(keymap, () => !screens.open, press);
const loop = new Loop({
  draw,
  resting: (still) => (screens.open && (still || !cockpit.showcase)) || (still && !play.running && !keyboard.busy),
  note: () => cockpit.level,
  giveUp,
});
halt = () => loop.stop();

/** The run the player has a choice in, and the step it takes with it. */
const step = (next: (run: Run) => Run) => session.go(next(session.run!));
const screens = new Screens(app, {
  start: (difficulty, builder) => {
    writeFlag("difficulty", String(difficulty));
    writeFlag("builder", builder);
    // The seed is the one place where chance enters; everything after follows from it.
    session.begin(newRun(crypto.getRandomValues(new Uint32Array(1))[0], { first: untrained(session.run), difficulty, builder }));
  },
  daily: (builder) => {
    writeFlag("builder", builder);
    session.begin(newRun(dailySeed(today()), { daily: today(), builder }));
  },
  viewBuilder: (builder, daily) => telemetry.tell("builder.view", { builder, offered: BUILDER_IDS, daily }),
  race: (race) => {
    step((run) => chooseRace(run, race));
    // The first act begins with a single mission and nothing to spend.
    if (session.run!.act === 1) step((run) => choose(run, 0));
  },
  copy: (text) => Promise.resolve(navigator.clipboard?.writeText(`${text}\n${location.origin}${location.pathname}`)).then(() => !!navigator.clipboard, () => false),
  resume: () => session.resume(),
  choose: (lane) => step((run) => choose(run, lane)),
  relic: (relic) => step((run) => takeRelic(run, relic)),
  renew: () => step(renewOffers),
  retry: () => void session.results.balance(),
  splice: (tower, genome) => {
    learn("shop");
    step((run) => splice(run, tower, genome));
  },
  buy: (tower, part) => {
    learn("shop");
    step((run) => buyPart(run, tower, part));
  },
  fit: (tower, part) => step((run) => fitPart(run, tower, part)),
  gather: (genome) => step((run) => gather(run, genome)),
  preview: (tower, option, affordable) => telemetry.tell("workshop.preview", { tower, option, affordable }),
  exhibit: cockpit.exhibit,
  turn: (by) => cockpit.showcase?.turn(by),
  hinted: (id) => telemetry.hinted(id),
  learn,
  skip: advisor.skip,
  again: () => {
    forget();
    telemetry.tell("hint.reset", {});
  },
  keymap,
  repair: () => step(repair),
  leave: () => step(leaveCamp),
  title: () => session.title(),
}, (kind, genes) => modelIcons([[kind, genes]])(kind, genes), () => ({
  record: session.results.record,
  saving: session.results.saving,
  unsaved: losing(),
  knows,
  hinted: hinted(),
  touch: touching(),
  today: today(),
  difficulty: Number(readFlag("difficulty")) || 0,
  builder: BUILDER_IDS.find((b) => b === readFlag("builder")) ?? "gunner",
}));

session.watch();

function pause() {
  play.pause();
  if (!play.paused) cockpit.hud.quiet();
}

bindBoard(cockpit.board, {
  view: () => cockpit.view,
  hover: (at) => hand.point(at),
  click: (at, again) => {
    cockpit.hud.fold();
    hand.click(at, again);
  },
  tap: (at) => {
    cockpit.hud.fold();
    hand.tap(at);
  },
  cancel: () => hand.pick(undefined),
});

function press(action: Action | "escape", e: KeyboardEvent) {
  const { hint } = advisor;
  const { hud, view } = cockpit;
  /** The next cell; the first one is where the hint points. */
  const walk = (right: number, down: number) => {
    // From now on the player is on the board and no longer on a button.
    (document.activeElement as HTMLElement | null)?.blur();
    hand.step(right, down, hint?.cells?.[0]);
  };
  if (action.startsWith("tool")) {
    const next = toolsOf(play.game.mission)[Number(action.slice(4)) - 1];
    return hand.pick(hand.tool === next ? undefined : next);
  }
  switch (action) {
    case "escape":
      hud.fold();
      return hand.pick(undefined);
    case "pause":
      return pause();
    case "wave":
      return void play.command({ type: "wave" });
    case "speed":
      return play.faster();
    case "auto":
      return session.guided ? undefined : play.toggleAuto();
    case "mods":
      return hud.modifiers();
    case "slim":
      return COMPACT.matches ? undefined : cockpit.toggleSlim();
    case "meter":
      return void (loop.meter.hidden = !loop.meter.hidden);
    case "cellUp":
      return walk(0, -1);
    case "cellDown":
      return walk(0, 1);
    case "cellLeft":
      return walk(-1, 0);
    case "cellRight":
      return walk(1, 0);
    case "place":
      return hint?.next && !hand.aims ? advisor.heed(hint) : hand.enter(e.shiftKey);
    case "upgrade":
    case "sell":
    case "repair":
    case "priority":
      return hand.selected && hud.press(action);
    case "reset":
      return view.camera.reset();
  }
}

/** The run is stored after every step and a mission every few seconds, so a reload goes on from there. */
function giveUp() {
  gone = true;
  halt();
  if (!ready) keepOffline("failed");
  sorry("Something went wrong. Reload the page to continue your run.", '<div class="main-ways"><button class="go" data-a="reload">Reload</button></div>');
  app.querySelector("button")!.onclick = () => location.reload();
}

/** One picture: first the game goes on, then everybody shows and tells what has happened. */
function draw(now: number, passed: number) {
  const { game } = play;
  const { hud, view, board, showcase } = cockpit;
  const real = Math.min(0.1, passed / 1000);
  const away = screens.open;
  if (play.running && !away) telemetry.frame(passed);
  if (away) view.camera.turn(CALM.matches ? 0 : real * 0.03);
  else keyboard.steer(view.camera, real);
  const waits = play.paused || (UPRIGHT.matches && !hud.hidden);
  const { events, dt, unasked } = play.advance(real, { waits, away, free: !session.guided && !advisor.hint?.next && !document.hidden && !UPRIGHT.matches });
  telemetry.read(events, unasked);
  telemetry.see(away ? screens.name : "mission", screens.auto);
  view.consume(events);
  sound.play(events, game, waits, (at) => (view.project(at).x / board.clientWidth) * 2 - 1);
  cockpit.announce(events);
  if (events.some((e) => e.type === "drill-lost") && !hand.selected) hand.refresh();
  if (!away) cockpit.warn();
  if (showcase) showcase.render(real);
  else view.render(play.between, dt, real);
  if (!ready) {
    ready = true;
    telemetry.tell("app.ready", { ms: Math.round(performance.now()), quality: cockpit.level });
    keepOffline("ok");
  }
  const { hint } = advisor.look(now, game, hand, { on: session.inMission, away: away || UPRIGHT.matches, guided: session.guided });
  hud.update({
    hint,
    spotlight: hint?.cells?.length ? view.box(hint.cells) : undefined,
    tool: hand.tool,
    selected: hand.selected,
    paused: play.paused,
    speed: play.speed,
    quality: cockpit.level,
    auto: play.auto,
    countdown: play.countdown,
    sound: sound.volume,
    labels: hand.labels(),
    zoomed: view.camera.moved,
    spot: hand.spot(),
  });
}

loop.meter.hidden = !query.has("fps");
app.append(loop.meter);
explainOnTap(app);
play.load(new Game(single ?? stagesOf(1)[0]));
new ResizeObserver(cockpit.fit).observe(cockpit.board);
watchNotch(cockpit.fit);
// Safari zooms the page with two fingers unless every such gesture is refused.
for (const type of ["gesturestart", "gesturechange"]) addEventListener(type, (e) => e.preventDefault(), { passive: false });
// Phones take the graphics chip away from pages in the background; starting over is the reliable way back.
cockpit.board.querySelector("canvas")!.addEventListener("webglcontextrestored", () => {
  session.keep();
  location.reload();
});
if (trial) {
  screens.show("run", trial);
  cockpit.hud.hide(true);
} else if (!single) session.title();
if (single) telemetry.mission("new", newId());
loop.start();
void session.results.balance();
