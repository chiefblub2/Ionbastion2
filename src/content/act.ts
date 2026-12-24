import { LEVELS } from "./economy";

/** Tuning of a run. */
export const RUN = {
  core: 20,
  /** Races to choose from before an act. */
  races: 2,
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

/** What an act decides, whichever race the player meets in it: how rich and how tough its missions are. */
export interface Act {
  core: number;
  /** Health factor added per wave after the first; of each mission where they differ. */
  hpGrowth: number | number[];
  /** Highest level of towers and drills. */
  maxLevel: number;
  /** What is new, for the screen that leads here. */
  news: string[];
  stages: { ore: number; toughness: number }[];
}
export const ACTS: Act[] = [
  {
    core: RUN.core,
    hpGrowth: [0.18, 0.24, 0.24, 0.24],
    maxLevel: LEVELS,
    news: [],
    stages: [{ ore: 270, toughness: 1 }, { ore: 380, toughness: 1.06 }, { ore: 440, toughness: 1.1 }, { ore: 520, toughness: 1.22 }],
  },
  {
    core: RUN.core,
    hpGrowth: 0.32,
    maxLevel: 4,
    news: ["The Workshop can upgrade mutated towers to <b>mutation II</b>.", "The max level of towers and drills is now <b>level IV</b>."],
    stages: [{ ore: 520, toughness: 2 }, { ore: 570, toughness: 2.4 }, { ore: 620, toughness: 3.1 }, { ore: 690, toughness: 2.65 }],
  },
  /** Towers grow no further here, their genomes do. */
  {
    core: RUN.core,
    hpGrowth: 0.32,
    maxLevel: 4,
    news: ["The Workshop can give mutated towers a <b>second genome</b>."],
    stages: [{ ore: 820, toughness: 4.9 }, { ore: 880, toughness: 6.5 }, { ore: 960, toughness: 9 }, { ore: 1040, toughness: 7.6 }],
  },
];
