import { stagesOf } from "../content/races";
import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { GENOME_KINDS } from "../content/genomes";
import { type Run, buyPart, choose, finishMission, fitPart, gather, leaveCamp, splice, takeRelic } from "../run/run";
import { onPaper, homeRun } from "../run/sample";
import { Game } from "../sim/game";
import type { Command, GameEvent } from "../sim/types";
import type { Context, Events } from "./events";
import { Frames } from "./frames";
import { type Entry, delta, describe as describeState, track } from "./layer";
import { Battle, type Tracked, commandEvent, noteBefore, refusalEvent, runContext, runEvents } from "./snapshot";
import { harmless } from "./telemetry";
import { Visit } from "./visit";

const names = (events: Tracked[]) => events.map(([name]) => name);
const only = <K extends Tracked[0]>(events: Tracked[], name: K) => events.filter((e) => e[0] === name).map((e) => e[1] as Events[K]);

afterEach(() => {
  globalThis.adobeDataLayer = undefined;
  describeState(() => undefined);
});

test("only what changed of the state goes along, and what is gone is null", () => {
  expect(delta({ a: 1, b: { c: 1, d: [1, 2] } }, { a: 1, b: { d: [1] } })).toEqual({ b: { c: null, d: [1] } });
  expect(delta({ a: { b: 1 } }, { a: { b: 1 } })).toEqual({});
  expect(delta({ run: { seed: 1 } }, {})).toEqual({ run: null });
});

test("Adobe's library takes over what happened before it was there and keeps the state", async () => {
  vi.stubGlobal("window", globalThis);
  let run = runContext(homeRun(5));
  describeState(() => ({ run }) as Context);
  track("game.speed", { wave: 1, fighting: true, clock: 1, ore: 1, core: 1, speed: 2 });
  await import("@adobe/adobe-client-data-layer/dist/adobe-client-data-layer.min.js" as string);
  run = { ...run, relics: ["stockpile"], mutations: { railgun: "chitin-1" } };
  track("hint.show", { hint: "build", wave: 0 });
  run = { ...run, relics: [], mutations: {} };
  track("hint.show", { hint: "start", wave: 0 });
  const heard: Entry[] = [];
  adobeDataLayer!.addEventListener!("adobeDataLayer:event", (e) => void heard.push(e));
  expect(heard.map((e) => e.event)).toEqual(["game.speed", "hint.show", "hint.show"]);
  expect(adobeDataLayer!.getState!("run")).toEqual(run);
  vi.unstubAllGlobals();
});

test("a broken tool never stops the game", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  globalThis.adobeDataLayer = Object.assign([], { push: () => { throw new Error("tool"); } });
  expect(() => track("hint.show", { hint: "build", wave: 0 })).not.toThrow();
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});

test("every event is explained in the docs, and nothing else is", () => {
  const known = [...readFileSync("src/telemetry/events.ts", "utf8").split("export interface Events {")[1].split("export type EventName")[0].matchAll(/^ {2}"([\w.]+)":/gm)].map((m) => m[1]);
  const told = [...readFileSync("docs/data-layer.md", "utf8").matchAll(/^\| `([\w]+\.[\w]+)` \|/gm)].map((m) => m[1]);
  expect(known.length).toBeGreaterThan(30);
  expect([...told].sort()).toEqual([...known].sort());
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
