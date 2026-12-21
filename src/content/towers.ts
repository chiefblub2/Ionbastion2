import type { TowerDef, TowerKind } from "../sim/types";

export const TOWERS: Record<TowerKind, TowerDef> = {
  railgun: {
    name: "Railgun",
    role: "Precise shots at one target",
    type: "kinetic",
    targets: ["ground", "air"],
    levels: [
      { cost: 70, damage: 15, range: 3, interval: 0.8, attack: { kind: "rail", pierce: 0 } },
      { cost: 65, damage: 26, range: 3.2, interval: 0.75, attack: { kind: "rail", pierce: 0 } },
      { cost: 120, damage: 44, range: 3.5, interval: 0.7, attack: { kind: "rail", pierce: 1 } },
    ],
  },
  mortar: {
    name: "Mortar",
    role: "Slow shells that hit an area",
    type: "thermal",
    targets: ["ground"],
    levels: [
      { cost: 110, damage: 38, range: 4, interval: 2.4, attack: { kind: "shell", radius: 1, speed: 4.5, minRange: 1.2 } },
      { cost: 95, damage: 64, range: 4.3, interval: 2.3, attack: { kind: "shell", radius: 1.1, speed: 4.5, minRange: 1.2 } },
      { cost: 170, damage: 108, range: 4.6, interval: 2.1, attack: { kind: "shell", radius: 1.3, speed: 4.8, minRange: 1.2 } },
    ],
  },
  arc: {
    name: "Arc Coil",
    role: "Lightning that jumps through a crowd",
    type: "shock",
    targets: ["ground", "air"],
    levels: [
      { cost: 100, damage: 20, range: 2.6, interval: 1.1, attack: { kind: "chain", jumps: 2, reach: 1.3, falloff: 0.75 } },
      { cost: 90, damage: 33, range: 2.8, interval: 1.05, attack: { kind: "chain", jumps: 3, reach: 1.4, falloff: 0.78 } },
      { cost: 160, damage: 52, range: 3, interval: 1, attack: { kind: "chain", jumps: 5, reach: 1.5, falloff: 0.8 } },
    ],
  },
  acid: {
    name: "Acid Sprayer",
    role: "Burns through armor over time",
    type: "acid",
    targets: ["ground"],
    levels: [
      { cost: 90, damage: 4, range: 2.3, interval: 1.3, attack: { kind: "spray", radius: 0.6, dps: 16, duration: 3 } },
      { cost: 85, damage: 6, range: 2.5, interval: 1.2, attack: { kind: "spray", radius: 0.75, dps: 28, duration: 3.5 } },
      { cost: 150, damage: 10, range: 2.8, interval: 1.1, attack: { kind: "spray", radius: 0.9, dps: 46, duration: 4 } },
    ],
  },
  flak: {
    name: "Flak",
    role: "Bursts among flyers, blind to the ground",
    type: "kinetic",
    targets: ["air"],
    levels: [
      { cost: 75, damage: 17, range: 3.6, interval: 0.6, attack: { kind: "burst", radius: 0.7 } },
      { cost: 65, damage: 29, range: 3.9, interval: 0.55, attack: { kind: "burst", radius: 0.8 } },
      { cost: 115, damage: 46, range: 4.3, interval: 0.5, attack: { kind: "burst", radius: 1 } },
    ],
  },
  cryo: {
    name: "Cryo Field",
    role: "Slows everything around it",
    targets: ["ground", "air"],
    levels: [
      { cost: 80, damage: 0, range: 1.8, interval: 1, attack: { kind: "frost", factor: 0.68, duration: 1.3 } },
      { cost: 80, damage: 0, range: 2.05, interval: 1, attack: { kind: "frost", factor: 0.57, duration: 1.5 } },
      { cost: 140, damage: 0, range: 2.35, interval: 1, attack: { kind: "frost", factor: 0.46, duration: 1.8 } },
    ],
  },
};

export const TOWER_KINDS = Object.keys(TOWERS) as TowerKind[];
