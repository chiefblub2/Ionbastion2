import type { AlienKind, GameMap, RaceId, SpawnGroup, SpecialKind } from "../sim/types";
import { ALIENS } from "./aliens";

export const g = (alien: AlienKind, count: number, interval: number, delay = 0): SpawnGroup => ({ alien, count, interval, delay });

/** Seconds a group of a kind takes to appear, and the longest gap between two of them. */
const FLOW: Partial<Record<AlienKind, [span: number, gap: number]>> = {
  skitter: [10, 0.9], mite: [8, 0.3], cinderling: [10, 0.9], drifter: [11, 1], emberwing: [12, 1], broodsac: [11, 2.2],
  burrower: [13, 1.8], gnawer: [14, 2], mender: [10, 3], bulwark: [14, 3], slagback: [15, 3], ashweaver: [12, 4],
  ravager: [13, 1.8], shade: [12, 1.2], carrier: [13, 2.6], binder: [11, 3.5],
  sparkmite: [8, 0.3], magmaw: [14, 2.4], larva: [8, 0.35], boneguard: [14, 3],
  frostling: [10, 0.9], stalker: [13, 1.8], revenant: [12, 1.6], rimecaller: [11, 3.5], frostwing: [12, 1], glacier: [15, 3],
  sandling: [10, 0.9], scarab: [14, 2.4], locust: [12, 1.6], dustcaller: [11, 3.5], skimmer: [12, 1], delver: [14, 2.4],
};
/** A wave from its counts: the groups set out one after the other, each at the pace of its kind. */
export const mix = (counts: Partial<Record<AlienKind, number>>): SpawnGroup[] =>
  (Object.entries(counts) as [AlienKind, number][]).map(([alien, count], i) => {
    const [span, gap] = FLOW[alien]!;
    return g(alien, count, Math.round(Math.min(gap, span / count) * 100) / 100, i * 3.5);
  });

/** Health an alien brings to a wave, with what it leaves behind or comes back with. */
export const worth = (kind: AlienKind): number => {
  const { hp, split, rises } = ALIENS[kind];
  return hp * (1 + (rises?.share ?? 0)) + (split ? split.count * ALIENS[split.alien].hp : 0);
};
export const waveHp = (wave: SpawnGroup[]) => wave.reduce((sum, w) => sum + w.count * worth(w.alien), 0);

/** Every kind that can show up in these waves, with what others release on the way. */
export function kindsIn(waves: SpawnGroup[][]): AlienKind[] {
  const kinds = new Set<AlienKind>();
  const add = (kind: AlienKind) => {
    if (kinds.has(kind)) return;
    kinds.add(kind);
    const { split, phases } = ALIENS[kind];
    if (split) add(split.alien);
    for (const { brood } of phases ?? []) if (brood) add(brood.alien);
  };
  for (const wave of waves) for (const { alien } of wave) add(alien);
  return [...kinds];
}

/** Those who help others come in small numbers: their share of a wave against that of everyone else. */
const HELPERS: Partial<Record<AlienKind, number>> = { mender: 0.35, ashweaver: 0.35, binder: 0.35, rimecaller: 0.35, dustcaller: 0.35 };
/** A wave of so much health, shared between its kinds. */
export function fill(hp: number, kinds: AlienKind[]) {
  const all = kinds.reduce((sum, k) => sum + (HELPERS[k] ?? 1), 0);
  return mix(Object.fromEntries(kinds.map((k) => [k, Math.max(1, Math.round((hp * (HELPERS[k] ?? 1)) / all / worth(k)))])));
}

/** Health of the waves of the four stages, as wave lists are written. An act brings its own, see `stageOf`. The last wave of a race belongs to its boss. */
export const HEALTH = [
  [670, 1480, 1320, 1890, 2170, 3450, 2200, 3950],
  [860, 880, 2280, 2430, 2150, 3700, 3080, 3980, 4880],
  [1430, 1160, 2760, 2860, 3150, 3720, 3350, 4560, 5390],
  [1340, 2700, 2290, 4120, 3860, 4810, 3400],
];
/** Wave lists from who comes in each wave; `escorts` walk with the boss. */
export const cast = (health: number[], lists: AlienKind[][][], escorts?: SpawnGroup[][]): SpawnGroup[][][] =>
  lists.map((list, i) => [...list.map((kinds, w) => fill(health[w], kinds)), ...(escorts ? [escorts[i]] : [])]);

/** The same waves with the health of others: more or fewer of everyone but the boss. */
export function rescale(waves: SpawnGroup[][], like: SpawnGroup[][]) {
  const soldiers = (wave: SpawnGroup[]) => wave.filter((w) => !ALIENS[w.alien].phases);
  return waves.map((wave, i) => {
    const rest = soldiers(wave);
    const goal = waveHp(soldiers(like[i]));
    const counts = rest.map((w) => Math.max(1, Math.round((w.count * goal) / waveHp(rest))));
    // The smallest ones make up for what rounding took or gave.
    const small = rest.reduce((best, w, k) => (worth(w.alien) < worth(rest[best].alien) ? k : best), 0);
    const now = rest.reduce((sum, w, k) => sum + counts[k] * worth(w.alien), 0);
    counts[small] = Math.max(1, counts[small] + Math.round((goal - now) / worth(rest[small].alien)));
    const boss = wave.filter((w) => !rest.includes(w));
    return [...boss, ...rest.map((w, k) => ({ ...w, count: counts[k], interval: Math.round(Math.min(boss.length ? 9 : FLOW[w.alien]![1], (w.interval * w.count) / counts[k]) * 100) / 100 }))];
  });
}

/** A stop of a race. A run plays its `waves` or one of the `others`; all have about the same total health. */
export interface Stage {
  map: GameMap;
  waves: SpawnGroup[][];
  others: SpawnGroup[][][];
}

/** An alien race: where it lives, what it sends and who leads it. How tough it is follows from the act. */
export interface Race {
  id: RaceId;
  /** Its landscape, which names the act. */
  name: string;
  /** What its aliens do, in one line. */
  text: string;
  /** Whoever waits in the last mission. */
  boss: AlienKind;
  /** What is special about its landscape, for the screen that leads here. */
  news: string[];
  /** Who comes in a special wave; a kind it does not know never appears. */
  specials: Partial<Record<SpecialKind, AlienKind[]>>;
  /** Health of its aliens in every mission of every act, so that it is as hard to beat there as the race the act was tuned with; measured by `scripts/match.ts`. Absent where it is that race. */
  match: (number[] | undefined)[];
  /** First mission, the two in the middle in any order, boss. Each brings in its own aliens before mixing them. */
  stages: Stage[];
}

/** A wave in which everything is alike. It takes the place of an ordinary one and has its health. */
export const SPECIALS: Record<SpecialKind, { text: string; /** Counted over all acts: the first mission it may come in. */ from: number }> = {
  flying: { text: "all flying", from: 1 },
  armored: { text: "all armored", from: 1 },
  fast: { text: "all fast", from: 1 },
  burrowers: { text: "all burrowing", from: 3 },
};
/** Special waves in every mission after the first. */
export const SPECIAL_COUNT = 1;
