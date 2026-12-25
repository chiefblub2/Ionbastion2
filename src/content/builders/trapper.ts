import type { TrapperPart, TrapperTower } from "../../sim/types";
import { type Kit, crack, spores, stun } from "../kit";

export const TRAPPER: Kit<TrapperTower, TrapperPart> = {
  name: "Trapper",
  text: "Towers put traps on the path",
  hint: "Traps lie on the path. Build your towers where a lot of path is in range.",
  towers: {
    saw: {
      name: "Saw Launcher",
      role: "Blades that roll along the path through several aliens, ground only",
      type: "kinetic",
      targets: ["ground"],
      levels: [
        { cost: 70, damage: 13, range: 2.4, interval: 1.2, attack: { kind: "saw", count: 3, roll: 2.5 } },
        { cost: 65, damage: 22, range: 2.6, interval: 1.15, attack: { kind: "saw", count: 4, roll: 2.8 } },
        { cost: 120, damage: 38, range: 2.9, interval: 1.1, attack: { kind: "saw", count: 5, roll: 3.2 } },
        { cost: 230, damage: 71, range: 3.2, interval: 1, attack: { kind: "saw", count: 7, roll: 3.6 } },
      ],
    },
    minelayer: {
      name: "Mine Layer",
      role: "Lays mines on the path that wait for aliens, ground only",
      type: "thermal",
      targets: ["ground"],
      levels: [
        { cost: 110, damage: 54, range: 2.4, interval: 2.1, attack: { kind: "mines", count: 4, radius: 0.9 } },
        { cost: 95, damage: 92, range: 2.6, interval: 2, attack: { kind: "mines", count: 5, radius: 1 } },
        { cost: 170, damage: 155, range: 2.8, interval: 1.8, attack: { kind: "mines", count: 6, radius: 1.15 } },
        { cost: 310, damage: 275, range: 3.1, interval: 1.55, attack: { kind: "mines", count: 8, radius: 1.35 } },
      ],
    },
    gate: {
      name: "Shock Gate",
      role: "Stores charges and shocks aliens that walk past",
      type: "shock",
      targets: ["ground", "air"],
      levels: [
        { cost: 100, damage: 38, range: 1.6, interval: 0.95, attack: { kind: "gate", count: 6 } },
        { cost: 90, damage: 63, range: 1.75, interval: 0.85, attack: { kind: "gate", count: 8 } },
        { cost: 160, damage: 106, range: 1.9, interval: 0.75, attack: { kind: "gate", count: 11 } },
        { cost: 290, damage: 184, range: 2.1, interval: 0.62, attack: { kind: "gate", count: 15 } },
      ],
    },
    vent: {
      name: "Acid Vent",
      role: "Leaves clouds on the path. Damage over time that ignores armor",
      type: "acid",
      targets: ["ground"],
      levels: [
        { cost: 90, damage: 4, range: 2.1, interval: 2.2, attack: { kind: "cloud", radius: 0.75, dps: 17, duration: 3.5 } },
        { cost: 85, damage: 6, range: 2.3, interval: 2.1, attack: { kind: "cloud", radius: 0.85, dps: 30, duration: 4 } },
        { cost: 150, damage: 10, range: 2.5, interval: 2, attack: { kind: "cloud", radius: 1, dps: 50, duration: 4.5 } },
        { cost: 270, damage: 18, range: 2.8, interval: 1.8, attack: { kind: "cloud", radius: 1.2, dps: 88, duration: 5 } },
      ],
    },
    harpoon: {
      name: "Harpoon",
      role: "Its net pulls flying aliens to the ground, where every tower can hit them",
      type: "kinetic",
      targets: ["air"],
      levels: [
        { cost: 75, damage: 24, range: 3.2, interval: 1.1, attack: { kind: "harpoon", radius: 0.8, duration: 1.6 } },
        { cost: 65, damage: 40, range: 3.5, interval: 1, attack: { kind: "harpoon", radius: 0.9, duration: 1.8 } },
        { cost: 115, damage: 76, range: 3.9, interval: 0.85, attack: { kind: "harpoon", radius: 1.15, duration: 2.1 } },
        { cost: 210, damage: 145, range: 4.3, interval: 0.7, attack: { kind: "harpoon", radius: 1.4, duration: 2.5 } },
      ],
    },
    gravity: {
      name: "Gravity Field",
      role: "Drags aliens back along the path and slows them. Slowed aliens take more damage",
      targets: ["ground", "air"],
      levels: [
        { cost: 80, damage: 0, range: 1.8, interval: 1.5, attack: { kind: "pull", pull: 0.9, factor: 0.8, duration: 1.8, expose: 0.1 } },
        { cost: 80, damage: 0, range: 2, interval: 1.4, attack: { kind: "pull", pull: 1.15, factor: 0.74, duration: 2, expose: 0.15 } },
        { cost: 140, damage: 0, range: 2.25, interval: 1.2, attack: { kind: "pull", pull: 1.45, factor: 0.68, duration: 2.3, expose: 0.2 } },
        { cost: 230, damage: 0, range: 2.55, interval: 1, attack: { kind: "pull", pull: 1.8, factor: 0.6, duration: 2.6, expose: 0.28 } },
      ],
    },
  },
  grafts: {
    saw: { chitin: crack("Mandible Saw", 0.25), spore: spores("Mold Saw", 0.25), synapse: stun("Nerve Saw", 3, 0.8) },
    minelayer: { chitin: crack("Shell Mines", 0.3, 4), spore: spores("Puffball Mines", 0.25), synapse: stun("Shriek Mines", 2, 0.9) },
    gate: { chitin: crack("Rasp Gate", 0.25), spore: spores("Pollen Gate", 0.25), synapse: stun("Synaptic Gate", 5, 0.8) },
    vent: { chitin: crack("Marrow Vent", 0.25), spore: spores("Rot Vent", 0.25), synapse: stun("Venom Vent", 3, 0.9) },
    harpoon: { chitin: crack("Barb Harpoon", 0.35), spore: spores("Spore Harpoon", 0.35, 1.4), synapse: stun("Nerve Harpoon", 3, 0.9) },
    gravity: { chitin: crack("Crushing Field", 0.18, 2), spore: spores("Decay Field", 0.18), synapse: stun("Torpor Well", 4, 0.8) },
  },
  parts: {
    "wide-blade": { name: "Wide Blade", slot: "barrel", tower: "saw", fit: { count: 1 } },
    "fast-launcher": { name: "Fast Launcher", slot: "barrel", tower: "saw", fit: { rate: 1.1 } },
    "hard-teeth": { name: "Hardened Teeth", slot: "power", tower: "saw", fit: { damage: 1.1 } },
    ripper: { name: "Ripper Teeth", slot: "power", tower: "saw", fit: { armor: 0.4 } },

    racks: { name: "Mine Racks", slot: "barrel", tower: "minelayer", fit: { count: 2 } },
    feeder: { name: "Fast Feeder", slot: "barrel", tower: "minelayer", fit: { rate: 1.12 } },
    "big-charge": { name: "Big Charge", slot: "power", tower: "minelayer", fit: { damage: 1.1 } },
    frag: { name: "Frag Shell", slot: "power", tower: "minelayer", fit: { radius: 1.15 } },

    "long-arms": { name: "Long Arms", slot: "barrel", tower: "gate", fit: { range: 0.2 } },
    cells: { name: "Extra Cells", slot: "barrel", tower: "gate", fit: { count: 4 } },
    overload: { name: "Overload", slot: "power", tower: "gate", fit: { damage: 1.1 } },
    charger: { name: "Fast Charger", slot: "power", tower: "gate", fit: { rate: 1.12 } },

    "wide-grate": { name: "Wide Grate", slot: "barrel", tower: "vent", fit: { radius: 1.15 } },
    "long-pipe": { name: "Long Pipe", slot: "barrel", tower: "vent", fit: { range: 0.4 } },
    "thick-acid": { name: "Thick Acid", slot: "power", tower: "vent", fit: { dps: 1.1 } },
    linger: { name: "Heavy Gas", slot: "power", tower: "vent", fit: { duration: 1.3 } },

    "long-cable": { name: "Long Cable", slot: "barrel", tower: "harpoon", fit: { range: 0.5 } },
    winch: { name: "Second Winch", slot: "barrel", tower: "harpoon", fit: { rate: 1.1 } },
    barbs: { name: "Barbed Tip", slot: "power", tower: "harpoon", fit: { damage: 1.1 } },
    net: { name: "Wide Net", slot: "power", tower: "harpoon", fit: { radius: 1.15 } },

    "strong-pull": { name: "Strong Pull", slot: "barrel", tower: "gravity", fit: { chill: 1.2 } },
    "wide-ring": { name: "Wide Ring", slot: "barrel", tower: "gravity", fit: { range: 0.2 } },
    crush: { name: "Crushing Core", slot: "power", tower: "gravity", fit: { expose: 0.06 } },
    "fast-cycle": { name: "Fast Cycle", slot: "power", tower: "gravity", fit: { rate: 1.2 } },
  },
  front: { saw: "Launcher", minelayer: "Feeder", gate: "Arms", vent: "Grate", harpoon: "Winch", gravity: "Ring" },
};
