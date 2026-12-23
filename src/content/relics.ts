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
  /** Only after this act and later ones; after the first when absent. */
  after?: number;
  /** Raises the core's maximum and repairs as much. */
  core?: number;
}

export const RELICS: Record<RelicKind, RelicDef> = {
  tungsten: { name: "Tungsten Core", text: "Kinetic damage +20%", mods: (m) => (m.damage.kinetic *= 1.2) },
  thermite: { name: "Thermite Charge", text: "Thermal damage +25%", mods: (m) => (m.damage.thermal *= 1.25) },
  capacitor: { name: "Storm Capacitor", text: "Shock damage +25%", mods: (m) => (m.damage.shock *= 1.25) },
  catalyst: { name: "Caustic Catalyst", text: "Acid damage +25%", mods: (m) => (m.damage.acid *= 1.25) },
  optics: { name: "Survey Optics", text: "+0.3 range for all towers", mods: (m) => (m.range += 0.3) },
  prefab: { name: "Prefab Parts", text: "Towers and upgrades cost 10% less", mods: (m) => (m.price *= 0.9) },
  bits: { name: "Diamond Bits", text: "Drills mine 35% faster and deposits hold 35% more ore", mods: (m) => (m.drillRate *= 1.35) },
  hull: { name: "Drill Armor", text: "Drills have double HP", mods: (m) => (m.drillHp *= 2) },
  supply: { name: "Supply Beacon", text: "+15 ore for every cleared wave", mods: (m) => (m.waveBonus += 15) },
  stockpile: { name: "Stockpile", text: "+100 ore at the start of each mission", mods: (m) => (m.ore += 100) },
  salvage: { name: "Salvage Contract", text: "Selling refunds the full price", mods: (m) => (m.sell = 1) },
  bulkhead: { name: "Core Bulkhead", text: "+6 max core HP, and repairs 6 HP", core: 6 },
  overcharger: { name: "Overcharger", text: "Every 5th shot of each tower fires twice", strong: true, mods: (m) => (m.twice = 5) },
  crew: { name: "Field Crew", text: "In camps you can repair the core and take genomes", strong: true },
  ground: { name: "High Ground", text: "Doubles the bonus of raised cells, heat vents, ice cells and ruins", strong: true, mods: (m) => (m.ground = 2) },
  chain: { name: "Chain Reaction", text: "Killed aliens explode and deal 15% of their max HP to nearby aliens", strong: true, mods: (m) => (m.burst = { share: 0.15, radius: 1.1 }) },
  bore: { name: "Deep Bore", text: "Drills keep mining empty deposits at 40% speed", strong: true, mods: (m) => (m.seep = 0.4) },
  kindred: { name: "Kindred Flesh", text: "Mutated towers ignore all resistances", strong: true, mods: (m) => (m.kindred = true) },
  light: { name: "Last Light", text: "Once per mission, a fatal hit leaves the core at 1 HP and freezes all aliens for 5 s. Does not work against bosses", strong: true, mods: (m) => (m.light = 5) },
  freeze: { name: "Deep Freeze", text: "Slowed aliens take 25% more damage", strong: true, mods: (m) => (m.freeze = 0.25) },
  veterans: { name: "Veteran Crews", text: "New towers start at level II and cost 20% less than both levels together", strong: true, mods: (m) => (m.start = { level: 2, price: 0.8 }) },
  bypass: { name: "Nerve Bypass", text: "Towers on raised cells ignore all resistances", strong: true, after: 2, mods: (m) => (m.bypass = true) },
  finisher: { name: "Finishing Shot", text: "Aliens below 15% HP die at once. Does not work against bosses", strong: true, after: 2, mods: (m) => (m.finish = 0.15) },
  barrier: { name: "Core Shield", text: "The first 4 aliens that reach the core each mission deal no damage. Does not work against bosses", strong: true, after: 2, mods: (m) => (m.barrier = 4) },
  bounty: { name: "Bounty Contract", text: "Kills give 60% more ore", strong: true, after: 2, mods: (m) => (m.bounty = 1.6) },
};
const ALL = Object.keys(RELICS) as RelicKind[];
export const RELIC_KINDS = ALL.filter((r) => !RELICS[r].strong);
/** The strong relics offered after an act. */
export const strongAfter = (act: number) => ALL.filter((r) => RELICS[r].strong && (RELICS[r].after ?? 1) <= act);

export function modsOf(relics: RelicKind[]): Mods {
  const m: Mods = { ...BASE_MODS, damage: { ...BASE_MODS.damage } };
  for (const r of relics) RELICS[r].mods?.(m);
  return m;
}
