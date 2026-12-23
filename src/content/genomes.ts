import type { Genome, Graft, TowerKind } from "../sim/types";
import { KITS } from "./builders";

export const GENOMES: Record<Genome, { name: string; color: string; role: string }> = {
  chitin: { name: "Chitin", color: "#ffb35a", role: "Hits make the target take more damage" },
  spore: { name: "Spore", color: "#9dff6a", role: "Targets explode on death and damage nearby aliens" },
  synapse: { name: "Synapse", color: "#c58bff", role: "Every few shots stun the target" },
};
export const GENOME_KINDS = Object.keys(GENOMES) as Genome[];

/** What each genome does in each tower. */
export const HYBRIDS = Object.assign({}, ...KITS.map((k) => k.grafts)) as Record<TowerKind, Record<Genome, Graft>>;

/** Level II of a genome: the same effect, clearly stronger. */
const STRONGER = { share: 1.7, burst: 1.6, radius: 1.3, time: 1.4 };
const round = (v: number) => Math.round(v * 100) / 100;
export function second(g: Graft): Graft {
  switch (g.kind) {
    case "crack":
      return { ...g, share: round(g.share * STRONGER.share) };
    case "spores":
      return { ...g, share: round(g.share * STRONGER.burst), radius: round(g.radius * STRONGER.radius) };
    case "stun":
      return { ...g, every: Math.max(1, g.every - 1), time: round(g.time * STRONGER.time) };
  }
}
