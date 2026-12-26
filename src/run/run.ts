import { ACTS, RUN } from "../content/act";
import { PARTS, SLOTS } from "../content/parts";
import { rulesOf } from "../content/difficulty";
import { GENOME_KINDS } from "../content/genomes";
import { HOMES, RACES, RACE_IDS, stageOf } from "../content/races";
import { ANSWER, MAX_MUTATION, MUTATIONS, MUTATION_KINDS, wildsOf } from "../content/mutations";
import { RELICS, RELIC_KINDS, modsOf, strongAfter } from "../content/relics";
import { vary } from "../content/vary";
import { fnv } from "../sim/hash";
import { streamOf } from "../sim/rng";
import type { BuilderId, DamageType, GameMap, Genome, Mission, MutationKind, PartId, RaceId, RelicKind, State, Swarm, TowerKind } from "../sim/types";
import { wavesOf } from "./waves";

export const DAMAGE_TYPES: DamageType[] = ["kinetic", "thermal", "shock", "acid"];

/** One stop of the act. */
export type Stop =
  | { kind: "mission"; stage: number; map: GameMap; elite: boolean; wild?: { kind: MutationKind; level: number } }
  | { kind: "camp" };

export interface MissionLog {
  name: string;
  core: number;
  kills: number;
  mined: number;
}

export interface Run {
  v: 2;
  /** Tells this run from any other, also one with the same seed (`docs/data-layer.md`). The page gives it; the rules never ask for it. */
  runId?: string;
  /** Begun with a switch in the address. */
  test?: true;
  seed: number;
  builder: BuilderId;
  /** From 1 on. */
  act: number;
  /** The race of each act so far; the last one is that of the act under way, unless the player is still choosing it (`race`). */
  races: RaceId[];
  /** Position in the act; `lane` once a stop of the column is chosen. */
  column: number;
  lane?: number;
  phase: "race" | "map" | "mission" | "reward" | "camp" | "act" | "won" | "lost";
  core: number;
  maxCore: number;
  genomes: Record<Genome, number>;
  hybrids: Partial<Record<TowerKind, Genome>>;
  /** Towers whose genome is at level II; absent until there is one. */
  potent?: TowerKind[];
  /** Second genomes; absent until there is one. */
  twins?: Partial<Record<TowerKind, Genome>>;
  /** Weapon parts the player has bought, and those fitted now, in the order of their slots; absent until there are any. */
  owned?: Partial<Record<TowerKind, PartId[]>>;
  parts?: Partial<Record<TowerKind, PartId[]>>;
  swarm: Swarm;
  /** The swarm's answer to the last mission; it takes hold in the next one. */
  adapting?: MutationKind;
  /** Damage of the last mission by type, for the reward screen. */
  dealt?: State["dealt"];
  relics: RelicKind[];
  offers: RelicKind[];
  /** Fingerprint of the relics that `offers` were drawn from; absent in runs of older versions. */
  pool?: number;
  /** Genomes the last mission brought, for the reward screen. */
  harvest: Partial<Record<Genome, number>>;
  /** A camp repairs or gives genomes; with the Field Crew both. */
  campUsed?: "repair" | "genomes" | "both";
  log: MissionLog[];
  /** The player has never won a mission: hints, and the waves they are written for. */
  first?: true;
  /** Absent at normal difficulty. */
  difficulty?: number;
  /** The day of a daily run. */
  daily?: string;
  /** The day it ended (UTC). Noted at once, so it stays the same however late the run gets into the record. */
  ended?: string;
  /** Set once a finished run stands in the record: whether it is the new best, the day's daily result, and which difficulty it opened. */
  counted?: { best?: true; daily?: true; opens?: number };
}


/** The race of the act under way; only once it is chosen. */
export const raceOf = ({ act, races }: Pick<Run, "act" | "races">) => RACES[races[act - 1]];

/** An act follows from the seed and its race alone: a run only stores where it stands. */
export function actOf(run: Pick<Run, "seed" | "act" | "races">): Stop[][] {
  const { seed, act } = run;
  const random = streamOf(seed, "act", act);
  const [first, a, b, last] = raceOf(run).stages.map((s) => s.map);
  const maps = random() < 0.5 ? [a, b] : [b, a];
  const wilds = wildsOf(act);
  const wild = () => wilds.splice(Math.floor(random() * wilds.length), 1)[0];
  const mission = (stage: number, map: GameMap, extra: Partial<Stop & { kind: "mission" }> = {}): Stop => ({ kind: "mission", stage, map: vary(map, streamOf(seed, "map", map.id)), elite: false, ...extra });
  return [
    [mission(0, first)],
    [mission(1, maps[0], { wild: { kind: wild(), level: 1 } }), mission(1, maps[1], { wild: { kind: wild(), level: 1 } })],
    [{ kind: "camp" }],
    [mission(2, maps[1], { wild: { kind: wild(), level: 1 } }), mission(2, maps[0], { elite: true, wild: { kind: wild(), level: RUN.elite.wild } })],
    [{ kind: "camp" }],
    [mission(3, last)],
  ];
}

/** What the aliens carry from the start at higher difficulties. */
function born(seed: number, difficulty: number): Swarm {
  const { mutation } = rulesOf(difficulty);
  const kinds = wildsOf(1);
  return mutation ? { [kinds[Math.floor(streamOf(seed, "born")() * kinds.length)]]: mutation } : {};
}

/** The hints of the very first run belong to the Colony; every other run begins with a choice. */
export const newRun = (seed: number, { first, difficulty = 0, daily, builder = "gunner", races = first ? [HOMES[0]] : [] }: { first?: boolean; difficulty?: number; daily?: string; builder?: BuilderId; races?: RaceId[] } = {}): Run => ({
  v: 2,
  seed: seed >>> 0,
  builder,
  act: 1,
  races,
  column: 0,
  phase: races.length ? "map" : "race",
  core: RUN.core,
  maxCore: RUN.core,
  genomes: { chitin: 0, spore: 0, synapse: 0 },
  hybrids: {},
  swarm: born(seed, difficulty),
  relics: [],
  offers: [],
  harvest: {},
  log: [],
  ...(first && { first }),
  ...(difficulty && { difficulty }),
  ...(daily && { daily }),
});

/** The races to choose from before an act; none comes twice in a run. */
export function racesFor({ seed, act, races }: Pick<Run, "seed" | "act" | "races">): RaceId[] {
  const random = streamOf(seed, "races", act);
  const left = RACE_IDS.filter((r) => !races.slice(0, act - 1).includes(r));
  return Array.from({ length: RUN.races }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
}
/** Begins the act against a race. */
export const meet = (run: Run, race: RaceId): Run => ({ ...run, races: [...run.races, race], phase: "map" });
export const chooseRace = (run: Run, race: RaceId): Run => (run.phase === "race" && racesFor(run).includes(race) ? meet(run, race) : run);

/** The swarm as it will stand at a stop: what it has, its answer and the stop's wild mutation. */
export function forecast(run: Run, stop: Stop): Swarm {
  const swarm = { ...run.swarm };
  const raise = (kind: MutationKind, by: number) => (swarm[kind] = Math.min(MAX_MUTATION, (swarm[kind] ?? 0) + by));
  if (stop.kind !== "mission") return swarm;
  if (run.adapting) raise(run.adapting, 1);
  if (stop.wild) raise(stop.wild.kind, stop.wild.level);
  return swarm;
}

/** What a stop adds to the swarm: its answer to the last mission and the mutation that grows there in the wild. */
export function newsOf(run: Run, stop: Stop | undefined): { learned?: MutationKind; wild?: MutationKind } {
  if (stop?.kind !== "mission") return {};
  // Once deployed the answer has taken hold; the damage behind it is still known.
  const learned = run.adapting ?? (run.phase === "mission" && run.dealt ? ANSWER[mostDealt(run.dealt)] : undefined);
  return { ...(learned && { learned }), ...(stop.wild && { wild: stop.wild.kind }) };
}

export function choose(run: Run, lane: number): Run {
  const stop = actOf(run)[run.column]?.[lane];
  if (run.phase !== "map" || !stop) return run;
  if (stop.kind === "camp") return { ...run, lane, phase: "camp", campUsed: undefined };
  return { ...run, lane, phase: "mission", swarm: forecast(run, stop), adapting: undefined };
}

export function stopOf(run: Run): Stop | undefined {
  return run.lane === undefined ? undefined : actOf(run)[run.column][run.lane];
}

/** The mission the run stands in, with everything the run brings along. */
export function missionOf(run: Run): Mission {
  const stop = stopOf(run);
  if (stop?.kind !== "mission") throw new Error("the run is not in a mission");
  const mods = modsOf(run.relics);
  const rules = rulesOf(run.difficulty);
  const { id: _, name: __, map: ___, others: ____, ...stage } = stageOf(run.act, raceOf(run).id, stop.stage);
  return {
    ...stage,
    ...wavesOf(run, stop.stage, run.lane!),
    id: `${run.seed}-${run.act}-${run.column}-${run.lane}`,
    name: stop.map.name,
    map: stop.map,
    ore: stage.ore + mods.ore,
    core: run.maxCore,
    coreLeft: run.core,
    builder: run.builder,
    swarm: run.swarm,
    hybrids: run.hybrids,
    ...(run.potent && { potent: run.potent }),
    ...(run.twins && { twins: run.twins }),
    ...(run.parts && { parts: run.parts }),
    mods,
    toughness: (stage.toughness ?? 1) * (stop.elite ? RUN.elite.toughness : 1) * rules.hp,
    ...(rules.bossHp !== 1 && { bossHp: rules.bossHp }),
  };
}

/** The damage type that hurt the swarm most; ties go to the first in the list. */
export const mostDealt = (dealt: State["dealt"]) => DAMAGE_TYPES.reduce((top, t) => (dealt[t] > dealt[top] ? t : top));

/** Every mutation leaves one genome of its kind. */
function harvestOf(swarm: Swarm, elite: boolean): Partial<Record<Genome, number>> {
  const out: Partial<Record<Genome, number>> = {};
  for (const kind of MUTATION_KINDS) {
    if (!swarm[kind]) continue;
    const { genome } = MUTATIONS[kind];
    out[genome] = (out[genome] ?? 0) + 1;
  }
  if (elite) for (const g of Object.keys(out) as Genome[]) out[g]! += RUN.elite.genomes;
  return out;
}

const choosing = (run: Run) => run.phase === "reward" || run.phase === "act";
/** What the relics after a mission are drawn from, before those the player has are left out. */
const poolOf = (act: number, strong: boolean) => (strong ? strongAfter(act) : RELIC_KINDS);
const keyOf = (pool: RelicKind[]) => fnv(pool.join());
/** The relics a stop offers: the same whenever it is asked with the same relics in hand. */
function drawOffers({ seed, act, column, relics }: Pick<Run, "seed" | "act" | "column" | "relics">, strong: boolean): Pick<Run, "offers" | "pool"> {
  const random = streamOf(seed, "relics", act, column);
  const pool = poolOf(act, strong);
  const left = pool.filter((r) => !relics.includes(r));
  const offers = Array.from({ length: Math.min(RUN.offers, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
  return { offers, pool: keyOf(pool) };
}

/**
 * Puts back what is missing of the choice after a mission. Sound offers keep their places, and nothing but the offers changes.
 * They stay empty when nothing is left of them and the relics they were drawn from are others now: then the player decides (`renewOffers`).
 */
export function mendOffers(run: Run): Run {
  if (!choosing(run)) return run;
  const strong = run.phase === "act";
  const pool = poolOf(run.act, strong);
  const sound = [...new Set(run.offers)].filter((r) => pool.includes(r) && !run.relics.includes(r));
  const known = stopOf(run)?.kind === "mission" && (run.pool === undefined || run.pool === keyOf(pool));
  const drawn = known ? drawOffers(run, strong).offers : [];
  const offers = [...sound, ...drawn.filter((r) => !sound.includes(r))].slice(0, RUN.offers);
  return offers.join() === run.offers.join() ? run : { ...run, offers };
}

/** Whether there is any relic left to offer. */
export const canRenew = (run: Run) => drawOffers(run, run.phase === "act").offers.length > 0;
/** The way on when a choice cannot be put back: relics by the rules of today, or none when there are none left. */
export function renewOffers(run: Run): Run {
  if (!choosing(run) || run.offers.length) return run;
  return canRenew(run) ? { ...run, ...drawOffers(run, run.phase === "act") } : passOn(run, run);
}

export type Outcome = Pick<State, "status" | "core" | "kills" | "mined" | "dealt">;

export function finishMission(run: Run, end: Outcome): Run {
  const stop = stopOf(run);
  if (run.phase !== "mission" || stop?.kind !== "mission") return run;
  const next: Run = { ...run, core: end.core, log: [...run.log, { name: stop.map.name, core: end.core, kills: end.kills, mined: end.mined }] };
  if (end.status !== "won") return { ...next, phase: "lost" };
  const boss = run.column === actOf(run).length - 1;
  if (boss && run.act === ACTS.length) return { ...next, phase: "won" };
  const harvest = harvestOf(run.swarm, stop.elite);
  const luck = streamOf(run.seed, "spoils", run.act, run.column);
  for (let i = 0; i < RUN.spoils; i++) {
    const g = GENOME_KINDS[Math.floor(luck() * GENOME_KINDS.length)];
    harvest[g] = (harvest[g] ?? 0) + 1;
  }
  const genomes = { ...run.genomes };
  for (const g of Object.keys(harvest) as Genome[]) genomes[g] += harvest[g]!;
  const core = boss ? end.core + Math.round((run.maxCore - end.core) * RUN.actRepair) : end.core;
  return { ...next, core, phase: boss ? "act" : "reward", genomes, harvest, adapting: ANSWER[mostDealt(end.dealt)], dealt: { ...end.dealt }, ...drawOffers(run, boss) };
}

const advance = (run: Run): Run => ({ ...run, column: run.column + 1, lane: undefined, phase: "map", offers: [], pool: undefined, harvest: {}, campUsed: undefined });

/** From the choice after a mission to the next stop, or to the next act. */
function passOn(run: Run, next: Run): Run {
  const on = advance(next);
  return run.phase === "act" ? { ...on, act: run.act + 1, column: 0, phase: "race" } : on;
}

export function takeRelic(run: Run, relic: RelicKind): Run {
  if (!choosing(run) || !run.offers.includes(relic)) return run;
  const gain = RELICS[relic].core ?? 0;
  return passOn(run, { ...run, relics: [...run.relics, relic], core: run.core + gain, maxCore: run.maxCore + gain });
}

/** With the Field Crew a camp does both jobs. */
const crew = (run: Run) => run.relics.includes("crew");
type Job = "repair" | "genomes";
const used = (run: Run, job: Job) => (run.campUsed && run.campUsed !== job ? "both" : job);
const free = (run: Run, job: Job) => run.phase === "camp" && (!run.campUsed || (crew(run) && run.campUsed !== job && run.campUsed !== "both"));

export const canRepair = (run: Run) => free(run, "repair") && run.core < run.maxCore;
export const canGather = (run: Run) => free(run, "genomes");

/** Takes the genomes of a camp, all of one type. */
export const gather = (run: Run, genome: Genome): Run =>
  canGather(run) ? { ...run, campUsed: used(run, "genomes"), genomes: { ...run.genomes, [genome]: run.genomes[genome] + supplyOf(run) } } : run;

/** The workshop is open before every mission. */
export const inWorkshop = (run: Run) => run.phase === "map" || run.phase === "camp";

export type Step = "mutate" | "replace" | "upgrade" | "add" | "swap";
/** A tower's next step with a genome: taking it on, raising its own to level II, or, from the third act on, carrying it beside its own. */
export function stepOf(run: Run, tower: TowerKind, genome: Genome): Step | undefined {
  const own = run.hybrids[tower];
  if (!own) return "mutate";
  if (own === genome) return run.act > 1 && !run.potent?.includes(tower) ? "upgrade" : undefined;
  if (run.act < 3) return "replace";
  const twin = run.twins?.[tower];
  return twin === genome ? undefined : twin ? "swap" : "add";
}
const PRICE: Record<Step, number> = { mutate: RUN.spliceGenomes, replace: RUN.spliceGenomes, upgrade: RUN.second, add: RUN.twin, swap: RUN.twin };

/** What that step costs; nothing when there is none left. */
export function splicePrice(run: Run, tower: TowerKind, genome: Genome) {
  const step = stepOf(run, tower, genome);
  return step && PRICE[step];
}

type Bill = Partial<Record<Genome, number>>;
/** The genomes that pay a price: of `own` first, which must be among them, then one after the other of the type there is most of; nothing when there are too few. */
function billFor(genomes: Run["genomes"], price: number, own?: Genome): Bill | undefined {
  const left = { ...genomes };
  const bill: Bill = {};
  if (own && !left[own]) return undefined;
  for (let i = price; i > 0; i--) {
    const next = own && left[own] ? own : GENOME_KINDS.reduce((top, g) => (left[g] > left[top] ? g : top));
    if (!left[next]) return undefined;
    left[next]--;
    bill[next] = (bill[next] ?? 0) + 1;
  }
  return bill;
}
const pay = ({ genomes }: Run, bill: Bill) => Object.fromEntries(GENOME_KINDS.map((g) => [g, genomes[g] - (bill[g] ?? 0)])) as Run["genomes"];

/** What pays for a tower's next step with a genome. */
export function spliceBill(run: Run, tower: TowerKind, genome: Genome) {
  const price = splicePrice(run, tower, genome);
  return price ? billFor(run.genomes, price, genome) : undefined;
}
export const canSplice = (run: Run, tower: TowerKind, genome: Genome) => inWorkshop(run) && !!spliceBill(run, tower, genome);

export function splice(run: Run, tower: TowerKind, genome: Genome): Run {
  if (!canSplice(run, tower, genome)) return run;
  const step = stepOf(run, tower, genome);
  const paid: Run = { ...run, genomes: pay(run, spliceBill(run, tower, genome)!) };
  if (step === "add" || step === "swap") return { ...paid, twins: { ...run.twins, [tower]: genome } };
  // A new genome starts at level I.
  const others = (run.potent ?? []).filter((t) => t !== tower);
  const potent = step === "upgrade" ? [...others, tower] : others;
  return {
    ...paid,
    hybrids: { ...run.hybrids, [tower]: genome },
    ...((run.potent || potent.length) && { potent }),
  };
}

/** What the next part of a tower costs: more with every part it has. */
export const partPrice = (run: Pick<Run, "owned">, tower: TowerKind) => RUN.parts[Math.min(run.owned?.[tower]?.length ?? 0, RUN.parts.length - 1)];

/** What pays for the next part of a tower: genomes of any type. */
export const billOf = (run: Pick<Run, "genomes" | "owned">, tower: TowerKind) => billFor(run.genomes, partPrice(run, tower));

export const owns = (run: Pick<Run, "owned">, tower: TowerKind, part: PartId) => !!run.owned?.[tower]?.includes(part);
const matches = (tower: TowerKind, part: PartId) => (PARTS[part].tower ?? tower) === tower;

/** Puts a part the player owns into its slot, or takes it out again; both are free. */
export function fitPart(run: Run, tower: TowerKind, part: PartId): Run {
  if (!inWorkshop(run) || !owns(run, tower, part)) return run;
  const now = run.parts?.[tower] ?? [];
  const others = now.filter((p) => PARTS[p].slot !== PARTS[part].slot);
  const next = now.includes(part) ? others : SLOTS.flatMap((slot) => [...others, part].filter((p) => PARTS[p].slot === slot));
  return { ...run, parts: { ...run.parts, [tower]: next } };
}

/** Buys a part and fits it at once. */
export function buyPart(run: Run, tower: TowerKind, part: PartId): Run {
  const bill = billOf(run, tower);
  if (!inWorkshop(run) || !bill || owns(run, tower, part) || !matches(tower, part)) return run;
  return fitPart({ ...run, genomes: pay(run, bill), owned: { ...run.owned, [tower]: [...(run.owned?.[tower] ?? []), part] } }, tower, part);
}

/** Core points a camp repairs, and genomes it gives. */
export const repairOf = (run: Run) => rulesOf(run.difficulty).repair;
export const supplyOf = (run: Run) => rulesOf(run.difficulty).genomes;

export function repair(run: Run): Run {
  if (!canRepair(run)) return run;
  return { ...run, campUsed: used(run, "repair"), core: Math.min(run.maxCore, run.core + repairOf(run)) };
}

export const leaveCamp = (run: Run): Run => (run.phase === "camp" ? advance(run) : run);
