import { GENOME_KINDS } from "../content/genomes";
import { TOWER_KINDS } from "../content/towers";
import type { DamageType, Genome } from "../sim/types";
import { type Run, canSplice, choose, finishMission, leaveCamp, newRun, repair, splice, takeRelic } from "./run";

/** Plays a run on paper until `until` holds: missions are won with different damage types, camps splice what they can. */
export function onPaper(run: Run, until: (r: Run) => boolean): Run {
  const types: DamageType[] = ["kinetic", "thermal", "shock", "acid"];
  while (!until(run) && run.phase !== "won" && run.phase !== "lost") {
    if (run.phase === "map") run = choose(run, 0);
    else if (run.phase === "mission") {
      const dealt = { kinetic: 0, thermal: 0, shock: 0, acid: 0, [types[run.log.length % 4]]: 1 };
      run = finishMission(run, { status: "won", core: Math.max(1, run.core - 3), kills: 160, mined: 700, dealt });
    } else if (run.phase === "camp") {
      for (const t of TOWER_KINDS) for (const g of GENOME_KINDS) if (!run.hybrids[t] && canSplice(run, t, g)) run = splice(run, t, g);
      for (const t of TOWER_KINDS) run = splice(run, t, run.hybrids[t] as Genome);
      run = leaveCamp(repair(run));
    } else run = takeRelic(run, run.offers[0]);
  }
  return run;
}

/** A run that has just beaten the boss before an act and chooses its strong relic. */
export const wayInto = (act: number, seed: number) => onPaper(newRun(seed), (r) => r.phase === "act" && r.act === act - 1);
