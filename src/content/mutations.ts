import type { DamageType, Genome, MutationKind } from "../sim/types";

export interface MutationDef {
  name: string;
  /** What its carriers leave behind. */
  genome: Genome;
  /** Resisted damage type and the one that now hurts more. */
  resists?: DamageType;
  weakTo?: DamageType;
  /** Per level: walking speed, health, share of full health regrown per second. */
  speed?: number;
  hp?: number;
  regrow?: number;
  /** Per level: armor for everyone, and share of additional aliens. */
  armor?: number;
  more?: number;
  /** Per level: share by which slows and stuns are weaker, and speed gained below half health. */
  thaw?: number;
  rush?: number;
  /** The act it first appears in; the first when absent. */
  act?: number;
}

/** Share of a damage type resisted at levels 1 to 3. */
export const RESIST = [0, 0.3, 0.45, 0.55];
/** Extra damage taken from the weak side, per level. */
export const WEAKNESS = 0.15;
/** No swarm ever resists more than this. */
export const RESIST_CAP = 0.55;
export const MAX_MUTATION = 3;
/** Share of a resistance that hybrids ignore: they are part swarm themselves. */
export const HYBRID_PIERCE = 0.6;

export const MUTATIONS: Record<MutationKind, MutationDef> = {
  plating: { name: "Plating", genome: "chitin", resists: "kinetic", weakTo: "acid" },
  heatscale: { name: "Heatscale", genome: "spore", resists: "thermal", weakTo: "shock" },
  insulation: { name: "Insulation", genome: "synapse", resists: "shock", weakTo: "thermal" },
  mucus: { name: "Mucus Coat", genome: "spore", resists: "acid", weakTo: "kinetic" },
  frenzy: { name: "Frenzy", genome: "synapse", speed: 0.12, hp: -0.08 },
  regrowth: { name: "Regrowth", genome: "chitin", regrow: 0.012, speed: -0.06 },
  carapace: { name: "Carapace", genome: "chitin", armor: 3, speed: -0.05, act: 2 },
  overbrood: { name: "Overbrood", genome: "spore", more: 0.25, hp: -0.12, act: 2 },
  coldblood: { name: "Cold Blood", genome: "synapse", thaw: 0.2, hp: -0.06, act: 3 },
  bloodlust: { name: "Bloodlust", genome: "chitin", rush: 0.18, hp: -0.06, act: 3 },
};
export const MUTATION_KINDS = Object.keys(MUTATIONS) as MutationKind[];
/** The mutations that grow in the wild of an act. */
export const wildsOf = (act: number) => MUTATION_KINDS.filter((k) => (MUTATIONS[k].act ?? 1) <= act);

/** The swarm's answer to the damage type that hurt it most. */
export const ANSWER: Record<DamageType, MutationKind> = { kinetic: "plating", thermal: "heatscale", shock: "insulation", acid: "mucus" };
