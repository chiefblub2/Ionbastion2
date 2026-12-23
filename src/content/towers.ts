import type { TowerDef, TowerKind } from "../sim/types";

export const TOWERS: Record<TowerKind, TowerDef> = {
  railgun: {
    name: "Railgun",
    role: "Precise shots at a single target",
    type: "kinetic",
    targets: ["ground", "air"],
    levels: [
      { cost: 70, damage: 15, range: 3, interval: 0.8, attack: { kind: "rail", pierce: 0 } },
      { cost: 65, damage: 26, range: 3.2, interval: 0.75, attack: { kind: "rail", pierce: 0 } },
      { cost: 120, damage: 44, range: 3.5, interval: 0.7, attack: { kind: "rail", pierce: 1 } },
      { cost: 230, damage: 82, range: 3.8, interval: 0.62, attack: { kind: "rail", pierce: 3 } },
    ],
  },
  mortar: {
    name: "Mortar",
    role: "Slow shells with area damage, ground only",
    type: "thermal",
    targets: ["ground"],
    levels: [
      { cost: 110, damage: 38, range: 4, interval: 2.4, attack: { kind: "shell", radius: 1, speed: 4.5, minRange: 1.2 } },
      { cost: 95, damage: 64, range: 4.3, interval: 2.3, attack: { kind: "shell", radius: 1.1, speed: 4.5, minRange: 1.2 } },
      { cost: 170, damage: 108, range: 4.6, interval: 2.1, attack: { kind: "shell", radius: 1.3, speed: 4.8, minRange: 1.2 } },
      { cost: 310, damage: 190, range: 5, interval: 1.9, attack: { kind: "shell", radius: 1.55, speed: 5.2, minRange: 1.2 } },
    ],
  },
  arc: {
    name: "Arc Coil",
    role: "Lightning that chains between aliens",
    type: "shock",
    targets: ["ground", "air"],
    levels: [
      { cost: 100, damage: 20, range: 2.6, interval: 1.1, attack: { kind: "chain", jumps: 2, reach: 1.3, falloff: 0.75 } },
      { cost: 90, damage: 33, range: 2.8, interval: 1.05, attack: { kind: "chain", jumps: 3, reach: 1.4, falloff: 0.78 } },
      { cost: 160, damage: 52, range: 3, interval: 1, attack: { kind: "chain", jumps: 5, reach: 1.5, falloff: 0.8 } },
      { cost: 290, damage: 88, range: 3.3, interval: 0.92, attack: { kind: "chain", jumps: 8, reach: 1.6, falloff: 0.84 } },
    ],
  },
  acid: {
    name: "Acid Sprayer",
    role: "Damage over time that ignores armor",
    type: "acid",
    targets: ["ground"],
    levels: [
      { cost: 90, damage: 4, range: 2.3, interval: 1.3, attack: { kind: "spray", radius: 0.6, dps: 16, duration: 3 } },
      { cost: 85, damage: 6, range: 2.5, interval: 1.2, attack: { kind: "spray", radius: 0.75, dps: 28, duration: 3.5 } },
      { cost: 150, damage: 10, range: 2.8, interval: 1.1, attack: { kind: "spray", radius: 0.9, dps: 46, duration: 4 } },
      { cost: 270, damage: 18, range: 3.1, interval: 1, attack: { kind: "spray", radius: 1.1, dps: 82, duration: 4.5 } },
    ],
  },
  flak: {
    name: "Flak",
    role: "Area damage against flying aliens only",
    type: "kinetic",
    targets: ["air"],
    levels: [
      { cost: 75, damage: 22, range: 3.6, interval: 0.6, attack: { kind: "burst", radius: 0.95 } },
      { cost: 65, damage: 38, range: 3.9, interval: 0.55, attack: { kind: "burst", radius: 1.1 } },
      { cost: 115, damage: 74, range: 4.3, interval: 0.5, attack: { kind: "burst", radius: 1.45 } },
      { cost: 210, damage: 145, range: 4.7, interval: 0.44, attack: { kind: "burst", radius: 1.8 } },
    ],
  },
  cryo: {
    name: "Cryo Field",
    role: "Slows all aliens in range. Slowed aliens take more damage",
    targets: ["ground", "air"],
    levels: [
      { cost: 80, damage: 0, range: 1.8, interval: 1, attack: { kind: "frost", factor: 0.68, duration: 1.3, expose: 0.1 } },
      { cost: 80, damage: 0, range: 2.05, interval: 1, attack: { kind: "frost", factor: 0.57, duration: 1.5, expose: 0.15 } },
      { cost: 140, damage: 0, range: 2.35, interval: 1, attack: { kind: "frost", factor: 0.46, duration: 1.8, expose: 0.2 } },
      { cost: 230, damage: 0, range: 2.7, interval: 0.9, attack: { kind: "frost", factor: 0.36, duration: 2.1, expose: 0.28 } },
    ],
  },
};

export const TOWER_KINDS = Object.keys(TOWERS) as TowerKind[];
