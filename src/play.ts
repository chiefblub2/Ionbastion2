import { readFlag, writeFlag } from "./run/storage";
import { type Game, STEP } from "./sim/game";
import type { Command, GameEvent, Result } from "./sim/types";
import type { Telemetry } from "./telemetry/telemetry";

/** Seconds a pause between two waves lasts when they start by themselves. */
const AUTO_DELAY = 5;

export interface PlayActions {
  /** Another mission is on the board. */
  loaded: () => void;
  /** A command was carried out at this tick. */
  done: (tick: number, c: Command) => void;
  /** What came of a command, whoever gave it. */
  answered: (c: Command, result: Result) => void;
}

export interface Moment {
  /** Whether time stands still: the player has paused, or cannot see the board. */
  waits: boolean;
  /** Whether a menu covers the board. */
  away: boolean;
  /** Whether nothing the player should see first keeps the next wave from starting by itself. */
  free: boolean;
}

/** The mission on the board and its clock: every command goes through here, and `advance` turns real time into ticks. Knows neither the run nor the interface. */
export class Play {
  /** There from the first `load` on. */
  game!: Game;
  paused = false;
  speed = 1;
  /** Whether waves start by themselves. */
  auto = readFlag("auto") === "on";
  /** Seconds of game that are due but do not fill a tick yet. */
  private debt = 0;
  /** How long this pause between two waves has lasted. */
  private waited = 0;

  constructor(private telemetry: Pick<Telemetry, "before" | "after" | "pause" | "speed">, private on: PlayActions) {}

  load(next: Game) {
    this.game = next;
    this.paused = false;
    this.debt = 0;
    this.on.loaded();
  }

  command(c: Command): Result {
    const { tick } = this.game.state;
    this.telemetry.before(c);
    const result = this.game.command(c);
    if (result.ok) this.on.done(tick, c);
    this.telemetry.after(c, result.ok ? undefined : result.reason);
    this.on.answered(c, result);
    return result;
  }

  pause() {
    this.paused = !this.paused;
    this.telemetry.pause(this.paused);
  }
  faster() {
    this.speed = this.speed === 3 ? 1 : this.speed + 1;
    this.telemetry.speed(this.speed);
  }
  toggleAuto() {
    this.auto = !this.auto;
    writeFlag("auto", this.auto ? "on" : "off");
  }

  /** Whether a wave is on its way and the clock runs. */
  get running() {
    return !this.paused && this.game.state.status === "wave";
  }
  /** Seconds until the next wave starts by itself, while it is about to. */
  get countdown() {
    return this.waited ? Math.max(1, Math.ceil(AUTO_DELAY - this.waited)) : undefined;
  }
  /** How far the picture is between two ticks. */
  get between() {
    return this.debt / STEP;
  }

  /** Once per picture, `real` seconds after the last one. `dt`: how much of the game that was; `unasked`: whether a wave has started that the player did not call. */
  advance(real: number, { waits, away, free }: Moment): { events: GameEvent[]; dt: number; unasked: boolean } {
    const { game } = this;
    // The first wave of a mission waits for the player.
    const due = this.auto && free && !away && !this.paused && game.state.status === "ready" && game.state.wave > 0;
    this.waited = due ? this.waited + real : 0;
    const unasked = this.waited >= AUTO_DELAY;
    if (unasked) this.command({ type: "wave" });
    const dt = waits || away || game.state.status !== "wave" ? 0 : real * this.speed;
    this.debt += dt;
    while (this.debt >= STEP) {
      game.tick();
      this.debt -= STEP;
    }
    if (game.state.status !== "wave") this.debt = 0;
    return { events: game.drain(), dt, unasked };
  }
}
