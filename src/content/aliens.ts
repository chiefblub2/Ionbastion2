import type { AlienDef, AlienKind } from "../sim/types";

export const ALIENS: Record<AlienKind, AlienDef> = {
  skitter: { name: "Skitter", hp: 42, speed: 1.35, layer: "ground", leak: 1, bounty: 2, size: 0.26 },
  gnawer: {
    name: "Gnawer",
    hp: 150,
    speed: 0.75,
    layer: "ground",
    leak: 2,
    bounty: 6,
    size: 0.4,
    bite: { damage: 6, interval: 1.2, reach: 1.6, slow: 0.6 },
  },
};
