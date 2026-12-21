import { RUN } from "../content/act";
import { CRADLE, LANDFALL, REACH, YARD } from "../content/maps";
import { MISSIONS } from "../content/missions";
import { ANSWER, MAX_MUTATION, MUTATIONS, MUTATION_KINDS } from "../content/mutations";
import { RELICS, RELIC_KINDS, modsOf } from "../content/relics";
import { vary } from "../content/vary";
import { streamOf } from "../sim/rng";
import type { DamageType, GameMap, Genome, Mission, MutationKind, RelicKind, State, Swarm, TowerKind } from "../sim/types";

const DAMAGE_TYPES: DamageType[] = ["kinetic", "thermal", "shock", "acid"];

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
  v: 1;
  seed: number;
  /** Position in the act; `lane` once a stop of the column is chosen. */
  column: number;
  lane?: number;
  phase: "map" | "mission" | "reward" | "camp" | "won" | "lost";
  core: number;
  maxCore: number;
  xenite: number;
  genomes: Record<Genome, number>;
  hybrids: Partial<Record<TowerKind, Genome>>;
  swarm: Swarm;
  /** The swarm's answer to the last mission; it takes hold in the next one. */
  adapting?: MutationKind;
  relics: RelicKind[];
  offers: RelicKind[];
  /** Genomes the last mission brought, for the reward screen. */
  harvest: Partial<Record<Genome, number>>;
  /** A camp repairs once; whoever splices gives the repair up. */
  campUsed?: "repair" | "splice";
  log: MissionLog[];
}

/** The act follows from the seed alone: a run only stores where it stands. */
export function actOf(seed: number): Stop[][] {
  const random = streamOf(seed, "act");
  const maps = random() < 0.5 ? [REACH, YARD] : [YARD, REACH];
  const wilds = [...MUTATION_KINDS];
  const wild = () => wilds.splice(Math.floor(random() * wilds.length), 1)[0];
  const mission = (stage: number, map: GameMap, extra: Partial<Stop & { kind: "mission" }> = {}): Stop => ({ kind: "mission", stage, map: vary(map, streamOf(seed, "map", map.id)), elite: false, ...extra });
  return [
    [mission(0, LANDFALL)],
    [mission(1, maps[0], { wild: { kind: wild(), level: 1 } }), mission(1, maps[1], { wild: { kind: wild(), level: 1 } })],
    [{ kind: "camp" }],
    [mission(2, maps[1], { wild: { kind: wild(), level: 1 } }), mission(2, maps[0], { elite: true, wild: { kind: wild(), level: RUN.elite.wild } })],
    [{ kind: "camp" }],
    [mission(3, CRADLE)],
  ];
}

export const newRun = (seed: number): Run => ({
  v: 1,
  seed: seed >>> 0,
  column: 0,
  phase: "map",
  core: RUN.core,
  maxCore: RUN.core,
  xenite: 0,
  genomes: { chitin: 0, spore: 0, synapse: 0 },
  hybrids: {},
  swarm: {},
  relics: [],
  offers: [],
  harvest: {},
  log: [],
});

/** The swarm as it will stand at a stop: what it has, its answer and the stop's wild mutation. */
export function forecast(run: Run, stop: Stop): Swarm {
  const swarm = { ...run.swarm };
  const raise = (kind: MutationKind, by: number) => (swarm[kind] = Math.min(MAX_MUTATION, (swarm[kind] ?? 0) + by));
  if (stop.kind !== "mission") return swarm;
  if (run.adapting) raise(run.adapting, 1);
  if (stop.wild) raise(stop.wild.kind, stop.wild.level);
  return swarm;
}

export function choose(run: Run, lane: number): Run {
  const stop = actOf(run.seed)[run.column]?.[lane];
  if (run.phase !== "map" || !stop) return run;
  if (stop.kind === "camp") return { ...run, lane, phase: "camp", campUsed: undefined };
  return { ...run, lane, phase: "mission", swarm: forecast(run, stop), adapting: undefined };
}

export function stopOf(run: Run): Stop | undefined {
  return run.lane === undefined ? undefined : actOf(run.seed)[run.column][run.lane];
}

/** The mission the run stands in, with everything the run brings along. */
export function missionOf(run: Run): Mission {
  const stop = stopOf(run);
  if (stop?.kind !== "mission") throw new Error("the run is not in a mission");
  const mods = modsOf(run.relics);
  const { id: _, name: __, map: ___, ...stage } = MISSIONS[stop.stage];
  return {
    ...stage,
    id: `${run.seed}-${run.column}-${run.lane}`,
    name: stop.map.name,
    map: stop.map,
    ore: stage.ore + mods.ore,
    core: run.maxCore,
    coreLeft: run.core,
    xenite: run.xenite,
    swarm: run.swarm,
    hybrids: run.hybrids,
    mods,
    toughness: stop.elite ? RUN.elite.toughness : 1,
  };
}

/** The damage type that hurt the swarm most; ties go to the first in the list. */
export const mostDealt = (dealt: State["dealt"]) => DAMAGE_TYPES.reduce((top, t) => (dealt[t] > dealt[top] ? t : top));

/** Every mutation leaves one genome of its kind. */
export function harvestOf(swarm: Swarm, elite: boolean): Partial<Record<Genome, number>> {
  const out: Partial<Record<Genome, number>> = {};
  for (const kind of MUTATION_KINDS) {
    if (!swarm[kind]) continue;
    const { genome } = MUTATIONS[kind];
    out[genome] = (out[genome] ?? 0) + 1;
  }
  if (elite) for (const g of Object.keys(out) as Genome[]) out[g]! += RUN.elite.genomes;
  return out;
}

export type Outcome = Pick<State, "status" | "core" | "xenite" | "kills" | "mined" | "dealt">;

export function finishMission(run: Run, end: Outcome): Run {
  const stop = stopOf(run);
  if (run.phase !== "mission" || stop?.kind !== "mission") return run;
  const next: Run = { ...run, core: end.core, log: [...run.log, { name: stop.map.name, core: end.core, kills: end.kills, mined: end.mined }] };
  if (end.status !== "won") return { ...next, phase: "lost" };
  if (run.column === actOf(run.seed).length - 1) return { ...next, phase: "won" };
  const harvest = harvestOf(run.swarm, stop.elite);
  const genomes = { ...run.genomes };
  for (const g of Object.keys(harvest) as Genome[]) genomes[g] += harvest[g]!;
  const random = streamOf(run.seed, "relics", run.column);
  const left = RELIC_KINDS.filter((r) => !run.relics.includes(r));
  const offers = Array.from({ length: RUN.offers }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
  return { ...next, phase: "reward", xenite: end.xenite + RUN.missionXenite + (stop.elite ? RUN.elite.xenite : 0), genomes, harvest, adapting: ANSWER[mostDealt(end.dealt)], offers };
}

const advance = (run: Run): Run => ({ ...run, column: run.column + 1, lane: undefined, phase: "map", offers: [], harvest: {}, campUsed: undefined });

export function takeRelic(run: Run, relic: RelicKind): Run {
  if (run.phase !== "reward" || !run.offers.includes(relic)) return run;
  const gain = RELICS[relic].core ?? 0;
  return advance({ ...run, relics: [...run.relics, relic], core: run.core + gain, maxCore: run.maxCore + gain });
}

export const canSplice = (run: Run, tower: TowerKind, genome: Genome) =>
  run.phase === "camp" && run.campUsed !== "repair" && run.xenite >= RUN.spliceXenite && run.genomes[genome] >= RUN.spliceGenomes && run.hybrids[tower] !== genome;

export function splice(run: Run, tower: TowerKind, genome: Genome): Run {
  if (!canSplice(run, tower, genome)) return run;
  return {
    ...run,
    campUsed: "splice",
    xenite: run.xenite - RUN.spliceXenite,
    genomes: { ...run.genomes, [genome]: run.genomes[genome] - RUN.spliceGenomes },
    hybrids: { ...run.hybrids, [tower]: genome },
  };
}

export function repair(run: Run): Run {
  if (run.phase !== "camp" || run.campUsed || run.core >= run.maxCore) return run;
  return { ...run, campUsed: "repair", core: Math.min(run.maxCore, run.core + RUN.repair) };
}

export const leaveCamp = (run: Run): Run => (run.phase === "camp" ? advance(run) : run);
