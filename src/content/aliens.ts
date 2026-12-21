import type { AlienDef, AlienKind } from "../sim/types";

const ground = "ground" as const;

export const ALIENS: Record<AlienKind, AlienDef> = {
  skitter: { name: "Skitter", hp: 42, speed: 1.35, layer: ground, leak: 1, bounty: 2, size: 0.26 },
  mite: { name: "Mite", hp: 14, speed: 1.6, layer: ground, leak: 1, bounty: 1, size: 0.15 },
  gnawer: {
    name: "Gnawer",
    hp: 150,
    speed: 0.75,
    layer: ground,
    leak: 2,
    bounty: 6,
    size: 0.4,
    bite: { damage: 6, interval: 1.2, reach: 1.6, slow: 0.6 },
  },
  bulwark: { name: "Bulwark", hp: 330, speed: 0.55, layer: ground, leak: 3, bounty: 10, size: 0.46, armor: 9 },
  drifter: { name: "Drifter", hp: 62, speed: 1.05, layer: "air", leak: 1, bounty: 4, size: 0.32 },
  broodsac: { name: "Broodsac", hp: 130, speed: 0.8, layer: ground, leak: 2, bounty: 4, size: 0.38, split: { alien: "mite", count: 5 } },
  mender: { name: "Mender", hp: 95, speed: 0.9, layer: ground, leak: 1, bounty: 7, size: 0.3, heal: { share: 0.07, radius: 1.7, interval: 1.2 } },
  burrower: { name: "Burrower", hp: 115, speed: 1, layer: ground, leak: 2, bounty: 6, size: 0.32, burrow: { period: 8, below: 4 } },
  matriarch: {
    name: "Hive Matriarch",
    hp: 1700,
    speed: 0.34,
    layer: ground,
    leak: 99,
    bounty: 120,
    size: 0.85,
    phases: [
      { below: 1, speed: 1, armor: 12, brood: { alien: "mite", count: 4, every: 7 } },
      { below: 0.66, speed: 1.15, armor: 8, brood: { alien: "skitter", count: 3, every: 6 }, screech: { radius: 2.6, time: 2.5, every: 10 } },
      { below: 0.33, speed: 1.6, armor: 0, brood: { alien: "mite", count: 6, every: 5 }, screech: { radius: 3.2, time: 3, every: 8 } },
    ],
  },
};
