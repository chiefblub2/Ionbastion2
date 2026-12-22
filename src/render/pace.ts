/** Frames per second while playing, and while nothing on the board needs more. Every frame costs power and heat. */
export const PLAY_RATE = 60;
export const IDLE_RATE = 30;

/** Thins out the screen's refresh, so a fast display does not double the work of the graphics chip. */
export class Pace {
  private next = 0;

  /** Whether the refresh at `now` (milliseconds) draws a frame. */
  due(now: number, rate: number) {
    // Timestamps jitter a little; a display at exactly this rate must not lose frames.
    if (now < this.next - 2) return false;
    const step = 1000 / rate;
    // Keeps the rhythm on displays whose rate is no multiple, and starts afresh after a gap.
    this.next = now > this.next + step ? now + step : this.next + step;
    return true;
  }
}
