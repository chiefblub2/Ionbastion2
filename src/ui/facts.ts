import { MUTATIONS, RESIST, WEAKNESS } from "../content/mutations";
import { SPECIALS } from "../content/missions";
import { RAISED_RANGE, VENT_PACE } from "../content/economy";
import type { AlienDef, Attack, CellKind, DamageType, Graft, Mission, Mods, MutationKind, TowerDef, TowerLevel } from "../sim/types";

/** Every text about values comes from the data, so it can never promise something else. */
export const num = (v: number) => String(Math.round(v * 10) / 10);
const percent = (v: number) => `${Math.round(v * 100)}%`;

type Rows = [label: string, value: string][];

function attackRows(a: Attack, factor: number): Rows {
  switch (a.kind) {
    case "rail":
      return a.pierce ? [["Pierces", num(a.pierce)]] : [];
    case "shell":
      return [["Blast radius", num(a.radius)], ["Minimum range", num(a.minRange)]];
    case "chain":
      return [["Chain jumps", num(a.jumps)], ["Damage per jump", percent(a.falloff)]];
    case "spray":
      return [["Damage per second", num(a.dps * factor)], ["Duration", `${num(a.duration)} s`], ["Splash radius", num(a.radius)]];
    case "burst":
      return [["Blast radius", num(a.radius)]];
    case "frost":
      return [["Slow", percent(1 - a.factor)], ["Slow duration", `${num(a.duration)} s`], ["Damage to slowed aliens", `+${percent(a.expose)}`]];
  }
}

/** A tower's values; `factor` is what the swarm makes of its damage. */
export const towerRows = (stats: TowerLevel, factor = 1): Rows => [
  ...(stats.damage ? ([["Damage", num(stats.damage * factor)]] as Rows) : []),
  ...attackRows(stats.attack, factor),
  ["Range", num(stats.range)],
  ["Fires every", `${num(stats.interval)} s`],
];

export const targetText = (def: TowerDef) => def.targets.length === 2 ? "Ground and air" : def.targets[0] === "air" ? "Air only" : "Ground only";

export function alienTraits(def: AlienDef): string[] {
  const out: string[] = [];
  if (def.phases) out.push("boss");
  if (def.layer === "air") out.push("flying");
  if (def.armor) out.push(`armor ${def.armor}`);
  if (def.bite) out.push("attacks drills");
  if (def.split) out.push("splits on death");
  if (def.heal) out.push("heals others");
  if (def.burrow) out.push("burrows");
  if (def.crust) out.push(`blocks the first ${def.crust} hits`);
  if (def.flare) out.push("stuns nearby towers on death");
  if (def.warm && !def.phases) out.push("immune to slow");
  if (def.fury) out.push(`up to ${percent(def.fury)} faster as it loses HP`);
  if (def.veil) out.push(`takes ${percent(def.veil)} less damage unless slowed or stunned`);
  if (def.link) out.push(`nearby aliens share ${percent(def.link.share)} of the damage they take`);
  if (def.shield) out.push(`nearby aliens take ${percent(def.shield.share)} less damage`);
  return out;
}

export const perMinute = (perSecond: number) => Math.round(perSecond * 60);

/** What the drill card says it is doing. */
export function drillText(digging: boolean, left: boolean) {
  if (!left) return "Deposit is empty";
  return digging ? "Mining ore" : "Idle: drills only work during waves";
}

export const earlyText = (e: { bonus: number; early: number }) => `Called early: +${e.early} ore, wave bonus +${e.bonus} ore`;
/** What a cleared wave paid, by its sources. */
export const incomeText = (e: { wave: number; drills: number; kills: number; bonus: number }) =>
  `Wave ${e.wave} cleared: ${[e.drills && `drills +${e.drills}`, e.kills && `kills +${e.kills}`, `bonus +${e.bonus}`].filter(Boolean).join(", ")} ore`;

/** "Wave 6: all flying" */
export const specialText = ({ wave, kind }: NonNullable<Mission["specials"]>[number]) => `Wave ${wave + 1}: ${SPECIALS[kind].text}`;

const ROMAN = ["", "I", "II", "III", "IV"];
export const roman = (level: number) => ROMAN[level];
export const signed = (v: number) => `${v > 0 ? "+" : "−"}${Math.abs(Math.round(v * 100))}%`;

/** What a mutation gives the aliens at a level: the main effect first, their weak side last. */
export function mutationParts(kind: MutationKind, level: number) {
  const m = MUTATIONS[kind];
  const parts: string[] = [];
  if (m.resists) parts.push(`+${percent(RESIST[level])} ${m.resists} resistance`);
  if (m.regrow) parts.push(`Regenerates ${num(m.regrow * level * 100)}% HP per second`);
  if (m.armor) parts.push(`+${num(m.armor * level)} armor`);
  if (m.more) parts.push(`${signed(m.more * level)} aliens`);
  if (m.speed) parts.push(`${signed(m.speed * level)} speed`);
  if (m.thaw) parts.push(`Slows and stuns are ${percent(m.thaw * level)} weaker`);
  if (m.rush) parts.push(`${signed(m.rush * level)} speed below 50% HP`);
  if (m.hp) parts.push(`${signed(m.hp * level)} HP`);
  if (m.weakTo) parts.push(`${percent(WEAKNESS * level)} weaker to ${m.weakTo} damage`);
  return parts;
}
export const mutationText = (kind: MutationKind, level: number) => mutationParts(kind, level).join(", ");
export const mutationName = (kind: MutationKind, level: number) => `${MUTATIONS[kind].name} ${roman(level)}`;

/** What the cell under a tower gives it. */
export function cellText(cell: CellKind, { ground = 1, bypass }: Partial<Mods> = {}) {
  if (cell === "nerve") return "Nerve cell: ignores all alien resistances";
  if (cell === "vent") return `Heat vent: fires ${num((1 / (1 - (1 - VENT_PACE) * ground) - 1) * 100)}% faster`;
  if (cell === "raised") return `Raised cell: +${num(RAISED_RANGE * ground)} range${bypass ? ", ignores all alien resistances" : ""}`;
}
export const adaptText = (type: DamageType) => `The Hive Mind is now resistant to ${type} damage`;

export function graftText(g: Graft) {
  switch (g.kind) {
    case "crack":
      return `Hits make the target take ${percent(g.share)} more damage for ${num(g.time)}\u00a0s`;
    case "spores":
      return `Targets that die within ${num(g.time)}\u00a0s explode for ${percent(g.share)} of their max HP`;
    case "stun":
      return `Every ${g.every === 1 ? "" : `${g.every}${g.every === 2 ? "nd" : g.every === 3 ? "rd" : "th"} `}shot stuns the target for ${num(g.time)}\u00a0s`;
  }
}

/** The same text for an upgrade, with every value that changes as "35% → 60%". */
export function upgradeText(from: Graft, to: Graft) {
  const [a, b] = [from, to].map((g) => graftText(g).split(" "));
  return a.length === b.length ? a.map((word, i) => (word === b[i] ? word : `<b>${word.replace("\u00a0s", "")}\u00a0→\u00a0${b[i]}</b>`)).join(" ") : `${graftText(from)}. II: <b>${graftText(to)}</b>`;
}
