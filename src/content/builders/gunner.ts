import type { GunnerPart, GunnerTower } from "../../sim/types";
import { type Kit, crack, spores, stun } from "../kit";

export const GUNNER: Kit<GunnerTower, GunnerPart> = {
  name: "Gunner",
  text: "Towers shoot at aliens in range",
  towers: {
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
  },
  grafts: {
    railgun: { chitin: crack("Mandible Rail", 0.35), spore: spores("Spore Lance", 0.35), synapse: stun("Nerve Lance", 4, 0.9) },
    mortar: { chitin: crack("Shellbreaker", 0.3, 4), spore: spores("Blight Mortar", 0.25), synapse: stun("Mind Quake", 2, 0.9) },
    arc: { chitin: crack("Rasp Coil", 0.22), spore: spores("Sporestorm Coil", 0.2), synapse: stun("Synaptic Coil", 4, 0.7) },
    acid: { chitin: crack("Marrow Sprayer", 0.25), spore: spores("Rot Sprayer", 0.25), synapse: stun("Venom Gland", 4, 0.8) },
    flak: { chitin: crack("Barb Flak", 0.3), spore: spores("Pollen Flak", 0.35, 1.4), synapse: stun("Shriek Flak", 5, 0.9) },
    cryo: { chitin: crack("Brittle Field", 0.18, 1.5), spore: spores("Frostbloom", 0.18), synapse: stun("Torpor Field", 5, 0.9) },
  },
  parts: {
    "long-rail": { name: "Long Barrel", slot: "barrel", tower: "railgun", fit: { range: 0.5, rate: 0.95 } },
    "twin-rail": { name: "Twin Barrel", slot: "barrel", tower: "railgun", fit: { rate: 1.25, damage: 0.9 } },
    slugs: { name: "Heavy Slugs", slot: "power", tower: "railgun", fit: { damage: 1.1 } },
    darts: { name: "Piercing Rounds", slot: "power", tower: "railgun", fit: { pierce: 1, armor: 0.2, damage: 0.9 } },

    "wide-bore": { name: "Wide Bore", slot: "barrel", tower: "mortar", fit: { radius: 1.2, damage: 0.95 } },
    "short-bore": { name: "Short Barrel", slot: "barrel", tower: "mortar", fit: { minRange: 0.5, rate: 1.08, range: -0.2 } },
    "heavy-shells": { name: "Heavy Shells", slot: "power", tower: "mortar", fit: { damage: 1.25, rate: 0.9 } },
    autoloader: { name: "Autoloader", slot: "power", tower: "mortar", fit: { rate: 1.1 } },

    "wide-coil": { name: "Wide Coil", slot: "barrel", tower: "arc", fit: { jumps: 1 } },
    "focus-coil": { name: "Focused Coil", slot: "barrel", tower: "arc", fit: { damage: 1.2, jumps: -1 } },
    bank: { name: "Capacitor Bank", slot: "power", tower: "arc", fit: { keep: 0.08 } },
    discharge: { name: "Rapid Discharge", slot: "power", tower: "arc", fit: { rate: 1.1 } },

    "wide-nozzle": { name: "Wide Nozzle", slot: "barrel", tower: "acid", fit: { radius: 1.2, range: -0.1 } },
    pressure: { name: "Pressure Nozzle", slot: "barrel", tower: "acid", fit: { range: 0.5 } },
    concentrate: { name: "Concentrate", slot: "power", tower: "acid", fit: { dps: 1.1 } },
    sticky: { name: "Sticky Acid", slot: "power", tower: "acid", fit: { duration: 1.25 } },

    "long-flak": { name: "Long Barrels", slot: "barrel", tower: "flak", fit: { range: 0.5 } },
    quad: { name: "Quad Barrels", slot: "barrel", tower: "flak", fit: { rate: 1.2, damage: 0.9 } },
    fuse: { name: "Proximity Fuse", slot: "power", tower: "flak", fit: { radius: 1.12 } },
    "heavy-flak": { name: "Heavy Flak", slot: "power", tower: "flak", fit: { damage: 1.1 } },

    "deep-cold": { name: "Deep Cold", slot: "barrel", tower: "cryo", fit: { chill: 1.2, range: -0.1 } },
    brittle: { name: "Brittle Crystal", slot: "barrel", tower: "cryo", fit: { expose: 0.06 } },
    "wide-field": { name: "Wide Field", slot: "power", tower: "cryo", fit: { range: 0.2 } },
    lasting: { name: "Lasting Cold", slot: "power", tower: "cryo", fit: { duration: 1.4 } },
  },
  front: { arc: "Coil", acid: "Nozzle", cryo: "Crystal" },
};
