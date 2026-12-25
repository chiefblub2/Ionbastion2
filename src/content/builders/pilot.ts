import type { PilotPart, PilotTower } from "../../sim/types";
import { type Kit, crack, spores, stun } from "../kit";

export const PILOT: Kit<PilotTower, PilotPart> = {
  name: "Drone Pilot",
  text: "Towers send drones that follow their targets",
  hint: "Drones only attack inside the range of their tower. Build your towers where a lot of path is in range.",
  towers: {
    fighter: {
      name: "Fighter Bay",
      role: "Drones that chase one target after the other",
      type: "kinetic",
      targets: ["ground", "air"],
      levels: [
        { cost: 70, damage: 6.5, range: 3.4, interval: 0.8, attack: { kind: "strafe", drones: 2, speed: 3.6, radius: 0 } },
        { cost: 65, damage: 10.5, range: 3.7, interval: 0.75, attack: { kind: "strafe", drones: 2, speed: 3.8, radius: 0 } },
        { cost: 120, damage: 13.5, range: 4.1, interval: 0.7, attack: { kind: "strafe", drones: 3, speed: 4.1, radius: 0 } },
        { cost: 230, damage: 28, range: 4.5, interval: 0.62, attack: { kind: "strafe", drones: 3, speed: 4.5, radius: 0 } },
      ],
    },
    bomber: {
      name: "Bomber Pad",
      role: "Drones that drop a row of bombs along the path, ground only",
      type: "thermal",
      targets: ["ground"],
      levels: [
        { cost: 110, damage: 26, range: 4, interval: 4.8, attack: { kind: "bombs", drones: 1, speed: 3.2, count: 3, radius: 0.85 } },
        { cost: 95, damage: 42, range: 4.3, interval: 4.5, attack: { kind: "bombs", drones: 1, speed: 3.4, count: 3, radius: 0.95 } },
        { cost: 170, damage: 61, range: 4.6, interval: 4.1, attack: { kind: "bombs", drones: 2, speed: 3.6, count: 4, radius: 1.05 } },
        { cost: 310, damage: 99, range: 5, interval: 3.7, attack: { kind: "bombs", drones: 2, speed: 3.9, count: 5, radius: 1.2 } },
      ],
    },
    shocker: {
      name: "Shock Drone",
      role: "Stays on one strong target. Every hit in a row deals more damage",
      type: "shock",
      targets: ["ground", "air"],
      priority: "strong",
      levels: [
        { cost: 100, damage: 11.5, range: 3.4, interval: 0.6, attack: { kind: "clamp", drones: 1, speed: 3.4, ramp: 0.15, most: 1.5 } },
        { cost: 90, damage: 20, range: 3.7, interval: 0.57, attack: { kind: "clamp", drones: 1, speed: 3.6, ramp: 0.16, most: 1.6 } },
        { cost: 160, damage: 21, range: 4.1, interval: 0.54, attack: { kind: "clamp", drones: 2, speed: 3.9, ramp: 0.17, most: 1.7 } },
        { cost: 290, damage: 39, range: 4.5, interval: 0.5, attack: { kind: "clamp", drones: 2, speed: 4.2, ramp: 0.18, most: 1.8 } },
      ],
    },
    sprayer: {
      name: "Spray Drone",
      role: "Flies from group to group. Damage over time that ignores armor",
      type: "acid",
      targets: ["ground"],
      levels: [
        { cost: 90, damage: 4, range: 3.2, interval: 0.9, attack: { kind: "douse", drones: 1, speed: 3.2, radius: 0.7, dps: 8.5, duration: 3 } },
        { cost: 85, damage: 6, range: 3.5, interval: 0.85, attack: { kind: "douse", drones: 1, speed: 3.4, radius: 0.8, dps: 16, duration: 3.5 } },
        { cost: 150, damage: 10, range: 3.8, interval: 0.8, attack: { kind: "douse", drones: 2, speed: 3.7, radius: 0.9, dps: 24, duration: 4 } },
        { cost: 270, damage: 18, range: 4.2, interval: 0.75, attack: { kind: "douse", drones: 2, speed: 4, radius: 1.05, dps: 42, duration: 4.5 } },
      ],
    },
    hunter: {
      name: "Hunter Bay",
      role: "Drones with area damage that only attack flying aliens",
      type: "kinetic",
      targets: ["air"],
      levels: [
        { cost: 75, damage: 17.5, range: 4, interval: 0.65, attack: { kind: "strafe", drones: 1, speed: 4.6, radius: 0.95 } },
        { cost: 65, damage: 30, range: 4.3, interval: 0.6, attack: { kind: "strafe", drones: 1, speed: 4.8, radius: 1.1 } },
        { cost: 115, damage: 34, range: 4.7, interval: 0.55, attack: { kind: "strafe", drones: 2, speed: 5.1, radius: 1.35 } },
        { cost: 210, damage: 65, range: 5.2, interval: 0.48, attack: { kind: "strafe", drones: 2, speed: 5.5, radius: 1.65 } },
      ],
    },
    tractor: {
      name: "Tractor Drone",
      role: "Slows its target and all aliens around it. Slowed aliens take more damage",
      targets: ["ground", "air"],
      levels: [
        { cost: 80, damage: 0, range: 3, interval: 0.7, attack: { kind: "tow", drones: 1, speed: 3.4, radius: 1.01, factor: 0.68, duration: 1.3, expose: 0.08 } },
        { cost: 80, damage: 0, range: 3.3, interval: 0.7, attack: { kind: "tow", drones: 1, speed: 3.6, radius: 1.2, factor: 0.58, duration: 1.5, expose: 0.12 } },
        { cost: 140, damage: 0, range: 3.6, interval: 0.7, attack: { kind: "tow", drones: 2, speed: 3.9, radius: 1.24, factor: 0.49, duration: 1.7, expose: 0.16 } },
        { cost: 230, damage: 0, range: 4, interval: 0.6, attack: { kind: "tow", drones: 2, speed: 4.2, radius: 1.47, factor: 0.4, duration: 2, expose: 0.22 } },
      ],
    },
  },
  grafts: {
    fighter: { chitin: crack("Stinger Bay", 0.25), spore: spores("Pollen Bay", 0.25), synapse: stun("Mind Wasps", 8, 0.8) },
    bomber: { chitin: crack("Shell Bombs", 0.3, 4), spore: spores("Spore Bombs", 0.25), synapse: stun("Shriek Bombs", 4, 0.9) },
    shocker: { chitin: crack("Rasp Drone", 0.3), spore: spores("Sporecloud Drone", 0.25), synapse: stun("Synaptic Drone", 7, 0.7) },
    sprayer: { chitin: crack("Marrow Drone", 0.25), spore: spores("Rot Drone", 0.25), synapse: stun("Venom Drone", 5, 0.8) },
    hunter: { chitin: crack("Barb Hunters", 0.3), spore: spores("Pollen Hunters", 0.35, 1.4), synapse: stun("Shriek Hunters", 5, 0.9) },
    tractor: { chitin: crack("Crushing Beam", 0.18, 1.5), spore: spores("Decay Beam", 0.18), synapse: stun("Torpor Beam", 7, 0.9) },
  },
  parts: {
    engines: { name: "Fast Engines", slot: "barrel", tower: "fighter", fit: { speed: 1.35 } },
    antenna: { name: "Long Antenna", slot: "barrel", tower: "fighter", fit: { range: 0.5 } },
    "hard-tips": { name: "Tungsten Tips", slot: "power", tower: "fighter", fit: { armor: 0.3 } },
    guns: { name: "Heavy Guns", slot: "power", tower: "fighter", fit: { damage: 1.1 } },

    bay: { name: "Wide Bomb Bay", slot: "barrel", tower: "bomber", fit: { count: 1, damage: 0.9 } },
    swept: { name: "Fast Loader", slot: "barrel", tower: "bomber", fit: { rate: 1.12 } },
    "heavy-bombs": { name: "Heavy Bombs", slot: "power", tower: "bomber", fit: { damage: 1.1 } },
    cluster: { name: "Cluster Bombs", slot: "power", tower: "bomber", fit: { radius: 1.15 } },

    grip: { name: "Fast Coil", slot: "barrel", tower: "shocker", fit: { rate: 1.1 } },
    "relay-mast": { name: "Relay Mast", slot: "barrel", tower: "shocker", fit: { range: 0.5 } },
    surge: { name: "Surge Cells", slot: "power", tower: "shocker", fit: { ramp: 1.25 } },
    "high-volt": { name: "High Voltage", slot: "power", tower: "shocker", fit: { damage: 1.1 } },

    tanks: { name: "Large Tanks", slot: "barrel", tower: "sprayer", fit: { duration: 1.3 } },
    jets: { name: "Fast Jets", slot: "barrel", tower: "sprayer", fit: { rate: 1.15, speed: 1.2 } },
    "strong-mix": { name: "Strong Mix", slot: "power", tower: "sprayer", fit: { dps: 1.1 } },
    "wide-spray": { name: "Wide Spray", slot: "power", tower: "sprayer", fit: { radius: 1.15 } },

    afterburner: { name: "Afterburner", slot: "barrel", tower: "hunter", fit: { speed: 1.35 } },
    radar: { name: "Radar Dish", slot: "barrel", tower: "hunter", fit: { range: 0.5 } },
    warheads: { name: "Wide Warheads", slot: "power", tower: "hunter", fit: { radius: 1.15 } },
    seekers: { name: "Heavy Missiles", slot: "power", tower: "hunter", fit: { damage: 1.1 } },

    "wide-beam": { name: "Wide Beam", slot: "barrel", tower: "tractor", fit: { radius: 1.15 } },
    "long-beam": { name: "Long Beam", slot: "barrel", tower: "tractor", fit: { duration: 1.4 } },
    "strong-beam": { name: "Strong Beam", slot: "power", tower: "tractor", fit: { chill: 1.15 } },
    marker: { name: "Target Marker", slot: "power", tower: "tractor", fit: { expose: 0.06 } },
  },
  front: { fighter: "Engines", bomber: "Bay", shocker: "Coil", sprayer: "Tanks", hunter: "Engines", tractor: "Beam" },
};
