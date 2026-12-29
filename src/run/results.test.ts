import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Run } from "./run";
import { homeRun } from "./sample";

const TODAY = "2026-12-26";
const finished = (runId: string, phase: "won" | "lost" = "won"): Run => ({ ...homeRun(1), runId, column: 5, lane: 0, phase, log: Array(12).fill({ name: "Landfall", core: 9, kills: 1, mined: 1 }) });

let kept: Map<string, string>;
/** A tab that has just been opened, and what its page was told. */
async function tab() {
  vi.resetModules();
  const [{ Results }, storage] = [await import("./results"), await import("./storage")];
  const told: (string | undefined)[] = [];
  const counted: Run[] = [];
  const results = new Results({ today: () => TODAY, counted: (run) => counted.push(run), changed: () => told.push(results.saving) });
  return { results, told, counted, ...storage };
}
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("indexedDB", new IDBFactory());
});
afterEach(() => vi.unstubAllGlobals());

test("a run that goes on is given back as it is, one that has ended waits with its day", async () => {
  const { results, pendingRuns } = await tab();
  const going = homeRun(1);
  expect(results.close(going)).toBe(going);
  expect([results.saving, pendingRuns()]).toEqual([undefined, []]);
  expect(results.close(finished("R1")).ended).toBe(TODAY);
  expect(results.saving).toBe("saving");
  expect(pendingRuns().map((r) => r.runId)).toEqual(["R1"]);
});

test("a finished run is counted once, also when it is asked for twice, and the stored run knows it", async () => {
  const { results, counted, told, pendingRuns, saveRun, loadRun } = await tab();
  saveRun(results.close(finished("R1")));
  await Promise.all([results.balance(), results.balance()]);
  await results.balance();
  expect(results.record.wins[0]).toBe(1);
  expect(counted.map((r) => r.runId)).toEqual(["R1"]);
  expect(loadRun()!.counted).toBeDefined();
  expect([results.saving, pendingRuns()]).toEqual([undefined, []]);
  expect(told).toEqual([undefined]);
});

test("a result that cannot be written stays, says so, and says that it is being saved with the next try", async () => {
  const { results, told, counted, pendingRuns } = await tab();
  results.close(finished("R1"));
  const works = indexedDB;
  vi.stubGlobal("indexedDB", { open: () => { const r = { error: new DOMException("full", "QuotaExceededError") } as unknown as IDBOpenDBRequest; queueMicrotask(() => r.onerror?.({} as Event)); return r; } });
  await results.balance();
  expect([results.saving, counted.length, pendingRuns().length, results.record.wins[0]]).toEqual(["failed", 0, 1, 0]);
  vi.stubGlobal("indexedDB", works);
  await results.balance();
  expect(told).toEqual(["failed", "saving", undefined]);
  expect([counted.length, pendingRuns().length, results.record.wins[0]]).toEqual([1, 0, 1]);
});

test("a run that ended differently in another tab counts there only, and the page says so", async () => {
  const one = await tab();
  one.results.close(finished("R1", "won"));
  await one.results.balance();
  const two = await tab();
  two.results.close(finished("R1", "lost"));
  await two.results.balance();
  expect(two.results.saving).toBe("other");
  expect([two.results.record.wins[0], two.results.record.runs.length, two.pendingRuns().length]).toEqual([1, 1, 0]);
});

test("without a database results are counted in the local storage", async () => {
  vi.stubGlobal("indexedDB", { open: () => { throw new DOMException("no", "SecurityError"); } });
  const { results, loadRecord } = await tab();
  results.close(finished("R1"));
  results.close(finished("R2", "lost"));
  await results.balance();
  expect(results.saving).toBeUndefined();
  expect([loadRecord()!.wins[0], loadRecord()!.runs.length]).toEqual([1, 2]);
});
