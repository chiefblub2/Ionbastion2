import { RACES } from "../content/races";
import { expect, test } from "vitest";
import { MAX_DIFFICULTY, rulesOf } from "../content/difficulty";
import { spawn } from "../sim/aliens";
import { Game } from "../sim/game";
import { shareText } from "../ui/screens";
import { KEPT_RUNS, type RunRecord, dailySeed, dayOf, newRecord, openTo, parseRecord, settle } from "./record";
import { type Run, choose, missionOf, gather, newRun, repair } from "./run";
import { onPaper, homeRun } from "./sample";
import { parseRun } from "./storage";

const TODAY = "2026-12-23";
const over = (phase: "won" | "lost", missions = 12, extra: Partial<Run> = {}): Run => ({
  ...homeRun(1),
  column: 5,
  lane: 0,
  phase,
  log: Array(missions).fill({ name: "Landfall", core: 9, kills: 1, mined: 1 }),
  ...extra,
});
const after = (...runs: Run[]) => runs.reduce((r: RunRecord, run) => settle(r, run, TODAY).record, newRecord());

test("a finished run counts once, an open one not at all", () => {
  const { record, run } = settle(newRecord(), over("won"), TODAY);
  expect(record.runs).toHaveLength(1);
  expect(record.wins[0]).toBe(1);
  expect(settle(record, run, TODAY).record).toBe(record);
  expect(settle(record, parseRun(JSON.stringify(run))!, TODAY).record).toBe(record);
  expect(settle(record, homeRun(1), TODAY).record).toBe(record);
});

test("each win opens the next difficulty, a loss none", () => {
  expect(openTo(after(over("lost")))).toBe(0);
  let record = newRecord();
  for (let d = 0; d <= MAX_DIFFICULTY; d++) {
    expect(openTo(record)).toBe(d);
    const next = settle(record, over("won", 12, { difficulty: d }), TODAY);
    expect(next.run.counted?.opens).toBe(d < MAX_DIFFICULTY ? d + 1 : undefined);
    record = next.record;
  }
  expect(openTo(record)).toBe(MAX_DIFFICULTY);
});

test("the best result: any win before any loss, then difficulty or missions", () => {
  expect(after(over("lost", 12), over("won", 12, { core: 1 }), over("lost", 12, { difficulty: 5 })).best!.won).toBe(true);
  expect(after(over("won", 12, { difficulty: 2, core: 1 }), over("won", 12, { core: 20 })).best!.difficulty).toBe(2);
  expect(after(over("lost", 4), over("lost", 7), over("lost", 5)).best!.missions).toBe(6);
  // The first result has nothing to beat.
  expect(settle(newRecord(), over("won"), TODAY).run.counted!.best).toBeUndefined();
  expect(settle(after(over("lost")), over("won"), TODAY).run.counted!.best).toBe(true);
});

test("the last runs are kept, newest first", () => {
  const { runs } = after(...Array.from({ length: KEPT_RUNS + 3 }, (_, i) => over("lost", i + 1)));
  expect(runs).toHaveLength(KEPT_RUNS);
  expect(runs[0].missions).toBe(KEPT_RUNS + 2);
});

test("damaged records keep what is sound", () => {
  for (const text of [null, "", "{", "null", "[]", '"x"', '{"v":2}', '{"v":1}', '{"v":1,"wins":5,"runs":{"a":1},"best":3,"daily":null}']) expect(parseRecord(text)).toEqual(newRecord());
  const record = after(over("won"), over("lost", 3, { daily: TODAY }));
  expect(parseRecord(JSON.stringify(record))).toEqual(record);
  const mixed = parseRecord(JSON.stringify({ ...record, wins: [2, "x", -4], runs: [null, { day: "2026-99-99" }, ...record.runs] }));
  expect(mixed.runs).toEqual(record.runs);
  expect(mixed.wins).toEqual([2, ...Array(MAX_DIFFICULTY).fill(0)]);
  // The title counts on a best result as soon as there are runs.
  const { best } = record;
  for (const bad of [undefined, null, 3, { ...best, day: "x" }]) expect(parseRecord(JSON.stringify({ ...record, best: bad })).best).toEqual(best);
});

test("a daily run is the same for everyone and its first finished try counts", () => {
  const day = dayOf(new Date("2026-12-23T23:59:59Z"));
  expect(day).toBe(TODAY);
  const seeds = ["2026-12-22", TODAY, "2026-12-24"].map(dailySeed);
  expect(new Set(seeds).size).toBe(3);
  expect(homeRun(dailySeed(day), { daily: day }).seed).toBe(seeds[1]);
  const first = settle(newRecord(), over("lost", 5, { daily: TODAY }), TODAY);
  expect(first.run.counted!.daily).toBe(true);
  const second = settle(first.record, over("won", 12, { daily: TODAY }), TODAY);
  expect(second.record.daily!.won).toBe(false);
  expect(second.run.counted!.daily).toBeUndefined();
  // Yesterday's run that ends today does not take today's place.
  expect(settle(first.record, over("won", 12, { daily: "2026-12-22" }), TODAY).record.daily).toBe(first.record.daily);
  expect(shareText(first.record.daily!)).toMatch(/2026-12-23\nDefeat after 4 of 12 missions/);
});

test("every difficulty keeps the rules before it and changes the run", () => {
  const boss = (r: Run) => r.act === 1 && r.column === 5 && r.phase === "map";
  const at = (difficulty: number) => {
    const run = homeRun(8, { difficulty });
    const last = missionOf(choose(onPaper(run, boss), 0));
    const game = new Game(last);
    const camp = onPaper(run, (r) => r.phase === "camp");
    return {
      rules: rulesOf(difficulty),
      run,
      waves: last.specials!.length,
      alien: spawn(game, "gnawer").maxHp,
      boss: spawn(game, RACES.colony.boss).maxHp,
      camp: repair({ ...camp, core: 1 }).core - 1,
      supply: gather(camp, "spore").genomes.spore - camp.genomes.spore,
    };
  };
  const levels = Array.from({ length: MAX_DIFFICULTY + 1 }, (_, d) => at(d));
  const [normal, hp, mutation, repairs, specials, bosses] = levels;
  expect(normal.run.difficulty).toBeUndefined();
  expect(normal.run.swarm).toEqual({});
  expect(hp.alien).toBeGreaterThan(normal.alien);
  expect(Object.values(hp.run.swarm)).toHaveLength(0);
  expect(Object.values(mutation.run.swarm)).toEqual([rulesOf(2).mutation]);
  expect(repairs.camp).toBeLessThan(mutation.camp);
  expect(repairs.supply).toBeLessThan(mutation.supply);
  expect(specials.waves).toBeGreaterThan(repairs.waves);
  expect(bosses.boss).toBeGreaterThan(specials.boss);
  expect(bosses.alien).toBe(specials.alien);
  for (const l of levels.slice(1)) expect(l.rules.hp).toBe(hp.rules.hp);
});

test("a damaged run is dropped, or it can be shown, counted and played on", () => {
  const phases = (["race", "map", "mission", "reward", "camp", "act", "won"] as const).map((phase) => onPaper(phase === "race" ? newRun(3) : homeRun(3), (r) => r.phase === phase));
  for (const run of [...phases, over("lost", 3)]) {
    expect(parseRun(JSON.stringify(run)), run.phase).toEqual(JSON.parse(JSON.stringify(run)));
    for (const key of ["log", "genomes", "hybrids", "swarm", "harvest", "relics", "offers", "races", "dealt", "counted", "twins", "parts", "owned", "potent"]) {
      for (const bad of [null, 5, "x", [null], { x: null }]) {
        const read = parseRun(JSON.stringify({ ...run, [key]: bad }));
        // A choice of relics is put together again.
        if (key === "offers" && (run.phase === "reward" || run.phase === "act")) {
          expect(read, `${run.phase}: ${key} = ${JSON.stringify(bad)}`).toEqual(JSON.parse(JSON.stringify(run)));
          continue;
        }
        // An unknown name in there does no harm.
        if (key === "counted" && JSON.stringify(bad) === '{"x":null}') settle(newRecord(), read!, TODAY);
        else expect(read, `${run.phase}: ${key} = ${JSON.stringify(bad)}`).toBeUndefined();
      }
    }
  }
  expect(parseRun(JSON.stringify({ ...over("lost"), log: [{ name: "Landfall" }] }))).toBeUndefined();
});

test("runs with an unknown difficulty or day are not loaded, those without still are", () => {
  const read = (extra: object) => parseRun(JSON.stringify({ ...homeRun(1), ...extra }));
  expect(read({})).toBeDefined();
  expect(read({ difficulty: MAX_DIFFICULTY, daily: TODAY })).toBeDefined();
  for (const bad of [{ ended: "yesterday" }, { difficulty: MAX_DIFFICULTY + 1 }, { difficulty: -1 }, { difficulty: "2" }, { daily: 5 }, { daily: "today" }]) expect(read(bad)).toBeUndefined();
});
