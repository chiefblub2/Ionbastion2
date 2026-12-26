import "./panel.css";
import { version } from "../../package.json";
import { SCHEMA } from "./events";
import type { Entry } from "./layer";

/** `?telemetry`: shows the events as they happen and records them on this device, so a play test survives a reload and can be handed on as a file. */
const keyOf = (schema: number) => (schema === 1 ? "xeno:telemetry" : `xeno:telemetry-${schema}`);
/** Every schema has a recording of its own, so none is mixed with another or lost with an update. */
const KEY = keyOf(SCHEMA);
/** Enough for several whole runs, and within what browsers let a page keep. */
const MOST = 10000;
const SHOWN = 150;

export interface Recording {
  game: "ion-bastion-2-xeno";
  schema: number;
  version: string;
  /** The state before the first event. */
  state: unknown;
  events: Entry[];
}

const empty = (state: unknown = {}): Recording => ({ game: "ion-bastion-2-xeno", schema: SCHEMA, version, state, events: [] });
function read(schema: number): Recording | undefined {
  try {
    const old = JSON.parse(localStorage.getItem(keyOf(schema)) ?? "") as Recording;
    if (old.schema === schema && Array.isArray(old.events)) return old;
  } catch {
    // Nothing recorded yet, or nothing of use.
  }
}

/** What a recording keeps of a state or an event: not where the player came from, nor the words of an error. */
export function clean<T>(it: T): T {
  const { page: _, ...rest } = it as Record<string, unknown>;
  if (!rest.eventInfo) return rest as T;
  const { campaign: __, message: ___, ...eventInfo } = rest.eventInfo as Record<string, unknown>;
  return { ...rest, eventInfo } as T;
}

function download(recording: Recording) {
  const name = `xeno-telemetry-v${recording.schema}-${new Date().toISOString().slice(0, 16).replace(":", "-")}.json`;
  const file = new File([JSON.stringify(recording, null, 1)], name, { type: "application/json" });
  // Phones pass files on instead of keeping them, and a game on the home screen cannot download at all.
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {});
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: name });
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

export function openPanel(layer = globalThis.adobeDataLayer!) {
  const mine = read(SCHEMA);
  let recording: Recording = mine ? { ...mine, version } : empty();
  let full = false;
  let dirty = false;

  const root = document.createElement("div");
  root.className = "telemetry";
  root.innerHTML = '<button class="chip" aria-expanded="false"></button><section hidden><header><button class="save">Download</button><button class="clear">Clear</button></header><div class="old"></div><ol></ol></section>';
  document.body.append(root);
  const at = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const [chip, section, list] = [at(".chip"), at("section"), at("ol")];
  for (let schema = 1; schema < SCHEMA; schema++) {
    const old = read(schema);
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
  const count = () => void (chip.textContent = `Telemetry · ${full ? "full, download and clear" : recording.events.length}`);

  const keep = () => {
    if (!dirty) return;
    dirty = false;
    try {
      localStorage.setItem(KEY, JSON.stringify(recording));
    } catch {
      full = true;
      count();
    }
  };
  setInterval(keep, 1000);
  addEventListener("pagehide", keep);

  const show = (e: Entry) => {
    list.prepend(lineOf(e));
    while (list.childElementCount > SHOWN) list.lastElementChild!.remove();
  };
  recording.events.slice(-SHOWN).forEach(show);
  count();
  layer.addEventListener!("adobeDataLayer:event", (e) => {
    show(e);
    full ||= recording.events.length >= MOST;
    if (!full) {
      recording.events.push(clean(e));
      dirty = true;
    }
    count();
  });

  chip.onclick = () => {
    section.hidden = !section.hidden;
    chip.setAttribute("aria-expanded", String(!section.hidden));
  };
  at(".clear").onclick = () => {
    recording = empty(clean(layer.getState!()));
    full = false;
    dirty = true;
    keep();
    list.replaceChildren();
    count();
  };
  at(".save").onclick = () => download(recording);
}
