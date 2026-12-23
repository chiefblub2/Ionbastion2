import { MUTATIONS, RESIST, WEAKNESS } from "../content/mutations";
import type { AlienDef, Attack, Graft, MutationKind, TowerDef, TowerLevel } from "../sim/types";

/** Every text about values comes from the data, so it can never promise something else. */
export const num = (v: number) => String(Math.round(v * 10) / 10);
const percent = (v: number) => `${Math.round(v * 100)}%`;

type Rows = [label: string, value: string][];

function attackRows(a: Attack, factor: number): Rows {
  switch (a.kind) {
    case "rail":
      return a.pierce ? [["Pierces", num(a.pierce)]] : [];
    case "shell":
      return [["Blast radius", num(a.radius)], ["Dead zone", num(a.minRange)]];
    case "chain":
      return [["Jumps", num(a.jumps)], ["Kept per jump", percent(a.falloff)]];
    case "spray":
      return [["Acid per second", num(a.dps * factor)], ["Acid lasts", `${num(a.duration)} s`], ["Splash radius", num(a.radius)]];
    case "burst":
      return [["Burst radius", num(a.radius)]];
    case "frost":
      return [["Slows by", percent(1 - a.factor)], ["Slow lasts", `${num(a.duration)} s`]];
  }
}

/** A tower's values; `factor` is what the swarm makes of its damage. */
export const towerRows = (stats: TowerLevel, factor = 1): Rows => [
  ...(stats.damage ? ([["Damage", num(stats.damage * factor)]] as Rows) : []),
  ...attackRows(stats.attack, factor),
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
  if (def.crust) out.push(`crust stops ${def.crust} hits`);
  if (def.flare) out.push("silences towers when it dies");
  if (def.warm && !def.phases) out.push("cannot be slowed");
  if (def.shield) out.push(`others nearby take ${percent(def.shield.share)} less damage`);
  return out;
}

export const perMinute = (perSecond: number) => Math.round(perSecond * 60);

/** What the drill card says it is doing. */
export function drillText(digging: boolean, left: boolean) {
  if (!left) return "This deposit is empty";
  return digging ? "Digging as long as the wave runs" : "Waiting: it digs only while a wave runs";
}

/** What a cleared wave paid, by its sources. */
export const incomeText = (e: { wave: number; drills: number; kills: number; bonus: number }) =>
  `Wave ${e.wave} cleared: ${[e.drills && `drills +${e.drills}`, e.kills && `kills +${e.kills}`, `bonus +${e.bonus}`].filter(Boolean).join(", ")} ore`;

const ROMAN = ["", "I", "II", "III", "IV"];
export const roman = (level: number) => ROMAN[level];
export const signed = (v: number) => `${v > 0 ? "+" : "−"}${Math.abs(Math.round(v * 100))}%`;

/** What a mutation does at a level, its weak side last. */
export function mutationText(kind: MutationKind, level: number) {
  const m = MUTATIONS[kind];
  const parts: string[] = [];
  if (m.resists) parts.push(`${percent(RESIST[level])} less ${m.resists} damage`);
  if (m.regrow) parts.push(`regrows ${num(m.regrow * level * 100)}% health per second`);
  if (m.armor) parts.push(`+${num(m.armor * level)} armor for every alien`);
  if (m.more) parts.push(`${signed(m.more * level)} aliens`);
  if (m.speed) parts.push(`${signed(m.speed * level)} speed`);
  if (m.hp) parts.push(`${signed(m.hp * level)} health`);
  if (m.weakTo) parts.push(`${percent(WEAKNESS * level)} more ${m.weakTo} damage`);
  return parts.join(", ");
}

export function graftText(g: Graft) {
  switch (g.kind) {
    case "crack":
      return `Hit aliens take ${percent(g.share)} more damage for ${num(g.time)} s`;
    case "spores":
      return `Hit aliens that die within ${num(g.time)} s burst for ${percent(g.share)} of their health`;
    case "stun":
      return `Every ${g.every}${g.every === 2 ? "nd" : g.every === 3 ? "rd" : "th"} shot paralyses for ${num(g.time)} s`;
  }
}
