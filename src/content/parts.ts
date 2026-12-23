import type { Fit, PartId, Slot, TowerKind } from "../sim/types";

export interface PartDef {
  name: string;
  slot: Slot;
  /** Fits every tower when absent. */
  tower?: TowerKind;
  fit: Partial<Fit>;
}

/** Without parts. */
export const PLAIN: Fit = { damage: 1, dps: 1, rate: 1, range: 0, price: 1, radius: 1, minRange: 1, pierce: 0, armor: 0, jumps: 0, keep: 0, duration: 1, chill: 1, expose: 0, stun: 1 };

/** One part makes a tower about a tenth better, all three together about a quarter. */
export const PARTS: Record<PartId, PartDef> = {
  "long-rail": { name: "Long Barrel", slot: "barrel", tower: "railgun", fit: { range: 0.3, rate: 0.95 } },
  "twin-rail": { name: "Twin Barrel", slot: "barrel", tower: "railgun", fit: { rate: 1.25, damage: 0.88 } },
  slugs: { name: "Heavy Slugs", slot: "power", tower: "railgun", fit: { damage: 1.1 } },
  darts: { name: "Piercing Rounds", slot: "power", tower: "railgun", fit: { pierce: 1, armor: 0.3 } },

  "wide-bore": { name: "Wide Bore", slot: "barrel", tower: "mortar", fit: { radius: 1.12, damage: 0.95 } },
  "short-bore": { name: "Short Barrel", slot: "barrel", tower: "mortar", fit: { minRange: 0.5, rate: 1.08, range: -0.2 } },
  "heavy-shells": { name: "Heavy Shells", slot: "power", tower: "mortar", fit: { damage: 1.25, rate: 0.9 } },
  autoloader: { name: "Autoloader", slot: "power", tower: "mortar", fit: { rate: 1.1 } },

  "wide-coil": { name: "Wide Coil", slot: "barrel", tower: "arc", fit: { jumps: 1, damage: 0.95 } },
  "focus-coil": { name: "Focused Coil", slot: "barrel", tower: "arc", fit: { damage: 1.2, jumps: -1 } },
  bank: { name: "Capacitor Bank", slot: "power", tower: "arc", fit: { keep: 0.05 } },
  discharge: { name: "Rapid Discharge", slot: "power", tower: "arc", fit: { rate: 1.1 } },

  "wide-nozzle": { name: "Wide Nozzle", slot: "barrel", tower: "acid", fit: { radius: 1.15, range: -0.1 } },
  pressure: { name: "Pressure Nozzle", slot: "barrel", tower: "acid", fit: { range: 0.3, radius: 0.92 } },
  concentrate: { name: "Concentrate", slot: "power", tower: "acid", fit: { dps: 1.1 } },
  sticky: { name: "Sticky Acid", slot: "power", tower: "acid", fit: { duration: 1.25 } },

  "long-flak": { name: "Long Barrels", slot: "barrel", tower: "flak", fit: { range: 0.3, rate: 0.95 } },
  quad: { name: "Quad Barrels", slot: "barrel", tower: "flak", fit: { rate: 1.2, damage: 0.9 } },
  fuse: { name: "Proximity Fuse", slot: "power", tower: "flak", fit: { radius: 1.12 } },
  "heavy-flak": { name: "Heavy Flak", slot: "power", tower: "flak", fit: { damage: 1.1 } },

  "deep-cold": { name: "Deep Cold", slot: "barrel", tower: "cryo", fit: { chill: 1.08, range: -0.1 } },
  brittle: { name: "Brittle Crystal", slot: "barrel", tower: "cryo", fit: { expose: 0.04 } },
  "wide-field": { name: "Wide Field", slot: "power", tower: "cryo", fit: { range: 0.15 } },
  lasting: { name: "Lasting Cold", slot: "power", tower: "cryo", fit: { duration: 1.25 } },

  mount: { name: "Tall Mount", slot: "base", fit: { range: 0.15 } },
  frame: { name: "Light Frame", slot: "base", fit: { price: 0.94 } },
  shield: { name: "Shielded Base", slot: "base", fit: { stun: 0.5 } },
};
export const PART_IDS = Object.keys(PARTS) as PartId[];
export const SLOTS: Slot[] = ["barrel", "power", "base"];
export const partsFor = (tower: TowerKind, slot: Slot) => PART_IDS.filter((id) => PARTS[id].slot === slot && (PARTS[id].tower ?? tower) === tower);

/** What the first slot is called on each tower. */
const FRONT: Partial<Record<TowerKind, string>> = { arc: "Coil", acid: "Nozzle", cryo: "Crystal" };
export const slotName = (tower: TowerKind, slot: Slot) => (slot === "barrel" ? (FRONT[tower] ?? "Barrel") : slot === "power" ? "Power" : "Base");
