import { rulesOf } from "../content/difficulty";
import { RACES, stageOf } from "../content/races";
import { SPECIALS, fill, waveHp } from "../content/race";
import { streamOf } from "../sim/rng";
import type { Mission, SpecialKind } from "../sim/types";
import type { Run } from "./run";

/** The race of the act under way; only once it is chosen. */
export const raceOf = ({ act, races }: Pick<Run, "act" | "races">) => RACES[races[act - 1]];

/** The waves behind a stop: one of its lists, with special waves in the second half but never at the end. */
export function wavesOf(run: Pick<Run, "seed" | "act" | "races" | "column" | "first" | "difficulty">, stage: number, lane: number): Required<Pick<Mission, "waves" | "specials">> {
  const race = raceOf(run);
  // As many as the act wants, not as the race would send at home.
  const { waves: usual, others } = stageOf(run.act, race.id, stage);
  // Whoever plays for the first time meets the waves the hints are written for.
  if (run.first && run.act === 1 && !run.column) return { waves: usual, specials: [] };
  const random = streamOf(run.seed, "waves", run.act, run.column, lane);
  const lists = [usual, ...others];
  const waves = [...lists[Math.floor(random() * lists.length)]];
  const number = (run.act - 1) * race.stages.length + stage;
  const kinds = (Object.keys(SPECIALS) as SpecialKind[]).filter((k) => race.specials[k] && SPECIALS[k].from <= number);
  const places = waves.map((_, i) => i).slice(Math.ceil(waves.length / 2), -1);
  const draw = <T>(from: T[]) => from.splice(Math.floor(random() * from.length), 1)[0];
  const rules = rulesOf(run.difficulty);
  const specials = Array.from({ length: Math.min(kinds.length, rules.specials) }, () => ({ wave: draw(places), kind: draw(kinds) })).sort((a, b) => a.wave - b.wave);
  for (const { wave, kind } of specials) waves[wave] = fill(waveHp(waves[wave]) * rules.specialHp, race.specials[kind]!);
  return { waves, specials };
}
