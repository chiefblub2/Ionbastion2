import { hash01 } from "./noise";

/** Beats per second. */
const RATE = 60;

/**
 * Whatever effects do now and then, such as a spark or a puff of dust, is decided per beat and never per picture: the board
 * then looks the same at 30 and at 60 pictures a second and at every game speed.
 */
export class Beats {
  private time = 0;
  private last = 0;
  private now = 0;

  /** Once per picture, with the seconds since the one before. */
  advance(dt: number) {
    this.time += dt;
    this.last = this.now;
    this.now = Math.floor(this.time * RATE);
  }

  /** Runs `act` for every beat since the last picture that falls into `share` (0 to 1); `id` and `what` keep the dice apart. `ago`: seconds since that beat. */
  each(share: number, id: number, what: number, act: (ago: number, beat: number) => void) {
    for (let beat = this.last + 1; beat <= this.now; beat++) if (hash01(beat, id, what) < share) act(this.time - beat / RATE, beat);
  }
}
