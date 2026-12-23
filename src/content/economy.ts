/** Share of the ore spent that a sale returns. */
export const SELL_SHARE = 0.7;
/** Extra range of a tower on a raised cell, in cells. */
export const RAISED_RANGE = 0.6;
/** Time between shots of a tower on a heat vent, as a factor. */
export const VENT_PACE = 0.8;
/** How a hit from a tower on an ice cell slows its target. */
export const ICE_SLOW = { factor: 0.75, duration: 1.2 };
/** Extra ore for kills of a tower in a ruin, as a share. */
export const RUIN_BOUNTY = 0.5;
/** Ore for every cleared wave: base plus this much per wave number. */
export const WAVE_BONUS = { base: 14, perWave: 3 };
/** Extra ore for calling the next wave while the last one is still on its way. It makes up for the time the drills lose. */
export const EARLY_BONUS = { base: 6, perWave: 2 };

/** Levels open without further ado; the fourth comes with the second act. */
export const LEVELS = 3;

export interface DrillLevel {
  cost: number;
  hp: number;
  /** Ore per second during a wave. */
  rate: number;
  /** What a deposit holds for this level, as a factor on its size. */
  depth: number;
}

export const DRILL: DrillLevel[] = [
  { cost: 50, hp: 60, rate: 0.85, depth: 1 },
  { cost: 35, hp: 100, rate: 1.55, depth: 1.8 },
  { cost: 60, hp: 160, rate: 2.4, depth: 2.8 },
  { cost: 110, hp: 260, rate: 3.6, depth: 4.1 },
];
/** Each drill standing makes the next one this much dearer. */
export const DRILL_SURCHARGE = 0.3;
/** Ore per haul; the drill pays in hauls, not in fractions. */
export const HAUL = 3;
/** Ore per lost hit point to repair a drill. */
export const REPAIR_COST = 0.3;

/** Deposit size by the distance of its cell to the path: the closer, the richer. */
export const depositSize = (distance: number) => (distance < 1.5 ? 250 : distance < 2.5 ? 180 : 115);
