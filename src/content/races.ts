import type { Mission, RaceId } from "../sim/types";
import { ACTS } from "./act";
import { type Race, type Stage, waveHp } from "./race";
import { COLONY } from "./races/colony";
import { EMBER } from "./races/ember";
import { HIVE } from "./races/hive";

export const RACES: Record<RaceId, Race> = { colony: COLONY, ember: EMBER, hive: HIVE };
export const RACE_IDS = Object.keys(RACES) as RaceId[];
/** The race whose waves each act was tuned with; the others are measured by them. */
export const HOMES: RaceId[] = ["colony", "ember", "hive"];

/** Everything a stage sends, as tough as it gets wave by wave. */
const weight = ({ waves }: Stage, growth: number) => waves.reduce((sum, w, i) => sum + waveHp(w) * (1 + growth * i), 0);

/** A mission of a race as it is in an act: the race brings map and waves, the act how hard and how rich it is. */
export function stageOf(act: number, race: RaceId, stage: number): Mission & Stage {
  const { hpGrowth, core, maxLevel, stages } = ACTS[act - 1];
  const { ore, toughness } = stages[stage];
  const own = RACES[race].stages[stage];
  const home = RACES[HOMES[act - 1]].stages[stage];
  const growth = typeof hpGrowth === "number" ? hpGrowth : hpGrowth[stage];
  return { ...own, id: own.map.id, name: own.map.name, ore, core, hpGrowth: growth, maxLevel, toughness: own === home ? toughness : (toughness * weight(home, growth)) / weight(own, growth) };
}
export const stagesOf = (act: number, race = HOMES[act - 1]) => RACES[race].stages.map((_, i) => stageOf(act, race, i));
/** Every map there is, by its id, with its race and place. */
export const PLACES = Object.fromEntries(RACE_IDS.flatMap((race) => RACES[race].stages.map(({ map }, stage) => [map.id, { map, race, stage }])));
