import type { AlienKind, Mission, SpawnGroup } from "../sim/types";
import { CRADLE, CRUCIBLE, GATE, LANDFALL, REACH, SLAG, SPAN, YARD } from "./maps";

const g = (alien: AlienKind, count: number, interval: number, delay = 0): SpawnGroup => ({ alien, count, interval, delay });

/** The act in play order. Each mission brings in its own aliens before mixing them. */
export const MISSIONS: Mission[] = [
  {
    id: "landfall",
    name: "Landfall",
    map: LANDFALL,
    ore: 270,
    core: 20,
    hpGrowth: 0.16,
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
  },
  {
    id: "hollow-reach",
    name: "Hollow Reach",
    map: REACH,
    ore: 380,
    core: 20,
    hpGrowth: 0.16,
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
  },
  {
    id: "sunken-yard",
    name: "Sunken Yard",
    map: YARD,
    ore: 440,
    core: 20,
    hpGrowth: 0.16,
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
  },
  {
    id: "cradle",
    name: "The Cradle",
    map: CRADLE,
    ore: 520,
    core: 20,
    hpGrowth: 0.16,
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
  },
];

/** The second act, in the Ember Rifts: tougher aliens against towers of level four. */
const rift = { core: 20, hpGrowth: 0.16, maxLevel: 4 };
export const RIFT_MISSIONS: Mission[] = [
  {
    ...rift,
    id: "cinder-gate",
    name: "Cinder Gate",
    map: GATE,
    ore: 560,
    toughness: 1.9,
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
  },
  {
    ...rift,
    id: "slag-works",
    name: "Slag Works",
    map: SLAG,
    ore: 620,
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
  },
  {
    ...rift,
    id: "ashfall-span",
    name: "Ashfall Span",
    map: SPAN,
    ore: 680,
    toughness: 2.9,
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
  },
  {
    ...rift,
    id: "crucible",
    name: "The Crucible",
    map: CRUCIBLE,
    ore: 760,
    toughness: 2.82,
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
  },
];

/** Every act: its name, what its last stop says and its missions in play order, the last one with the boss. */
export const ACTS = [
  { name: "The Colony", boss: "The Hive Matriarch waits here. Hold, and the way into the rifts is open.", missions: MISSIONS },
  { name: "Ember Rifts", boss: "The Pyre Tyrant waits here. Hold, and the run is won.", missions: RIFT_MISSIONS },
];
