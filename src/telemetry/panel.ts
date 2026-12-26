import "./panel.css";
import { version } from "../../package.json";
import { type Diagnostics, findingText } from "./diagnostics";
import { SCHEMA } from "./events";
import type { Entry } from "./layer";

/** `?telemetry`: shows the events as they happen and records them on this device, so a play test survives a reload and can be handed on as a file. */
const keyOf = (schema: number) => (schema === 1 ? "xeno:telemetry" : `xeno:telemetry-${schema}`);
const SHOWN = 150;

export interface Limits {
  events: number;
  /** Characters of the whole recording as it is stored, with the state it begins with. Browsers let a page keep about five million, and the saves of the game need their share. */
  size: number;
  /** Since the recording began. */
  days: number;
}
export const LIMITS: Limits = { events: 10_000, size: 2_000_000, days: 14 };
/** Why nothing more is recorded. */
type Stop = "events" | "size" | "storage";
const STOPS: Record<Stop, string> = { events: "event limit reached", size: "size limit reached", storage: "the browser has no more room" };
/** Kept free for the note that the recording has stopped. */
const NOTE = JSON.stringify({ stopped: "storage" }).length;

export interface Recording {
  game: "ion-bastion-2-xeno";
  schema: number;
  version: string;
  /** Milliseconds since 1970; absent in recordings of older versions. */
  started?: number;
  stopped?: Stop;
  /** The state before the first event. */
  state: unknown;
  events: Entry[];
}

/** What says where the player came from, and the words of an error, by schema: in the state (and with it in every entry), and in the details of an event. */
const PRIVATE: Record<number, { state: string[]; details: string[] }> = {
  1: { state: ["page", "campaign"], details: ["page", "campaign", "message"] },
  2: { state: ["page"], details: ["campaign", "message"] },
};
const without = (it: unknown, keys: string[]) => Object.fromEntries(Object.entries(it ?? {}).filter(([key]) => !keys.includes(key)));
function redactEntry(entry: Entry, schema: number): Entry {
  const { state, details } = PRIVATE[schema];
  return { ...without(entry, state), eventInfo: without(entry.eventInfo, details) } as Entry;
}
/** A copy without any of that. Schema and IDs stay as they are. */
export const redact = (recording: Recording): Recording => ({
  ...recording,
  state: without(recording.state, PRIVATE[recording.schema].state),
  events: recording.events.map((e) => redactEntry(e, recording.schema)),
});

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
function read(schema: number, store: Store): Recording | undefined {
  try {
    const old = JSON.parse(store.getItem(keyOf(schema)) ?? "") as Recording;
    if (old.schema === schema && Array.isArray(old.events)) return old;
  } catch {
    // Nothing recorded yet, or nothing of use.
  }
}

const startOf = ({ started, events }: Recording) => started ?? events[0]?.eventInfo?.time;
const isOld = (recording: Recording, { days }: Limits) => Date.now() - (startOf(recording) ?? Infinity) > days * 864e5;
/** Removes recordings of every version that have been here for too long. */
export function expire(limits = LIMITS, store: Store = localStorage) {
  for (let schema = 1; schema <= SCHEMA; schema++) {
    const old = read(schema, store);
    if (old && isOld(old, limits)) store.removeItem(keyOf(schema));
  }
}

/** Keeps the recording of this version. Every schema has one of its own, so none is mixed with another or lost with an update. */
export class Recorder {
  recording: Recording;
  private length = 0;
  private dirty = false;

  constructor(private limits = LIMITS, private store: Store = localStorage) {
    expire(limits, store);
    const mine = read(SCHEMA, store);
    // One of an older build may still hold what is left out now.
    this.recording = this.measured(mine ? redact({ ...mine, version }) : this.blank());
    this.dirty = !!mine;
  }

  /** Characters it takes when it is stored. */
  get size() {
    return this.length;
  }
  get stopped() {
    return this.recording.stopped;
  }

  add(e: Entry) {
    if (isOld(this.recording, this.limits)) this.clear();
    if (this.stopped) return;
    const entry = redactEntry(e, SCHEMA);
    const { events } = this.recording;
    const more = JSON.stringify(entry).length + Number(events.length > 0);
    if (events.length >= this.limits.events) return this.stop("events");
    if (this.length + more + NOTE > this.limits.size) return this.stop("size");
    events.push(entry);
    this.length += more;
    this.dirty = true;
  }

  /** Stores what is new. When that fails the last one that went well is still there. */
  keep() {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      this.store.setItem(keyOf(SCHEMA), JSON.stringify(this.recording));
    } catch {
      this.recording.stopped ??= "storage";
    }
  }

  /** Starts over from a state. */
  clear(state: unknown = {}) {
    this.recording = this.measured(redact(this.blank(state)));
    this.dirty = true;
    this.keep();
  }

  private blank = (state: unknown = {}): Recording => ({ game: "ion-bastion-2-xeno", schema: SCHEMA, version, started: Date.now(), state, events: [] });
  private measured(recording: Recording) {
    this.length = JSON.stringify(recording).length;
    return recording;
  }
  private stop(why: Stop) {
    this.recording.stopped = why;
    this.measured(this.recording);
    this.dirty = true;
  }
}

/** The file that leaves the page, by download or by the share menu of a phone. */
export function fileOf(recording: Recording) {
  const name = `xeno-telemetry-v${recording.schema}-${new Date().toISOString().slice(0, 16).replace(":", "-")}.json`;
  return new File([JSON.stringify(redact(recording), null, 1)], name, { type: "application/json" });
}
function download(recording: Recording) {
  const file = fileOf(recording);
  // Phones pass files on instead of keeping them, and a game on the home screen cannot download at all.
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {});
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

const clock = (time: number) => new Date(time).toLocaleTimeString("en-GB");
function lineOf({ event, eventInfo: { time, input, schemaVersion: _, sessionId: __, eventId: ___, ...info } }: Entry) {
  const line = document.createElement("li");
  const [when, name, what] = [document.createElement("i"), document.createElement("b"), document.createElement("span")];
  when.textContent = clock(time);
  name.textContent = event;
  what.textContent = JSON.stringify(info).slice(1, -1).replaceAll('"', "").replaceAll(",", ", ") + (input ? ` · ${input}` : "");
  line.append(when, name, what);
  return line;
}

const megabytes = (n: number) => `${(n / 1e6).toFixed(1)} MB`;

export function openPanel(diagnostics: Diagnostics, limits = LIMITS, layer = globalThis.adobeDataLayer!) {
  const recorder = new Recorder(limits);

  const root = document.createElement("div");
  root.className = "telemetry";
  root.innerHTML = '<button class="chip" aria-expanded="false"></button><section hidden><header><button class="save">Download</button><button class="clear">Clear</button></header><p class="room" role="status"></p><div class="old"></div><ul class="faults"></ul><ol></ol></section>';
  document.body.append(root);
  const at = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const [chip, section, list] = [at(".chip"), at("section"), at("ol")];
  for (let schema = 1; schema < SCHEMA; schema++) {
    const old = read(schema, localStorage);
    if (!old) continue;
    const row = document.createElement("p");
    row.innerHTML = `Version ${schema}: ${old.events.length} events <button>Download</button> <button>Delete</button>`;
    const [take, drop] = row.querySelectorAll("button");
    take.onclick = () => download(old);
    drop.onclick = () => {
      localStorage.removeItem(keyOf(schema));
      row.remove();
    };
    at(".old").append(row);
  }
  const count = () => {
    const { stopped, size, recording } = recorder;
    const n = recording.events.length;
    chip.textContent = `Telemetry · ${n}${stopped ? " · stopped" : ""}${diagnostics.found ? ` · ${diagnostics.found} faults` : ""}`;
    at(".room").textContent = `${n} of ${limits.events} events, ${megabytes(size)} of ${megabytes(limits.size)}. ${stopped ? `Stopped: ${STOPS[stopped]}. Download and clear.` : `Recording. Deleted after ${limits.days} days.`}`;
  };

  const keep = () => {
    recorder.keep();
    count();
  };
  setInterval(keep, 1000);
  addEventListener("pagehide", keep);

  const show = (e: Entry) => {
    list.prepend(lineOf(e));
    while (list.childElementCount > SHOWN) list.lastElementChild!.remove();
  };
  recorder.recording.events.slice(-SHOWN).forEach(show);
  layer.addEventListener!("adobeDataLayer:event", (e) => {
    show(e);
    recorder.add(e);
    count();
  });

  const warn = () => {
    const lines = [...diagnostics.findings.slice(-20).map(findingText), ...(diagnostics.dropped ? [`${diagnostics.dropped} events dropped: too many at once`] : [])];
    at(".faults").replaceChildren(...lines.map((text) => Object.assign(document.createElement("li"), { textContent: text })));
    count();
  };
  diagnostics.changed = warn;
  warn();

  chip.onclick = () => {
    section.hidden = !section.hidden;
    chip.setAttribute("aria-expanded", String(!section.hidden));
  };
  at(".clear").onclick = () => {
    recorder.clear(layer.getState!());
    list.replaceChildren();
    count();
  };
  at(".save").onclick = () => download(recorder.recording);
}
