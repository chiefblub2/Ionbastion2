import { ALIENS } from "../content/aliens";
import { HYBRIDS, second } from "../content/genomes";
import { HYBRID_PIERCE, MUTATIONS, MUTATION_KINDS, RESIST, RESIST_CAP, WEAKNESS } from "../content/mutations";
import { TOWERS } from "../content/towers";
import type { Alien, DamageType, Graft, Mission, SpawnGroup, Swarm, Tower, TowerKind } from "./types";

/** What the swarm makes of a damage type: 1 is normal, less resists, more hurts. */
export function damageFactor(swarm: Swarm | undefined, type: DamageType, hybrid = false, pierce = HYBRID_PIERCE) {
  let resist = 0;
  let weak = 0;
  for (const kind of MUTATION_KINDS) {
    const level = swarm?.[kind] ?? 0;
    if (MUTATIONS[kind].resists === type) resist += RESIST[level];
    if (MUTATIONS[kind].weakTo === type) weak += WEAKNESS * level;
  }
  return 1 - Math.min(RESIST_CAP, resist) * (hybrid ? 1 - pierce : 1) + weak;
}

/** The same for a tower type with everything the mission brings; 1 for towers without damage. */
export function towerFactor(mission: Pick<Mission, "swarm" | "hybrids" | "potent" | "mods">, kind: TowerKind) {
  const { type } = TOWERS[kind];
  return type ? damageFactor(mission.swarm, type, !!graftOf(mission, kind), mission.mods?.kindred ? 1 : undefined) : 1;
}

const sum = (swarm: Swarm | undefined, key: "speed" | "hp" | "regrow" | "armor" | "more") =>
  MUTATION_KINDS.reduce((total, kind) => total + (MUTATIONS[kind][key] ?? 0) * (swarm?.[kind] ?? 0), 0);

export const swarmSpeed = (swarm?: Swarm) => 1 + sum(swarm, "speed");
export const swarmHp = (swarm?: Swarm) => 1 + sum(swarm, "hp");
export const swarmRegrow = (swarm?: Swarm) => sum(swarm, "regrow");
export const swarmArmor = (swarm?: Swarm) => sum(swarm, "armor");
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

/** Seconds a paralysed alien stays safe from the next one. */
const RECOVERY = 2.5;

/** The effect of a hybrid's genome on an alien it hit. */
export function infect(mission: Mission, tower: Tower, alien: Alien) {
  const graft = graftOf(mission, tower.kind);
  if (!graft || alien.hp <= 0) return;
  if (graft.kind === "crack") {
    if (!alien.crack || alien.crack.share <= graft.share) alien.crack = { share: graft.share, left: graft.time };
  } else if (graft.kind === "spores") {
    if (!alien.spores || alien.spores.share <= graft.share) alien.spores = { share: graft.share, radius: graft.radius, left: graft.time, source: tower.id };
  } else if (tower.charged && !alien.stun) {
    alien.stun = { left: graft.time * (ALIENS[alien.kind].phases ? 0.3 : 1), rest: RECOVERY };
  }
}
