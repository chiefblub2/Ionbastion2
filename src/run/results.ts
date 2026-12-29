import { Conflict, type Settled, Unavailable, conclude, openRecord } from "./ledger";
import { type RunRecord, isOver, newRecord, settle } from "./record";
import type { Run } from "./run";
import { addPending, copyRecord, dropPending, loadRecord, loadRun, pendingRuns, saveRecord, saveRun } from "./storage";

/** How a finished run gets on: on its way into the ledger, not there after a try, or ended before with another outcome. */
export type Saving = "saving" | "failed" | "other";

export interface ResultsActions {
  /** The day a run ends on. */
  today: () => string;
  /** A run has its place in the record. */
  counted: (run: Run) => void;
  /** What the page says about results is no longer true. */
  changed: () => void;
}

/** Brings finished runs into the record (`ledger.ts`), each one once, and knows what to say about it meanwhile. */
export class Results {
  /** The copy in the local storage at first; the ledger may know more (`balance`). */
  record: RunRecord = loadRecord() ?? newRecord();
  saving: Saving | undefined;
  private busy = false;

  constructor(private on: ResultsActions) {}

  /** A run that has just ended, or has ended before there was a record: from now on it waits for the ledger. Any other is given back as it is. */
  close(run: Run): Run {
    if (!isOver(run) || run.counted) return run;
    const ended = { ...run, ended: run.ended ?? this.on.today() };
    addPending(ended);
    this.saving = "saving";
    return ended;
  }

  /** Another tab has written the record. */
  reread() {
    this.record = loadRecord() ?? this.record;
  }

  /** Counts the finished runs that still wait for it. What fails goes on waiting, with its ID and its day. */
  async balance() {
    if (this.busy) return;
    this.busy = true;
    let said = this.said();
    const show = () => {
      if (this.said() === said) return;
      said = this.said();
      this.on.changed();
    };
    if (this.saving) this.saving = "saving";
    show();
    try {
      this.record = await openRecord(this.on.today());
      for (let ended = pendingRuns()[0]; ended; ended = pendingRuns()[0]) await this.count(ended);
    } catch (error) {
      if (error instanceof Unavailable) this.countHere();
      else if (pendingRuns().length) this.saving = "failed";
    }
    this.busy = false;
    show();
  }

  private said = () => JSON.stringify([this.record.wins, this.record.runs, this.saving]);

  private async count(ended: Run) {
    try {
      const settled = await conclude(ended, this.record);
      copyRecord(settled.record);
      this.enter(settled);
    } catch (error) {
      if (!(error instanceof Conflict)) throw error;
      this.enter({ record: this.record, run: { ...ended, counted: {} } });
      this.saving = "other";
    }
  }

  /** Without a database the copy is all there is. */
  private countHere() {
    for (const ended of pendingRuns()) {
      const settled = settle(loadRecord() ?? this.record, ended, ended.ended!);
      saveRecord(settled.record);
      this.enter(settled);
    }
  }

  private enter({ record, run }: Settled) {
    this.record = record;
    dropPending(run);
    this.saving = pendingRuns().length ? "saving" : undefined;
    // The player may have begun another one, here or in another tab.
    if (loadRun()?.runId === run.runId) saveRun(run);
    this.on.counted(run);
  }
}
