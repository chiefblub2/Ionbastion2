import { type Receipt, type RunRecord, absorb, isOver, newRecord, resultOf, sameOutcome, settle, soundRecord } from "./record";
import type { Run } from "./run";
import { loadRecord, loadRun, saveRecord } from "./storage";

/**
 * Where finished runs are counted (IndexedDB). One transaction writes the receipt of the run, the new record and the counted run, so a run counts once
 * or not at all, however often it is tried and in however many tabs.
 * `xeno:record` in the local storage stays a copy of the record: the page needs it at once when it opens, and older versions of the game read it.
 */
const NAME = "xeno";
const STORES = ["receipts", "book"];
/** Milliseconds until a transaction counts as failed. When it goes through later after all, the next try finds its receipt. */
const PATIENCE = 10_000;

/** The run was counted before with another outcome. */
export class Conflict extends Error {}
/** The record has changed since it was read. */
export class Stale extends Error {}
/** The browser keeps nothing for this page. */
export class Unavailable extends Error {}

let opened: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((done, fail) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(NAME, 1);
    } catch {
      return fail(new Unavailable());
    }
    request.onupgradeneeded = () => {
      request.result.createObjectStore("receipts", { keyPath: "runId" });
      request.result.createObjectStore("book");
    };
    request.onerror = () => fail(["SecurityError", "InvalidStateError"].includes(request.error?.name ?? "") ? new Unavailable() : request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        opened = undefined;
      };
      db.onclose = () => (opened = undefined);
      done(db);
    };
  }).catch((error) => {
    opened = undefined;
    throw error;
  });
  return opened;
}

const asked = <T>(request: IDBRequest<T>) =>
  new Promise<T>((done, fail) => {
    request.onsuccess = () => done(request.result);
    request.onerror = () => fail(request.error);
  });

/** Runs `work` in one transaction and gives its result once everything is written; whatever fails in it leaves nothing behind. */
async function within<T>(work: (receipts: IDBObjectStore, book: IDBObjectStore) => Promise<T>): Promise<T> {
  let tx: IDBTransaction | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let late = false;
  const go = async () => {
    const db = await open();
    if (late) throw new Error("too late");
    const mine = (tx = db.transaction(STORES, "readwrite", { durability: "strict" }));
    const written = new Promise<void>((done, fail) => {
      mine.oncomplete = () => done();
      mine.onabort = () => fail(mine.error ?? new Error("aborted"));
    });
    const [result] = await Promise.all([work(mine.objectStore("receipts"), mine.objectStore("book")), written]);
    return result;
  };
  const tired = new Promise<never>((_, fail) => (timer = setTimeout(() => ((late = true), fail(new Error("the storage does not answer"))), PATIENCE)));
  try {
    return await Promise.race([go(), tired]);
  } catch (error) {
    try {
      tx?.abort();
    } catch {
      // It is over already.
    }
    throw error;
  } finally {
    clearTimeout(timer!);
  }
}

/**
 * The record as it stands. Takes over what an older version has written into the local storage, which keeps it until the new copy is there,
 * and a receipt for the finished run that version has counted.
 */
export const openLedger = (today: string): Promise<RunRecord> =>
  within(async (receipts, book) => {
    const [stored, copy, run] = [await asked(book.get("record")), loadRecord(), loadRun()];
    let record = stored && soundRecord(stored);
    if (!record || (copy && copy.rev === undefined)) {
      record = { ...absorb(record ?? newRecord(), copy ?? newRecord()), rev: Math.max(record?.rev ?? 0, copy?.rev ?? 0) + 1 };
      await asked(book.put(record, "record"));
    }
    if (run?.runId && isOver(run) && run.counted && !(await asked(receipts.get(run.runId)))) {
      const receipt: Receipt = { runId: run.runId, result: resultOf(run, today), counted: run.counted };
      await asked(receipts.add(receipt));
    }
    return record;
  });

/** `openLedger`, and brings the copy up to date. A tab with an older version may write there meanwhile; then it is read again. */
export async function openRecord(today: string): Promise<RunRecord> {
  for (;;) {
    const before = JSON.stringify(loadRecord());
    const record = await openLedger(today);
    if (JSON.stringify(loadRecord()) !== before) continue;
    saveRecord(record);
    return record;
  }
}

export interface Settled {
  record: RunRecord;
  run: Run;
}
/** Counts a finished run, which has its ID and its day. `rev`: the record it is to be added to. The same again gives what was written the first time. */
export const complete = (ended: Run, rev: number | undefined): Promise<Settled> =>
  within(async (receipts, book) => {
    const { runId, ended: day } = ended;
    if (!runId || !day || !isOver(ended)) throw new Error("the run is not finished");
    const [receipt, stored] = [(await asked(receipts.get(runId))) as Receipt | undefined, await asked(book.get("record"))];
    const record = stored && soundRecord(stored);
    if (receipt) {
      if (!sameOutcome(receipt.result, resultOf(ended, day))) throw new Conflict();
      return { record: record ?? newRecord(), run: { ...ended, counted: receipt.counted } };
    }
    if (!record || record.rev !== rev) throw new Stale();
    const settled = settle(record, { ...ended, counted: undefined }, day);
    const next = { ...settled.record, rev: record.rev! + 1 };
    await asked(receipts.add({ runId, result: resultOf(ended, day), counted: settled.run.counted! } satisfies Receipt));
    await asked(book.put(next, "record"));
    await asked(book.put(settled.run, "run"));
    return { record: next, run: settled.run };
  });

/** `complete` on the record as it stands now: another tab may have added to it since this one read it. */
export async function conclude(ended: Run, record: RunRecord): Promise<Settled> {
  for (let tries = 0; ; tries++) {
    try {
      return await complete(ended, record.rev);
    } catch (error) {
      if (!(error instanceof Stale) || tries === 3) throw error;
      record = await openLedger(ended.ended!);
    }
  }
}
