import type { EngineerPart, EngineerTower } from "../../sim/types";
import { type Kit, crack, spores, stun } from "../kit";

export const ENGINEER: Kit<EngineerTower, EngineerPart> = {
  name: "Grid Engineer",
  text: "Towers link to others nearby and get stronger with every link",
  hint: "Build your towers close to each other. Linked towers get stronger, and lines on the board show the links.",
  towers: {
    pulse: {
      name: "Pulse Node",
      role: "Shoots at a single target. Fires faster with every link",
      type: "kinetic",
      targets: ["ground", "air"],
      levels: [
        { cost: 70, damage: 14.5, range: 2.9, interval: 0.8, attack: { kind: "pulse", haste: 0.12 } },
        { cost: 65, damage: 25, range: 3.1, interval: 0.76, attack: { kind: "pulse", haste: 0.13 } },
        { cost: 120, damage: 47, range: 3.4, interval: 0.7, attack: { kind: "pulse", haste: 0.14 } },
        { cost: 230, damage: 89, range: 3.7, interval: 0.62, attack: { kind: "pulse", haste: 0.16 } },
      ],
    },
    pylon: {
      name: "Beam Pylon",
      role: "Burns everything in its beam and in the beams between linked pylons, ground only",
      type: "thermal",
      targets: ["ground"],
      levels: [
        { cost: 110, damage: 16.5, range: 2.6, interval: 0.5, attack: { kind: "beam", width: 0.45 } },
        { cost: 95, damage: 28, range: 2.8, interval: 0.48, attack: { kind: "beam", width: 0.5 } },
        { cost: 170, damage: 48, range: 3, interval: 0.45, attack: { kind: "beam", width: 0.55 } },
        { cost: 310, damage: 86, range: 3.3, interval: 0.42, attack: { kind: "beam", width: 0.65 } },
      ],
    },
    relay: {
      name: "Relay",
      role: "Lightning that runs through linked towers and strikes from each of them",
      type: "shock",
      targets: ["ground", "air"],
      levels: [
        { cost: 100, damage: 19, range: 2.6, interval: 1.1, attack: { kind: "relay", jumps: 2, reach: 2.2 } },
        { cost: 90, damage: 32, range: 2.8, interval: 1.05, attack: { kind: "relay", jumps: 3, reach: 2.4 } },
        { cost: 160, damage: 48, range: 3, interval: 1, attack: { kind: "relay", jumps: 5, reach: 2.6 } },
        { cost: 290, damage: 80, range: 3.3, interval: 0.92, attack: { kind: "relay", jumps: 7, reach: 2.9 } },
      ],
    },
    pump: {
      name: "Acid Pump",
      role: "Damage over time that ignores armor. Hits of linked towers also deal acid damage",
      type: "acid",
      targets: ["ground"],
      levels: [
        { cost: 90, damage: 4, range: 2.3, interval: 1.3, attack: { kind: "pump", radius: 0.6, dps: 16, duration: 3, share: 0.35 } },
        { cost: 85, damage: 6, range: 2.5, interval: 1.2, attack: { kind: "pump", radius: 0.75, dps: 28, duration: 3.5, share: 0.4 } },
        { cost: 150, damage: 10, range: 2.8, interval: 1.1, attack: { kind: "pump", radius: 0.9, dps: 45, duration: 4, share: 0.45 } },
        { cost: 270, damage: 18, range: 3.1, interval: 1, attack: { kind: "pump", radius: 1.05, dps: 78, duration: 4.5, share: 0.5 } },
      ],
    },
    array: {
      name: "Sky Array",
      role: "Area damage against flying aliens only. Fires at one more target with every link",
      type: "kinetic",
      targets: ["air"],
      levels: [
        { cost: 75, damage: 14, range: 3.5, interval: 0.62, attack: { kind: "volley", radius: 0.8 } },
        { cost: 65, damage: 24, range: 3.8, interval: 0.58, attack: { kind: "volley", radius: 0.9 } },
        { cost: 115, damage: 45, range: 4.2, interval: 0.52, attack: { kind: "volley", radius: 1.1 } },
        { cost: 210, damage: 86, range: 4.6, interval: 0.46, attack: { kind: "volley", radius: 1.3 } },
      ],
    },
    stasis: {
      name: "Stasis Field",
      role: "Slows all aliens in range, which grows with every link. Slowed aliens take more damage",
      targets: ["ground", "air"],
      levels: [
        { cost: 80, damage: 0, range: 1.55, interval: 1, attack: { kind: "stasis", factor: 0.68, duration: 1.3, expose: 0.1, grow: 0.15 } },
        { cost: 80, damage: 0, range: 1.75, interval: 1, attack: { kind: "stasis", factor: 0.57, duration: 1.5, expose: 0.15, grow: 0.17 } },
        { cost: 140, damage: 0, range: 1.95, interval: 1, attack: { kind: "stasis", factor: 0.46, duration: 1.8, expose: 0.2, grow: 0.2 } },
        { cost: 230, damage: 0, range: 2.2, interval: 0.9, attack: { kind: "stasis", factor: 0.36, duration: 2.1, expose: 0.28, grow: 0.24 } },
      ],
    },
  },
  grafts: {
    pulse: { chitin: crack("Fang Node", 0.25), spore: spores("Bloom Node", 0.25), synapse: stun("Nerve Node", 7, 0.8) },
    pylon: { chitin: crack("Bone Pylon", 0.22), spore: spores("Ember Bloom", 0.2), synapse: stun("Fever Pylon", 9, 0.8) },
    relay: { chitin: crack("Rasp Relay", 0.22), spore: spores("Sporestorm Relay", 0.2), synapse: stun("Synaptic Relay", 4, 0.7) },
    pump: { chitin: crack("Marrow Pump", 0.25), spore: spores("Rot Pump", 0.25), synapse: stun("Venom Heart", 4, 0.8) },
    array: { chitin: crack("Barb Array", 0.3), spore: spores("Pollen Array", 0.3, 1.4), synapse: stun("Shriek Array", 5, 0.9) },
    stasis: { chitin: crack("Brittle Stasis", 0.18, 1.5), spore: spores("Decay Field", 0.18), synapse: stun("Torpor Stasis", 5, 0.9) },
  },
  parts: {
    "pulse-port": { name: "Extra Port", slot: "barrel", tower: "pulse", fit: { port: 1 } },
    "long-node": { name: "Long Emitter", slot: "barrel", tower: "pulse", fit: { range: 0.5 } },
    "dense-pulse": { name: "Dense Pulse", slot: "power", tower: "pulse", fit: { damage: 1.1 } },
    sync: { name: "Sync Circuit", slot: "power", tower: "pulse", fit: { bond: 1.3 } },

    "wide-lens": { name: "Wide Lens", slot: "barrel", tower: "pylon", fit: { radius: 1.3 } },
    "far-lens": { name: "Far Lens", slot: "barrel", tower: "pylon", fit: { range: 0.4 } },
    "hot-core": { name: "Hot Core", slot: "power", tower: "pylon", fit: { damage: 1.08 } },
    "fast-burn": { name: "Fast Burner", slot: "power", tower: "pylon", fit: { rate: 1.08 } },

    booster: { name: "Relay Booster", slot: "barrel", tower: "relay", fit: { jumps: 1 } },
    "long-arcs": { name: "Long Arcs", slot: "barrel", tower: "relay", fit: { radius: 1.25, range: 0.2 } },
    capacitors: { name: "Capacitors", slot: "power", tower: "relay", fit: { damage: 1.1 } },
    switch: { name: "Quick Switch", slot: "power", tower: "relay", fit: { rate: 1.1 } },

    "thick-lines": { name: "Thick Lines", slot: "barrel", tower: "pump", fit: { bond: 1.3 } },
    "splash-head": { name: "Splash Head", slot: "barrel", tower: "pump", fit: { radius: 1.2 } },
    "pure-acid": { name: "Pure Acid", slot: "power", tower: "pump", fit: { dps: 1.1 } },
    "slow-acid": { name: "Lasting Acid", slot: "power", tower: "pump", fit: { duration: 1.3 } },

    "sky-radar": { name: "Array Radar", slot: "barrel", tower: "array", fit: { range: 0.5 } },
    "fast-pods": { name: "Fast Pods", slot: "barrel", tower: "array", fit: { rate: 1.1 } },
    "heavy-pods": { name: "Heavy Pods", slot: "power", tower: "array", fit: { damage: 1.1 } },
    "wide-pods": { name: "Wide Pods", slot: "power", tower: "array", fit: { radius: 1.05 } },

    "stasis-port": { name: "Extra Port", slot: "barrel", tower: "stasis", fit: { port: 1 } },
    "long-stasis": { name: "Slow Clock", slot: "barrel", tower: "stasis", fit: { duration: 1.4 } },
    "deep-stasis": { name: "Deep Stasis", slot: "power", tower: "stasis", fit: { chill: 1.15 } },
    "weak-spot": { name: "Weak Spot", slot: "power", tower: "stasis", fit: { expose: 0.06 } },
  },
  front: { pulse: "Emitter", pylon: "Lens", relay: "Coil", pump: "Lines", array: "Pods", stasis: "Emitter" },
};
