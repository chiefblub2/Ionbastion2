import { MAX_DIFFICULTY } from "../content/difficulty";
import { ACTS } from "../content/act";
import { streamOf } from "../sim/rng";
import type { BuilderId, RaceId } from "../sim/types";
import { BUILDERS } from "../content/builders";
import { RACES } from "../content/races";
import type { Run } from "./run";

/** How a finished run went. */
export interface Result {
  /** Day it ended (UTC, `2026-12-23`); of a daily run the day it belongs to. */
  day: string;
  won: boolean;
  /** Missions won. */
  missions: number;
  difficulty: number;
  core: number;
  maxCore: number;
  daily?: true;
  /** Absent in results from before there was a choice. */
  builder?: BuilderId;
  races?: RaceId[];
}

export interface RunRecord {
  v: 1;
  /** Grows with every change (`ledger.ts`). Absent in what an older version of the game has written. */
  rev?: number;
  /** Wins by difficulty. */
  wins: number[];
  best?: Result;
  /** The last runs, newest first. */
  runs: Result[];
  /** The first finished try of the latest daily run. */
  daily?: Result;
}

export const KEPT_RUNS = 10;
export const MISSION_COUNT = ACTS.reduce((sum, a) => sum + a.stages.length, 0);
export const newRecord = (): RunRecord => ({ v: 1, wins: Array(MAX_DIFFICULTY + 1).fill(0), runs: [] });

/** The highest difficulty that can be chosen: every win opens the level after it. */
export const openTo = (record: RunRecord) => Math.min(MAX_DIFFICULTY, record.wins.findLastIndex((n) => n > 0) + 1);

/** A win beats any loss; then the difficulty counts for wins, the missions for losses. */
function beats(a: Result, b: Result) {
  const rank = (r: Result) => (r.won ? [1, r.difficulty, r.core] : [0, r.missions, r.difficulty]);
  const [x, y] = [rank(a), rank(b)];
  const at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && x[at] > y[at];
}

export const isOver = (run: Run) => run.phase === "won" || run.phase === "lost";

export const resultOf = (run: Run, today: string): Result => ({
  day: run.daily ?? run.ended ?? today,
  won: run.phase === "won",
  missions: run.log.length - Number(run.phase === "lost"),
  difficulty: run.difficulty ?? 0,
  core: run.core,
  maxCore: run.maxCore,
  builder: run.builder,
  races: run.races,
  ...(run.daily && { daily: true as const }),
});

/** Enters a finished run into the record, once; the run remembers what it brought. */
export function settle(record: RunRecord, run: Run, today: string): { record: RunRecord; run: Run } {
  if (!isOver(run) || run.counted) return { record, run };
  const result = resultOf(run, today);
  const best = !record.best || beats(result, record.best);
  // Days compare as text. A run from yesterday that ends today leaves today's result alone.
  const daily = !!result.daily && result.day > (record.daily?.day ?? "");
  const next: RunRecord = {
    ...record,
    wins: record.wins.map((n, d) => n + Number(result.won && d === result.difficulty)),
    runs: [result, ...record.runs].slice(0, KEPT_RUNS),
    ...(best && { best: result }),
    ...(daily && { daily: result }),
  };
  const opens = openTo(next);
  return { record: next, run: { ...run, counted: { ...(best && record.best && { best: true as const }), ...(daily && { daily: true as const }), ...(opens > openTo(record) && { opens }) } } };
}

/** Proof that a run was counted, by its ID. */
export interface Receipt {
  runId: string;
  result: Result;
  counted: NonNullable<Run["counted"]>;
}
/** Whether two results tell of the same end; the day may differ when two tabs finish a run around midnight. */
export const sameOutcome = (a: Result, b: Result) =>
  ([a, b] as const).map((r) => JSON.stringify([r.won, r.missions, r.difficulty, r.core, r.maxCore, r.builder, r.races, !!r.daily])).every((text, _, [first]) => text === first);

/** Adds what another version of the game has written into its own copy of the record. What is in both counts once. */
export function absorb(record: RunRecord, other: RunRecord): RunRecord {
  const known = new Set(record.runs.map((r) => JSON.stringify(r)));
  const best = [record.best, other.best].filter((r) => !!r).reduce<Result | undefined>((a, b) => (a && !beats(b, a) ? a : b), undefined);
  const daily = (other.daily?.day ?? "") > (record.daily?.day ?? "") ? other.daily : record.daily;
  return {
    ...record,
    wins: record.wins.map((n, d) => Math.max(n, other.wins[d] ?? 0)),
    runs: [...other.runs.filter((r) => !known.has(JSON.stringify(r))), ...record.runs].slice(0, KEPT_RUNS),
    ...(best && { best }),
    ...(daily && { daily }),
  };
}

export const dayOf = (date: Date) => date.toISOString().slice(0, 10);
/** Everyone gets the same seed on the same day. */
export const dailySeed = (day: string) => Math.floor(streamOf(0, "daily", day)() * 2 ** 32);

const isResult = (r: Result | undefined): r is Result =>
  !!r
    && /^\d{4}-\d\d-\d\d$/.test(r.day)
    && !Number.isNaN(Date.parse(r.day))
    && typeof r.won === "boolean"
    && [r.missions, r.core, r.maxCore].every(Number.isFinite)
    && Number.isInteger(r.difficulty)
    && r.difficulty >= 0
    && r.difficulty <= MAX_DIFFICULTY
    && (r.builder === undefined || r.builder in BUILDERS)
    && (r.races === undefined || (Array.isArray(r.races) && r.races.every((x) => x in RACES)));

/** Reads a stored record and keeps whatever part of it is sound. */
export function parseRecord(text: string | null): RunRecord {
  try {
    return soundRecord(JSON.parse(text ?? ""));
  } catch {
    return newRecord();
  }
}

export function soundRecord(value: unknown): RunRecord {
  const record = newRecord();
  try {
    const stored = value as Partial<RunRecord> | null;
    if (stored?.v !== 1) return record;
    const list = <T>(value: T[] | undefined) => (Array.isArray(value) ? value : []);
    const runs = list(stored.runs).filter(isResult).slice(0, KEPT_RUNS);
    // Whoever has finished a run has a best one: a damaged entry is found again among the last runs.
    const best = isResult(stored.best) ? stored.best : runs.reduce<Result | undefined>((a, b) => (a && !beats(b, a) ? a : b), undefined);
    return {
      ...record,
      ...(Number.isInteger(stored.rev) && { rev: stored.rev }),
      wins: record.wins.map((_, d) => (Number.isInteger(list(stored.wins)[d]) ? Math.max(0, stored.wins![d]) : 0)),
      runs,
      ...(best && { best }),
      ...(isResult(stored.daily) && { daily: stored.daily }),
    };
  } catch {
    return record;
  }
}
