import { ACTS } from "./content/act";
import type { Play } from "./play";
import { type Journal, newJournal, replay } from "./run/journal";
import { dayOf, isOver } from "./run/record";
import { Results } from "./run/results";
import { type Run, actOf, choose, finishMission, missionOf, newsOf, stopOf } from "./run/run";
import { JOURNAL_KEY, RECORD_KEY, RUN_KEY, dropJournal, loadJournal, loadRun, saveJournal, saveRun, writeFlag } from "./run/storage";
import { Game } from "./sim/game";
import type { Command } from "./sim/types";
import { newId } from "./telemetry/id";
import type { Telemetry } from "./telemetry/telemetry";
import type { HudRun } from "./ui/hud";

export interface SessionActions {
  /** Shows the title, or what the run stands at. */
  show: (screen: "title" | "run", run?: Run) => void;
  /** Shows the board. */
  play: () => void;
  /** The player leaves the board. */
  leave: () => void;
  /** Whether a menu covers the board. */
  away: () => boolean;
  /** A wave under way stands still until the player goes on. */
  held: () => void;
  /** The mission had to start over, because the rules have changed since. */
  restarted: () => void;
  /** What there is to say about finished runs is another. */
  changed: () => void;
}

/** Milliseconds between two times a wave under way is stored. */
const KEEP_EVERY = 4000;
/** Runs of older versions have no ID yet. */
const named = (r: Run): Run => (r.runId ? r : { ...r, runId: newId() });
const stored = () => {
  const r = loadRun();
  return r && named(r);
};
export const today = () => dayOf(new Date());

/** The player's run on this page: which step it is at, the mission under way, and what of both is stored. */
export class Session {
  run: Run | undefined = stored();
  /** The mission under way; absent outside a run. */
  private journal: Journal | undefined;
  /** Whether a mission stands alone on the page (`?mission=`), until the player goes into a run. */
  alone: boolean;
  /** Finished runs on their way into the record. */
  readonly results = new Results({
    today,
    counted: (counted) => {
      if (this.run?.runId === counted.runId) this.run = counted;
    },
    changed: () => this.on.changed(),
  });

  /** `single`: the page was opened for one mission. `trial`: a run for testing, kept out of the way of the player's own until a choice is made. */
  constructor(
    private play: Pick<Play, "game" | "load" | "paused" | "running">,
    private telemetry: Pick<Telemetry, "abandon" | "begin" | "leave" | "mission" | "resume" | "step">,
    private on: SessionActions,
    private from: { single?: boolean; trial?: Run } = {},
  ) {
    this.alone = !!from.single;
    if (this.run) saveRun((this.run = this.results.close(this.run)));
    if (from.trial) this.run = from.trial;
  }

  /** The run the page is about, if it is about one. */
  get mine() {
    return this.alone ? undefined : this.run;
  }
  /** Whether the board shows a mission of the run. */
  get inMission() {
    return !!this.journal;
  }
  /** Hints lead through the first mission, until it has been won once. */
  get guided() {
    return !!this.journal && !!this.run?.first && this.run.act === 1 && this.run.column === 0;
  }
  /** What the interface says about the mission beside what is on the board. */
  get about(): HudRun {
    const { run } = this;
    if (!this.journal || !run) return {};
    return {
      guide: this.guided,
      learns: run.act < ACTS.length || run.column < actOf(run).length - 1,
      news: newsOf(run, stopOf(run)),
      relics: run.relics,
      difficulty: run.difficulty,
    };
  }

  /** A daily run may be played again with the same seed, so nothing of the last mission may be left. */
  begin(next: Run) {
    this.join();
    if (this.run && !isOver(this.run)) this.telemetry.abandon(this.run, this.run.phase === "mission" ? (this.journal ?? loadJournal())?.attempt : undefined);
    this.journal = undefined;
    dropJournal();
    this.run = named(next);
    this.telemetry.begin(this.run);
    this.go(this.run.phase === "race" ? this.run : choose(this.run, 0));
  }

  resume() {
    this.join();
    this.telemetry.resume(this.run!);
    this.enter();
  }

  /** The page is about the player's run from now on. */
  private join() {
    if (!this.alone) return;
    this.alone = false;
    this.telemetry.leave();
  }

  /** The run takes a step. */
  go(next: Run) {
    this.join();
    const was = this.run!;
    this.run = this.results.close(named(next));
    saveRun(this.run);
    this.telemetry.step(was, this.run);
    this.enter();
    if (this.results.saving === "saving") void this.results.balance();
  }

  /** Shows whatever the run stands at. A wave under way waits until the player is ready. */
  enter() {
    if (this.run!.phase !== "mission") return this.on.show("run", this.run);
    this.open();
    if (this.play.game.state.status !== "wave") return;
    this.play.paused = true;
    this.on.held();
  }

  private open() {
    const { play } = this;
    const mission = missionOf(this.run!);
    // Before the first mission there is none on the board.
    const here = play.game as Game | undefined;
    if (here?.mission.id === mission.id && this.journal && here.state.status !== "won" && here.state.status !== "lost") return this.on.play();
    const saved = loadJournal();
    const restored = saved && replay(mission, saved);
    this.journal = restored ? { ...saved, attempt: saved.attempt ?? newId() } : newJournal(mission, newId());
    play.load(restored ?? new Game(mission));
    // From now on a reload goes on with this attempt.
    this.keep();
    const again = saved?.mission === mission.id && !restored;
    this.telemetry.mission(restored ? "restored" : again ? "again" : "new", this.journal.attempt!);
    this.on.play();
    if (again && saved.entries.length) this.on.restarted();
  }

  title() {
    this.keep();
    this.on.leave();
    this.on.show("title", this.run);
  }

  /** Leaves an ended mission. */
  finish() {
    const { play, run } = this;
    if (!run || !this.journal) {
      play.load(new Game(play.game.mission));
      return this.telemetry.mission("new", newId());
    }
    this.journal = undefined;
    if (play.game.state.status === "won") writeFlag("trained", "yes");
    this.on.leave();
    this.telemetry.leave();
    this.go(finishMission(run, play.game.state));
  }

  /** A command belongs to the mission under way from now on. */
  note(tick: number, c: Command) {
    if (!this.journal) return;
    this.journal.entries.push([tick, c]);
    this.keep();
  }

  /** Stores the mission under way, so a reload picks it up at the same tick. */
  keep = () => {
    if (!this.journal) return;
    this.journal.tick = this.play.game.state.tick;
    this.journal.hash = this.play.game.hash();
    saveJournal(this.journal);
  };

  /** Stores the mission from time to time and whenever the page may end, and listens for other tabs. */
  watch() {
    addEventListener("storage", (e) => this.elsewhere(e));
    addEventListener("pagehide", this.keep);
    document.addEventListener("visibilitychange", () => document.hidden && this.keep());
    setInterval(() => this.play.running && !this.on.away() && this.keep(), KEEP_EVERY);
  }

  /** Whoever played last in another tab goes on there; this one lets go of the run, so the two never overwrite each other. */
  elsewhere({ key, oldValue, newValue }: Pick<StorageEvent, "key" | "oldValue" | "newValue">) {
    if (this.from.single || newValue === oldValue) return;
    if (key === RECORD_KEY) this.results.reread();
    else if (key === RUN_KEY || key === null || (key === JOURNAL_KEY && this.journal && newValue)) {
      this.journal = undefined;
      // The mission of this tab does not belong to that run.
      this.telemetry.leave();
      this.run = stored();
      this.title();
    }
  }
}
