import { BY_ITSELF, type Context, type EventName, type Events, type Input } from "./events";

/** The data layer as every tool finds it on the page: an array until Adobe's library has loaded, which then takes over what is in it. */
interface DataLayer extends Array<unknown> {
  getState?: (path?: string) => unknown;
  addEventListener?: (type: string, handler: (e: Entry) => void, options?: { path?: string; scope?: "past" | "future" | "all" }) => void;
}
declare global {
  var adobeDataLayer: DataLayer | undefined;
}
/** One event as it lies in the data layer: details in `eventInfo`, and whatever changed of the state. */
export interface Entry {
  event: EventName;
  eventInfo: { time: number; input?: Input } & Record<string, unknown>;
  [state: string]: unknown;
}

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === "object" && v !== null && !Array.isArray(v);

/** What has to be merged into `old` to get `next`: Adobe's library merges objects, so whatever is gone has to be `null`. Lists are replaced as a whole. */
export function delta(old: Plain, next: Plain): Plain {
  const out: Plain = {};
  for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
    const [was, is] = [old[key], next[key]];
    if (is === undefined) {
      if (was !== undefined) out[key] = null;
    } else if (isPlain(was) && isPlain(is)) {
      const inner = delta(was, is);
      if (Object.keys(inner).length) out[key] = inner;
    } else if (JSON.stringify(was) !== JSON.stringify(is)) out[key] = is;
  }
  return out;
}

let context: () => Context | undefined = () => undefined;
let sent: Plain = {};
let input: Input | undefined;

/** Where the state comes from. */
export const describe = (from: typeof context) => void (context = from);
/** What the player used last. */
export const handled = (by: Input) => void (input = by);

/**
 * The only way into the data layer. Nothing here leaves the device: a tool has to be connected for that (`docs/data-layer.md`).
 * Whatever goes wrong, also inside a tool that listens, the game plays on.
 */
export function track<K extends EventName>(event: K, info: Events[K]) {
  try {
    const layer = (globalThis.adobeDataLayer ??= []);
    // A copy: details may share lists with the game, and entries must stay as they were.
    const now = structuredClone(context() ?? {}) as Plain;
    const state = delta(sent, now);
    sent = now;
    layer.push({ event, eventInfo: { time: Date.now(), ...(input && !BY_ITSELF.has(event) && !("auto" in info && info.auto) && { input }), ...structuredClone(info) }, ...state });
  } catch (e) {
    console.warn("Telemetry", e);
  }
}

/** Loads Adobe's library, about 2 KB. It works through everything that has happened so far, so it may come late or not at all. */
export const openLayer = () => import("@adobe/adobe-client-data-layer/dist/adobe-client-data-layer.min.js").catch(() => undefined);
