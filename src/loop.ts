import { IDLE_RATE, PLAY_RATE, Pace } from "./render/pace";

/** A single picture may fail and the next one go well; after this many in a row nothing moves any more. */
const FAILURES = 5;
/** Milliseconds without a sign of the player after which a resting board draws fewer pictures. */
const IDLE = 2000;

export interface LoopActions {
  /** Draws a picture. `passed`: milliseconds since the last one. */
  draw: (now: number, passed: number) => void;
  /** Whether nothing on the screen needs many pictures a second, given that the player has been still for a while or not. */
  resting: (still: boolean) => boolean;
  /** Said on the frame meter. */
  note: () => string;
  giveUp: () => void;
}

/** Asks for one picture after the other until the game has to stop for good. */
export class Loop {
  readonly meter = Object.assign(document.createElement("div"), { className: "fps" });
  private rates: number[] = [];
  private last = performance.now();
  private touched = this.last;
  private pace = new Pace();
  private failed = 0;
  private stopped = false;

  constructor(private on: LoopActions) {
    for (const type of ["pointermove", "pointerdown", "wheel", "keydown"]) addEventListener(type, () => (this.touched = performance.now()), { passive: true, capture: true });
  }

  start() {
    requestAnimationFrame(this.frame);
  }
  stop() {
    this.stopped = true;
  }

  private frame = (now: number) => {
    if (this.stopped) return;
    requestAnimationFrame(this.frame);
    if (!this.pace.due(now, !document.hasFocus() || this.on.resting(now - this.touched > IDLE) ? IDLE_RATE : PLAY_RATE)) return;
    const passed = now - this.last;
    this.last = now;
    if (!this.meter.hidden) this.measure(passed);
    try {
      this.on.draw(now, passed);
      this.failed = 0;
    } catch (error) {
      if (++this.failed === FAILURES) this.on.giveUp();
      throw error;
    }
  };

  private measure(passed: number) {
    this.rates.push(passed);
    if (this.rates.length < 30) return;
    const ms = this.rates.reduce((a, b) => a + b) / this.rates.length;
    this.meter.textContent = `${Math.round(1000 / ms)} fps · worst ${Math.round(Math.max(...this.rates))} ms · ${this.on.note()}`;
    this.rates.length = 0;
  }
}
