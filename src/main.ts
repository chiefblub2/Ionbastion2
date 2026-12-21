import "@fontsource/chakra-petch/latin-400.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "./style.css";
import { MISSIONS } from "./content/missions";
import { modelIcons } from "./render/icons";
import { QUALITY, type QualityLevel, loadQuality, saveQuality } from "./render/quality";
import { BoardView } from "./render/view";
import { Game, STEP } from "./sim/game";
import type { Command, Drill, Mission, Point, Tower } from "./sim/types";
import { Hud, TOOLS, type Tool } from "./ui/hud";

const app = document.querySelector<HTMLElement>("#app")!;
const board = document.createElement("div");
board.className = "board";
app.append(board);

const icons = modelIcons(TOOLS);
const query = new URLSearchParams(location.search);
let mission = MISSIONS.find((m) => m.id === query.get("mission")) ?? MISSIONS[0];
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
  const result = game.command(c);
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
    restart: start,
    next: () => load(MISSIONS[MISSIONS.indexOf(mission) + 1]),
    mission: (id) => load(MISSIONS.find((m) => m.id === id) ?? mission),
    quality: () => {
      level = level === "high" ? "low" : level === "low" ? "medium" : "high";
      saveQuality(level);
      show();
    },
  }, icons);
  Object.assign(window, { __xeno: { game, view, command, pick } });
}

function load(next: Mission) {
  mission = next;
  start();
}

function start() {
  game = new Game(mission);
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
const rates: number[] = [];
const meter = app.appendChild(Object.assign(document.createElement("div"), { className: "fps", hidden: !query.has("fps") }));

function frame(now: number) {
  requestAnimationFrame(frame);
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
  steer(real);
  const dt = paused || game.state.status !== "wave" ? 0 : real * speed;
  debt += dt;
  while (debt >= STEP) {
    game.tick();
    debt -= STEP;
  }
  if (game.state.status !== "wave") debt = 0;
  const events = game.drain();
  view.consume(events);
  for (const e of events) {
    if (e.type === "mine") hud.float(view.project(e.at, 0.9), `+${e.amount}`, e.kind);
    if (e.type === "wave-clear") hud.toast(`Wave ${e.wave} cleared`);
    if (e.type === "drill-lost") {
      hud.toast("Drill destroyed", true);
      if (!selectedUnit()) refresh();
    }
  }
  view.render(debt / STEP, dt, real);
  hud.update({ tool, selected: selectedUnit(), paused, speed, quality: level });
}

start();
requestAnimationFrame(frame);
