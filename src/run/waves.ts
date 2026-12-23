import { ALIENS } from "../content/aliens";
import { rulesOf } from "../content/difficulty";
import { ACTS, SPECIALS, mix } from "../content/missions";
import { streamOf } from "../sim/rng";
import type { AlienKind, Mission, SpawnGroup, SpecialKind } from "../sim/types";
import type { Run } from "./run";

/** Health an alien brings to a wave, with what it leaves behind. */
export const worth = (kind: AlienKind): number => {
  const { hp, split } = ALIENS[kind];
  return hp + (split ? split.count * ALIENS[split.alien].hp : 0);
};
export const waveHp = (wave: SpawnGroup[]) => wave.reduce((sum, g) => sum + g.count * worth(g.alien), 0);

/** A special wave with the health of the one it replaces, shared evenly between its kinds. */
function special(kind: SpecialKind, act: number, hp: number) {
  const { aliens } = SPECIALS[kind];
  const kinds = aliens[Math.min(act, aliens.length) - 1];
  return mix(Object.fromEntries(kinds.map((k) => [k, Math.max(1, Math.round(hp / kinds.length / worth(k)))])));
}

/** The waves behind a stop: one of its lists, with special waves in the second half but never at the end. */
export function wavesOf(run: Pick<Run, "seed" | "act" | "column" | "first" | "difficulty">, stage: number, lane: number): Required<Pick<Mission, "waves" | "specials">> {
  const { waves: usual, others } = ACTS[run.act - 1].missions[stage];
  // Whoever plays for the first time meets the waves the hints are written for.
  if (run.first && run.act === 1 && !run.column) return { waves: usual, specials: [] };
  const random = streamOf(run.seed, "waves", run.act, run.column, lane);
  const lists = [usual, ...others];
  const waves = [...lists[Math.floor(random() * lists.length)]];
  const number = (run.act - 1) * ACTS[0].missions.length + stage;
  const kinds = (Object.keys(SPECIALS) as SpecialKind[]).filter((k) => SPECIALS[k].from <= number);
  const places = waves.map((_, i) => i).slice(Math.ceil(waves.length / 2), -1);
  const draw = <T>(from: T[]) => from.splice(Math.floor(random() * from.length), 1)[0];
  const rules = rulesOf(run.difficulty);
  const specials = Array.from({ length: Math.min(kinds.length, rules.specials) }, () => ({ wave: draw(places), kind: draw(kinds) })).sort((a, b) => a.wave - b.wave);
  for (const { wave, kind } of specials) waves[wave] = special(kind, run.act, waveHp(waves[wave]) * rules.specialHp);
  return { waves, specials };
}
