import type { Mods, RelicKind } from "../sim/types";
import { SELL_SHARE } from "./economy";

export const BASE_MODS: Mods = {
  damage: { kinetic: 1, thermal: 1, shock: 1, acid: 1 },
  range: 0,
  price: 1,
  drillRate: 1,
  drillHp: 1,
  waveBonus: 0,
  ore: 0,
  sell: SELL_SHARE,
};

interface RelicDef {
  name: string;
  text: string;
  mods?: (m: Mods) => void;
  /** Offered only between two acts; changes a rule instead of a value. */
  strong?: boolean;
  /** Raises the core's maximum and repairs as much. */
  core?: number;
}

export const RELICS: Record<RelicKind, RelicDef> = {
  tungsten: { name: "Tungsten Core", text: "Kinetic damage +20%", mods: (m) => (m.damage.kinetic *= 1.2) },
  thermite: { name: "Thermite Charge", text: "Thermal damage +25%", mods: (m) => (m.damage.thermal *= 1.25) },
  capacitor: { name: "Storm Capacitor", text: "Shock damage +25%", mods: (m) => (m.damage.shock *= 1.25) },
  catalyst: { name: "Caustic Catalyst", text: "Acid damage +25%", mods: (m) => (m.damage.acid *= 1.25) },
  optics: { name: "Survey Optics", text: "All towers reach 0.3 cells further", mods: (m) => (m.range += 0.3) },
  prefab: { name: "Prefab Parts", text: "Towers and upgrades cost 10% less", mods: (m) => (m.price *= 0.9) },
  bits: { name: "Diamond Bits", text: "Drills dig 35% faster and deposits hold 35% more", mods: (m) => (m.drillRate *= 1.35) },
  hull: { name: "Drill Armor", text: "Drills have twice the hull", mods: (m) => (m.drillHp *= 2) },
  supply: { name: "Supply Beacon", text: "15 more ore for every cleared wave", mods: (m) => (m.waveBonus += 15) },
  stockpile: { name: "Stockpile", text: "Missions start with 100 more ore", mods: (m) => (m.ore += 100) },
  salvage: { name: "Salvage Contract", text: "Selling returns the full price", mods: (m) => (m.sell = 1) },
  bulkhead: { name: "Core Bulkhead", text: "Core maximum +6, and repairs 6", core: 6 },
  overcharger: { name: "Overcharger", text: "Every 5th shot of a tower fires twice", strong: true, mods: (m) => (m.twice = 5) },
  crew: { name: "Field Crew", text: "Camps repair the core and open the Splice Lab, not just one of the two", strong: true },
  ground: { name: "High Ground", text: "Raised cells and heat vents give twice as much", strong: true, mods: (m) => (m.ground = 2) },
  chain: { name: "Chain Reaction", text: "Killed aliens burst and deal 15% of their full health to others nearby", strong: true, mods: (m) => (m.burst = { share: 0.15, radius: 1.1 }) },
  bore: { name: "Deep Bore", text: "Drills keep digging in empty ore deposits at 40% of their speed", strong: true, mods: (m) => (m.seep = 0.4) },
  kindred: { name: "Kindred Flesh", text: "Hybrid towers ignore every resistance of the swarm", strong: true, mods: (m) => (m.kindred = true) },
  light: { name: "Last Light", text: "Once per mission the core survives the last hit with 1 point and all aliens freeze for 5 s. Bosses still break it", strong: true, mods: (m) => (m.light = 5) },
  freeze: { name: "Deep Freeze", text: "Slowed aliens take 25% more damage", strong: true, mods: (m) => (m.freeze = 0.25) },
  veterans: { name: "Veteran Crews", text: "New towers start at level II for the price of level I", strong: true, mods: (m) => (m.start = 2) },
};
const ALL = Object.keys(RELICS) as RelicKind[];
export const RELIC_KINDS = ALL.filter((r) => !RELICS[r].strong);
export const STRONG_RELICS = ALL.filter((r) => RELICS[r].strong);

export function modsOf(relics: RelicKind[]): Mods {
  const m: Mods = { ...BASE_MODS, damage: { ...BASE_MODS.damage } };
  for (const r of relics) RELICS[r].mods?.(m);
  return m;
}
