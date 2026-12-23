import type { AlienKind, Mission, SpawnGroup, SpecialKind } from "../sim/types";
import { CRADLE, CRUCIBLE, GATE, GULLET, LANDFALL, REACH, SLAG, SPAN, YARD } from "./maps";

const g = (alien: AlienKind, count: number, interval: number, delay = 0): SpawnGroup => ({ alien, count, interval, delay });

/** Seconds a group of a kind takes to appear, and the longest gap between two of them. */
const FLOW: Partial<Record<AlienKind, [span: number, gap: number]>> = {
  skitter: [10, 0.9], mite: [8, 0.3], cinderling: [10, 0.9], drifter: [11, 1], emberwing: [12, 1], broodsac: [11, 2.2],
  burrower: [13, 1.8], gnawer: [14, 2], mender: [10, 3], bulwark: [14, 3], slagback: [15, 3], ashweaver: [12, 4],
};
/** A wave from its counts: the groups set out one after the other, each at the pace of its kind. */
export const mix = (counts: Partial<Record<AlienKind, number>>): SpawnGroup[] =>
  (Object.entries(counts) as [AlienKind, number][]).map(([alien, count], i) => {
    const [span, gap] = FLOW[alien]!;
    return g(alien, count, Math.round(Math.min(gap, span / count) * 100) / 100, i * 3.5);
  });

/** A stop of an act. A run plays its `waves` or one of the `others`; all have about the same total health. */
export interface Stage extends Mission {
  others: SpawnGroup[][][];
}

/** A wave in which everything is alike. It takes the place of an ordinary one and has its health. */
export const SPECIALS: Record<SpecialKind, { text: string; /** By act. */ aliens: AlienKind[][]; /** Counted over all acts: the first mission it may come in. */ from: number }> = {
  flying: { text: "all flying", aliens: [["drifter"], ["emberwing", "drifter"]], from: 1 },
  armored: { text: "all armored", aliens: [["bulwark"], ["bulwark"]], from: 1 },
  fast: { text: "all fast", aliens: [["skitter", "mite"], ["cinderling", "mite"]], from: 1 },
  burrowers: { text: "all burrowing", aliens: [["burrower"], ["burrower"]], from: 3 },
};
/** Special waves in every mission after the first. */
export const SPECIAL_COUNT = 1;

/** The act in play order. Each mission brings in its own aliens before mixing them. */
export const MISSIONS: Stage[] = [
  {
    id: "landfall",
    name: "Landfall",
    map: LANDFALL,
    ore: 270,
    core: 20,
    hpGrowth: 0.18,
    waves: [
      [g("skitter", 8, 1.1)],
      [g("skitter", 14, 0.8)],
      [g("skitter", 10, 0.8), g("gnawer", 2, 3, 4)],
      [g("mite", 24, 0.3), g("gnawer", 2, 4, 6)],
      [g("drifter", 6, 1.4), g("skitter", 12, 0.6, 5)],
      [g("skitter", 24, 0.4), g("gnawer", 5, 2.5, 4)],
      [g("mite", 40, 0.2), g("drifter", 8, 1, 5)],
      [g("gnawer", 10, 1.5), g("skitter", 26, 0.4, 5)],
    ],
    others: [
      [
        mix({ skitter: 8 }),
        mix({ skitter: 6, mite: 22 }),
        mix({ skitter: 8, mite: 28 }),
        mix({ gnawer: 4 }),
        mix({ drifter: 8, mite: 28 }),
        mix({ mite: 60, gnawer: 6 }),
        mix({ drifter: 10, skitter: 11 }),
        mix({ gnawer: 8, mite: 50, skitter: 16 }),
      ],
      [
        mix({ skitter: 8 }),
        mix({ skitter: 7, drifter: 5 }),
        mix({ drifter: 8, skitter: 5 }),
        mix({ gnawer: 4 }),
        mix({ drifter: 14 }),
        mix({ gnawer: 6, drifter: 14 }),
        mix({ mite: 30, drifter: 10 }),
        mix({ gnawer: 8, drifter: 18, mite: 20 }),
      ],
    ],
  },
  {
    id: "hollow-reach",
    name: "Hollow Reach",
    map: REACH,
    ore: 380,
    core: 20,
    hpGrowth: 0.24,
    waves: [
      [g("skitter", 14, 0.8)],
      [g("broodsac", 4, 2.4), g("skitter", 8, 0.8, 4)],
      [g("bulwark", 2, 5), g("mite", 20, 0.3, 4)],
      [g("drifter", 12, 0.9)],
      [g("broodsac", 7, 1.6), g("gnawer", 4, 2, 5)],
      [g("bulwark", 4, 3.5), g("skitter", 20, 0.5, 3)],
      [g("drifter", 14, 0.7), g("broodsac", 5, 2, 4)],
      [g("bulwark", 6, 2.6), g("mite", 40, 0.2, 5)],
      [g("bulwark", 5, 2.5), g("gnawer", 8, 1.4, 3), g("drifter", 14, 0.7, 6)],
    ],
    others: [
      [
        mix({ drifter: 9 }),
        mix({ skitter: 13, drifter: 9 }),
        mix({ gnawer: 4, mite: 24 }),
        mix({ skitter: 18 }),
        mix({ bulwark: 2, drifter: 22 }),
        mix({ broodsac: 8, drifter: 9 }),
        mix({ bulwark: 3, skitter: 21 }),
        mix({ broodsac: 9, drifter: 12 }),
        mix({ bulwark: 3, broodsac: 7, drifter: 22 }),
      ],
      [
        mix({ skitter: 14 }),
        mix({ bulwark: 2, skitter: 11 }),
        mix({ gnawer: 4, drifter: 5 }),
        mix({ mite: 54 }),
        mix({ skitter: 18, bulwark: 2, gnawer: 3 }),
        mix({ gnawer: 9, drifter: 13 }),
        mix({ bulwark: 4, mite: 40 }),
        mix({ gnawer: 10, broodsac: 5 }),
        mix({ bulwark: 5, drifter: 16, broodsac: 5 }),
      ],
    ],
  },
  {
    id: "sunken-yard",
    name: "Sunken Yard",
    map: YARD,
    ore: 440,
    core: 20,
    hpGrowth: 0.24,
    waves: [
      [g("skitter", 18, 0.6)],
      [g("burrower", 6, 1.8)],
      [g("mender", 2, 4, 2), g("gnawer", 5, 1.8)],
      [g("drifter", 16, 0.7), g("burrower", 4, 2, 4)],
      [g("bulwark", 5, 2.6), g("mender", 3, 3, 3)],
      [g("burrower", 12, 1.1), g("mite", 30, 0.25, 4)],
      [g("broodsac", 9, 1.3), g("mender", 3, 3, 3)],
      [g("drifter", 24, 0.5), g("gnawer", 8, 1.5, 3)],
      [g("bulwark", 8, 2), g("mender", 4, 2.5, 3), g("burrower", 8, 1.5, 6)],
    ],
    others: [
      [
        mix({ mite: 54 }),
        mix({ burrower: 6 }),
        mix({ broodsac: 4, mender: 2 }),
        mix({ burrower: 8, skitter: 13 }),
        mix({ gnawer: 8, burrower: 6 }),
        mix({ broodsac: 7, mender: 4 }),
        mix({ burrower: 14, drifter: 8 }),
        mix({ bulwark: 4, burrower: 12 }),
        mix({ burrower: 16, broodsac: 8, mender: 5 }),
      ],
      [
        mix({ drifter: 12 }),
        mix({ bulwark: 2 }),
        mix({ drifter: 9, mender: 4 }),
        mix({ burrower: 5, skitter: 20 }),
        mix({ gnawer: 4, drifter: 22 }),
        mix({ bulwark: 4, mender: 5 }),
        mix({ burrower: 7, drifter: 20 }),
        mix({ bulwark: 3, gnawer: 10, mender: 2 }),
        mix({ bulwark: 6, drifter: 28, mender: 2 }),
      ],
    ],
  },
  {
    id: "cradle",
    name: "The Cradle",
    map: CRADLE,
    ore: 520,
    core: 20,
    hpGrowth: 0.24,
    toughness: 1.1,
    waves: [
      [g("skitter", 24, 0.5)],
      [g("gnawer", 8, 1.5), g("mender", 2, 4, 3)],
      [g("drifter", 20, 0.6)],
      [g("bulwark", 6, 2.4), g("burrower", 6, 1.8, 3)],
      [g("broodsac", 10, 1.2), g("mender", 3, 3, 4)],
      [g("drifter", 18, 0.6), g("bulwark", 6, 2.2, 4)],
      [g("burrower", 14, 0.9), g("mite", 40, 0.2, 4)],
      [g("matriarch", 1, 1), g("skitter", 16, 1.5, 6), g("drifter", 10, 2.5, 14)],
    ],
    others: [
      [
        mix({ mite: 72 }),
        mix({ broodsac: 5, skitter: 9 }),
        mix({ burrower: 11 }),
        mix({ gnawer: 9, drifter: 22 }),
        mix({ bulwark: 6, mender: 3 }),
        mix({ broodsac: 10, burrower: 10 }),
        mix({ drifter: 20, skitter: 22 }),
        [g("matriarch", 1, 1), g("mite", 40, 0.6, 6), g("burrower", 6, 4, 14)],
      ],
      [
        mix({ drifter: 16 }),
        mix({ bulwark: 3, mender: 4 }),
        mix({ gnawer: 8 }),
        mix({ broodsac: 6, skitter: 34 }),
        mix({ burrower: 7, drifter: 24 }),
        mix({ bulwark: 4, gnawer: 12 }),
        mix({ broodsac: 8, drifter: 9 }),
        [g("matriarch", 1, 1), g("gnawer", 4, 5, 6), g("drifter", 11, 2.3, 14)],
      ],
    ],
  },
];

/** The second act, in the Ember Rifts: tougher aliens against towers of level four. */
const rift = { core: 20, hpGrowth: 0.32, maxLevel: 4 };
export const RIFT_MISSIONS: Stage[] = [
  {
    ...rift,
    id: "cinder-gate",
    name: "Cinder Gate",
    map: GATE,
    ore: 520,
    toughness: 1.85,
    waves: [
      [g("cinderling", 14, 0.8)],
      [g("skitter", 26, 0.45), g("cinderling", 8, 1, 4)],
      [g("slagback", 3, 4), g("mite", 30, 0.25, 4)],
      [g("drifter", 16, 0.7), g("gnawer", 6, 1.8, 3)],
      [g("slagback", 5, 2.8), g("cinderling", 14, 0.7, 3)],
      [g("broodsac", 9, 1.3), g("bulwark", 5, 2.4, 3)],
      [g("drifter", 20, 0.55), g("cinderling", 20, 0.5, 4)],
      [g("slagback", 8, 2), g("skitter", 30, 0.35, 4), g("mender", 3, 3, 5)],
    ],
    others: [
      [
        mix({ skitter: 16 }),
        mix({ cinderling: 14, mite: 56 }),
        mix({ burrower: 8, cinderling: 8 }),
        mix({ broodsac: 7, skitter: 11 }),
        mix({ slagback: 4, drifter: 16 }),
        mix({ gnawer: 12, burrower: 14 }),
        mix({ cinderling: 30, mite: 54 }),
        mix({ slagback: 5, broodsac: 10, cinderling: 10 }),
      ],
      [
        mix({ drifter: 11 }),
        mix({ skitter: 18, drifter: 11 }),
        mix({ cinderling: 12, gnawer: 5 }),
        mix({ skitter: 14, slagback: 2, broodsac: 3 }),
        mix({ drifter: 26, cinderling: 12 }),
        mix({ slagback: 3, broodsac: 8, cinderling: 20 }),
        mix({ gnawer: 8, drifter: 16 }),
        mix({ bulwark: 5, drifter: 28, cinderling: 12 }),
      ],
    ],
  },
  {
    ...rift,
    id: "slag-works",
    name: "Slag Works",
    map: SLAG,
    ore: 570,
    toughness: 2.2,
    waves: [
      [g("cinderling", 18, 0.65)],
      [g("emberwing", 10, 1)],
      [g("slagback", 6, 2.4), g("mite", 34, 0.22, 3)],
      [g("emberwing", 14, 0.8), g("gnawer", 8, 1.5, 4)],
      [g("burrower", 12, 1.1), g("cinderling", 16, 0.6, 4)],
      [g("bulwark", 8, 2), g("emberwing", 12, 0.8, 5)],
      [g("slagback", 9, 1.8), g("mender", 4, 2.5, 4)],
      [g("broodsac", 12, 1), g("emberwing", 18, 0.6, 4)],
      [g("slagback", 8, 1.8), g("cinderling", 26, 0.4, 4), g("emberwing", 14, 0.7, 8)],
    ],
    others: [
      [
        mix({ skitter: 12, mite: 26 }),
        mix({ emberwing: 10 }),
        mix({ broodsac: 8, cinderling: 14 }),
        mix({ burrower: 12, emberwing: 12 }),
        mix({ gnawer: 9, cinderling: 17 }),
        mix({ slagback: 8, cinderling: 27 }),
        mix({ broodsac: 11, emberwing: 10 }),
        mix({ gnawer: 10, burrower: 22 }),
        mix({ slagback: 5, broodsac: 12, emberwing: 11 }),
      ],
      [
        mix({ skitter: 20 }),
        mix({ emberwing: 10 }),
        mix({ bulwark: 5, cinderling: 13 }),
        mix({ slagback: 5, emberwing: 10 }),
        mix({ emberwing: 16, skitter: 18 }),
        mix({ slagback: 8, gnawer: 8 }),
        mix({ bulwark: 8, mender: 4 }),
        mix({ emberwing: 28, cinderling: 32 }),
        mix({ bulwark: 7, slagback: 5, emberwing: 12 }),
      ],
    ],
  },
  {
    ...rift,
    id: "ashfall-span",
    name: "Ashfall Span",
    map: SPAN,
    ore: 620,
    toughness: 2.8,
    waves: [
      [g("skitter", 34, 0.35)],
      [g("ashweaver", 2, 5, 1), g("cinderling", 18, 0.6)],
      [g("ashweaver", 3, 4, 2), g("bulwark", 7, 2)],
      [g("emberwing", 22, 0.55), g("burrower", 8, 1.5, 4)],
      [g("slagback", 9, 1.8), g("ashweaver", 3, 4, 3)],
      [g("broodsac", 12, 1), g("ashweaver", 3, 4, 2), g("drifter", 14, 0.8, 5)],
      [g("gnawer", 14, 1), g("cinderling", 26, 0.4, 4)],
      [g("emberwing", 28, 0.45), g("slagback", 7, 2, 4)],
      [g("bulwark", 10, 1.6), g("ashweaver", 5, 2.6, 2), g("mender", 4, 3, 4), g("cinderling", 20, 0.5, 8)],
    ],
    others: [
      [
        mix({ cinderling: 30 }),
        mix({ ashweaver: 2, skitter: 20 }),
        mix({ ashweaver: 3, broodsac: 11 }),
        mix({ slagback: 6, emberwing: 12 }),
        mix({ ashweaver: 4, burrower: 22 }),
        mix({ gnawer: 11, emberwing: 24 }),
        mix({ broodsac: 13, cinderling: 15 }),
        mix({ slagback: 7, burrower: 22 }),
        mix({ ashweaver: 6, broodsac: 14, emberwing: 19 }),
      ],
      [
        mix({ emberwing: 16 }),
        mix({ ashweaver: 2, drifter: 14 }),
        mix({ skitter: 30, slagback: 3, ashweaver: 4 }),
        mix({ bulwark: 6, cinderling: 18 }),
        mix({ ashweaver: 3, emberwing: 30 }),
        mix({ bulwark: 8, ashweaver: 4, mender: 5 }),
        mix({ emberwing: 22, skitter: 34 }),
        mix({ slagback: 10, gnawer: 10 }),
        mix({ bulwark: 8, ashweaver: 5, emberwing: 22 }),
      ],
    ],
  },
  {
    ...rift,
    id: "crucible",
    name: "The Crucible",
    map: CRUCIBLE,
    ore: 690,
    toughness: 2.4,
    waves: [
      [g("cinderling", 28, 0.4)],
      [g("slagback", 8, 1.8), g("ashweaver", 2, 5, 3)],
      [g("emberwing", 26, 0.5)],
      [g("bulwark", 9, 1.8), g("burrower", 10, 1.3, 4)],
      [g("ashweaver", 4, 3, 1), g("broodsac", 12, 1), g("cinderling", 18, 0.6, 6)],
      [g("emberwing", 24, 0.5), g("slagback", 9, 1.7, 3)],
      [g("gnawer", 14, 1), g("ashweaver", 4, 3, 2), g("mite", 50, 0.18, 6)],
      [g("tyrant", 1, 1), g("cinderling", 20, 1.4, 6), g("emberwing", 14, 2.2, 14)],
    ],
    others: [
      [
        mix({ skitter: 32 }),
        mix({ ashweaver: 2, broodsac: 12 }),
        mix({ burrower: 20 }),
        mix({ slagback: 6, emberwing: 26 }),
        mix({ gnawer: 14, ashweaver: 4, cinderling: 24 }),
        mix({ bulwark: 6, burrower: 24 }),
        mix({ broodsac: 13, emberwing: 9 }),
        [g("tyrant", 1, 1), g("mite", 70, 0.45, 6), g("burrower", 10, 2.8, 14)],
      ],
      [
        mix({ emberwing: 15 }),
        mix({ bulwark: 7, ashweaver: 3 }),
        mix({ cinderling: 48 }),
        mix({ cinderling: 38, slagback: 6, ashweaver: 3 }),
        mix({ bulwark: 4, emberwing: 30 }),
        mix({ slagback: 11, ashweaver: 4, gnawer: 6 }),
        mix({ emberwing: 26, cinderling: 23 }),
        [g("tyrant", 1, 1), g("cinderling", 12, 2.2, 6), g("slagback", 2, 12, 10), g("emberwing", 11, 2.8, 16)],
      ],
    ],
  },
];

/** Every act: its name, what its last stop says and its missions in play order, the last one with the boss. */
export const ACTS = [
  { name: "The Colony", boss: "Boss: Hive Matriarch. Win to reach Act II.", missions: MISSIONS },
  { name: "Ember Rifts", boss: "Boss: Pyre Tyrant. Win to complete the run.", missions: RIFT_MISSIONS },
];

/** Missions that no act has yet, for `?mission=`. */
export const DRAFTS: Mission[] = [{ ...ACTS[1].missions[0], id: "gullet", name: "The Gullet", map: GULLET }];
