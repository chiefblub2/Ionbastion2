import type { AlienKind, Mission, SpawnGroup } from "../sim/types";
import { CRADLE, GATE, LANDFALL, REACH, YARD } from "./maps";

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

/** The second act, in the Ember Rifts. */
export const RIFT_MISSIONS: Mission[] = [
  {
    id: "cinder-gate",
    name: "Cinder Gate",
    map: GATE,
    ore: 520,
    core: 20,
    hpGrowth: 0.16,
    waves: [[g("skitter", 24, 0.5)], [g("bulwark", 6, 2.4), g("drifter", 14, 0.7)]],
  },
];
