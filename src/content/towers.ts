import type { TowerDef, TowerKind } from "../sim/types";

export const TOWERS: Record<TowerKind, TowerDef> = {
  railgun: {
    name: "Railgun",
    role: "Precise shots at one target",
    type: "kinetic",
    targets: ["ground", "air"],
    levels: [
      { cost: 70, damage: 16, range: 3, interval: 0.75, attack: { kind: "rail", pierce: 0 } },
      { cost: 65, damage: 28, range: 3.2, interval: 0.7, attack: { kind: "rail", pierce: 0 } },
      { cost: 120, damage: 46, range: 3.5, interval: 0.65, attack: { kind: "rail", pierce: 1 } },
    ],
  },
  mortar: {
    name: "Mortar",
    role: "Slow shells that hit an area",
    type: "thermal",
    targets: ["ground"],
    levels: [
      { cost: 110, damage: 30, range: 4, interval: 2.4, attack: { kind: "shell", radius: 1, speed: 4.5, minRange: 1.2 } },
      { cost: 95, damage: 52, range: 4.3, interval: 2.3, attack: { kind: "shell", radius: 1.1, speed: 4.5, minRange: 1.2 } },
      { cost: 170, damage: 88, range: 4.6, interval: 2.1, attack: { kind: "shell", radius: 1.3, speed: 4.8, minRange: 1.2 } },
    ],
  },
};

export const TOWER_KINDS = Object.keys(TOWERS) as TowerKind[];
