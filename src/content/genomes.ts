import type { Genome, Graft, TowerKind } from "../sim/types";

export const GENOMES: Record<Genome, { name: string; color: string; role: string }> = {
  chitin: { name: "Chitin", color: "#ffb35a", role: "Hits crack shells: the victim takes more damage from everything" },
  spore: { name: "Spore", color: "#9dff6a", role: "Infested aliens burst when they die and hurt their neighbours" },
  synapse: { name: "Synapse", color: "#c58bff", role: "Every few shots paralyse what they hit" },
};
export const GENOME_KINDS = Object.keys(GENOMES) as Genome[];

const crack = (name: string, share: number, time = 3): Graft => ({ kind: "crack", name, share, time });
const spores = (name: string, share: number, radius = 1.1, time = 4): Graft => ({ kind: "spores", name, share, radius, time });
const stun = (name: string, every: number, time: number): Graft => ({ kind: "stun", name, every, time });

/** What each genome does in each tower. Slow single shots get strong values, towers that hit crowds weaker ones. */
export const HYBRIDS: Record<TowerKind, Record<Genome, Graft>> = {
  railgun: { chitin: crack("Mandible Rail", 0.35), spore: spores("Spore Lance", 0.35), synapse: stun("Nerve Lance", 4, 0.9) },
  mortar: { chitin: crack("Shellbreaker", 0.3, 4), spore: spores("Blight Mortar", 0.25), synapse: stun("Mind Quake", 2, 0.9) },
  arc: { chitin: crack("Rasp Coil", 0.22), spore: spores("Sporestorm Coil", 0.2), synapse: stun("Synaptic Coil", 4, 0.7) },
  acid: { chitin: crack("Marrow Sprayer", 0.25), spore: spores("Rot Sprayer", 0.25), synapse: stun("Venom Gland", 4, 0.8) },
  flak: { chitin: crack("Barb Flak", 0.3), spore: spores("Pollen Flak", 0.35, 1.4), synapse: stun("Shriek Flak", 5, 0.9) },
  cryo: { chitin: crack("Brittle Field", 0.18, 1.5), spore: spores("Frostbloom", 0.18), synapse: stun("Torpor Field", 5, 0.9) },
};
