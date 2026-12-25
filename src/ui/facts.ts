import { SPECIALS } from "../content/race";
import { MUTATIONS, RESIST, WEAKNESS } from "../content/mutations";
import { ICE_SLOW, RAISED_RANGE, RUIN_BOUNTY, VENT_PACE } from "../content/economy";
import { PARTS, PLAIN } from "../content/parts";
import { TOWERS } from "../content/towers";
import type { AlienDef, Attack, BossPhase, CellKind, DamageType, Fit, Graft, Hardship, Mission, Mods, MutationKind, PartId, TowerDef, TowerKind, TowerLevel } from "../sim/types";

/** Every text about values comes from the data, so it can never promise something else. */
export const num = (v: number) => String(Math.round(v * 10) / 10);
/** Distances and times: small steps count there. */
const fine = (v: number) => String(Math.round(v * 100) / 100);
const percent = (v: number) => `${Math.round(v * 100)}%`;

type Rows = [label: string, value: string][];

function attackRows(a: Attack, factor: number): Rows {
  switch (a.kind) {
    case "rail":
      return a.pierce ? [["Pierces", num(a.pierce)]] : [];
    case "shell":
      return [["Blast radius", fine(a.radius)], ["Minimum range", fine(a.minRange)]];
    case "chain":
      return [["Chain jumps", num(a.jumps)], ["Damage per jump", percent(a.falloff)]];
    case "spray":
      return [["Damage per second", num(a.dps * factor)], ["Duration", `${fine(a.duration)} s`], ["Splash radius", fine(a.radius)]];
    case "burst":
      return [["Blast radius", fine(a.radius)]];
    case "frost":
      return [["Slow", percent(1 - a.factor)], ["Slow duration", `${fine(a.duration)} s`], ["Damage to slowed aliens", `+${percent(a.expose)}`]];
    case "saw":
      return [["Aliens per blade", num(a.count)], ["Blade rolls", `${fine(a.roll)} cells`]];
    case "mines":
      return [["Mines at a time", num(a.count)], ["Blast radius", fine(a.radius)]];
    case "gate":
      return [["Charges", num(a.count)]];
    case "cloud":
      return [["Damage per second", num(a.dps * factor)], ["Cloud lasts", `${fine(a.duration)} s`], ["Cloud radius", fine(a.radius)]];
    case "harpoon":
      return [["Net radius", fine(a.radius)], ["Keeps flyers down", `${fine(a.duration)} s`]];
    case "pull":
      return [["Pulls back", `${fine(a.pull)} cells`], ["Slow", percent(1 - a.factor)], ["Slow duration", `${fine(a.duration)} s`], ["Damage to slowed aliens", `+${percent(a.expose)}`]];
    case "strafe":
      return [["Drones", num(a.drones)], ...(a.radius ? ([["Blast radius", fine(a.radius)]] as Rows) : []), flight(a.speed)];
    case "bombs":
      return [["Drones", num(a.drones)], ["Bombs per flight", num(a.count)], ["Blast radius", fine(a.radius)], flight(a.speed)];
    case "clamp":
      return [["Drones", num(a.drones)], ["Damage per hit in a row", `+${percent(a.ramp)}`], ["Up to", `+${percent(a.most)}`], flight(a.speed)];
    case "douse":
      return [["Drones", num(a.drones)], ["Damage per second", num(a.dps * factor)], ["Duration", `${fine(a.duration)} s`], ["Splash radius", fine(a.radius)], flight(a.speed)];
    case "tow":
      return [["Drones", num(a.drones)], ["Slow", percent(1 - a.factor)], ["Slow duration", `${fine(a.duration)} s`], ["Slow radius", fine(a.radius)], ["Damage to slowed aliens", `+${percent(a.expose)}`], flight(a.speed)];
    case "pulse":
      return [["Fire rate per link", `+${percent(a.haste)}`]];
    case "beam":
      return [["Beam width", fine(a.width * 2)]];
    case "relay":
      return [["Strikes from linked towers", num(a.jumps)], ["Strike range", fine(a.reach)]];
    case "pump":
      return [["Damage per second", num(a.dps * factor)], ["Duration", `${fine(a.duration)} s`], ["Splash radius", fine(a.radius)], ["Acid on hits of linked towers", percent(a.share)]];
    case "volley":
      return [["Blast radius", fine(a.radius)], ["Extra targets per link", "1"]];
    case "stasis":
      return [["Slow", percent(1 - a.factor)], ["Slow duration", `${fine(a.duration)} s`], ["Damage to slowed aliens", `+${percent(a.expose)}`], ["Range per link", `+${fine(a.grow)}`]];
    case "rifle":
      return squad(a);
    case "flame":
      return [...squad(a), ["Flame radius", fine(a.radius)]];
    case "baton":
      return [...squad(a), [`Every ${nth(a.every)} hit stuns for`, `${fine(a.time)} s`]];
    case "crawl":
      return [...squad(a), ["Damage per second", num(a.dps * factor)], ["Duration", `${fine(a.duration)} s`], ["Blast radius", fine(a.radius)]];
    case "jet":
      return [...squad(a), ["Blast radius", fine(a.radius)]];
    case "guard":
      return [...squad(a), ["Slow", percent(1 - a.factor)], ["Slow duration", `${fine(a.duration)} s`], ["Slow radius", fine(a.radius)], ["Damage to slowed aliens", `+${percent(a.expose)}`]];
  }
}
const nth = (n: number) => `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
const squad = (a: Extract<Attack, { robots: number }>): Rows => [["Robots", num(a.robots)], ["Robot HP", num(a.hp)], ["Blocks", `${a.holds} alien${a.holds > 1 ? "s" : ""}${a.robots > 1 ? " each" : ""}`], ["Rebuilt after", `${fine(a.rebuild)} s`]];
const flight = (speed: number): Rows[number] => ["Drone speed", fine(speed)];

/** What a tower does once per interval when it is no shot. */
const PACE: Partial<Record<Attack["kind"], string>> = { mines: "New mine every", gate: "New charge every", bombs: "Takes off every" };

/** A tower's values; `factor` is what the swarm makes of its damage. */
export const towerRows = (stats: TowerLevel, factor = 1, links?: number): Rows => [
  ...(stats.ports ? ([links === undefined ? ["Links up to", num(stats.ports)] : ["Links", `${links}/${stats.ports}`]] as Rows) : []),
  ...(stats.damage ? ([["Damage", num(stats.damage * factor)]] as Rows) : []),
  ...attackRows(stats.attack, factor),
  ["Range", fine(stats.range)],
  [PACE[stats.attack.kind] ?? "Fires every", `${fine(stats.interval)} s`],
];

/** Damage per second against one target that stays in range; drones in the air count together. */
function perSecond({ attack, damage, interval }: TowerLevel) {
  const each = damage / interval;
  if ("robots" in attack) return each * attack.robots;
  if (attack.kind === "strafe") return each * attack.drones;
  if (attack.kind === "clamp") return each * attack.drones * (1 + attack.most);
  return attack.kind === "bombs" ? each * attack.count : each;
}
/** The same for the workshop, with what makes towers comparable. */
export const shopRows = (stats: TowerLevel, price: number): Rows => [
  ...towerRows(stats),
  ...(stats.damage && !("dps" in stats.attack) ? ([["Damage per second", num(perSecond(stats))]] as Rows) : []),
  ["Price", String(price)],
];
const LESS_IS_BETTER = ["Fires every", "Rebuilt after", ...Object.values(PACE), "Minimum range", "Price"];
/** Whether a value got better, or worse; nothing when it is the same. */
export function change(label: string, from: string, to: string): "better" | "worse" | undefined {
  const by = parseFloat(to) - parseFloat(from);
  if (by) return by > 0 === LESS_IS_BETTER.includes(label) ? "worse" : "better";
}

const attackOf = (tower: TowerKind) => TOWERS[tower].levels[0].attack.kind;
/** Every value a part may change, as a player reads it. */
const FIT: { [K in keyof Fit]: (v: number, tower: TowerKind) => string } = {
  damage: (v) => `${signed(v - 1)} damage`,
  dps: (v) => `${signed(v - 1)} damage per second`,
  chill: (v, tower) => (attackOf(tower) === "pull" ? `pulls ${percent(v - 1)} further` : `${percent(v - 1)} stronger slow`),
  hp: (v) => `${signed(v - 1)} robot HP`,
  rebuild: (v) => `robots are rebuilt ${percent(v - 1)} faster`,
  count: (v, tower) => ({ guard: `blocks ${v} more alien${v > 1 ? "s" : ""}`, saw: `cuts ${v} more alien${v > 1 ? "s" : ""}`, mines: `+${v} mines at a time`, gate: `+${v} charges`, bombs: `+${v} bomb per flight` })[attackOf(tower) as string]!,
  expose: (v) => `slowed aliens take ${percent(v)} more damage`,
  pierce: (v) => `pierces ${v} more alien${v > 1 ? "s" : ""}`,
  armor: (v) => `ignores ${percent(v)} of armor`,
  jumps: (v, tower) => attackOf(tower) === "relay" ? `strikes from ${v} more linked tower` : (v > 0 ? `+${v} chain jump` : `${-v} chain jump less`),
  keep: (v) => `each jump loses ${percent(v)} less damage`,
  radius: (v, tower) => attackOf(tower) === "relay" ? `${signed(v - 1)} strike range` : attackOf(tower) === "beam" ? `${signed(v - 1)} beam width` : `${signed(v - 1)} ${{ spray: "splash", cloud: "cloud", harpoon: "net", douse: "splash", tow: "slow", pump: "splash", flame: "flame", crawl: "blast" }[attackOf(tower) as string] ?? "blast"} radius`,
  minRange: (v) => `${signed(v - 1)} minimum range`,
  range: (v) => `${v > 0 ? "+" : "−"}${fine(Math.abs(v))} range`,
  duration: (v, tower) => attackOf(tower) === "harpoon" ? `keeps flyers down ${percent(v - 1)} longer` : `${{ spray: "damage", douse: "damage", pump: "damage", crawl: "damage", baton: "stun", cloud: "cloud" }[attackOf(tower) as string] ?? "slow"} lasts ${percent(v - 1)} longer`,
  rate: (v, tower) => `${{ gate: "recharges", bombs: "takes off", clamp: "hits", douse: "sprays", mines: "lays mines", pull: "pulls", flame: "attacks", baton: "attacks" }[attackOf(tower) as string] ?? "fires"} ${percent(Math.abs(v - 1))} ${v > 1 ? "faster" : "slower"}`,
  speed: (v) => `drones fly ${percent(v - 1)} faster`,
  ramp: (v) => `hits in a row add ${percent(v - 1)} more damage`,
  bond: (v, tower) => `each link gives ${percent(v - 1)} more ${attackOf(tower) === "pump" ? "acid damage" : "fire rate"}`,
  port: (v) => `+${v} link`,
  price: (v) => `costs ${percent(1 - v)} less`,
  stun: (v) => `stuns on this tower are ${percent(1 - v)} shorter`,
};
/** What a part does, good things first. */
export function partText(id: PartId) {
  const { fit, tower = "railgun" } = PARTS[id];
  const good = (key: keyof Fit) => fit[key]! > PLAIN[key] !== (key === "price" || key === "minRange" || key === "stun");
  const keys = (Object.keys(FIT) as (keyof Fit)[]).filter((k) => fit[k] !== undefined).sort((a, b) => Number(good(b)) - Number(good(a)));
  const text = keys.map((k) => FIT[k](fit[k]!, tower)).join(", ");
  return text[0].toUpperCase() + text.slice(1);
}
/** Of what parts do, the part no row of values shows. */
export const partEffects = (fit: Fit) => [fit.armor && FIT.armor(fit.armor, "railgun"), fit.stun < 1 && FIT.stun(fit.stun, "railgun")].flatMap((t) => (t ? [t[0].toUpperCase() + t.slice(1)] : []));

export const targetText = (def: TowerDef) => def.targets.length === 2 ? "Ground and air" : def.targets[0] === "air" ? "Air only" : "Ground only";

/** What a boss does, over all its phases. */
export function bossTraits({ phases = [] }: AlienDef): string[] {
  const any = <K extends keyof BossPhase>(key: K) => phases.map((p) => p[key]).find((v) => v !== undefined);
  const out: string[] = [];
  if (phases[0]?.armor) out.push(`armor ${phases[0].armor} that breaks as it loses HP`);
  if (any("brood")) out.push("calls other aliens");
  if (any("crust")) out.push(`blocks ${any("crust")!.hits} hits again and again`);
  if (any("screech") || any("heat")) out.push("stuns nearby towers");
  if (any("adapt")) out.push("becomes resistant to the damage type it takes most");
  if (any("burrow")) out.push("burrows");
  if (any("leap")) out.push("leaps forward");
  if (any("storm")) out.push(any("storm")!.what === "cold" ? "nearby towers fire slower" : "nearby towers have less range");
  return out;
}

export function alienTraits(def: AlienDef): string[] {
  const out: string[] = [];
  if (def.phases) out.push("boss");
  if (def.layer === "air") out.push("flying");
  if (def.glide) out.push("flies part of the way");
  if (def.armor) out.push(`armor ${def.armor}${def.brittle ? ` above ${percent(def.brittle)} HP` : def.hardens ? `, up to ${def.armor + def.hardens} as it loses HP` : ""}`);
  if (def.bite) out.push("attacks drills");
  if (def.split) out.push("splits on death");
  if (def.heal) out.push("heals others");
  if (def.burrow) out.push("burrows");
  if (def.crust) out.push(`blocks the first ${def.crust} hits`);
  if (def.flare) out.push("stuns nearby towers on death");
  if (def.warm && !def.phases) out.push("immune to slow");
  if (def.cap) out.push(`one hit deals at most ${percent(def.cap)} of its HP`);
  if (def.rises) out.push(`comes back once with ${percent(def.rises.share)} HP`);
  if (def.leap) out.push(`leaps forward below ${percent(def.leap.below)} HP`);
  if (def.dash) out.push(`${percent(def.dash - 1)} faster until it takes damage`);
  if (def.aura) out.push(def.aura.what === "cold" ? `nearby towers fire ${percent(def.aura.share)} slower` : `nearby towers have ${percent(def.aura.share)} less range`);
  if (def.remains) out.push(`on death, nearby towers fire ${percent(def.remains.share)} slower for ${num(def.remains.time)} s`);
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

export const UNSAVED = "Your progress can't be saved: this browser's storage is full or blocked";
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

/** What aliens take from a tower at the moment. */
export const hardshipText = ({ cold, dust }: Record<Hardship, number>) => [cold && `fires ${percent(cold)} slower`, dust && `${percent(dust)} less range`].flatMap((t) => t || []);

/** The bonus of a cell in a few words, for the board. */
export function cellShort(cell: CellKind, { ground = 1, bypass }: Partial<Mods> = {}) {
  if (cell === "ice") return `Slows by ${percent((1 - ICE_SLOW.factor) * ground)}`;
  if (cell === "ruin") return `+${percent(RUIN_BOUNTY * ground)} ore`;
  if (cell === "nerve") return "Ignores resistances";
  if (cell === "vent") return `+${ventRate(ground)}% fire rate`;
  if (cell === "raised") return `+${num(RAISED_RANGE * ground)} range${bypass ? ", ignores resistances" : ""}`;
  return "";
}
const ventRate = (ground: number) => num((1 / (1 - (1 - VENT_PACE) * ground) - 1) * 100);
/** What a cell gives the tower on it, or that it gives this one nothing. */
export function groundText({ cell, helps }: { cell: CellKind; helps: boolean }, mods?: Partial<Mods>) {
  const text = cellText(cell, mods) ?? "";
  return helps ? text : `${text.split(":")[0]}: no bonus for this tower`;
}

/** What the cell under a tower gives it. */
export function cellText(cell: CellKind, { ground = 1, bypass }: Partial<Mods> = {}) {
  if (cell === "ice") return `Ice cell: hits slow the target by ${percent((1 - ICE_SLOW.factor) * ground)}`;
  if (cell === "ruin") return `Ruin: kills give ${percent(RUIN_BOUNTY * ground)} more ore`;
  if (cell === "nerve") return "Nerve cell: ignores all alien resistances";
  if (cell === "vent") return `Heat vent: fires ${ventRate(ground)}% faster`;
  if (cell === "raised") return `Raised cell: +${num(RAISED_RANGE * ground)} range${bypass ? ", ignores all alien resistances" : ""}`;
}
export const resistText = (pierce: number) => (pierce < 1 ? `Ignores ${percent(pierce)} of alien resistances` : "Ignores all alien resistances");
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

/** The same in a few words, where three genomes stand side by side. */
export function graftShort(g: Graft) {
  switch (g.kind) {
    case "crack":
      return `Targets take +${percent(g.share)} damage`;
    case "spores":
      return "Targets explode on death";
    case "stun":
      return g.every === 1 ? "Every shot stuns" : `Every ${nth(g.every)} shot stuns`;
  }
}

/** The same text for an upgrade, with every value that changes as "35% → 60%". */
export function upgradeText(from: Graft, to: Graft) {
  const [a, b] = [from, to].map((g) => graftText(g).split(" "));
  return a.length === b.length ? a.map((word, i) => (word === b[i] ? word : `<b>${word.replace("\u00a0s", "")}\u00a0→\u00a0${b[i]}</b>`)).join(" ") : `${graftText(from)}. II: <b>${graftText(to)}</b>`;
}
