import { HYBRIDS } from "../content/genomes";
import { ACTS } from "../content/missions";
import { MUTATIONS } from "../content/mutations";
import { PARTS } from "../content/parts";
import { MAX_DIFFICULTY } from "../content/difficulty";
import { RELICS } from "../content/relics";
import { TOWERS } from "../content/towers";
import type { TowerKind } from "../sim/types";
import type { Journal } from "./journal";
import { type RunRecord, parseRecord } from "./record";
import { type Run, actOf, newRun } from "./run";

export const RUN_KEY = "xeno:run";
export const RECORD_KEY = "xeno:record";
export const JOURNAL_KEY = "xeno:journal";

/** Reads a stored run; anything unknown or damaged reads as no run. Runs from before the second act stand in the first; Xenite of older ones is dropped, and whoever had spliced in a camp has used it. */
export function parseRun(text: string | null): Run | undefined {
  try {
    const { xenite: _, ...stored } = JSON.parse(text ?? "");
    if (stored.campUsed === "splice") stored.campUsed = "genomes";
    const run = { ...newRun(0), ...stored } as Run;
    const known =
      stored.v === 1 &&
      Number.isInteger(run.seed) &&
      ["map", "mission", "reward", "camp", "act", "won", "lost"].includes(run.phase) &&
      !!ACTS[run.act - 1] &&
      !!actOf(run.seed, run.act)[run.column] &&
      (run.lane === undefined || !!actOf(run.seed, run.act)[run.column][run.lane]) &&
      (run.lane !== undefined || run.phase === "map") &&
      [run.core, run.maxCore, ...Object.values(run.genomes)].every(Number.isFinite) &&
      [...run.relics, ...run.offers].every((r) => r in RELICS) &&
      Number.isInteger(run.difficulty ?? 0) &&
      (run.difficulty ?? 0) >= 0 &&
      (run.difficulty ?? 0) <= MAX_DIFFICULTY &&
      (run.daily === undefined || /^\d{4}-\d\d-\d\d$/.test(run.daily)) &&
      Object.keys(run.swarm).every((m) => m in MUTATIONS) &&
      (run.potent ?? []).every((t) => t in run.hybrids) &&
      Object.entries(run.twins ?? {}).every(([t, g]) => t in run.hybrids && g in HYBRIDS.railgun) &&
      Object.entries(run.parts ?? {}).every(([t, list]) => list.every((p) => run.owned?.[t as TowerKind]?.includes(p))) &&
      Object.entries(run.owned ?? {}).every(([t, list]) => t in TOWERS && list.every((p) => p in PARTS && (PARTS[p].tower ?? t) === t)) &&
      Object.entries(run.hybrids).every(([t, g]) => t in TOWERS && g in HYBRIDS.railgun);
    return known ? run : undefined;
  } catch {
    return undefined;
  }
}

/** Storage may be missing or full (private windows, embedded pages); the game then plays on without it. */
const quietly = <T>(work: () => T): T | undefined => {
  try {
    return work();
  } catch {
    return undefined;
  }
};

export const loadRun = () => parseRun(quietly(() => localStorage.getItem(RUN_KEY)) ?? null);
export const saveRun = (run: Run) => quietly(() => localStorage.setItem(RUN_KEY, JSON.stringify(run)));
/** Nothing when none is stored, or when nothing can be stored here. */
export function loadRecord(): RunRecord | undefined {
  const text = quietly(() => localStorage.getItem(RECORD_KEY));
  return text ? parseRecord(text) : undefined;
}
export const saveRecord = (record: RunRecord) => quietly(() => localStorage.setItem(RECORD_KEY, JSON.stringify(record)));
/** A new run may have the seed of the last one, so nothing of that may be left. */
export const dropJournal = () => quietly(() => localStorage.removeItem(JOURNAL_KEY));
export const saveJournal = (journal: Journal) => quietly(() => localStorage.setItem(JOURNAL_KEY, JSON.stringify(journal)));
export function loadJournal(): Journal | undefined {
  const journal = quietly(() => JSON.parse(localStorage.getItem(JOURNAL_KEY) ?? "null") as Journal | null);
  return journal && Array.isArray(journal.entries) ? journal : undefined;
}
export const readFlag = (key: string) => quietly(() => localStorage.getItem(`xeno:${key}`)) ?? undefined;
export const writeFlag = (key: string, value: string) => quietly(() => localStorage.setItem(`xeno:${key}`, value));
