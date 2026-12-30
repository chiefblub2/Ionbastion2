import { stagesOf } from "../content/races";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GENOME_KINDS } from "../content/genomes";
import { type Run, buyPart, choose, finishMission, fitPart, gather, leaveCamp, splice, takeRelic } from "../run/run";
import { onPaper, homeRun } from "../run/sample";
import { loadRun, losing, saveRun } from "../run/storage";
import { Game } from "../sim/game";
import type { Command, GameEvent } from "../sim/types";
import { type Context, type Events, SCHEMA } from "./events";
import { Frames } from "./frames";
import { readCampaign } from "./campaign";
import { EVENTS, check, detailsOf, isMoment } from "./contract";
import { BATCH, CAPACITY, DEEPEST, type Entry, Publisher, delta } from "./layer";
import { Collector, type Collecting, type Outbound } from "./collector";
import { TITLE, readPage } from "./page";
import { Diagnostics, findingText } from "./diagnostics";
import { LIMITS, Recorder, type Recording, fileOf } from "./panel";
import { Battle, type Tracked, commandEvent, noteBefore, refusalEvent, runContext, runEvents } from "./snapshot";
import { Telemetry, harmless } from "./telemetry";
import { Visit } from "./visit";

/** Real events of a mission or run fulfil their contract. */
const sound = (events: Tracked[]) => {
  const { publisher } = open();
  globalThis.adobeDataLayer = [];
  for (const e of events) publisher.track(...(e as ["game.speed", never]), { runId: "R", missionInstanceId: "M" });
  expect((adobeDataLayer as Entry[]).flatMap((e) => check(e))).toEqual([]);
  return events;
};
const names = (events: Tracked[]) => sound(events).map(([name]) => name);
const only = <K extends Tracked[0]>(events: Tracked[], name: K) => events.filter((e) => e[0] === name).map((e) => e[1] as Events[K]);

const ADOBE = readFileSync("node_modules/@adobe/adobe-client-data-layer/dist/adobe-client-data-layer.min.js", "utf8");
/** The real library on an empty data layer. */
function adobe() {
  globalThis.adobeDataLayer ??= [];
  // A module would only run once.
  new Function(ADOBE)();
  return globalThis.adobeDataLayer!;
}
/** A page with a state to change at will. */
function open(state: object = {}, sessionId = "S1") {
  const page = { state };
  const publisher = new Publisher(() => page.state as Context, sessionId);
  return Object.assign(page, { hint: (hint: string) => publisher.track("hint.show", { hint }), publisher });
}
const hints = (entries: unknown[]) => (entries as Entry[]).map((e) => e.eventInfo.hint);

beforeEach(() => void vi.stubGlobal("window", globalThis));
afterEach(() => {
  globalThis.adobeDataLayer = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("only what changed of the state goes along, and what is gone is null", () => {
  expect(delta({ a: 1, b: { c: 1, d: [1, 2] } }, { a: 1, b: { d: [1] } })).toEqual({ b: { c: null, d: [1] } });
  expect(delta({ a: { b: 1 } }, { a: { b: 1 } })).toEqual({});
  expect(delta({ run: { seed: 1 } }, {})).toEqual({ run: null });
});

test("Adobe's library takes over what happened before it was there and keeps the state", () => {
  const run = runContext(homeRun(5));
  const page = open({ run });
  page.hint("a");
  const layer = adobe();
  page.state = { run: { ...run, relics: ["stockpile"], mutations: { railgun: "chitin-1" } } };
  page.hint("b");
  page.state = { run: { ...run, relics: [], mutations: {} } };
  page.hint("c");
  const heard: Entry[] = [];
  layer.addEventListener!("adobeDataLayer:event", (e) => void heard.push(e));
  expect(hints(heard)).toEqual(["a", "b", "c"]);
  expect(layer.getState!("run")).toEqual(run);
});

test("every event says which page it comes from and in what order", () => {
  vi.spyOn(Date, "now").mockReturnValue(5);
  const [one, two] = [open(), open({}, "S2")];
  one.hint("a");
  one.publisher.track("hint.show", { hint: "b" }, { runId: "R1", missionInstanceId: "M1" });
  two.hint("c");
  const entries = adobeDataLayer as Entry[];
  expect(entries.map((e) => e.eventInfo.eventId)).toEqual(["S1.1", "S1.2", "S2.1"]);
  expect(entries[0].eventInfo).toEqual({ time: 5, schemaVersion: SCHEMA, sessionId: "S1", sequence: 1, eventId: "S1.1", hint: "a" });
  expect(entries[1].eventInfo).toMatchObject({ runId: "R1", missionInstanceId: "M1" });
});

test("a tool that breaks costs one event, but never the state or the game", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const page = open({ run: { core: 20 }, mission: { map: "a" } });
  const layer = adobe();
  page.hint("a");
  layer.push({ other: "tool" });
  const push = layer.push;
  layer.push = () => { throw new Error("tool"); };
  page.state = { run: { core: 7 }, mission: { map: "a", boss: true } };
  expect(() => page.hint("b")).not.toThrow();
  expect(warn).toHaveBeenCalled();
  layer.push = push;
  page.state = { run: { core: 7 } };
  page.hint("c");
  expect(layer.getState!()).toEqual({ run: { core: 7 }, other: "tool" });
  // This time the state has arrived before a listener breaks.
  layer.addEventListener!("hint.show", () => { throw new Error("listener"); }, { scope: "future" });
  page.state = { run: { core: 5 }, mission: { map: "b" } };
  page.hint("d");
  page.state = { run: { core: 5 } };
  page.hint("e");
  expect(layer.getState!()).toEqual({ run: { core: 5 }, other: "tool" });
  // The one that failed is not sent again.
  expect(hints(layer.filter((e) => (e as Entry).event))).toEqual(["a", "c"]);
});

test("an event set off by another one waits for its turn, and none can go on for ever", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const page = open({ run: { core: 1 } });
  const layer = adobe();
  const heard: Entry[] = [];
  let more = 1;
  layer.addEventListener!("hint.show", () => {
    if (more-- <= 0) return;
    page.state = { run: { core: 2 } };
    page.hint("inner");
  });
  layer.addEventListener!("hint.show", (e) => void heard.push({ ...e, core: layer.getState!("run.core") }));
  page.hint("outer");
  expect(hints(heard)).toEqual(["outer", "inner"]);
  expect(heard.map((e) => [e.core, e.eventInfo.sequence])).toEqual([[1, 1], [2, 2]]);
  more = Infinity;
  page.hint("again");
  expect(heard.length).toBeLessThan(1000);
  expect(warn).toHaveBeenCalled();
});

test("a new data layer gets the whole state, and nobody can change what the game remembers", () => {
  const page = open({ run: { relics: ["a"] } });
  page.hint("a");
  ((adobeDataLayer as Entry[])[0].run as { relics: string[] }).relics.push("b");
  page.hint("b");
  expect((adobeDataLayer as Entry[])[1].run).toBeUndefined();
  globalThis.adobeDataLayer = [];
  page.hint("c");
  expect((adobeDataLayer as Entry[])[0].run).toEqual({ relics: ["a"] });
});

const LIVE = "https://chiefblub2.github.io/Ionbastion2/";
const LANDING = `${LIVE}?utm_source=Facebok&utm_medium=Paid+Social&utm_campaign=Weihnachten+%C3%96sterreich&quality=low&gclid=discard#fragment`;
const UTM = "utm_source=Facebok&utm_medium=Paid+Social&utm_campaign=Weihnachten+%C3%96sterreich";
const campaignOf = (search: string) => readCampaign(new URLSearchParams(search));
const pageOf = (address: string, referrer = "") => readPage(address, new URL(address, LIVE).searchParams, referrer);

/** The page as it opens, without a game or graphics. */
function land(address: string, referrer = "") {
  const on = new Map<string, ((e: object) => void)[]>();
  const listen = (type: string, f: (e: object) => void) => void on.set(type, [...(on.get(type) ?? []), f]);
  const url = new URL(address);
  vi.stubGlobal("location", url);
  vi.stubGlobal("document", { referrer, hidden: false, querySelector: () => ({ addEventListener: listen }), addEventListener: listen });
  vi.stubGlobal("addEventListener", listen);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  for (const [name, value] of Object.entries({ innerWidth: 960, innerHeight: 600, devicePixelRatio: 1 })) vi.stubGlobal(name, value);
  const telemetry = new Telemetry(() => ({ quality: "low", test: false }), url.searchParams);
  return { telemetry, fire: (type: string) => on.get(type)?.forEach((f) => f({ persisted: true })) };
}

test("a landing is told with its campaign and page before there is a game", () => {
  const { telemetry, fire } = land(LANDING, "https://www.reddit.com/r/games?x=1");
  telemetry.start(0, false, false);
  telemetry.start(0, false, false);
  const [entry, ...rest] = adobeDataLayer as Entry[];
  expect(rest).toEqual([]);
  expect(check(entry)).toEqual([]);
  expect(entry.event).toBe("session.start");
  expect(entry.eventInfo.campaign).toEqual({ source: "Facebok", medium: "Paid Social", name: "Weihnachten Österreich", utmQuery: UTM });
  const page = {
    hostname: "chiefblub2.github.io", pathname: "/Ionbastion2/", title: "Ion Bastion 2: Xeno", referrerDomain: "reddit.com", queryString: `${UTM}&quality=low`,
    fullUrl: `${LIVE}?${UTM}&quality=low`,
  };
  expect(entry.page).toEqual(page);
  const layer = adobe();
  expect(layer.getState!("page")).toEqual(page);
  // Other screens, and a page that comes back from the memory of the browser.
  telemetry.see("new");
  fire("pagehide");
  fire("pageshow");
  expect((layer as Entry[]).map((e) => e.event)).toEqual(["session.start", "screen.view", "session.pause", "session.resume"]);
  expect((layer as Entry[]).slice(1).every((e) => !e.eventInfo.campaign)).toBe(true);
  expect(layer.getState!("page")).toEqual(page);
});

test("a game without graphics tells its error once, after its start", () => {
  const { telemetry } = land(LIVE);
  telemetry.start(0, false, false);
  const error = new Error("Error creating WebGL context.");
  telemetry.fail(error, "WEBGL_UNAVAILABLE", "graphics_init");
  // The handlers of the page hear of the same error, and of what it brings about.
  telemetry.error(error);
  telemetry.error(new Error("something else"));
  const entries = adobeDataLayer as Entry[];
  expect(entries.map((e) => e.event)).toEqual(["session.start", "app.error"]);
  expect(entries[1].eventInfo).toMatchObject({ errorCode: "WEBGL_UNAVAILABLE", stage: "graphics_init", fatal: true, sequence: 2, sessionId: entries[0].eventInfo.sessionId });
  expect(entries.flatMap((e) => check(e))).toEqual([]);
});

test("the values of a campaign stay as they are in the link", () => {
  expect(campaignOf("utm_campaign=A%2BB")?.name).toBe("A+B");
  const long = "a".repeat(81);
  expect(campaignOf(`utm_id=${long}`)).toEqual({ id: long, utmQuery: `utm_id=${long}` });
  expect(campaignOf("utm_source=reddit&utm_source=Reddit")).toEqual({ source: "reddit", utmQuery: "utm_source=reddit&utm_source=Reddit" });
  expect(campaignOf("utm_content=")).toEqual({ content: "", utmQuery: "utm_content=" });
  expect(campaignOf("utm_term=+a%20,b%26c+")?.term).toBe(" a ,b&c ");
  const keys = ["source=1", "medium=2", "campaign=3", "id=4", "content=5", "term=6"].map((k) => `utm_${k}`);
  expect(campaignOf([...keys].reverse().join("&"))?.utmQuery).toBe(keys.join("&"));
  for (const none of ["", "quality=low", "UTM_SOURCE=x&gclid=1&utmQuery=x"]) expect(campaignOf(none)).toBeUndefined();
  // The check of the contract has no opinion about them either.
  for (const search of ["utm_content=", `utm_id=${long}`, "utm_campaign=%F0%9F%8E%84+%3Cb%3E", UTM]) {
    globalThis.adobeDataLayer = undefined;
    land(`${LIVE}?${search}`).telemetry.start(0, false, false);
    expect(check((adobeDataLayer as Entry[])[0]), search).toEqual([]);
  }
});

test("the page tells its address without anything unknown in it", () => {
  const { hostname, pathname } = new URL(LIVE);
  const plain = { fullUrl: LIVE, hostname, pathname, queryString: "", title: TITLE };
  expect(pageOf(`${LIVE}index.html?telemetry&quality=ultra&gclid=7&token=x#secret`, "https://jira.example.org/private")).toEqual(plain);
  expect(pageOf("https://me:secret@chiefblub2.github.io/Ionbastion2/")).toEqual(plain);
  expect(pageOf(LIVE, "https://notreddit.com/")).toEqual(plain);
  expect(pageOf(`${LIVE}?quality=low`)?.queryString).toBe("quality=low");
  for (const other of [`${LIVE}other/`, "https://example.org/Ionbastion2/", "nonsense"]) expect(pageOf(other)).toBeUndefined();
  expect(readFileSync("index.html", "utf8")).toContain(`<title>${TITLE}</title>`);
});

const SECRETS = [LIVE, "utm_", "Facebok", "Paid Social", "Weihnachten", "secret words"];
/** A recording as a build without any redaction would have written it. */
function raw(schema: 1 | 2): Recording {
  const page = pageOf(LANDING)!;
  const campaign = campaignOf(new URL(LANDING).search)!;
  const info = (n: number) => ({ time: Date.now(), ...(schema === 2 && { schemaVersion: 2, sessionId: "S", sequence: n, eventId: `S.${n}` }) });
  const events = [
    { event: "session.start", eventInfo: { ...info(1), campaign }, page, app: { screen: "title" } },
    { event: "app.error", eventInfo: { ...info(2), message: "secret words", at: "a.js:1:1" }, page: null },
  ];
  return { game: "ion-bastion-2-xeno", schema, version: "0", state: { page, app: { screen: "title" } }, events: events as never };
}
const store = (kept: Record<string, string> = {}) => ({
  kept,
  getItem: (k: string) => kept[k] ?? null,
  setItem: (k: string, v: string) => void (kept[k] = v),
  removeItem: (k: string) => void delete kept[k],
});
const silent = (text: string) => SECRETS.filter((s) => text.includes(s));

test.each([1, 2] as const)("a file of version %i says nothing about where the player came from, nor the words of an error", async (schema) => {
  const recording = raw(schema);
  const before = JSON.stringify(recording);
  expect(silent(before).length).toBeGreaterThan(3);
  const file = fileOf(recording);
  expect(file.name).toContain(`-v${schema}-`);
  const text = await file.text();
  expect(silent(text)).toEqual([]);
  const read = JSON.parse(text) as Recording;
  expect(read.schema).toBe(schema);
  expect(read.events.map((e) => e.eventInfo.eventId)).toEqual(recording.events.map((e) => e.eventInfo.eventId));
  expect(read.events[1].eventInfo.at).toBe("a.js:1:1");
  expect(read.state).toEqual({ app: { screen: "title" } });
  // Only a copy was changed.
  expect(JSON.stringify(recording)).toBe(before);
});

test("what is stored is redacted too, also what an older build has stored and what a cleared recording begins with", () => {
  const { kept, ...local } = store({ "xeno:telemetry-2": JSON.stringify(raw(2)) });
  const recorder = new Recorder(LIMITS, local);
  recorder.add(raw(2).events[0]);
  recorder.keep();
  expect(JSON.parse(kept["xeno:telemetry-2"]).events).toHaveLength(3);
  expect(silent(kept["xeno:telemetry-2"])).toEqual([]);
  recorder.clear(raw(2).state);
  expect(JSON.parse(kept["xeno:telemetry-2"])).toMatchObject({ schema: SCHEMA, state: { app: { screen: "title" } }, events: [] });
  expect(silent(kept["xeno:telemetry-2"])).toEqual([]);
});

test("a recording stops before it is too large, and what was recorded stays readable", () => {
  const { kept, ...local } = store();
  const size = 4000;
  const recorder = new Recorder({ ...LIMITS, size }, local);
  const page = open();
  recorder.clear({ app: { screen: "x".repeat(500) } });
  const big = (n: number) => {
    globalThis.adobeDataLayer = [];
    page.hint("h".repeat(n));
    return (adobeDataLayer as Entry[])[0];
  };
  for (let i = 0; i < 20; i++) {
    recorder.add(big(300));
    recorder.keep();
    expect(kept["xeno:telemetry-2"].length).toBe(recorder.size);
    expect(recorder.size).toBeLessThanOrEqual(size);
  }
  expect(recorder.stopped).toBe("size");
  const { length } = recorder.recording.events;
  expect(length).toBeGreaterThan(2);
  expect(length).toBeLessThan(20);
  // A small one does not slip in behind the gap, not even after a reload.
  const again = new Recorder({ ...LIMITS, size }, local);
  again.add(big(1));
  expect([again.stopped, again.recording.events.length]).toEqual(["size", length]);

  const few = new Recorder({ ...LIMITS, events: 2 }, store());
  for (let i = 0; i < 4; i++) few.add(big(1));
  expect([few.stopped, few.recording.events.length]).toEqual(["events", 2]);
});

test("a full storage stops the recording, keeps the last good one and lets the game save", () => {
  const { kept, ...local } = store();
  const full = { ...local, setItem: (k: string, v: string) => {
    if (v.length > 900) throw new DOMException("full", "QuotaExceededError");
    local.setItem(k, v);
  } };
  const recorder = new Recorder(LIMITS, full);
  const page = open();
  page.hint("a");
  recorder.add((adobeDataLayer as Entry[])[0]);
  recorder.keep();
  const good = kept["xeno:telemetry-2"];
  page.hint("h".repeat(900));
  recorder.add((adobeDataLayer as Entry[])[1]);
  expect(() => recorder.keep()).not.toThrow();
  expect(recorder.stopped).toBe("storage");
  expect(kept["xeno:telemetry-2"]).toBe(good);
  vi.stubGlobal("localStorage", full);
  saveRun(homeRun(1));
  expect(losing()).toBe(false);
  expect(loadRun()?.seed).toBe(1);
});

test("old recordings of every version are removed", () => {
  const old = (schema: 1 | 2, days: number) => {
    const recording = raw(schema);
    for (const e of recording.events) e.eventInfo.time -= days * 864e5;
    return JSON.stringify(recording);
  };
  const { kept, ...local } = store({ "xeno:telemetry": old(1, 15), "xeno:telemetry-2": old(2, 13) });
  const recorder = new Recorder(LIMITS, local);
  expect(Object.keys(kept)).toEqual(["xeno:telemetry-2"]);
  expect(recorder.recording.events).toHaveLength(2);
  // It also ends while the page stays open.
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 2 * 864e5);
  recorder.add(raw(2).events[0]);
  expect(recorder.recording.events).toHaveLength(1);
});

test("a burst keeps how the run ended, in order and with its IDs", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const page = open({ run: { core: 1 } });
  const layer = adobe();
  const heard: Entry[] = [];
  let first = true;
  layer.addEventListener!("adobeDataLayer:event", (e) => {
    heard.push(e);
    if (!first) return;
    first = false;
    for (let i = 0; i < CAPACITY * 3; i++) page.publisher.track("ui.click", { button: `b${i}`, screen: "mission" });
    page.state = { run: { core: 0 } };
    page.publisher.track("mission.end", { won: false } as never, { runId: "R", missionInstanceId: "M" });
    page.publisher.track("run.end", { won: false } as never, { runId: "R" });
    for (let i = 0; i < CAPACITY; i++) page.publisher.track("ui.click", { button: "late", screen: "mission" });
  });
  page.hint("go");
  // The rest waits until the game has had its turn.
  expect(heard).toHaveLength(BATCH);
  await vi.waitFor(() => expect(heard).toHaveLength(CAPACITY + 1));
  expect(heard.map((e) => e.event).filter((e) => e.endsWith(".end"))).toEqual(["mission.end", "run.end"]);
  const sequence = heard.map((e) => e.eventInfo.sequence);
  expect(sequence).toEqual([...sequence].sort((a, b) => a - b));
  expect(heard.every((e) => e.eventInfo.eventId === `S1.${e.eventInfo.sequence}`)).toBe(true);
  expect(page.publisher.diagnostics.dropped).toBe(CAPACITY * 4 + 2 - CAPACITY);
  expect(layer.getState!()).toEqual({ run: { core: 0 } });
});

test("a listener that answers every event comes to an end, and the state is right after that", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const page = open({ run: { core: 9 }, mission: { map: "a" } });
  const layer = adobe();
  let heard = 0;
  const loop = () => {
    heard++;
    page.hint("again");
    page.hint("and again");
    throw new Error("listener");
  };
  layer.addEventListener!("hint.show", loop);
  page.hint("go");
  await vi.waitFor(() => expect(heard).toBeGreaterThan(BATCH));
  let was = -1;
  while (was !== heard) {
    was = heard;
    await new Promise((done) => setTimeout(done, 20));
  }
  expect(heard).toBeLessThan(2 ** (DEEPEST + 1));
  expect(page.publisher.diagnostics.dropped).toBeGreaterThan(0);
  layer.removeEventListener!("hint.show", loop);
  page.state = { run: { core: 3 } };
  page.hint("after");
  expect(layer.getState!()).toEqual({ run: { core: 3 } });
});

/** A tool that notes what it was given; `fail`: how many transfers do not arrive. */
function mock(history: Collecting["history"], fail = 0) {
  const asked: Outbound[] = [];
  const arrived: Outbound[] = [];
  const collector = new Collector({ history, retries: [0, 0], send: async (out) => {
    asked.push(out);
    if (fail-- > 0) throw new Error("offline");
    arrived.push(out);
  } });
  return { collector, asked, arrived };
}
const pause = () => new Promise((done) => setTimeout(done, 15));

test("a tool gets nothing before the player agrees or after he withdraws, and each event once", async () => {
  const page = open({ page: pageOf(LANDING), app: { screen: "title" } });
  const { collector, asked } = mock("none");
  page.hint("before");
  adobe();
  await pause();
  expect(asked).toEqual([]);
  collector.grant();
  collector.grant();
  page.hint("one");
  page.hint("two");
  await pause();
  collector.withdraw();
  page.hint("away");
  await pause();
  collector.grant();
  page.hint("three");
  await pause();
  expect(asked.map((o) => o.eventInfo.hint)).toEqual(["one", "two", "three"]);
  // Where the page was opened belongs to the time before.
  expect(silent(JSON.stringify(asked))).toEqual([]);
  expect(asked[0].state).toEqual({ app: { screen: "title" } });
});

test("a withdrawal ends transfers and forgets what still waits", async () => {
  const page = open();
  adobe();
  const signals: AbortSignal[] = [];
  const asked: string[] = [];
  const collector = new Collector({ history: "none", retries: [0], send: (out, signal) => {
    asked.push(out.eventInfo.eventId);
    signals.push(signal);
    return new Promise((_, fail) => signal.addEventListener("abort", () => fail(new Error("aborted"))));
  } });
  collector.grant();
  page.hint("a");
  page.hint("b");
  await pause();
  collector.withdraw();
  expect(signals[0].aborted).toBe(true);
  collector.grant();
  page.hint("c");
  await pause();
  expect(asked).toEqual(["S1.1", "S1.3"]);
  collector.withdraw();
});

test("a transfer that fails is tried again with the same ID", async () => {
  const page = open();
  adobe();
  const { collector, asked, arrived } = mock("none", 2);
  collector.grant();
  page.hint("a");
  page.hint("b");
  await pause();
  expect(asked.map((o) => o.eventInfo.eventId)).toEqual(["S1.1", "S1.1", "S1.1", "S1.2"]);
  expect(arrived.map((o) => o.eventInfo.eventId)).toEqual(["S1.1", "S1.2"]);
});

test.each([["none", []], ["landing", ["session.start"]], ["all", ["session.start", "screen.view"]]] as const)("history %s sends of the time before the player agrees: %j", async (history, past) => {
  // Also when Adobe's library comes only after he has.
  for (const late of [false, true]) {
    globalThis.adobeDataLayer = undefined;
    const { telemetry } = land(LANDING);
    telemetry.start(0, false, false);
    telemetry.see("title");
    if (!late) adobe();
    const { collector, asked } = mock(history);
    collector.grant();
    telemetry.see("new");
    if (late) adobe();
    await pause();
    expect(asked.map((o) => o.event)).toEqual([...past, "screen.view"]);
    expect(asked.filter((o) => o.page).map((o) => o.event)).toEqual(past.slice(0, 1));
    expect(asked.at(-1)!.state).toEqual({ app: expect.objectContaining({ screen: "new" }) });
    collector.withdraw();
  }
});

test("a fault is told by its place, never by what stands there", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const page = open();
  const { diagnostics } = page.publisher;
  // Players have only the check of IDs.
  page.publisher.track("wave.early", { wave: "secret words" } as never, { missionInstanceId: "M" });
  expect(diagnostics.findings).toEqual([{ event: "wave.early", sequence: 1, faults: [{ path: "eventInfo.runId", problem: "missing" }] }]);
  const loading = diagnostics.thorough(() => import("./contract"));
  // This one comes while the full check is still on its way.
  const towers = [{ tower: "mortar", count: "secret words", level: 1, damage: 1, kills: 1 }];
  page.publisher.track("mission.end", { towers } as never, { runId: "R", missionInstanceId: "M" });
  await loading;
  page.publisher.track("tower.build", { tower: "secret words" } as never, { runId: "R" });
  expect(diagnostics.findings[1].faults).toContainEqual({ path: "eventInfo.towers[0].count", problem: "invalid" });
  const last = diagnostics.findings[2];
  expect(last.faults).toContainEqual({ path: "eventInfo.missionInstanceId", problem: "missing" });
  expect(last.faults).toContainEqual({ path: "eventInfo.tower", problem: "invalid" });
  expect(findingText(last)).toMatch(/^#3 tower\.build: .*eventInfo\.tower invalid/);
  expect(JSON.stringify([diagnostics.findings, warn.mock.calls])).not.toContain("secret words");
  // It has published nothing itself.
  expect(adobeDataLayer).toHaveLength(3);
  const spoiled = { event: "ui.click", eventInfo: { ...(adobeDataLayer as Entry[])[0].eventInfo, eventId: "S1.7" } } as Entry;
  new Diagnostics().inspect(spoiled);
  expect(warn.mock.lastCall![1]).toContain("eventInfo.eventId invalid");
});

test("the checks change nothing in the game", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const mission = stagesOf(1)[0];
  const [at] = mission.map.cells.map((_, i) => ({ x: i % mission.map.width, y: Math.floor(i / mission.map.width) })).filter((p) => !new Game(mission).blocked(p.x, p.y));
  const commands: Command[] = [{ type: "build", tower: "mortar", ...at }, { type: "build", tower: "mortar", ...at }, { type: "wave" }];
  const fight = (publisher?: Publisher) => {
    const game = new Game(mission);
    const results = commands.map((c) => {
      const before = noteBefore(game, c);
      const result = game.command(c);
      const event = result.ok ? commandEvent(game, c, before) : refusalEvent(game, c, result.reason);
      // Without IDs, so every one of them is a finding.
      if (event) publisher?.track(...(event as ["game.speed", never]));
      return result;
    });
    for (let i = 0; i < 300; i++) game.tick();
    return { results, hash: game.hash() };
  };
  const { publisher } = open();
  await publisher.diagnostics.thorough(() => import("./contract"));
  expect(fight(publisher)).toEqual(fight());
  expect(publisher.diagnostics.found).toBeGreaterThan(0);
});

test("the check of an event finds what is missing, wrong or unknown", () => {
  open().publisher.track("wave.early", { wave: 1, fighting: true, clock: 1, ore: 1, core: 1, bonus: 1, alive: 1 }, { runId: "R", missionInstanceId: "M" });
  const [good] = adobeDataLayer as Entry[];
  expect(check(good)).toEqual([]);
  const { alive: _, runId: __, ...rest } = good.eventInfo;
  expect(check({ ...good, eventInfo: { ...rest, bonus: NaN, more: 1 } })).toHaveLength(4);
});

test("every event is explained in the docs, and nothing else is", () => {
  const known = [...readFileSync("src/telemetry/events.ts", "utf8").split("export interface Events {")[1].split("export type EventName")[0].matchAll(/^ {2}"([\w.]+)":/gm)].map((m) => m[1]);
  const told = [...readFileSync("docs/data-layer.md", "utf8").matchAll(/^\| `([\w]+\.[\w]+)` \|/gm)].map((m) => m[1]);
  // Tools rely on the names.
  expect(known).toHaveLength(44);
  expect([...told].sort()).toEqual([...known].sort());
  expect([...EVENTS].sort()).toEqual([...known].sort());
  const rows = readFileSync("docs/data-layer.md", "utf8").split("\n");
  for (const event of EVENTS) {
    const row = rows.find((r) => r.startsWith(`| \`${event}\` |`))!;
    const details = detailsOf(event).filter((d) => !isMoment(d) || !row.includes("*moment*"));
    expect(details.filter((d) => !row.includes(`\`${d}\``)), event).toEqual([]);
  }
});

/** Plays commands the way the page does. */
function play(game: Game, battle: Battle, commands: Command[]) {
  const out: Tracked[] = [];
  for (const c of commands) {
    const before = noteBefore(game, c);
    const result = game.command(c);
    const event = result.ok ? commandEvent(game, c, before) : refusalEvent(game, c, result.reason);
    if (event) out.push(event);
    out.push(...battle.read(game.drain(), 0));
  }
  return out;
}

test("commands tell what was built, for how much, and what was refused", () => {
  const mission = stagesOf(1)[0];
  const game = new Game(mission);
  game.state.ore = 5000;
  const free = game.mission.map.cells.map((_, i) => ({ x: i % mission.map.width, y: Math.floor(i / mission.map.width) })).filter((p) => !game.blocked(p.x, p.y));
  const [at] = free;
  const deposit = mission.map.deposits[0];
  const spent = () => 5000 - game.state.ore;
  const events = play(game, new Battle(game, 0), [
    { type: "build", tower: "mortar", ...at },
    { type: "build", tower: "mortar", ...at },
    { type: "drill", x: deposit.x, y: deposit.y },
    { type: "upgrade", id: 1 },
    { type: "priority", id: 1, priority: "first" },
    { type: "priority", id: 1, priority: "strong" },
  ]);
  expect(names(events)).toEqual(["tower.build", "build.refused", "drill.build", "tower.upgrade", "tower.priority"]);
  expect(only(events, "build.refused")[0]).toMatchObject({ ...at, what: "mortar", reason: "occupied" });
  expect(only(events, "tower.build")[0].price + only(events, "drill.build")[0].price + only(events, "tower.upgrade")[0].price).toBe(spent());
  const had = game.state.ore;
  const [sold] = only(play(game, new Battle(game, 0), [{ type: "sell", id: 1 }]), "tower.sell");
  expect(game.state.ore - had).toBe(sold.refund);
  expect(sold).toMatchObject({ tower: "mortar", level: 2, ...at });
});

test("every wave ends once, and the waves add up to the mission", () => {
  const game = new Game(stagesOf(1)[0]);
  game.state.ore = 1e5;
  game.state.core = 1000;
  const { map } = game.mission;
  map.cells.forEach((_, i) => i % 3 || game.command({ type: "build", tower: i % 2 ? "railgun" : "mortar", x: i % map.width, y: Math.floor(i / map.width) }));
  game.command({ type: "drill", ...map.deposits[0] });
  game.drain();
  const battle = new Battle(game, 0);
  const events: Tracked[] = [];
  const read = () => events.push(...battle.read(game.drain(), game.state.tick / 30));
  for (let i = 0; i < 60000 && game.state.status !== "won" && game.state.status !== "lost"; i++) {
    // Early as soon as it is allowed in every second wave.
    if (game.state.status === "ready" || game.state.wave % 2) game.command({ type: "wave" });
    game.tick();
    read();
  }
  read();
  const [end] = only(events, "mission.end");
  const waves = only(events, "wave.end");
  expect(only(events, "mission.end")).toHaveLength(1);
  expect(end.won).toBe(true);
  expect(only(events, "wave.start").map((w) => w.wave)).toEqual(waves.map((w) => w.wave));
  expect(waves).toHaveLength(game.mission.waves.length);
  expect(new Set(waves.map((w) => w.result))).toEqual(new Set(["cleared", "early"]));
  expect(waves.reduce((n, w) => n + w.kills, 0)).toBe(end.kills);
  expect(waves.reduce((n, w) => n + w.lost, 0)).toBe(1000 - end.core);
  for (const type of ["kinetic", "thermal"] as const) expect(Math.abs(waves.reduce((n, w) => n + w.dealt[type], 0) - end.dealt[type])).toBeLessThanOrEqual(waves.length);
  expect(waves.every((w) => !w.partial && w.income.drills >= 0 && w.income.kills >= 0)).toBe(true);
});

test("a mission rebuilt after a reload repeats nothing", () => {
  const game = new Game(stagesOf(1)[0]);
  game.command({ type: "wave" });
  for (let i = 0; i < 30; i++) game.tick();
  game.drain();
  const battle = new Battle(game, 0);
  expect(battle.read([], 1)).toEqual([]);
  game.state.status = "lost";
  const events = battle.read([], 2);
  expect(names(events)).toEqual(["wave.end", "mission.end"]);
  expect(only(events, "wave.end")[0]).toMatchObject({ result: "lost", partial: true });
  expect(battle.read([] as GameEvent[], 3)).toEqual([]);
  expect(new Battle(game, 0).read([], 0)).toEqual([]);
});

test("a run tells every choice once, with what else there was", () => {
  const rich = (run: Run): Run => ({ ...run, genomes: { chitin: 9, spore: 9, synapse: 9 } });
  const start = homeRun(3);
  expect(names(runEvents(start, choose(start, 0)))).toEqual(["mission.choose"]);
  const won = onPaper(start, (r) => r.phase === "reward");
  const [relic] = only(runEvents(won, takeRelic(won, won.offers[1])), "relic.choose");
  expect(relic).toMatchObject({ relic: won.offers[1], offered: won.offers, strong: false });

  const map = rich(takeRelic(won, won.offers[0]));
  const [stop] = only(runEvents(map, choose(map, 1)), "mission.choose");
  expect(stop.offered).toHaveLength(2);
  expect(stop.map).toBe(stop.offered[1].map);

  const one = buyPart(map, "railgun", "long-rail");
  const two = buyPart(one, "railgun", "twin-rail");
  const [bought, second] = [only(runEvents(map, one), "part.buy")[0], only(runEvents(one, two), "part.buy")[0]];
  expect(names(runEvents(map, one))).toEqual(["part.buy"]);
  expect(names(runEvents(one, two))).toEqual(["part.buy"]);
  const sum = (r: Run) => GENOME_KINDS.reduce((n, g) => n + r.genomes[g], 0);
  expect([bought.price, second.price]).toEqual([sum(map) - sum(one), sum(one) - sum(two)]);
  expect(only(runEvents(two, fitPart(two, "railgun", "long-rail")), "part.fit")).toEqual([{ tower: "railgun", part: "long-rail", slot: "barrel", fitted: true }]);
  expect(only(runEvents(two, fitPart(two, "railgun", "twin-rail")), "part.fit")).toEqual([{ tower: "railgun", part: "twin-rail", slot: "barrel", fitted: false }]);

  // Other mutated towers have nothing to do with it.
  let mutant = rich({ ...map, act: 3, hybrids: { railgun: "spore", mortar: "chitin" }, potent: undefined });
  for (const [genome, step] of [["chitin", "mutate"], ["chitin", "upgrade"], ["spore", "add"], ["synapse", "swap"]] as const) {
    const next = splice(mutant, "arc", genome);
    expect(runEvents(mutant, next)).toEqual([["mutation.buy", { tower: "arc", genome, step, price: sum(mutant) - sum(next), left: next.genomes }]]);
    mutant = next;
  }
  expect(runContext(mutant).mutations).toEqual({ railgun: "spore-1", mortar: "chitin-1", arc: "chitin-2+synapse" });

  const camp = onPaper(start, (r) => r.phase === "camp");
  const taken = gather(camp, "spore");
  expect(only(runEvents(camp, taken), "camp.use")[0]).toMatchObject({ used: "genomes", genome: "spore" });
  expect(runEvents(taken, leaveCamp(taken))).toEqual([]);
  expect(only(runEvents(camp, leaveCamp(camp)), "camp.use")[0].used).toBe("nothing");

  const fight = choose(start, 0);
  const over = finishMission(fight, { status: "lost", core: 0, kills: 3, mined: 1, dealt: { kinetic: 1, thermal: 0, shock: 0, acid: 0 } });
  expect(only(runEvents(fight, over), "run.end")[0]).toMatchObject({ won: false, missions: 0, act: 1 });
  expect(runEvents(over, over)).toEqual([]);
});

test("screens say how long they were looked at, without the time away", () => {
  const events: Tracked[] = [];
  const visit = new Visit((...e) => void (events.push(e), visit.note(e[0])));
  visit.see("title", 0);
  visit.see("title", 500);
  visit.see("map", 2000);
  visit.hide(3000);
  visit.hide(3100);
  visit.show(13000);
  visit.see("workshop", 14000, undefined, true);
  visit.note("workshop.preview");
  visit.note("part.buy");
  visit.see("map", 20000);
  expect(names(events)).toEqual(["screen.view", "screen.view", "session.pause", "session.resume", "screen.view", "workshop.open", "workshop.close", "screen.view"]);
  expect(only(events, "screen.view").map((e) => [e.screen, e.seconds])).toEqual([["title", 0], ["map", 2], ["workshop", 2], ["map", 6]]);
  expect(only(events, "session.resume")[0].seconds).toBe(10);
  expect(only(events, "workshop.open")[0]).toMatchObject({ screen: "map", auto: true });
  expect(only(events, "workshop.close")[0]).toEqual({ seconds: 6, previews: 1, bought: 1 });
});

test("slow pictures show in the summary, time away does not", () => {
  const frames = new Frames();
  for (let i = 0; i < 90; i++) frames.add(16, 10, 5);
  for (let i = 0; i < 10; i++) frames.add(90, 50, 6);
  frames.add(5000, 0, 0);
  expect(frames.take()).toEqual({ frames: 100, average: 23.4, p95: 90, worst: 90, aliens: 50, towers: 6 });
  expect(frames.take()).toBeUndefined();
});

test("whatever fails in the telemetry, the game goes on", () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const it = harmless(() => ({ n: 1, broken: () => (undefined as never as Run).act, add(by: number) { return (this.n += by); } }));
  expect(it.broken()).toBeUndefined();
  expect(it.add(2)).toBe(3);
  expect(logged).toHaveBeenCalledOnce();
  const none = harmless((): { add: (by: number) => number } => { throw new Error("no telemetry"); });
  expect(none.add(1)).toBeUndefined();
  logged.mockRestore();
});
