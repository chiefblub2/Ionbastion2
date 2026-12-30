import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Settled } from "./ledger";
import { type RunRecord, newRecord, openTo, settle } from "./record";
import type { Run } from "./run";
import { homeRun } from "./sample";

const TODAY = "2026-12-26";
const over = (runId: string, phase: "won" | "lost" = "won", extra: Partial<Run> = {}): Run => ({
  ...homeRun(1),
  runId,
  ended: TODAY,
  column: 5,
  lane: 0,
  phase,
  log: Array(12).fill({ name: "Landfall", core: 9, kills: 1, mined: 1 }),
  ...extra,
});

/** What the browser keeps, and a tab that has just been opened on it. */
let kept: Map<string, string>;
async function tab() {
  vi.resetModules();
  const [ledger, storage] = [await import("./ledger"), await import("./storage")];
  return { ...ledger, ...storage };
}
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("indexedDB", new IDBFactory());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Everything that stands in the database. */
async function book() {
  const db = await new Promise<IDBDatabase>((done) => {
    const r = indexedDB.open("xeno", 1);
    r.onsuccess = () => done(r.result);
  });
  const tx = db.transaction(["receipts", "book"]);
  const get = <T>(r: IDBRequest<T>) => new Promise<T>((done) => (r.onsuccess = () => done(r.result)));
  const [receipts, record, run] = await Promise.all([get(tx.objectStore("receipts").getAll()), get(tx.objectStore("book").get("record")), get(tx.objectStore("book").get("run"))]);
  db.close();
  return { receipts, record: record as RunRecord, run: run as Run };
}
/** The write with this number fails, and with it its transaction. */
function breakAt(n: number, how: "throw" | "abort") {
  const spies = (["add", "put"] as const).map((name) => {
    const real = IDBObjectStore.prototype[name];
    return vi.spyOn(IDBObjectStore.prototype, name).mockImplementation(function (this: IDBObjectStore, ...given: unknown[]) {
      if (n-- !== 0) return real.apply(this as never, given as never);
      if (how === "throw") throw new DOMException("full", "QuotaExceededError");
      const request = real.apply(this as never, given as never);
      this.transaction.abort();
      return request;
    } as never);
  });
  return () => spies.forEach((s) => s.mockRestore());
}

test.each([0, 1, 2].flatMap((n) => (["throw", "abort"] as const).map((how) => [n, how] as const)))("a transaction that breaks at write %i (%s) leaves nothing, and the run counts once after two tries and two reloads", async (n, how) => {
  const one = await tab();
  const ended = over("R1");
  one.addPending(ended);
  const record = await one.openLedger(TODAY);
  const mend = breakAt(n, how);
  await expect(one.conclude(ended, record)).rejects.toThrow();
  mend();
  const nothing = await book();
  expect(nothing.receipts).toEqual([]);
  expect(nothing.record.wins[0]).toBe(0);
  expect(nothing.run).toBeUndefined();
  // The result waits, with its ID and its day.
  expect(one.pendingRuns()).toEqual([JSON.parse(JSON.stringify(ended))]);

  const all: Settled[] = [];
  for (let i = 0; i < 2; i++) all.push(await one.conclude(ended, record));
  for (let i = 0; i < 2; i++) {
    const again = await tab();
    const now = await again.openLedger("2026-12-27");
    all.push(await again.conclude(again.pendingRuns()[0], now));
  }
  for (const { record, run } of all) {
    expect(record.wins[0]).toBe(1);
    expect(openTo(record)).toBe(1);
    expect(run.counted).toEqual({ opens: 1 });
    expect(run.ended).toBe(TODAY);
  }
  const { receipts, record: now, run } = await book();
  expect(receipts).toHaveLength(1);
  expect(now.runs.map((r) => r.day)).toEqual([TODAY]);
  expect(run).toMatchObject({ runId: "R1", counted: { opens: 1 } });
});

test("two tabs that finish the same run count it once, another outcome is refused", async () => {
  const [a, b] = [await tab(), await tab()];
  const [ra, rb] = [await a.openLedger(TODAY), await b.openLedger(TODAY)];
  const settled = await Promise.all([a.conclude(over("R1"), ra), b.conclude(over("R1", "won", { ended: "2026-12-27" }), rb)]);
  expect(settled.map((s) => s.record.wins[0])).toEqual([1, 1]);
  await expect(b.conclude(over("R1", "lost"), rb)).rejects.toBeInstanceOf(b.Conflict);
  const { receipts, record } = await book();
  expect([receipts.length, record.wins[0], record.runs.length]).toEqual([1, 1, 1]);
});

test("a write on an old record is refused, and goes through on the new one without losing the other tab's", async () => {
  const [a, b] = [await tab(), await tab()];
  const [ra, rb] = [await a.openLedger(TODAY), await b.openLedger(TODAY)];
  await a.complete(over("R1"), ra.rev);
  await expect(b.complete(over("R2", "won", { difficulty: 1 }), rb.rev)).rejects.toBeInstanceOf(b.Stale);
  const { record } = await b.conclude(over("R2", "won", { difficulty: 1 }), rb);
  expect(record.wins.slice(0, 2)).toEqual([1, 1]);
  expect(record.runs).toHaveLength(2);
});

test("what an older version has kept is taken over once, with the runs it has counted", async () => {
  const old = settle(newRecord(), over("R1"), TODAY);
  kept.set("xeno:record", JSON.stringify(old.record));
  kept.set("xeno:run", JSON.stringify(old.run));
  const before = new Map(kept);
  // The first try fails: the old data stays as it is.
  const one = await tab();
  const mend = breakAt(0, "abort");
  await expect(one.openLedger(TODAY)).rejects.toThrow();
  mend();
  expect(kept).toEqual(before);
  expect(one.loadRecord()).toEqual(old.record);

  const record = await one.openLedger(TODAY);
  expect(record).toEqual({ ...old.record, rev: 1 });
  one.saveRecord(record);
  const again = await (await tab()).openLedger(TODAY);
  expect(again).toEqual(record);
  // The counted run cannot come in a second time.
  const { counted: _, ...open } = old.run;
  expect((await one.conclude(open, record)).record.wins[0]).toBe(1);
});

test("a win entered by an older version that was opened again in between is not lost", async () => {
  const one = await tab();
  const { record } = await one.conclude(over("R1"), await one.openLedger(TODAY));
  // It reads the copy, drops what it does not know, and writes it back.
  const { rev: _, ...copy } = settle(record, over("R2", "won", { difficulty: 1 }), TODAY).record;
  kept.set("xeno:record", JSON.stringify(copy));
  const now = await (await tab()).openLedger(TODAY);
  expect(now.wins.slice(0, 2)).toEqual([1, 1]);
  expect(now.runs).toHaveLength(2);
  expect(now.rev).toBeGreaterThan(record.rev!);
});

test("what an older version writes while the ledger opens or counts is taken over, not overwritten", async () => {
  const theirs = JSON.stringify(settle(newRecord(), over("R2", "won", { difficulty: 1 }), TODAY).record);
  const one = await tab();
  const opening = one.openRecord(TODAY);
  kept.set("xeno:record", theirs);
  const record = await opening;
  expect(record.wins.slice(0, 2)).toEqual([0, 1]);
  expect(one.loadRecord()).toEqual(record);

  const counting = one.conclude(over("R1"), record);
  kept.set("xeno:record", theirs);
  one.copyRecord((await counting).record);
  expect(kept.get("xeno:record")).toBe(theirs);
  expect((await one.openRecord(TODAY)).wins.slice(0, 2)).toEqual([1, 1]);
});

test("finished runs wait even when a new one begins, and when nothing can be stored", async () => {
  const one = await tab();
  one.addPending(over("R1"));
  one.addPending(over("R2", "lost"));
  const two = await tab();
  expect(two.pendingRuns().map((r) => r.runId)).toEqual(["R1", "R2"]);
  two.dropPending(over("R1"));
  expect((await tab()).pendingRuns().map((r) => r.runId)).toEqual(["R2"]);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem: () => {} });
  const three = await tab();
  three.addPending(over("R3"));
  expect(three.pendingRuns().map((r) => r.runId)).toEqual(["R3"]);
  expect(three.losing()).toBe(true);
});

test("a counted run does not come back when the list of waiting runs cannot be written", async () => {
  const one = await tab();
  one.addPending(over("R1"));
  one.addPending(over("R2"));
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: () => { throw new Error("full"); }, removeItem: () => { throw new Error("full"); } });
  one.dropPending(over("R1"));
  expect(one.pendingRuns().map((r) => r.runId)).toEqual(["R2"]);
  one.dropPending(over("R2"));
  expect(one.pendingRuns()).toEqual([]);
});

test("without a database the page is told so", async () => {
  vi.stubGlobal("indexedDB", undefined);
  const one = await tab();
  await expect(one.openLedger(TODAY)).rejects.toBeInstanceOf(one.Unavailable);
});
