import { stagesOf } from "../content/races";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GENOME_KINDS } from "../content/genomes";
import { type Run, buyPart, choose, finishMission, fitPart, gather, leaveCamp, splice, takeRelic } from "../run/run";
import { onPaper, homeRun } from "../run/sample";
import { Game } from "../sim/game";
import type { Command, GameEvent } from "../sim/types";
import { type Context, type Events, SCHEMA } from "./events";
import { Frames } from "./frames";
import { readCampaign } from "./campaign";
import { EVENTS, check, detailsOf, isMoment } from "./contract";
import { type Entry, Publisher, delta } from "./layer";
import { TITLE, readPage } from "./page";
import { clean } from "./panel";
import { Battle, type Tracked, commandEvent, noteBefore, refusalEvent, runContext, runEvents } from "./snapshot";
import { harmless } from "./telemetry";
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
const LINK = "?utm_source=reddit&utm_medium=paid_social&utm_campaign=winter_launch&utm_id=ib2_winter_01&utm_content=trailer_a&quality=low";
test("a link says which campaign it belongs to", () => {
  const utm = LINK.slice(1).replace("&quality=low", "");
  expect(readCampaign(LINK)).toEqual({ source: "reddit", medium: "paid_social", name: "winter_launch", id: "ib2_winter_01", content: "trailer_a", utmQuery: utm });
  expect(readCampaign(`?${utm.split("&").reverse().join("&")}`)?.utmQuery).toBe(utm);
  const long = "a".repeat(80);
  const full = readCampaign(`?${["term", "content", "id", "campaign", "medium", "source"].map((k) => `utm_${k}=${long}`).join("&")}`)!;
  expect(full.utmQuery).toHaveLength(548);
  expect(full.utmQuery.endsWith(`&utm_term=${long}`)).toBe(true);
  expect(readCampaign("")).toBeUndefined();
  // Twice, too long, an address, a sentence, another spelling, something else.
  expect(readCampaign(`?utm_source=a&utm_source=b&utm_medium=${long}a&utm_id=me@home.org&utm_term=two+words&UTM_CONTENT=x&gclid=1&utmQuery=x`)).toBeUndefined();
});

test("the page tells its address without anything unknown in it", () => {
  const { hostname, pathname } = new URL(LIVE);
  expect(readPage(LIVE + LINK, "https://www.reddit.com/r/games?x=1")).toEqual({ fullUrl: LIVE + LINK, hostname, pathname, queryString: LINK.slice(1), referrerDomain: "reddit.com", title: TITLE });
  const plain = { fullUrl: LIVE, hostname, pathname, queryString: "", title: TITLE };
  expect(readPage(`${LIVE}index.html?telemetry&quality=ultra&gclid=7&token=x#secret`, "https://jira.example.org/private")).toEqual(plain);
  expect(readPage(LIVE, "https://notreddit.com/")).toEqual(plain);
  expect(readPage(`${LIVE}?quality=low`, "")?.queryString).toBe("quality=low");
  for (const other of [`${LIVE}other/`, "https://example.org/Ionbastion2/", "nonsense"]) expect(readPage(other, "")).toBeUndefined();
  expect(readFileSync("index.html", "utf8")).toContain(`<title>${TITLE}</title>`);
});

test("a recording forgets where the player came from and the words of an error", () => {
  expect(clean({ page: {}, run: { seed: 1 } })).toEqual({ run: { seed: 1 } });
  expect(clean({ event: "app.error", eventInfo: { message: "x", campaign: {}, at: "a.js:1:1" }, page: {} })).toEqual({ event: "app.error", eventInfo: { at: "a.js:1:1" } });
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
  expect(known.length).toBeGreaterThan(30);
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
  const it = harmless({ n: 1, broken: () => (undefined as never as Run).act, add(by: number) { return (this.n += by); } });
  expect(it.broken()).toBeUndefined();
  expect(it.add(2)).toBe(3);
  expect(logged).toHaveBeenCalledOnce();
  logged.mockRestore();
});
