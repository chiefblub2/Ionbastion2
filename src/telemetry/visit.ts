import type { Genome } from "../sim/types";
import type { ScreenName } from "./events";
import type { Tracked } from "./snapshot";

const seconds = (ms: number) => Math.round(ms / 100) / 10;

/** Follows the way of the player through the screens. Times in milliseconds. */
export class Visit {
  name: ScreenName = "title";
  private from?: ScreenName;
  private since = 0;
  private hiddenAt?: number;
  /** What was done in the workshop since it was opened. */
  private shop = { previews: 0, bought: 0 };

  constructor(private track: (...event: Tracked) => void) {}

  /** Tells what the player sees now; only a change counts. `auto` is a workshop that opened by itself. */
  see(name: ScreenName, now: number, genomes?: Record<Genome, number>, auto = false) {
    if (this.from === name) return;
    const { from } = this;
    const spent = seconds(now - this.since);
    this.name = this.from = name;
    this.since = now;
    if (from === "workshop") this.track("workshop.close", { seconds: spent, ...this.shop });
    this.track("screen.view", { screen: name, ...(from && { from }), seconds: from ? spent : 0 });
    if (name !== "workshop") return;
    this.shop = { previews: 0, bought: 0 };
    this.track("workshop.open", { screen: from ?? "title", auto, genomes: genomes ?? { chitin: 0, spore: 0, synapse: 0 } });
  }

  /** Notes what happens in the workshop, for its summary. */
  note(event: Tracked[0]) {
    if (event === "workshop.preview") this.shop.previews++;
    if (event === "part.buy" || event === "mutation.buy") this.shop.bought++;
  }

  /** The page goes into the background, or the player leaves; browsers may report that twice. */
  hide(now: number) {
    if (this.hiddenAt !== undefined) return;
    this.hiddenAt = now;
    this.track("session.pause", { screen: this.name, seconds: seconds(now - this.since) });
  }
  show(now: number) {
    if (this.hiddenAt === undefined) return;
    const away = now - this.hiddenAt;
    this.hiddenAt = undefined;
    // Time away is not time spent on a screen.
    this.since += away;
    this.track("session.resume", { screen: this.name, seconds: seconds(away) });
  }
}
