import { ALIENS } from "../content/aliens";
import { ICE_SLOW } from "../content/economy";
import { HYBRIDS, second } from "../content/genomes";
import { HYBRID_PIERCE, MUTATIONS, MUTATION_KINDS, RESIST, RESIST_CAP, WEAKNESS } from "../content/mutations";
import { TOWERS } from "../content/towers";
import type { Alien, DamageType, Genome, Graft, Mission, PartId, Point, SpawnGroup, Swarm, Tower, TowerKind } from "./types";

type Bearer = Pick<Tower, "kind"> & Partial<Point>;
/** Share of every resistance a tower ignores: by its genome, or by the cell it stands on. */
export function pierceOf({ map, hybrids, mods }: Partial<Pick<Mission, "map" | "hybrids" | "mods">>, { kind, x, y }: Bearer) {
  const cell = map && x !== undefined && y !== undefined ? map.cells[y * map.width + x] : undefined;
  if (cell === "nerve" || (cell === "raised" && mods?.bypass)) return 1;
  return hybrids?.[kind] ? (mods?.kindred ? 1 : HYBRID_PIERCE) : 0;
}

/** What the swarm makes of a damage type: 1 is normal, less resists, more hurts. `pierce` is the share of resistance the attacker ignores. */
export function damageFactor(swarm: Swarm | undefined, type: DamageType, pierce = 0) {
  let resist = 0;
  let weak = 0;
  for (const kind of MUTATION_KINDS) {
    const level = swarm?.[kind] ?? 0;
    if (MUTATIONS[kind].resists === type) resist += RESIST[level];
    if (MUTATIONS[kind].weakTo === type) weak += WEAKNESS * level;
  }
  return 1 - Math.min(RESIST_CAP, resist) * (1 - pierce) + weak;
}

/** The same for a tower with everything the mission brings, on its cell when it has one; 1 for towers without damage. */
export function towerFactor(mission: Partial<Pick<Mission, "map" | "swarm" | "hybrids" | "mods">>, tower: Bearer) {
  const { type } = TOWERS[tower.kind];
  return type ? damageFactor(mission.swarm, type, pierceOf(mission, tower)) : 1;
}

const sum = (swarm: Swarm | undefined, key: "speed" | "hp" | "regrow" | "armor" | "more" | "thaw" | "rush") =>
  MUTATION_KINDS.reduce((total, kind) => total + (MUTATIONS[kind][key] ?? 0) * (swarm?.[kind] ?? 0), 0);

export const swarmSpeed = (swarm?: Swarm) => 1 + sum(swarm, "speed");
export const swarmHp = (swarm?: Swarm) => 1 + sum(swarm, "hp");
export const swarmRegrow = (swarm?: Swarm) => sum(swarm, "regrow");
export const swarmArmor = (swarm?: Swarm) => sum(swarm, "armor");
/** What is left of slows and stuns, and the speed of aliens below half health. */
export const swarmChill = (swarm?: Swarm) => 1 - sum(swarm, "thaw");
export const swarmRush = (swarm?: Swarm) => 1 + sum(swarm, "rush");
/** A wave as it really comes: some swarms send more of everything but bosses. */
export const waveOf = ({ waves, swarm }: Pick<Mission, "waves" | "swarm">, wave: number): SpawnGroup[] => {
  const more = 1 + sum(swarm, "more");
  return (waves[wave] ?? []).map((g) => (more === 1 || ALIENS[g.alien].phases ? g : { ...g, count: Math.round(g.count * more), interval: g.interval / more }));
};

/** What a tower's genome does in this mission, at the level it has. */
export function graftOf({ hybrids, potent }: Pick<Mission, "hybrids" | "potent">, kind: TowerKind): Graft | undefined {
  const genome = hybrids?.[kind];
  const graft = genome && HYBRIDS[kind][genome];
  return graft && potent?.includes(kind) ? second(graft) : graft;
}

/** What a tower type carries in this mission or run. */
export interface Genes {
  genome?: Genome;
  /** Whether that genome is at level II. */
  second?: boolean;
  twin?: Genome;
  /** Fitted weapon parts, in the order of their slots. */
  parts?: PartId[];
}
export const genesOf = ({ hybrids, potent, twins, parts }: Pick<Mission, "hybrids" | "potent" | "twins" | "parts">, kind: TowerKind): Genes => ({
  genome: hybrids?.[kind], second: potent?.includes(kind), twin: twins?.[kind], parts: parts?.[kind],
});

/** All its genomes: the first at its level, a second one at level I. */
export function graftsOf(mission: Pick<Mission, "hybrids" | "potent" | "twins">, kind: TowerKind): Graft[] {
  const twin = mission.twins?.[kind];
  return [graftOf(mission, kind), twin && HYBRIDS[kind][twin]].filter((g) => !!g);
}

/** Seconds a paralysed alien stays safe from the next one. */
export const RECOVERY = 2.5;

/** Slows an alien and lets it take more damage, unless something holds it better already. */
export function hold({ swarm }: Pick<Mission, "swarm">, alien: Alien, spec: { factor: number; duration: number; expose: number }) {
  const def = ALIENS[alien.kind];
  // Bosses shrug off half of it.
  const full = def.phases ? 1 - (1 - spec.factor) / 2 : spec.factor;
  const chill = swarmChill(swarm);
  const factor = chill === 1 ? full : 1 - (1 - full) * chill;
  if (!def.warm && (!alien.slow || alien.slow.factor >= factor)) alien.slow = { factor, left: spec.duration, expose: Math.max(spec.expose, alien.slow?.expose ?? 0) };
}

/** What a tower does to every alien it hits besides the damage: the slow of an ice cell and the effects of its genomes. */
export function infect(mission: Mission, tower: Tower, alien: Alien) {
  if (alien.hp <= 0) return;
  const { map, mods } = mission;
  if (map.cells[tower.y * map.width + tower.x] === "ice") hold(mission, alien, { ...ICE_SLOW, factor: 1 - (1 - ICE_SLOW.factor) * (mods?.ground ?? 1), expose: 0 });
  for (const graft of graftsOf(mission, tower.kind)) apply(mission, tower, alien, graft);
}

function apply({ swarm }: Mission, tower: Tower, alien: Alien, graft: Graft) {
  if (graft.kind === "crack") {
    if (!alien.crack || alien.crack.share <= graft.share) alien.crack = { share: graft.share, left: graft.time };
  } else if (graft.kind === "spores") {
    if (!alien.spores || alien.spores.share <= graft.share) alien.spores = { share: graft.share, radius: graft.radius, left: graft.time, source: tower.id };
  } else if (tower.charged && !alien.stun) {
    alien.stun = { left: graft.time * swarmChill(swarm) * (ALIENS[alien.kind].phases ? 0.3 : 1), rest: RECOVERY };
  }
}
