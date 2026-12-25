import type { CommanderPart, CommanderTower } from "../../sim/types";
import { type Kit, crack, spores, stun } from "../kit";

export const COMMANDER: Kit<CommanderTower, CommanderPart> = {
  name: "Commander",
  text: "Towers build robots that block the path and fight",
  hint: "Robots stand on the path and block aliens. Build several towers around the same part of the path, so some robots block while others shoot.",
  towers: {
    trooper: {
      name: "Trooper Bay",
      role: "Robots with rifles. Each blocks one alien",
      type: "kinetic",
      targets: ["ground", "air"],
      levels: [
        { cost: 70, damage: 19, range: 2.3, interval: 0.8, attack: { kind: "rifle", robots: 2, hp: 90, holds: 1, reach: 1.87, rebuild: 7 } },
        { cost: 65, damage: 31, range: 2.5, interval: 0.75, attack: { kind: "rifle", robots: 2, hp: 130, holds: 1, reach: 1.98, rebuild: 6.5 } },
        { cost: 120, damage: 43, range: 2.7, interval: 0.7, attack: { kind: "rifle", robots: 3, hp: 175, holds: 1, reach: 2.09, rebuild: 6 } },
        { cost: 230, damage: 89, range: 3, interval: 0.62, attack: { kind: "rifle", robots: 3, hp: 260, holds: 1, reach: 2.31, rebuild: 5 } },
      ],
    },
    mech: {
      name: "Flame Mech",
      role: "A tough robot that burns all aliens in front of it, ground only",
      type: "thermal",
      targets: ["ground"],
      levels: [
        { cost: 110, damage: 31, range: 2.3, interval: 0.6, attack: { kind: "flame", robots: 1, hp: 220, holds: 2, reach: 1.1, rebuild: 9, radius: 0.75 } },
        { cost: 95, damage: 55, range: 2.5, interval: 0.57, attack: { kind: "flame", robots: 1, hp: 320, holds: 2, reach: 1.15, rebuild: 8.5, radius: 0.85 } },
        { cost: 170, damage: 95, range: 2.7, interval: 0.54, attack: { kind: "flame", robots: 1, hp: 470, holds: 3, reach: 1.2, rebuild: 8, radius: 0.95 } },
        { cost: 310, damage: 175, range: 3, interval: 0.5, attack: { kind: "flame", robots: 1, hp: 715, holds: 3, reach: 1.3, rebuild: 7, radius: 1.1 } },
      ],
    },
    baton: {
      name: "Shock Guard",
      role: "Blocks one alien. Some of its hits stun",
      type: "shock",
      targets: ["ground"],
      priority: "strong",
      levels: [
        { cost: 100, damage: 75, range: 2.3, interval: 0.8, attack: { kind: "baton", robots: 1, hp: 150, holds: 1, reach: 0.9, rebuild: 8, every: 4, time: 0.8 } },
        { cost: 90, damage: 131, range: 2.5, interval: 0.76, attack: { kind: "baton", robots: 1, hp: 220, holds: 1, reach: 0.95, rebuild: 7.5, every: 4, time: 0.9 } },
        { cost: 160, damage: 146, range: 2.7, interval: 0.72, attack: { kind: "baton", robots: 2, hp: 280, holds: 1, reach: 1, rebuild: 7, every: 4, time: 1 } },
        { cost: 290, damage: 273, range: 3, interval: 0.66, attack: { kind: "baton", robots: 2, hp: 395, holds: 1, reach: 1.05, rebuild: 6, every: 3, time: 1.1 } },
      ],
    },
    crawler: {
      name: "Acid Crawler",
      role: "Bites leave damage over time that ignores armor. Explodes when destroyed",
      type: "acid",
      targets: ["ground"],
      levels: [
        { cost: 90, damage: 11, range: 2.3, interval: 0.8, attack: { kind: "crawl", robots: 2, hp: 35, holds: 1, reach: 0.8, rebuild: 4, radius: 0.8, dps: 23, duration: 3, burst: 5 } },
        { cost: 85, damage: 17, range: 2.5, interval: 0.76, attack: { kind: "crawl", robots: 2, hp: 50, holds: 1, reach: 0.8, rebuild: 3.8, radius: 0.9, dps: 41, duration: 3.5, burst: 5 } },
        { cost: 150, damage: 27, range: 2.7, interval: 0.72, attack: { kind: "crawl", robots: 3, hp: 65, holds: 1, reach: 0.85, rebuild: 3.6, radius: 1, dps: 69, duration: 4, burst: 5 } },
        { cost: 270, damage: 47, range: 3, interval: 0.66, attack: { kind: "crawl", robots: 3, hp: 100, holds: 1, reach: 0.9, rebuild: 3.2, radius: 1.15, dps: 123, duration: 4.5, burst: 5 } },
      ],
    },
    jet: {
      name: "Jet Trooper",
      role: "Robots with rockets that block and attack only flying aliens",
      type: "kinetic",
      targets: ["air"],
      levels: [
        { cost: 75, damage: 50, range: 2.6, interval: 0.8, attack: { kind: "jet", robots: 1, hp: 90, holds: 1, reach: 2.75, rebuild: 7, radius: 0.95 } },
        { cost: 65, damage: 90, range: 2.8, interval: 0.75, attack: { kind: "jet", robots: 1, hp: 125, holds: 1, reach: 2.88, rebuild: 6.5, radius: 1.1 } },
        { cost: 115, damage: 108, range: 3, interval: 0.7, attack: { kind: "jet", robots: 2, hp: 160, holds: 1, reach: 3, rebuild: 6, radius: 1.3 } },
        { cost: 210, damage: 203, range: 3.3, interval: 0.62, attack: { kind: "jet", robots: 2, hp: 230, holds: 1, reach: 3.25, rebuild: 5, radius: 1.55 } },
      ],
    },
    shieldbot: {
      name: "Shield Bot",
      role: "Blocks several aliens and slows all around it. Slowed aliens take more damage",
      targets: ["ground", "air"],
      levels: [
        { cost: 80, damage: 0, range: 2.3, interval: 0.7, attack: { kind: "guard", robots: 1, hp: 225, holds: 2, reach: 1.3, rebuild: 9, radius: 1.3, factor: 0.68, duration: 1.3, expose: 0.08 } },
        { cost: 80, damage: 0, range: 2.5, interval: 0.7, attack: { kind: "guard", robots: 1, hp: 345, holds: 3, reach: 1.5, rebuild: 8.5, radius: 1.5, factor: 0.58, duration: 1.5, expose: 0.12 } },
        { cost: 140, damage: 0, range: 2.7, interval: 0.7, attack: { kind: "guard", robots: 1, hp: 535, holds: 4, reach: 1.7, rebuild: 8, radius: 1.7, factor: 0.49, duration: 1.7, expose: 0.16 } },
        { cost: 230, damage: 0, range: 3, interval: 0.6, attack: { kind: "guard", robots: 1, hp: 805, holds: 5, reach: 1.95, rebuild: 7, radius: 1.95, factor: 0.4, duration: 2, expose: 0.22 } },
      ],
    },
  },
  grafts: {
    trooper: { chitin: crack("Thorn Rifles", 0.25), spore: spores("Spore Rounds", 0.25), synapse: stun("Nerve Rounds", 8, 0.8) },
    mech: { chitin: crack("Bone Breaker", 0.25), spore: spores("Pollen Fire", 0.25), synapse: stun("Fever Fire", 7, 0.8) },
    baton: { chitin: crack("Claw Batons", 0.3), spore: spores("Rot Batons", 0.3), synapse: stun("Mind Batons", 5, 0.9) },
    crawler: { chitin: crack("Mandibles", 0.25), spore: spores("Blight Crawler", 0.25), synapse: stun("Venom Crawler", 5, 0.8) },
    jet: { chitin: crack("Barb Rockets", 0.3), spore: spores("Pollen Rockets", 0.35, 1.4), synapse: stun("Shriek Rockets", 5, 0.9) },
    shieldbot: { chitin: crack("Crushing Shield", 0.18, 1.5), spore: spores("Decay Shield", 0.18), synapse: stun("Torpor Shield", 7, 0.9) },
  },
  parts: {
    "trooper-armor": { name: "Trooper Armor", slot: "barrel", tower: "trooper", fit: { hp: 1.3 } },
    assembly: { name: "Fast Assembly", slot: "barrel", tower: "trooper", fit: { rebuild: 1.4 } },
    "ap-rounds": { name: "Tungsten Rounds", slot: "power", tower: "trooper", fit: { armor: 0.4 } },
    "heavy-rifles": { name: "Heavy Rifles", slot: "power", tower: "trooper", fit: { damage: 1.1 } },

    "wide-flamer": { name: "Wide Flamer", slot: "barrel", tower: "mech", fit: { radius: 1.15 } },
    "mech-armor": { name: "Mech Armor", slot: "barrel", tower: "mech", fit: { hp: 1.3 } },
    "hot-fuel": { name: "Hot Fuel", slot: "power", tower: "mech", fit: { damage: 1.1 } },
    "fuel-pump": { name: "Fuel Pump", slot: "power", tower: "mech", fit: { rate: 1.12 } },

    "quick-arms": { name: "Quick Arms", slot: "barrel", tower: "baton", fit: { rate: 1.1 } },
    "guard-armor": { name: "Guard Armor", slot: "barrel", tower: "baton", fit: { hp: 1.3 } },
    "high-charge": { name: "High Charge", slot: "power", tower: "baton", fit: { damage: 1.1 } },
    "stun-cells": { name: "Stun Cells", slot: "power", tower: "baton", fit: { duration: 1.4 } },

    "quick-hatch": { name: "Quick Hatch", slot: "barrel", tower: "crawler", fit: { rebuild: 1.4 } },
    "long-tanks": { name: "Long Tanks", slot: "barrel", tower: "crawler", fit: { duration: 1.3 } },
    "strong-acid": { name: "Strong Acid", slot: "power", tower: "crawler", fit: { dps: 1.1 } },
    "big-burst": { name: "Big Burst", slot: "power", tower: "crawler", fit: { radius: 1.25 } },

    "jet-armor": { name: "Jet Armor", slot: "barrel", tower: "jet", fit: { hp: 1.3 } },
    "twin-racks": { name: "Twin Racks", slot: "barrel", tower: "jet", fit: { rate: 1.1 } },
    "wide-rockets": { name: "Wide Rockets", slot: "power", tower: "jet", fit: { radius: 1.15 } },
    "heavy-rockets": { name: "Heavy Rockets", slot: "power", tower: "jet", fit: { damage: 1.1 } },

    "thick-shield": { name: "Thick Shield", slot: "barrel", tower: "shieldbot", fit: { hp: 1.3 } },
    "wide-stance": { name: "Wide Stance", slot: "barrel", tower: "shieldbot", fit: { count: 1 } },
    "cold-field": { name: "Cold Field", slot: "power", tower: "shieldbot", fit: { chill: 1.15 } },
    scanner: { name: "Scanner", slot: "power", tower: "shieldbot", fit: { expose: 0.06 } },
  },
  front: { trooper: "Bay", mech: "Weapon", baton: "Arms", crawler: "Hatch", jet: "Racks", shieldbot: "Shield" },
};
