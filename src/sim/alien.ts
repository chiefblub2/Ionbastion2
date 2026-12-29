import { ALIENS } from "../content/aliens";
import { swarmArmor } from "./mutation";
import type { Alien, BossPhase, Layer, Swarm } from "./types";

/** What can be said about one alien by itself. Knows neither towers nor other aliens, so everything may ask. */

export function burrowOf(alien: Pick<Alien, "kind" | "hp" | "maxHp">) {
  const def = ALIENS[alien.kind];
  return def.burrow ?? (def.phases && phaseOf(alien)?.burrow);
}

/** Underground it is out of reach of everything. Follows from the distance alone. */
export function isBelow(alien: Pick<Alien, "kind" | "distance" | "hp" | "maxHp">) {
  const burrow = burrowOf(alien);
  return !!burrow && alien.distance % burrow.period >= burrow.period - burrow.below;
}

/** On the ground or in the air right now. A flyer in a net is on the ground; some take off for a part of the way. */
export function layerOf(alien: Pick<Alien, "kind" | "distance" | "down">): Layer {
  if (alien.down) return "ground";
  const { layer, glide } = ALIENS[alien.kind];
  return glide && alien.distance % glide.period >= glide.period - glide.above ? "air" : layer;
}
/** A flyer in a net can be hit by everything, a frozen alien by nothing. */
export const canHit = (targets: Layer[], alien: Alien) => alien.hp > 0 && !alien.ice && (!!alien.down || targets.includes(layerOf(alien))) && !isBelow(alien);

export function phaseOf(alien: Pick<Alien, "kind" | "hp" | "maxHp">): BossPhase | undefined {
  const { phases } = ALIENS[alien.kind];
  return phases?.findLast((p) => alien.hp <= alien.maxHp * p.below);
}

/** Armor right now, its own and the swarm's; acid halves it. */
export function armorOf(alien: Alien, swarm?: Swarm) {
  const { armor = 0, brittle = 0, hardens = 0 } = ALIENS[alien.kind];
  const own = phaseOf(alien)?.armor ?? (alien.hp < alien.maxHp * brittle ? 0 : armor + hardens * (1 - alien.hp / alien.maxHp));
  return (own + swarmArmor(swarm)) * (alien.acid ? 0.5 : 1);
}

/** Share of the damage a Shade shrugs off while nothing holds it. */
export const veilOn = (alien: Alien) => (alien.slow || (alien.stun?.left ?? 0) > 0 ? 0 : (ALIENS[alien.kind].veil ?? 0));
