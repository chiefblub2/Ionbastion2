import { GENOMES } from "../content/genomes";
import type { Genome } from "../sim/types";

/** The sign of a genome, the same everywhere: a horned scale, a cluster of sacs, a nerve cell. */
const SIGNS: Record<Genome, string> = {
  chitin: '<path d="M12 2 20 7v6c0 4-3.5 7-8 9-4.5-2-8-5-8-9V7z"/><path class="cut" d="M12 7v10M7.5 10 12 13l4.5-3"/>',
  spore: '<circle cx="12" cy="8" r="5.5"/><circle cx="6.5" cy="16.5" r="4"/><circle cx="16.5" cy="17" r="4.8"/>',
  synapse: '<circle cx="12" cy="12" r="4.5"/><path class="arm" d="M12 12V3M12 12l8.5-4M12 12l7 8M12 12l-7 8M12 12 3.5 8"/><circle cx="12" cy="2.8" r="1.8"/><circle cx="20.5" cy="8" r="1.8"/><circle cx="19" cy="20" r="1.8"/><circle cx="5" cy="20" r="1.8"/><circle cx="3.5" cy="8" r="1.8"/>',
};
export const genomeSign = (g: Genome) => `<svg class="sign" viewBox="0 0 24 24" aria-hidden="true">${SIGNS[g]}</svg>`;

/** "2 Chitin" with its sign. */
export const genomeChip = (g: Genome, n: number) =>
  `<span class="genome${n ? "" : " none"}" style="--g:${GENOMES[g].color}" title="${GENOMES[g].name}: ${GENOMES[g].role}">${genomeSign(g)}${n} ${GENOMES[g].name}</span>`;

/** A small round mark for the picture of a mutated tower. */
export const genomeBadge = (g: Genome) => `<em class="badge" style="--g:${GENOMES[g].color}">${genomeSign(g)}</em>`;
