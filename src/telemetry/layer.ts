import { Diagnostics } from "./diagnostics";
import { BY_ITSELF, type Context, type EventName, type Events, type Input, SCHEMA, weightOf } from "./events";

/** The data layer as every tool finds it on the page: an array until Adobe's library has loaded, which then takes over what is in it. */
interface DataLayer extends Array<unknown> {
  getState?: (path?: string) => unknown;
  addEventListener?: (type: string, handler: (e: Entry) => void, options?: { path?: string; scope?: "past" | "future" | "all" }) => void;
  removeEventListener?: (type: string, handler: (e: Entry) => void) => void;
}
declare global {
  var adobeDataLayer: DataLayer | undefined;
}
/** Which run and which attempt at a mission an event belongs to. */
export interface Belongs {
  runId?: string;
  missionInstanceId?: string;
  /** A mission or run opened by a switch in the address. */
  test?: true;
}
/** What every event says besides its details. */
export interface Meta extends Belongs {
  time: number;
  schemaVersion: number;
  /** One loading of the page. */
  sessionId: string;
  /** Counts the events of the page from 1 on. */
  sequence: number;
  /** `sessionId` and `sequence`: the same for the same event, however often it is delivered. */
  eventId: string;
  input?: Input;
}
/** One event as it lies in the data layer: details in `eventInfo`, and whatever changed of the state. */
export interface Entry {
  event: EventName;
  eventInfo: Meta & Record<string, unknown>;
  [state: string]: unknown;
}

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * What has to be merged into `old` to get `next`: Adobe's library merges objects, so whatever is gone has to be `null`. Lists are replaced as a whole.
 * With `all` also what has stayed the same.
 */
export function delta(old: Plain, next: Plain, all = false): Plain {
  const out: Plain = {};
  for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
    const [was, is] = [old[key], next[key]];
    if (is === undefined) {
      if (was !== undefined) out[key] = null;
    } else if (isPlain(was) && isPlain(is)) {
      const inner = delta(was, is, all);
      if (all || Object.keys(inner).length) out[key] = inner;
    } else if (all || JSON.stringify(was) !== JSON.stringify(is)) out[key] = is;
  }
  return out;
}

/** Everything that is in one of them. */
function union(a: Plain, b: Plain): Plain {
  const out = { ...a };
  for (const [key, is] of Object.entries(b)) {
    const was = a[key];
    out[key] = isPlain(was) && isPlain(is) ? union(was, is) : (is ?? was);
  }
  return out;
}

/** Events that may wait. */
export const CAPACITY = 256;
/** Events published in one go; the rest waits until the game has had its turn. */
export const BATCH = 64;
/** An event may set off another one through a tool that listens, and that one another. Whoever answers his own events comes to an end here. */
export const DEEPEST = 8;

interface Waiting {
  entry: Entry;
  state: Plain;
  /** How many events set each other off before this one. */
  depth: number;
}

/** Adds to a queue. In a full one the oldest of those that matter least makes room; gives back what was lost. */
export function squeeze<T>(queue: T[], item: T, weigh: (item: T) => number, capacity = CAPACITY): T | undefined {
  let lost: T | undefined;
  if (queue.length >= capacity) {
    const least = Math.min(...queue.map(weigh));
    if (weigh(item) < least) return item;
    [lost] = queue.splice(queue.findIndex((q) => weigh(q) === least), 1);
  }
  queue.push(item);
  return lost;
}

/**
 * The only way into the data layer, one for each loading of the page. Nothing here leaves the device: a tool has to be connected for that (`docs/data-layer.md`).
 * Whatever goes wrong, also inside a tool that listens, the game plays on.
 */
export class Publisher {
  private sequence = 0;
  private input?: Input;
  /** The state the data layer has. */
  private sent: Plain = {};
  /** After a failure: everything the data layer may have. */
  private doubt?: Plain;
  private layer?: DataLayer;
  private queue: Waiting[] = [];
  private busy = false;
  /** Of the event being published. */
  private depth = 0;
  /** Events were lost, so the next one brings the whole state. */
  private resync = false;
  private later?: ReturnType<typeof setTimeout>;

  /** `context`: the state to go with an event. */
  constructor(private context: () => Context, readonly sessionId: string, readonly diagnostics = new Diagnostics()) {}

  /** What the player used last. */
  handled(by: Input) {
    this.input = by;
  }

  track<K extends EventName>(event: K, info: Events[K], belongs: Belongs = {}) {
    try {
      const sequence = ++this.sequence;
      const depth = this.busy ? this.depth + 1 : 0;
      if (depth > DEEPEST) return this.lose(event);
      // Everything is noted now, also when the event has to wait. Copies: details may share lists with the game, and entries must stay as they were.
      const state = structuredClone(this.context()) as unknown as Plain;
      const details = structuredClone(info);
      const { input } = this;
      const meta: Meta = {
        time: Date.now(),
        schemaVersion: SCHEMA,
        sessionId: this.sessionId,
        sequence,
        eventId: `${this.sessionId}.${sequence}`,
        ...belongs,
        ...(input && !BY_ITSELF.has(event) && !("auto" in info && info.auto) && { input }),
      };
      const entry: Entry = { event, eventInfo: { ...meta, ...details } };
      this.diagnostics.inspect(entry);
      const lost = squeeze(this.queue, { entry, state, depth }, (w) => weightOf(w.entry.event));
      if (lost) this.lose(lost.entry.event);
    } catch (e) {
      console.warn("Telemetry", e);
    }
    // A tool may set off another event while it hears of one: that one waits, so all tools hear them in order.
    if (!this.busy) this.drain();
  }

  private lose(event: EventName) {
    this.resync = true;
    this.diagnostics.drop(event);
  }

  private drain() {
    this.busy = true;
    for (let n = 0; this.queue.length && n < BATCH; n++) this.publish(this.queue.shift()!);
    this.busy = false;
    if (!this.queue.length || this.later !== undefined) return;
    this.later = setTimeout(() => {
      this.later = undefined;
      this.drain();
    });
  }

  private publish({ entry, state, depth }: Waiting) {
    this.depth = depth;
    const layer = (globalThis.adobeDataLayer ??= []);
    if (layer !== this.layer) {
      this.layer = layer;
      this.sent = {};
      this.doubt = undefined;
    }
    const { doubt, resync } = this;
    this.resync = false;
    try {
      layer.push({ ...entry, ...structuredClone(delta(doubt ?? this.sent, state, !!doubt || resync)) });
      this.sent = state;
      this.doubt = undefined;
    } catch (e) {
      // Nobody knows whether the state has arrived. The event is not sent again, but the next one brings the whole state.
      this.doubt = union(doubt ?? this.sent, state);
      console.warn("Telemetry", e);
    }
  }
}

/** Loads Adobe's library, about 2 KB. It works through everything that has happened so far, so it may come late or not at all. */
export const openLayer = () => import("@adobe/adobe-client-data-layer/dist/adobe-client-data-layer.min.js").catch(() => undefined);
