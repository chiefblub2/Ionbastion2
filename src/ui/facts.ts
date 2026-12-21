import type { AlienDef, Attack, TowerDef, TowerLevel } from "../sim/types";

/** Every text about values comes from the data, so it can never promise something else. */
export const num = (v: number) => String(Math.round(v * 10) / 10);
const percent = (v: number) => `${Math.round(v * 100)}%`;

type Rows = [label: string, value: string][];

function attackRows(a: Attack): Rows {
  switch (a.kind) {
    case "rail":
      return a.pierce ? [["Pierces", num(a.pierce)]] : [];
    case "shell":
      return [["Blast radius", num(a.radius)], ["Dead zone", num(a.minRange)]];
    case "chain":
      return [["Jumps", num(a.jumps)], ["Kept per jump", percent(a.falloff)]];
    case "spray":
      return [["Acid per second", num(a.dps)], ["Acid lasts", `${num(a.duration)} s`], ["Splash radius", num(a.radius)]];
    case "burst":
      return [["Burst radius", num(a.radius)]];
    case "frost":
      return [["Slows by", percent(1 - a.factor)], ["Slow lasts", `${num(a.duration)} s`]];
  }
}

export const towerRows = (stats: TowerLevel): Rows => [
  ...(stats.damage ? ([["Damage", num(stats.damage)]] as Rows) : []),
  ...attackRows(stats.attack),
  ["Range", num(stats.range)],
  ["Every", `${num(stats.interval)} s`],
];

export const targetText = (def: TowerDef) => `hits ${def.targets.length === 2 ? "ground and air" : def.targets[0] === "air" ? "only flyers" : "only ground"}`;

export function alienTraits(def: AlienDef): string[] {
  const out: string[] = [];
  if (def.phases) out.push("boss");
  if (def.layer === "air") out.push("flies");
  if (def.armor) out.push(`armor ${def.armor}`);
  if (def.bite) out.push("bites drills");
  if (def.split) out.push("splits");
  if (def.heal) out.push("heals");
  if (def.burrow) out.push("burrows");
  return out;
}
