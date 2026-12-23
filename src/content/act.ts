/** Tuning of a run. */
export const RUN = {
  core: 20,
  /** Relics to choose from after a won mission. */
  offers: 3,
  /** Genomes every won mission brings beside those of the mutations. */
  spoils: 1,
  /** Genomes a camp gives to whoever does not repair. */
  campGenomes: 2,
  /** Genomes of any type for the first, second and every further weapon part of a tower. */
  parts: [1, 2, 3],
  /** Genomes a splice costs. */
  spliceGenomes: 1,
  /** Genomes that raise a mutated tower to level II, from the second act on. One must be of its type, others may fill in. */
  second: 4,
  /** The same for another genome beside its own, from the third act on. */
  twin: 5,
  /** Core points a camp repairs. */
  repair: 7,
  /** Between two acts the core gets back this share of what it lost. */
  actRepair: 0.6,
  /** An elite mission: tougher aliens, a stronger wild mutation, more to bring home. */
  elite: { toughness: 1.2, wild: 2, genomes: 1 },
};
