import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Journal } from "./run/journal";
import type { Run } from "./run/run";
import { homeRun } from "./run/sample";
import type { Command } from "./sim/types";

let kept: Map<string, string>;
const inStore = <T>(key: string) => JSON.parse(kept.get(`xeno:${key}`) ?? "null") as T | null;

/** A page that has just been opened on what is stored, without its interface. */
async function tab(from: { single?: boolean; trial?: Run } = {}) {
  vi.resetModules();
  const [{ Session }, { Play }, { Game }, { stagesOf }] = [await import("./session"), await import("./play"), await import("./sim/game"), await import("./content/races")];
  /** What the player saw, and what the data layer was told. */
  const seen: string[] = [];
  const told: string[] = [];
  const play = new Play({ before: vi.fn(), after: vi.fn(), pause: vi.fn(), speed: vi.fn() }, { loaded: () => {}, done: (tick, c) => session.note(tick, c), answered: () => {} });
  const session: InstanceType<typeof Session> = new Session(play, {
    abandon: (_, attempt) => void told.push(`abandon ${attempt ? "a mission" : "between missions"}`),
    begin: () => void told.push("begin"),
    leave: () => void told.push("leave"),
    mission: (how) => void told.push(how),
    resume: () => void told.push("resume"),
    step: (_, is) => void told.push(`step to ${is.phase}`),
  }, {
    show: (screen, run) => void seen.push(`${screen} ${run?.phase ?? "without a run"}`),
    play: () => void seen.push("board"),
    leave: () => void seen.push("off the board"),
    away: () => false,
    held: () => void seen.push("held"),
    restarted: () => void seen.push("restarted"),
    changed: () => {},
  }, from);
  play.load(new Game(stagesOf(1)[0]));
  const ticks = (n: number) => {
    for (let i = 0; i < n; i++) play.game.tick();
  };
  /** A cell for a tower. */
  const build = (): Command => {
    const { map } = play.game.mission;
    const at = map.cells.findIndex((_, i) => !play.game.blocked(i % map.width, Math.floor(i / map.width)));
    return { type: "build", tower: "railgun", x: at % map.width, y: Math.floor(at / map.width) };
  };
  return { session, play, seen, told, ticks, build };
}
/** A tab in the middle of the first wave of a run. */
async function fighting() {
  const page = await tab();
  page.session.begin(homeRun(5));
  page.play.command(page.build());
  page.play.command({ type: "wave" });
  page.ticks(90);
  return page;
}
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("indexedDB", new IDBFactory());
});
afterEach(() => vi.unstubAllGlobals());

test("a new run gets an ID, is stored and leads to the board", async () => {
  const { session, seen, told } = await tab();
  expect(session.run).toBeUndefined();
  session.begin(homeRun(5));
  expect(session.run).toMatchObject({ phase: "mission", runId: expect.any(String) });
  expect(inStore<Run>("run")?.runId).toBe(session.run!.runId);
  expect(seen).toEqual(["board"]);
  expect(told).toEqual(["begin", "step to mission", "new"]);
});

test("a reload goes on at the same tick and waits for the player", async () => {
  const before = await fighting();
  before.session.keep();
  const after = await tab();
  after.session.resume();
  expect(after.play.game.state.tick).toBe(90);
  expect(after.play.game.hash()).toBe(before.play.game.hash());
  expect(after.play.paused).toBe(true);
  expect(after.seen).toEqual(["board", "held"]);
  expect(after.told).toEqual(["resume", "restored"]);
  // Still the same attempt.
  const { attempt } = inStore<Journal>("journal")!;
  after.session.keep();
  expect(inStore<Journal>("journal")!.attempt).toBe(attempt);
});

test("a command is stored at once, so nothing the player did is lost", async () => {
  const { session, play, build } = await tab();
  session.begin(homeRun(5));
  play.command(build());
  expect(inStore<Journal>("journal")!.entries).toHaveLength(1);
  const again = await tab();
  again.session.resume();
  expect(again.play.game.state.towers).toHaveLength(1);
});

test("a mission under other rules starts over and says so", async () => {
  (await fighting()).session.keep();
  kept.set("xeno:journal", JSON.stringify({ ...inStore<Journal>("journal"), hash: 1 }));
  const { session, play, seen, told } = await tab();
  session.resume();
  expect(play.game.state).toMatchObject({ tick: 0, status: "ready" });
  expect(seen).toEqual(["board", "restarted"]);
  expect(told).toEqual(["resume", "again"]);
});

test("the way to the title and back changes nothing in the mission", async () => {
  const { session, play, seen } = await fighting();
  const { game } = play;
  session.title();
  expect(inStore<Journal>("journal")!.tick).toBe(90);
  session.resume();
  expect(play.game).toBe(game);
  expect(play.paused).toBe(true);
  expect(seen).toEqual(["board", "off the board", "title mission", "board", "held"]);
});

test("a won mission leads on, and hints of the first one do not come again", async () => {
  const { session, play, seen, told } = await tab();
  session.begin({ ...homeRun(5), first: true });
  expect(session.guided).toBe(true);
  expect(session.about).toMatchObject({ guide: true, learns: true });
  play.game.state.status = "won";
  session.finish();
  expect(session.run!.phase).toBe("reward");
  expect(session.run!.log).toHaveLength(1);
  expect([session.inMission, session.guided, session.about]).toEqual([false, false, {}]);
  expect(kept.get("xeno:trained")).toBe("yes");
  expect(seen).toEqual(["board", "off the board", "run reward"]);
  expect(told.slice(-2)).toEqual(["leave", "step to reward"]);
});

test("a lost run is counted, and does not count as training", async () => {
  const { session, play } = await fighting();
  Object.assign(play.game.state, { status: "lost", core: 0 });
  session.finish();
  expect(session.run!.phase).toBe("lost");
  expect(kept.has("xeno:trained")).toBe(false);
  await vi.waitFor(() => expect(session.run!.counted).toBeDefined());
  expect(session.results.record.runs).toHaveLength(1);
});

test("a new run with the same seed takes nothing over from the last one", async () => {
  const { session, play, told } = await fighting();
  session.keep();
  session.begin(homeRun(5));
  expect(play.game.state).toMatchObject({ tick: 0, status: "ready", towers: [] });
  expect(told).toContain("abandon a mission");
  // Also when the page was reloaded in between.
  (await fighting()).session.keep();
  const later = await tab();
  later.session.begin(homeRun(5));
  expect(later.told[0]).toBe("abandon a mission");
  expect(later.play.game.state.towers).toEqual([]);
});

test("when another tab plays on, this one lets go and writes nothing any more", async () => {
  const here = await fighting();
  here.session.keep();
  const there = await tab();
  there.session.resume();
  there.play.command(there.build());
  const theirs = kept.get("xeno:journal")!;
  here.session.elsewhere({ key: "xeno:journal", oldValue: "", newValue: theirs });
  expect(here.seen.slice(-2)).toEqual(["off the board", "title mission"]);
  here.ticks(30);
  here.session.keep();
  here.play.command({ type: "wave" });
  expect(kept.get("xeno:journal")).toBe(theirs);
  // Back here it goes on where the other tab was.
  here.session.resume();
  expect(here.play.game.state.towers).toHaveLength(2);
});

test("what does not concern the run leaves this tab alone", async () => {
  const { session, seen } = await fighting();
  const had = seen.length;
  session.elsewhere({ key: "xeno:run", oldValue: "same", newValue: "same" });
  session.elsewhere({ key: "xeno:record", oldValue: "a", newValue: "b" });
  session.elsewhere({ key: "xeno:journal", oldValue: "a", newValue: null });
  session.elsewhere({ key: "xeno:speed", oldValue: "a", newValue: "b" });
  expect(seen).toHaveLength(had);
  expect(session.inMission).toBe(true);
});

test("a mission that stands alone touches no run, and can be played again", async () => {
  (await fighting()).session.keep();
  const before = new Map(kept);
  const { session, play, seen, told } = await tab({ single: true });
  expect(session.mine).toBeUndefined();
  const { game } = play;
  play.command({ type: "wave" });
  session.keep();
  session.finish();
  expect(play.game).not.toBe(game);
  expect(play.game.mission).toBe(game.mission);
  session.elsewhere({ key: "xeno:run", oldValue: "a", newValue: "b" });
  expect(seen).toEqual([]);
  expect(told).toEqual(["new"]);
  expect(kept).toEqual(before);
  session.resume();
  expect(session.mine).toBe(session.run);
  expect(told).toEqual(["new", "leave", "resume", "restored"]);
});

test("a run for testing replaces the player's own only with its first choice", async () => {
  (await fighting()).session.keep();
  const own = kept.get("xeno:run");
  const { session } = await tab({ trial: { ...homeRun(9), runId: "trial", test: true } });
  expect(session.run!.runId).toBe("trial");
  expect(kept.get("xeno:run")).toBe(own);
  session.go({ ...session.run!, genomes: { chitin: 9, spore: 9, synapse: 9 } });
  expect(inStore<Run>("run")!.runId).toBe("trial");
});
