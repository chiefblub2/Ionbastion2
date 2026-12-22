import "@fontsource/chakra-petch/latin-400.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "./style.css";
import "./ui/screens.css";
import { Sound } from "./audio/sound";
import { MISSIONS } from "./content/missions";
import { TOWER_KINDS } from "./content/towers";
import { modelIcons } from "./render/icons";
import { IDLE_RATE, PLAY_RATE, Pace } from "./render/pace";
import { QUALITY, type QualityLevel, loadQuality, saveQuality } from "./render/quality";
import { BoardView } from "./render/view";
import { type Journal, newJournal, replay } from "./run/journal";
import { type Run, choose, finishMission, leaveCamp, missionOf, newRun, repair, splice, takeRelic } from "./run/run";
import { loadJournal, loadRun, saveJournal, saveRun } from "./run/storage";
import { Game, STEP } from "./sim/game";
import type { Command, Drill, Point, Tower } from "./sim/types";
import { Hud, TOOLS, type Tool } from "./ui/hud";
import { Screens } from "./ui/screens";

const app = document.querySelector<HTMLElement>("#app")!;
const board = document.createElement("div");
board.className = "board";
app.append(board);

const query = new URLSearchParams(location.search);
/** `?mission=<id>` opens one mission outside any run, for scripts and testing. */
const single = MISSIONS.find((m) => m.id === query.get("mission"));
const sound = new Sound();
let run = loadRun();
let journal: Journal | undefined;
let level: QualityLevel = loadQuality();
let game: Game;
let view: BoardView;
let hud: Hud;
let tool: Tool | undefined;
let selected: number | undefined;
let hover: Point | undefined;
let paused = false;
let speed = 1;
let debt = 0;

const screens = new Screens(app, {
  start: () => {
    // The seed is the one place where chance enters; everything after follows from it.
    run = newRun(crypto.getRandomValues(new Uint32Array(1))[0]);
    go(choose(run, 0));
  },
  resume: () => enter(),
  choose: (lane) => go(choose(run!, lane)),
  relic: (relic) => go(takeRelic(run!, relic)),
  splice: (tower, genome) => go(splice(run!, tower, genome)),
  repair: () => go(repair(run!)),
  leave: () => go(leaveCamp(run!)),
  title: () => title(),
}, (kind, genome) => modelIcons(TOWER_KINDS.map((k) => [k, genome]))(kind, genome));

function go(next: Run) {
  run = next;
  saveRun(run);
  enter();
}

/** Shows whatever the run stands at. */
function enter() {
  if (run!.phase !== "mission") return screens.show("run", run);
  const mission = missionOf(run!);
  if (game?.mission.id === mission.id && journal && game.state.status !== "won" && game.state.status !== "lost") return play();
  const saved = loadJournal();
  const restored = saved && replay(mission, saved);
  journal = restored ? saved : newJournal(mission);
  load(restored ?? new Game(mission));
  play();
  if (saved?.mission === mission.id && saved.entries.length && !restored) hud.toast("The game was updated: this mission starts over", true);
}

function play() {
  view.camera.reset();
  screens.hide();
  hud.hide(false);
}

function title() {
  keep();
  pick(undefined);
  hud.hide(true);
  screens.show("title", run);
}

/** Leaves an ended mission. */
function finish() {
  if (!run || !journal) return load(new Game(game.mission));
  journal = undefined;
  hud.hide(true);
  pick(undefined);
  go(finishMission(run, game.state));
}

/** Stores the mission under way, so a reload picks it up at the same tick. */
function keep() {
  if (!journal) return;
  journal.tick = game.state.tick;
  journal.hash = game.hash();
  saveJournal(journal);
}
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
  selected = undefined;
  refresh();
}

function command(c: Command) {
  const tick = game.state.tick;
  const result = game.command(c);
  if (result.ok && journal) {
    journal.entries.push([tick, c]);
    keep();
  }
  if (!result.ok) hud.refuse(result.reason);
  refresh();
  return result;
}

function show() {
  view?.dispose();
  hud?.dispose();
  view = new BoardView(board, game, QUALITY[level]);
  hud = new Hud(app, game, {
    command,
    pick,
    deselect: () => pick(undefined),
    pause: () => void (paused = !paused),
    speed: () => void (speed = speed === 3 ? 1 : speed + 1),
    next: finish,
    menu: title,
    sound: () => sound.toggle(),
    quality: () => {
      level = level === "high" ? "low" : level === "low" ? "medium" : "high";
      saveQuality(level);
      show();
    },
  }, (t) => modelIcons(TOOLS.map((k) => [k, k === "drill" ? undefined : game.mission.hybrids?.[k]]))(t, t === "drill" ? undefined : game.mission.hybrids?.[t]), run?.column === 0 && !!journal);
  Object.assign(window, { __xeno: { game, view, command, pick, enter, load } });
}

function load(next: Game) {
  game = next;
  tool = selected = undefined;
  paused = false;
  debt = 0;
  show();
}

let drag: { x: number; y: number; button: number; moved: boolean } | undefined;
board.addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, y: e.clientY, button: e.button, moved: false };
  board.setPointerCapture(e.pointerId);
});
board.addEventListener("pointermove", (e) => {
  if (drag) {
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (drag.moved || Math.abs(dx) + Math.abs(dy) > 6) {
      if (drag.button === 2) view.camera.turn(-dx * 0.005);
      else view.camera.pan(-dx * 0.022, -dy * 0.028);
      Object.assign(drag, { x: e.clientX, y: e.clientY, moved: true });
    }
  }
  const at = view.pick(e.clientX, e.clientY);
  if (at?.x === hover?.x && at?.y === hover?.y) return;
  hover = at;
  if (tool) refresh();
});
board.addEventListener("pointerup", (e) => {
  const click = drag && !drag.moved;
  drag = undefined;
  if (!click) return;
  if (e.button === 2) return pick(undefined);
  if (e.button) return;
  const at = view.pick(e.clientX, e.clientY);
  if (tool && at) {
    const result = command(tool === "drill" ? { type: "drill", ...at } : { type: "build", tower: tool, ...at });
    if (result.ok && !e.shiftKey) pick(undefined);
    return;
  }
  selected = at && unitAt(at)?.id;
  refresh();
});
board.addEventListener("pointercancel", () => (drag = undefined));
board.addEventListener("contextmenu", (e) => e.preventDefault());
board.addEventListener("wheel", (e) => {
  e.preventDefault();
  view.camera.zoom(Math.exp(e.deltaY * 0.001));
}, { passive: false });

const held = new Set<string>();
addEventListener("keydown", (e) => {
  if (screens.open) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  held.add(e.code);
  if (e.repeat) return;
  const digit = Number(e.key);
  if (digit >= 1 && digit <= TOOLS.length) return pick(tool === TOOLS[digit - 1] ? undefined : TOOLS[digit - 1]);
  if (e.code === "Space") {
    e.preventDefault();
    paused = !paused;
  } else if (e.key === "Escape") pick(undefined);
  else if (e.key === "n") command({ type: "wave" });
  else if (e.key === "x") speed = speed === 3 ? 1 : speed + 1;
  else if (e.key === "u" && selected) command({ type: "upgrade", id: selected });
  else if (e.key === "r") view.camera.reset();
  else if (e.key === "f") meter.hidden = !meter.hidden;
});
addEventListener("keyup", (e) => held.delete(e.code));
addEventListener("blur", () => held.clear());
addEventListener("resize", () => view.resize());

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
const resting = (now: number) => !document.hasFocus() || screens.open || ((paused || game.state.status !== "wave") && now - touched > 2000 && !held.size);

const rates: number[] = [];
const meter = app.appendChild(Object.assign(document.createElement("div"), { className: "fps", hidden: !query.has("fps") }));

function frame(now: number) {
  requestAnimationFrame(frame);
  if (!pace.due(now, resting(now) ? IDLE_RATE : PLAY_RATE)) return;
  const real = Math.min(0.1, (now - last) / 1000);
  if (!meter.hidden) {
    rates.push(now - last);
    if (rates.length >= 30) {
      const ms = rates.reduce((a, b) => a + b) / rates.length;
      meter.textContent = `${Math.round(1000 / ms)} fps · worst ${Math.round(Math.max(...rates))} ms · ${level}`;
      rates.length = 0;
    }
  }
  last = now;
  if (screens.open) view.camera.turn(real * 0.03);
  else steer(real);
  const dt = paused || screens.open || game.state.status !== "wave" ? 0 : real * speed;
  debt += dt;
  while (debt >= STEP) {
    game.tick();
    debt -= STEP;
  }
  if (game.state.status !== "wave") debt = 0;
  const events = game.drain();
  view.consume(events);
  sound.play(events, game, paused, (at) => (view.project(at).x / board.clientWidth) * 2 - 1);
  for (const e of events) {
    if (e.type === "mine") hud.float(view.project(e.at, 0.9), `+${e.amount}`, e.kind);
    if (e.type === "wave-clear") hud.toast(`Wave ${e.wave} cleared`);
    if (e.type === "drill-lost") {
      hud.toast("Drill destroyed", true);
      if (!selectedUnit()) refresh();
    }
  }
  view.render(debt / STEP, dt, real);
  hud.update({ tool, selected: selectedUnit(), paused, speed, quality: level, sound: sound.volume });
}

load(new Game(single ?? MISSIONS[0]));
if (!single) title();
requestAnimationFrame(frame);
