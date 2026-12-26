import { ACTS } from "../content/act";
import { GENOME_KINDS, HYBRIDS } from "../content/genomes";
import { MUTATIONS } from "../content/mutations";
import { PARTS } from "../content/parts";
import { MAX_DIFFICULTY } from "../content/difficulty";
import { RELICS } from "../content/relics";
import { BUILDERS, towersOf } from "../content/builders";
import { RACES } from "../content/races";
import type { TowerKind } from "../sim/types";
import type { Journal } from "./journal";
import { type RunRecord, parseRecord } from "./record";
import { type Run, actOf, mendOffers, newRun } from "./run";

export const RUN_KEY = "xeno:run";
export const RECORD_KEY = "xeno:record";
export const JOURNAL_KEY = "xeno:journal";
/** Finished runs on their way into the record. */
const PENDING_KEY = "xeno:pending";

const isObject = (v: unknown) => typeof v === "object" && !!v && !Array.isArray(v);
const numbers = (v: object) => Object.values(v).every(Number.isFinite);

/** Whether everything the screens and the rules read without asking is there and of its kind. */
const isWhole = (run: Run) =>
  [run.genomes, run.hybrids, run.swarm, run.harvest].every(isObject) &&
  [run.twins, run.parts, run.owned, run.dealt, run.counted].every((v) => v === undefined || isObject(v)) &&
  [run.races, run.relics, run.offers, run.log, ...(run.potent === undefined ? [] : [run.potent])].every(Array.isArray) &&
  GENOME_KINDS.every((g) => g in run.genomes) &&
  [run.genomes, run.swarm, run.harvest, run.dealt ?? {}].every(numbers) &&
  run.log.every((m) => isObject(m) && typeof m.name === "string" && [m.core, m.kills, m.mined].every(Number.isFinite)) &&
  (run.adapting === undefined || run.adapting in MUTATIONS) &&
  // What the pages after a mission tell about it.
  (!["reward", "act"].includes(run.phase) || (!!run.log.length && !!run.adapting));

/** Reads a stored run; anything unknown or damaged reads as no run. */
export function parseRun(text: string | null): Run | undefined {
  try {
    const stored = JSON.parse(text ?? "");
    const run = { ...newRun(0), ...stored } as Run;
    // A choice of relics can be put together again, so nothing in it costs the player the run.
    if (run.phase === "reward" || run.phase === "act") run.offers = Array.isArray(run.offers) ? run.offers.filter((r) => typeof r === "string" && r in RELICS) : [];
    const mine = (t: string) => towersOf(run).includes(t as TowerKind);
    const known =
      stored.v === 2 &&
      isWhole(run) &&
      Number.isInteger(run.seed) &&
      ["race", "map", "mission", "reward", "camp", "act", "won", "lost"].includes(run.phase) &&
      run.builder in BUILDERS &&
      !!ACTS[run.act - 1] &&
      run.races.length === run.act - Number(run.phase === "race") &&
      run.races.every((r) => r in RACES) &&
      (run.phase === "race" ? !run.column && run.lane === undefined : !!actOf(run)[run.column] && (run.lane === undefined ? run.phase === "map" : !!actOf(run)[run.column][run.lane])) &&
      [run.core, run.maxCore, ...Object.values(run.genomes)].every(Number.isFinite) &&
      [...run.relics, ...run.offers].every((r) => r in RELICS) &&
      Number.isInteger(run.difficulty ?? 0) &&
      (run.difficulty ?? 0) >= 0 &&
      (run.difficulty ?? 0) <= MAX_DIFFICULTY &&
      [run.daily, run.ended].every((day) => day === undefined || /^\d{4}-\d\d-\d\d$/.test(day)) &&
      Object.keys(run.swarm).every((m) => m in MUTATIONS) &&
      (run.potent ?? []).every((t) => t in run.hybrids) &&
      Object.entries(run.twins ?? {}).every(([t, g]) => t in run.hybrids && g in HYBRIDS.railgun) &&
      Object.entries(run.parts ?? {}).every(([t, list]) => list.every((p) => run.owned?.[t as TowerKind]?.includes(p))) &&
      Object.entries(run.owned ?? {}).every(([t, list]) => mine(t) && list.every((p) => p in PARTS && (PARTS[p].tower ?? t) === t)) &&
      Object.entries(run.hybrids).every(([t, g]) => mine(t) && g in HYBRIDS.railgun);
    if (!known) return;
    // Without its ID it is still the same game.
    if (typeof run.runId !== "string") run.runId = undefined;
    return mendOffers(run);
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

/** What could not be stored the last time it was tried. */
const unsaved = new Set<string>();
/** Whether a reload would lose something, so the player can be told. */
export const losing = () => unsaved.size > 0;
const store = (key: string, value: unknown) => {
  if (quietly(() => (localStorage.setItem(key, JSON.stringify(value)), true))) unsaved.delete(key);
  else unsaved.add(key);
};
export const saveRun = (run: Run) => store(RUN_KEY, run);
/** Nothing when none is stored, or when nothing can be stored here. */
export function loadRecord(): RunRecord | undefined {
  const text = quietly(() => localStorage.getItem(RECORD_KEY));
  return text ? parseRecord(text) : undefined;
}
export const saveRecord = (record: RunRecord) => store(RECORD_KEY, record);
/** Writes the copy of the ledger's record, but never over what an older version has just written: the ledger has to take that over first. */
export function copyRecord(record: RunRecord) {
  const now = loadRecord();
  if (!now || now.rev !== undefined) saveRecord(record);
}

/** Also kept here, so a result waits for its record when nothing can be stored. */
const waiting = new Map<string, Run>();
/** Those that are done. When the list cannot be written they still stand in it. */
const done = new Set<string>();
/** Finished runs that are not in the record yet, oldest first. They outlive the run of the page: a new one may begin before they are saved. */
export function pendingRuns(): Run[] {
  const stored = quietly(() => JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]") as unknown);
  for (const item of Array.isArray(stored) ? stored : []) {
    const run = parseRun(JSON.stringify(item));
    if (run?.runId && !waiting.has(run.runId) && !done.has(run.runId)) waiting.set(run.runId, run);
  }
  return [...waiting.values()];
}
export function addPending(run: Run) {
  pendingRuns();
  waiting.set(run.runId!, run);
  store(PENDING_KEY, [...waiting.values()]);
}
export function dropPending({ runId }: Run) {
  pendingRuns();
  waiting.delete(runId!);
  done.add(runId!);
  if (waiting.size) return store(PENDING_KEY, [...waiting.values()]);
  unsaved.delete(PENDING_KEY);
  quietly(() => localStorage.removeItem(PENDING_KEY));
}

/** A new run may have the seed of the last one, so nothing of that may be left. */
export const dropJournal = () => quietly(() => localStorage.removeItem(JOURNAL_KEY));
export const saveJournal = (journal: Journal) => store(JOURNAL_KEY, journal);
export function loadJournal(): Journal | undefined {
  const journal = quietly(() => JSON.parse(localStorage.getItem(JOURNAL_KEY) ?? "null") as Journal | null);
  if (!journal || !Array.isArray(journal.entries)) return;
  return typeof journal.attempt === "string" ? journal : { ...journal, attempt: undefined };
}
export const readFlag = (key: string) => quietly(() => localStorage.getItem(`xeno:${key}`)) ?? undefined;
export const writeFlag = (key: string, value: string) => quietly(() => localStorage.setItem(`xeno:${key}`, value));

/** What the hints have explained on this device. Kept here as well, so that without a storage nothing comes twice in a visit. */
let told: Set<string> | undefined;
const stored = () => (readFlag("told") ?? "").split(",").filter(Boolean);
/** Before there was a list, `outfitted` alone said that the workshop was explained. */
const learned = () => (told ??= new Set([...stored(), ...(readFlag("outfitted") ? ["shop"] : [])]));
export const knows = (topic: string) => learned().has(topic);
export function learn(topic: string) {
  if (knows(topic)) return;
  // Another tab may have explained something else meanwhile.
  told = new Set([...learned(), ...stored(), topic]);
  writeFlag("told", [...told].join(","));
}
/** Whether there is anything the hints could explain again. */
export const hinted = () => learned().size > 0 || !!readFlag("trained");
/** Everything is explained again. An empty `trained` makes the next run a first one, whatever was played before. */
export function forget() {
  told = new Set();
  for (const flag of ["told", "outfitted", "trained"]) writeFlag(flag, "");
}
/** Whether a new run is the first on this device, or as good as that. */
export const untrained = (run?: Run) => readFlag("trained") === "" || (!readFlag("trained") && !run?.log.length);
