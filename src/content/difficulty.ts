import { RUN } from "./act";
import { SPECIAL_COUNT } from "./missions";

/** What the difficulty of a run changes. */
export interface Rules {
  /** Factor on the health of every alien, and once more on that of bosses. */
  hp: number;
  bossHp: number;
  /** Level of the mutation the aliens start with; it brings one genome per mission at any level. */
  mutation: number;
  /** Core points a camp repairs. */
  repair: number;
  /** Genomes a camp gives. */
  genomes: number;
  /** Special waves per mission, and a factor on their health. */
  specials: number;
  specialHp: number;
}

const NORMAL: Rules = { hp: 1, bossHp: 1, mutation: 0, repair: RUN.repair, genomes: RUN.campGenomes, specials: SPECIAL_COUNT, specialHp: 1 };
const percent = (factor = 1) => `${Math.round((factor - 1) * 100)}%`;

/** Each level adds one rule to those before it. */
const LEVELS: { change: Partial<Rules>; text: (r: Rules) => string }[] = [
  { change: { hp: 1.1 }, text: (r) => `Aliens have ${percent(r.hp)} more HP` },
  { change: { mutation: 2 }, text: (r) => `Aliens start with a mutation at level ${"I".repeat(r.mutation)}` },
  { change: { repair: 4, genomes: 1 }, text: (r) => `Camps repair ${r.repair} HP instead of ${NORMAL.repair} and give ${r.genomes} genome instead of ${NORMAL.genomes}` },
  { change: { specials: 2, specialHp: 1.4 }, text: (r) => `Two special waves per mission, with ${percent(r.specialHp)} more HP` },
  { change: { bossHp: 1.3 }, text: (r) => `Bosses have ${percent(r.bossHp)} more HP` },
];
export const MAX_DIFFICULTY = LEVELS.length;

export const rulesOf = (difficulty = 0): Rules => Object.assign({}, NORMAL, ...LEVELS.slice(0, difficulty).map((l) => l.change));
/** The rule a level adds. */
export const ruleText = (level: number) => LEVELS[level - 1].text(rulesOf(level));
/** All rules that hold at a difficulty. */
export const rulesTo = (difficulty: number) => Array.from({ length: difficulty }, (_, i) => ruleText(i + 1));
export const difficultyName = (level = 0) => (level ? `Difficulty ${level}` : "Normal");
