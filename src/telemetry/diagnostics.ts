import { type EventName, SCHEMA, inMission, inRun } from "./events";
import type { Entry } from "./layer";

/** Something wrong with an event: where, but never what stands there. */
export interface Fault {
  /** Such as `eventInfo.towers[0].level`. */
  path: string;
  problem: "missing" | "invalid" | "unknown";
}
export interface Finding {
  event: EventName;
  sequence: number;
  faults: Fault[];
}

const isText = (v: unknown) => typeof v === "string" && v.length > 0;
/** What every event needs so it can be told apart and counted once; cheap enough to look at always. */
export function envelopeFaults({ event, eventInfo }: Entry): Fault[] {
  if (typeof eventInfo !== "object" || eventInfo === null) return [{ path: "eventInfo", problem: eventInfo === undefined ? "missing" : "invalid" }];
  const { time, schemaVersion, sessionId, sequence, eventId, runId, missionInstanceId, test } = eventInfo;
  const out: Fault[] = [];
  const need = (name: string, value: unknown, sound: boolean) => sound || out.push({ path: name, problem: value === undefined ? "missing" : "invalid" });
  need("event", event, isText(event));
  need("eventInfo.time", time, Number.isFinite(time));
  need("eventInfo.schemaVersion", schemaVersion, schemaVersion === SCHEMA);
  need("eventInfo.sessionId", sessionId, isText(sessionId));
  need("eventInfo.sequence", sequence, Number.isInteger(sequence) && sequence >= 1);
  need("eventInfo.eventId", eventId, eventId === `${sessionId}.${sequence}`);
  if (!isText(event)) return out;
  if (inRun(event) && !test) need("eventInfo.runId", runId, isText(runId));
  if (inMission(event)) need("eventInfo.missionInstanceId", missionInstanceId, isText(missionInstanceId));
  return out;
}

export const findingText = ({ event, sequence, faults }: Finding) => `#${sequence} ${event}: ${faults.map((f) => `${f.path} ${f.problem}`).join(", ")}`;

/** Findings kept, and those said on the console. */
const KEPT = 100;
const SAID = 20;
/** Events that wait for the full check while it is loading. */
const WAITING = 256;

/** Notes on this device what is wrong with events. It only reads finished entries and never publishes anything itself, so it cannot go round in circles. */
export class Diagnostics {
  readonly findings: Finding[] = [];
  /** All findings so far, and events nobody will hear of because too many came at once. */
  found = 0;
  dropped = 0;
  /** Called after a change. */
  changed?: () => void;
  private check?: (entry: Entry) => Fault[];
  private waiting?: Entry[];

  inspect(entry: Entry) {
    try {
      this.note(entry, this.check ? this.check(entry) : envelopeFaults(entry));
      if (this.waiting && this.waiting.length < WAITING) this.waiting.push(entry);
    } catch (e) {
      console.warn("Telemetry", e);
    }
  }

  /** From now on every detail is checked. Until `load` has brought the check the events wait for it. */
  async thorough(load: () => Promise<{ check: (entry: Entry) => Fault[] }>) {
    this.waiting = [];
    const { check } = await load();
    const { waiting } = this;
    this.waiting = undefined;
    this.check = check;
    // What was wrong with the envelope has been noted.
    for (const entry of waiting) if (!envelopeFaults(entry).length) this.note(entry, check(entry));
  }

  drop(event: EventName) {
    if (!this.dropped++) console.warn("Telemetry", `too many events at once, dropped ${event}`);
    this.changed?.();
  }

  private note({ event, eventInfo }: Entry, faults: Fault[]) {
    if (!faults.length) return;
    const finding = { event, sequence: eventInfo?.sequence, faults };
    this.findings.push(finding);
    if (this.findings.length > KEPT) this.findings.shift();
    if (this.found++ < SAID) console.warn("Telemetry", findingText(finding));
    this.changed?.();
  }
}
