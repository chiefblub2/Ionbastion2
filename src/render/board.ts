import type { Game } from "../sim/game";
import type { Beats } from "./beats";
import type { Effects } from "./fx";
import type { Bars } from "./overlay";

/** What everybody who draws on the board shares. */
export interface Board {
  readonly game: Game;
  readonly fx: Effects;
  readonly bars: Bars;
  /** Beats of the fight, which stop with it. */
  readonly beats: Beats;
  /** Seconds of the fight so far. */
  time: number;
}
