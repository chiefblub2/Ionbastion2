import type { Fit, PartId, Slot, TowerKind } from "../sim/types";
import { KITS } from "./builders";
import type { PartDef } from "./kit";

/** Without parts. */
export const PLAIN: Fit = {
  damage: 1, dps: 1, rate: 1, range: 0, price: 1, radius: 1, minRange: 1, pierce: 0, armor: 0, jumps: 0, keep: 0, duration: 1, chill: 1, expose: 0, count: 0,
  speed: 1, ramp: 1, bond: 1, port: 0, hp: 1, rebuild: 1, stun: 1,
};

/** One part makes a tower about a tenth better, all three together about a quarter. */
export const PARTS = {
  ...Object.assign({}, ...KITS.map((k) => k.parts)),

  mount: { name: "Tall Mount", slot: "base", fit: { range: 0.25 } },
  frame: { name: "Light Frame", slot: "base", fit: { price: 0.94 } },
  shield: { name: "Shielded Base", slot: "base", fit: { stun: 0.4, price: 0.97 } },
} as Record<PartId, PartDef>;
export const PART_IDS = Object.keys(PARTS) as PartId[];
export const SLOTS: Slot[] = ["barrel", "power", "base"];
export const partsFor = (tower: TowerKind, slot: Slot) => PART_IDS.filter((id) => PARTS[id].slot === slot && (PARTS[id].tower ?? tower) === tower);

/** What the first slot is called on each tower. */
const FRONT: Partial<Record<TowerKind, string>> = Object.assign({}, ...KITS.map((k) => k.front));
export const slotName = (tower: TowerKind, slot: Slot) => (slot === "barrel" ? (FRONT[tower] ?? "Barrel") : slot === "power" ? "Power" : "Base");
