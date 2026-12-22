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
  cinderling: { name: "Cinderling", hp: 48, speed: 1.75, layer: ground, leak: 1, bounty: 3, size: 0.25, flare: { radius: 1.5, time: 1.4 } },
  slagback: { name: "Slagback", hp: 300, speed: 0.6, layer: ground, leak: 3, bounty: 12, size: 0.46, crust: 14 },
  emberwing: { name: "Emberwing", hp: 88, speed: 1.15, layer: "air", leak: 1, bounty: 5, size: 0.34, warm: true },
  ashweaver: { name: "Ashweaver", hp: 150, speed: 0.8, layer: ground, leak: 1, bounty: 9, size: 0.34, shield: { radius: 1.8, share: 0.45 } },
  tyrant: {
    name: "Pyre Tyrant",
    hp: 1900,
    speed: 0.34,
    layer: ground,
    leak: 99,
    bounty: 200,
    size: 0.9,
    warm: true,
    phases: [
      { below: 1, speed: 1, armor: 10, brood: { alien: "cinderling", count: 3, every: 9 }, crust: { hits: 30, every: 10 } },
      { below: 0.66, speed: 1.2, armor: 6, brood: { alien: "emberwing", count: 3, every: 8 }, burrow: { period: 6, below: 2 } },
      { below: 0.33, speed: 1.5, armor: 0, brood: { alien: "cinderling", count: 4, every: 7 }, heat: { radius: 3, time: 2.4, every: 8, burn: 45 } },
    ],
  },
};
