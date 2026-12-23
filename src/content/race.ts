import type { AlienKind, GameMap, RaceId, SpawnGroup, SpecialKind } from "../sim/types";
import { ALIENS } from "./aliens";

export const g = (alien: AlienKind, count: number, interval: number, delay = 0): SpawnGroup => ({ alien, count, interval, delay });

/** Seconds a group of a kind takes to appear, and the longest gap between two of them. */
const FLOW: Partial<Record<AlienKind, [span: number, gap: number]>> = {
  skitter: [10, 0.9], mite: [8, 0.3], cinderling: [10, 0.9], drifter: [11, 1], emberwing: [12, 1], broodsac: [11, 2.2],
  burrower: [13, 1.8], gnawer: [14, 2], mender: [10, 3], bulwark: [14, 3], slagback: [15, 3], ashweaver: [12, 4],
  ravager: [13, 1.8], shade: [12, 1.2], carrier: [13, 2.6], binder: [11, 3.5],
};
/** A wave from its counts: the groups set out one after the other, each at the pace of its kind. */
export const mix = (counts: Partial<Record<AlienKind, number>>): SpawnGroup[] =>
  (Object.entries(counts) as [AlienKind, number][]).map(([alien, count], i) => {
    const [span, gap] = FLOW[alien]!;
    return g(alien, count, Math.round(Math.min(gap, span / count) * 100) / 100, i * 3.5);
  });

/** Health an alien brings to a wave, with what it leaves behind. */
export const worth = (kind: AlienKind): number => {
  const { hp, split } = ALIENS[kind];
  return hp + (split ? split.count * ALIENS[split.alien].hp : 0);
};
export const waveHp = (wave: SpawnGroup[]) => wave.reduce((sum, w) => sum + w.count * worth(w.alien), 0);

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
  /** Whoever waits in the last mission. */
  boss: AlienKind;
  /** What is special about its landscape, for the screen that leads here. */
  news: string[];
  /** Who comes in a special wave; a kind it does not know never appears. */
  specials: Partial<Record<SpecialKind, AlienKind[]>>;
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
