import { version } from "../../package.json";
import type { QualityLevel } from "../render/quality";
import type { Run } from "../run/run";
import type { Game } from "../sim/game";
import type { Command, GameEvent, Refusal } from "../sim/types";
import { readCampaign } from "./campaign";
import { type Context, GENERAL, OUTSIDE, SCHEMA, type ScreenName } from "./events";
import { Frames } from "./frames";
import { newId } from "./id";
import { type Belongs, Publisher, openLayer } from "./layer";
import { readPage } from "./page";
import { Battle, type Tracked, commandEvent, missionContext, missionStart, momentOf, noteBefore, refusalEvent, runContext, runEvents } from "./snapshot";
import { Visit } from "./visit";

/** What the page tells about itself whenever an event needs it. */
interface Page {
  game: Game;
  run?: Run;
  quality: QualityLevel;
  /** Whether the mission was opened by itself with a switch in the address. */
  test: boolean;
}
const MAX_ERRORS = 5;
const standing = ({ act, column, log, phase }: Run) => ({ act, column, missions: log.length, phase });

/** Puts what happens in the game into the data layer. The game only calls it and never waits for it or asks it anything. */
export class Telemetry {
  readonly visit = new Visit((...event) => this.tell(...event));
  private battle?: Battle;
  private noted?: ReturnType<typeof noteBefore>;
  /** Holds for the whole mission, and takes a while to find out. */
  private place?: Context["mission"];
  /** ID of this attempt at the mission. */
  private attempt?: string;
  /** Read once: the address belongs to the loading of the page. */
  private landing = readPage(location.href, document.referrer);
  private campaign = readCampaign(location.search);
  private publisher: Publisher;
  private frames = new Frames();
  private hint?: string;
  private errors = new Set<string>();

  constructor(private page: () => Page) {
    this.publisher = new Publisher(() => {
      const { run, quality } = page();
      return { app: { version, screen: this.visit.name, quality }, ...(this.landing && { page: this.landing }), ...(run && { run: runContext(run) }), ...(this.place && { mission: this.place }) };
    }, newId());
    const phase = { capture: true, passive: true };
    addEventListener("pointerdown", (e) => this.publisher.handled(e.pointerType === "mouse" ? "mouse" : "touch"), phase);
    addEventListener("keydown", () => this.publisher.handled("key"), phase);
    // First of all, so the event names the screen the button was on.
    document.querySelector("#app")!.addEventListener("click", (e) => this.click(e.target as HTMLElement), phase);
    document.addEventListener("visibilitychange", () => (document.hidden ? this.away() : this.visit.show(performance.now())));
    addEventListener("pagehide", () => this.away());
    addEventListener("pageshow", () => !document.hidden && this.visit.show(performance.now()));
  }

  tell(...event: Tracked) {
    this.visit.note(event[0]);
    this.publish(event, this.belongs(event[0]));
  }
  private publish(event: Tracked, belongs: Belongs) {
    // The pair belongs together, which the type of `track` cannot see.
    this.publisher.track(...(event as ["game.speed", never]), belongs);
  }
  private belongs(event: Tracked[0]): Belongs {
    const { run, test } = this.page();
    if (test) return { ...(this.attempt && { missionInstanceId: this.attempt }), test };
    if (GENERAL.has(event) && OUTSIDE.has(this.visit.name)) return {};
    return { ...(run?.runId && { runId: run.runId }), ...(this.attempt && { missionInstanceId: this.attempt }), ...(run?.test && { test: true }) };
  }

  /** `finished` runs so far, `open` whether one can be continued; `panel` shows the events on the page. */
  start(finished: number, open: boolean, panel: boolean) {
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    this.tell("session.start", {
      schema: SCHEMA,
      version,
      returning: finished > 0 || open,
      runs: finished,
      reload: entry?.type === "reload",
      installed: matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches,
      width: innerWidth,
      height: innerHeight,
      pixelRatio: devicePixelRatio,
      touch: matchMedia("(pointer: coarse)").matches,
      calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
      quality: this.page().quality,
      ...(this.campaign && { campaign: this.campaign }),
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

  see(name: ScreenName, auto = false) {
    this.visit.see(name, performance.now(), this.page().run?.genomes, auto);
  }

  /** A run is given up for a new one. Told while it is still the run of the page. `attempt`: the mission it was in the middle of. */
  abandon(run: Run, attempt?: string) {
    this.publish(["run.abandon", { ...standing(run), core: run.core }], { ...this.belongs("run.abandon"), ...(attempt && { missionInstanceId: attempt }) });
    this.leave();
  }
  begin(next: Run) {
    this.tell("run.start", { seed: next.seed, builder: next.builder, difficulty: next.difficulty ?? 0, daily: !!next.daily, first: !!next.first });
  }
  resume(run: Run) {
    this.tell("run.resume", standing(run));
  }
  step(was: Run, is: Run) {
    // Scripts set a run without one before it.
    if (was) for (const e of runEvents(was, is)) this.tell(...e);
  }

  /** A mission opens; one that goes on after a reload has been announced before. */
  mission(how: "new" | "again" | "restored", attempt: string) {
    const { game, run } = this.page();
    this.attempt = attempt;
    this.battle = new Battle(game, performance.now() / 1000);
    this.place = missionContext(game, run);
    this.hint = undefined;
    if (how !== "restored") this.tell(...missionStart(game, run, how === "again"));
  }
  /** A command: what it is about is noted before it changes that, and told after, or why it was refused. */
  before(c: Command) {
    this.noted = noteBefore(this.page().game, c);
  }
  after(c: Command, refused?: Refusal) {
    const { game } = this.page();
    const event = refused ? refusalEvent(game, c, refused) : this.noted && commandEvent(game, c, this.noted);
    if (event) this.tell(...event);
  }

  leave() {
    this.battle = this.place = this.attempt = undefined;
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
  /** `wave` only for hints of a mission. */
  hinted(hint: string, wave?: number) {
    if (hint === this.hint) return;
    this.hint = hint;
    this.tell("hint.show", { hint, ...(wave !== undefined && { wave }) });
  }

  /** What broke and where, without addresses. */
  error(error: unknown) {
    const { message = String(error), stack = "" } = (error ?? {}) as Partial<Error>;
    const at = stack.match(/[\w.-]+\.[jt]s(?:\?[^:\s]*)?:\d+:\d+/)?.[0].replace(/\?[^:]*/, "");
    // The same one may come with every picture.
    const key = `${message} ${at}`;
    if (this.errors.has(key) || this.errors.size >= MAX_ERRORS) return;
    this.errors.add(key);
    this.tell("app.error", { message: message.replace(/\w+:\/\/\S+/g, "…").slice(0, 200), ...(at && { at }) });
  }
}

/** The same object, but nothing that fails in it reaches the caller: the game goes on without its data layer. */
export function harmless<T extends object>(it: T): T {
  return new Proxy(it, {
    get(target, name) {
      const member = Reflect.get(target, name, target);
      if (typeof member !== "function") return member;
      return (...given: unknown[]) => {
        try {
          return member.apply(target, given);
        } catch (error) {
          console.error("Telemetry failed", error);
        }
      };
    },
  });
}
