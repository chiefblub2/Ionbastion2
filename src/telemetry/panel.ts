import "./panel.css";
import { version } from "../../package.json";
import { SCHEMA } from "./events";
import type { Entry } from "./layer";

/** `?telemetry`: shows the events as they happen and records them on this device, so a play test survives a reload and can be handed on as a file. */
const KEY = "xeno:telemetry";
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
function stored(): Recording {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? "") as Recording;
    if (old.schema === SCHEMA && Array.isArray(old.events)) return { ...old, version };
  } catch {
    // Nothing recorded yet, or nothing of use.
  }
  return empty();
}

const clock = (time: number) => new Date(time).toLocaleTimeString("en-GB");
function lineOf({ event, eventInfo: { time, input, ...info } }: Entry) {
  const line = document.createElement("li");
  const [when, name, what] = [document.createElement("i"), document.createElement("b"), document.createElement("span")];
  when.textContent = clock(time);
  name.textContent = event;
  what.textContent = JSON.stringify(info).slice(1, -1).replaceAll('"', "").replaceAll(",", ", ") + (input ? ` · ${input}` : "");
  line.append(when, name, what);
  return line;
}

export function openPanel(layer = globalThis.adobeDataLayer!) {
  let recording = stored();
  let full = false;
  let dirty = false;

  const root = document.createElement("div");
  root.className = "telemetry";
  root.innerHTML = '<button class="chip" aria-expanded="false"></button><section hidden><header><button class="save">Download</button><button class="clear">Clear</button></header><ol></ol></section>';
  document.body.append(root);
  const at = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const [chip, section, list] = [at(".chip"), at("section"), at("ol")];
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
      recording.events.push(e);
      dirty = true;
    }
    count();
  });

  chip.onclick = () => {
    section.hidden = !section.hidden;
    chip.setAttribute("aria-expanded", String(!section.hidden));
  };
  at(".clear").onclick = () => {
    recording = empty(layer.getState!());
    full = false;
    dirty = true;
    keep();
    list.replaceChildren();
    count();
  };
  at(".save").onclick = () => {
    const name = `xeno-telemetry-${new Date().toISOString().slice(0, 16).replace(":", "-")}.json`;
    const file = new File([JSON.stringify(recording, null, 1)], name, { type: "application/json" });
    // Phones pass files on instead of keeping them, and a game on the home screen cannot download at all.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {});
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
}
