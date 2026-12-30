import type { Mission, RaceId } from "../sim/types";
import { ACTS } from "./act";
import { type Race, type Stage, rescale, waveHp } from "./race";
import { COLONY } from "./races/colony";
import { DUNE } from "./races/dune";
import { EMBER } from "./races/ember";
import { FROST } from "./races/frost";
import { HIVE } from "./races/hive";

export const RACES: Record<RaceId, Race> = { colony: COLONY, ember: EMBER, hive: HIVE, frost: FROST, dune: DUNE };
export const RACE_IDS = Object.keys(RACES) as RaceId[];
/** The race whose waves each act was tuned with; the others are measured by them. */
export const HOMES: RaceId[] = ["colony", "ember", "hive"];

/** Everything a stage sends, as tough as it gets wave by wave. */
const weight = ({ waves }: Stage, growth: number) => waves.reduce((sum, w, i) => sum + waveHp(w) * (1 + growth * i), 0);

/** A mission of a race as it is in an act: the race brings the map and who comes, the act how many, how tough and how much ore. */
export function stageOf(act: number, race: RaceId, stage: number): Mission & Stage {
  const { hpGrowth, core, maxLevel, stages } = ACTS[act - 1];
  const { ore, toughness } = stages[stage];
  const home = RACES[HOMES[act - 1]].stages[stage];
  const mine = RACES[race].stages[stage];
  const match = RACES[race].match[act - 1]?.[stage] ?? 1;
  const own = mine === home ? home : { ...mine, waves: rescale(mine.waves, home.waves), others: mine.others.map((list) => rescale(list, home.waves)) };
  const growth = typeof hpGrowth === "number" ? hpGrowth : hpGrowth[stage];
  return {
    ...own,
    id: own.map.id,
    name: own.map.name,
    ore,
    core,
    hpGrowth: growth,
    maxLevel,
    toughness: own === home ? toughness : ((toughness * weight(home, growth)) / weight(own, growth)) * match,
  };
}
export const stagesOf = (act: number, race = HOMES[act - 1]) => RACES[race].stages.map((_, i) => stageOf(act, race, i));
/** Every map there is, by its id, with its race and place. */
export const PLACES = Object.fromEntries(RACE_IDS.flatMap((race) => RACES[race].stages.map(({ map }, stage) => [map.id, { map, race, stage }])));
