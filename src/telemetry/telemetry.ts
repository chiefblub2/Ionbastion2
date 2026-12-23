import { version } from "../../package.json";
import type { QualityLevel } from "../render/quality";
import type { Run } from "../run/run";
import type { Game } from "../sim/game";
import type { GameEvent } from "../sim/types";
import type { ScreenName } from "./events";
import { SCHEMA } from "./events";
import { Frames } from "./frames";
import { describe, handled, openLayer, track } from "./layer";
import { Battle, type Tracked, missionContext, missionStart, momentOf, runContext, runEvents } from "./snapshot";
import { Visit } from "./visit";

/** What the page tells about itself whenever an event needs it. */
interface Page {
  game: Game;
  run?: Run;
  quality: QualityLevel;
}
const MAX_ERRORS = 5;
const standing = ({ act, column, log, phase }: Run) => ({ act, column, missions: log.length, phase });

/** Puts what happens in the game into the data layer. The game only calls it and never waits for it or asks it anything. */
export class Telemetry {
  readonly visit = new Visit((...event) => this.tell(...event));
  private battle?: Battle;
  private frames = new Frames();
  private hint?: string;
  private errors = 0;

  constructor(private page: () => Page) {
    describe(() => {
      const { game, run, quality } = page();
      return { app: { version, screen: this.visit.name, quality }, ...(run && { run: runContext(run) }), ...(this.battle && { mission: missionContext(game, run) }) };
    });
    const phase = { capture: true, passive: true };
    addEventListener("pointerdown", (e) => handled(e.pointerType === "mouse" ? "mouse" : "touch"), phase);
    addEventListener("keydown", () => handled("key"), phase);
    // First of all, so the event names the screen the button was on.
    document.querySelector("#app")!.addEventListener("click", (e) => this.click(e.target as HTMLElement), phase);
    document.addEventListener("visibilitychange", () => (document.hidden ? this.away() : this.visit.show(performance.now())));
    addEventListener("pagehide", () => this.away());
    addEventListener("pageshow", () => !document.hidden && this.visit.show(performance.now()));
  }

  tell(...event: Tracked) {
    this.visit.note(event[0]);
    // The pair belongs together, which the type of `track` cannot see.
    track(...(event as ["game.speed", never]));
  }

  /** `finished` runs so far; `panel` shows the events on the page. */
  start(finished: number, panel: boolean) {
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    this.tell("session.start", {
      schema: SCHEMA,
      version,
      returning: finished > 0 || !!this.page().run,
      runs: finished,
      reload: entry?.type === "reload",
      installed: matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches,
      width: innerWidth,
      height: innerHeight,
      pixelRatio: devicePixelRatio,
      touch: matchMedia("(pointer: coarse)").matches,
      calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
      quality: this.page().quality,
    });
    void openLayer().then((library) => library && panel && import("./panel").then((p) => p.openPanel()));
  }

  private click(on: HTMLElement) {
    const button = on.closest<HTMLElement>("button, [data-a]");
    if (!button) return;
    const { a, id: _, t: __, ...rest } = button.dataset;
    const [first] = Object.entries(rest);
    this.tell("ui.click", { button: a ?? (first ? first.join(":") : "other"), screen: this.visit.name });
  }

  private away() {
    this.performance();
    this.visit.hide(performance.now());
  }

  see(name: ScreenName) {
    this.visit.see(name, performance.now(), this.page().run?.genomes);
  }

  /** A run begins, `open` is the one given up for it. */
  begin(next: Run, open?: Run) {
    if (open) this.tell("run.abandon", { ...standing(open), core: open.core });
    this.battle = undefined;
    this.tell("run.start", { seed: next.seed, difficulty: next.difficulty ?? 0, daily: !!next.daily, first: !!next.first });
  }
  resume(run: Run) {
    this.tell("run.resume", standing(run));
  }
  step(was: Run, is: Run) {
    for (const e of runEvents(was, is)) this.tell(...e);
  }

  /** A mission opens; one that goes on after a reload has been announced before. */
  mission(how: "new" | "again" | "restored") {
    const { game, run } = this.page();
    this.battle = new Battle(game, performance.now() / 1000);
    this.hint = undefined;
    if (how !== "restored") this.tell(...missionStart(game, run, how === "again"));
  }
  leave() {
    this.battle = undefined;
  }

  /** What happened in the mission since the last picture. */
  read(events: GameEvent[], auto: boolean) {
    for (const e of this.battle?.read(events, performance.now() / 1000, auto) ?? []) {
      this.tell(...e);
      if (e[0] === "mission.end") this.performance();
    }
  }
  /** Notes how long a picture of a running wave took. */
  frame(ms: number) {
    const { aliens, towers } = this.page().game.state;
    this.frames.add(ms, aliens.length, towers.length);
  }
  performance() {
    const sum = this.frames.take();
    if (sum) this.tell("performance.summary", { quality: this.page().quality, ...sum });
  }

  pause(paused: boolean) {
    this.tell("game.pause", { ...momentOf(this.page().game), paused });
  }
  speed(speed: number) {
    this.tell("game.speed", { ...momentOf(this.page().game), speed });
  }
  hinted(hint: string) {
    if (hint === this.hint) return;
    this.hint = hint;
    this.tell("hint.show", { hint, wave: this.page().game.state.wave });
  }

  /** What broke and where, without addresses. */
  error(error: unknown) {
    if (++this.errors > MAX_ERRORS) return;
    const { message = String(error), stack = "" } = (error ?? {}) as Partial<Error>;
    const at = stack.match(/[\w.-]+\.[jt]s(?:\?[^:\s]*)?:\d+:\d+/)?.[0].replace(/\?[^:]*/, "");
    this.tell("app.error", { message: message.replace(/\w+:\/\/\S+/g, "…").slice(0, 200), ...(at && { at }) });
  }
}
