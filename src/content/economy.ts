import type { OreKind } from "../sim/types";

/** Share of the ore spent that a sale returns. */
export const SELL_SHARE = 0.7;
/** Extra range of a tower on a raised cell, in cells. */
export const RAISED_RANGE = 0.6;
/** Time between shots of a tower on a heat vent, as a factor. */
export const VENT_PACE = 0.8;
/** Ore for every cleared wave: base plus this much per wave number. */
export const WAVE_BONUS = { base: 14, perWave: 3 };

/** Levels open without further ado; the fourth comes with the second act. */
export const LEVELS = 3;

export interface DrillLevel {
  cost: number;
  hp: number;
  /** Ore per second during a wave. */
  rate: number;
}

export const DRILL: DrillLevel[] = [
  { cost: 50, hp: 60, rate: 1 },
  { cost: 55, hp: 100, rate: 1.7 },
  { cost: 90, hp: 160, rate: 2.6 },
  { cost: 160, hp: 260, rate: 3.9 },
];
/** Each drill standing makes the next one this much dearer. */
export const DRILL_SURCHARGE = 0.3;
/** Ore per haul; the drill pays in hauls, not in fractions. */
export const HAUL: Record<OreKind, number> = { ore: 3, xenite: 1 };
/** How much slower a drill digs Xenite than ore. */
export const XENITE_RATE = 0.12;
/** Ore per lost hit point to repair a drill. */
export const REPAIR_COST = 0.3;

/** Deposit size by the distance of its cell to the path: the closer, the richer. */
export const depositSize = (kind: OreKind, distance: number) => {
  if (kind === "xenite") return 14;
  return distance < 1.5 ? 260 : distance < 2.5 ? 180 : 110;
};
