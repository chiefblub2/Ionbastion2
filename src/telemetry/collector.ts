import type { EventName } from "./events";
import { weightOf } from "./events";
import { type Entry, squeeze } from "./layer";

/**
 * Connects a tool that sends events to somebody. The game itself connects none: the data layer is filled for this page alone, and nothing leaves the device
 * until somebody makes a `Collector` and the player agrees (`docs/data-layer.md`).
 */
export interface Outbound {
  event: EventName;
  eventInfo: Entry["eventInfo"];
  /** Where the page was opened; only with `session.start`. */
  page?: unknown;
  /** The state right after the event, without `page`; absent for events from before the player agreed, because nobody noted it then. */
  state?: Record<string, unknown>;
}
/**
 * Which events from before the player agreed are sent as well:
 * `none` (what happens from now on), `landing` (also `session.start` with its campaign and page), `all`.
 * It holds for the first time only. After a withdrawal nothing from before the next agreement is ever sent.
 */
export type History = "none" | "landing" | "all";

export interface Collecting {
  history: History;
  /** Sends one event and fails when it did not arrive. `signal` ends the transfer when the player withdraws. The address of the page must not go along (`referrerPolicy: "no-referrer"`). */
  send: (out: Outbound, signal: AbortSignal) => Promise<unknown>;
  /** Milliseconds before the second and third try. */
  retries?: number[];
}

const EVENT = "adobeDataLayer:event";
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });

export class Collector {
  /** Of the agreement that holds now. */
  private agreed?: AbortController;
  private detach = () => {};
  /** Whether the player has agreed before. */
  private before = false;
  /** The last event taken, so none is taken twice. */
  private last = 0;

  constructor(private options: Collecting) {}

  get active() {
    return !!this.agreed;
  }

  /** The player agrees. Asking again changes nothing. */
  grant() {
    if (this.agreed) return;
    const { signal } = (this.agreed = new AbortController());
    const history = this.before ? "none" : this.options.history;
    this.before = true;
    const take = this.line(signal);
    const past = ({ event, eventInfo, page }: Entry) => take({ event, eventInfo, ...(event === "session.start" && { page }) });
    const live = (e: Entry) => {
      const { page: _, ...state } = globalThis.adobeDataLayer!.getState!() as Record<string, unknown>;
      take({ event: e.event, eventInfo: e.eventInfo, ...(e.event === "session.start" && { page: e.page }), state });
    };
    // Adobe's library calls it at once, or, when it is still on its way, in the place where it stands among the events.
    (globalThis.adobeDataLayer ??= []).push((layer: NonNullable<typeof adobeDataLayer>) => {
      if (signal.aborted) return;
      if (history !== "none") layer.addEventListener!(history === "all" ? EVENT : "session.start", past, { scope: "past" });
      layer.addEventListener!(EVENT, live, { scope: "future" });
      this.detach = () => layer.removeEventListener!(EVENT, live);
    });
  }

  /** The player withdraws: nothing is heard any more, transfers under way end, and what still waited is forgotten. */
  withdraw() {
    this.detach();
    this.detach = () => {};
    this.agreed?.abort();
    this.agreed = undefined;
  }

  /** Sends one event after the other. Belongs to one agreement and ends with it. */
  private line(signal: AbortSignal) {
    const { send, retries = [1000, 5000] } = this.options;
    const waiting: Outbound[] = [];
    let busy = false;
    const deliver = async (out: Outbound) => {
      for (const pause of [...retries, undefined]) {
        try {
          return void (await send(out, signal));
        } catch {
          if (pause === undefined || signal.aborted) return;
          await wait(pause, signal);
          if (signal.aborted) return;
        }
      }
    };
    return (out: Outbound) => {
      // Other tools put their own events there.
      const { schemaVersion, sequence } = out.eventInfo ?? {};
      if (signal.aborted || !schemaVersion || !(sequence > this.last)) return;
      this.last = sequence;
      squeeze(waiting, structuredClone(out), (o) => weightOf(o.event));
      if (busy) return;
      busy = true;
      void (async () => {
        while (waiting.length && !signal.aborted) await deliver(waiting.shift()!);
        busy = false;
      })();
    };
  }
}
