import { HOMES } from "../content/races";
import { GENOME_KINDS } from "../content/genomes";
import { towersOf } from "../content/builders";
import type { DamageType, Genome } from "../sim/types";
import { type RunRecord, newRecord, settle } from "./record";
import { partsFor, SLOTS } from "../content/parts";
import { type Run, buyPart, canSplice, choose, finishMission, gather, leaveCamp, meet, newRun, repair, splice, takeRelic } from "./run";

/** A run whose acts are played against the races they were tuned with. */
export const homeRun = (seed: number, options: Parameters<typeof newRun>[1] = {}) => newRun(seed, { races: [HOMES[0]], ...options });

/** Spends genomes the way many players would: a mutation for every tower first, then level II, parts with what is left. */
function outfit(run: Run): Run {
  for (const t of towersOf(run)) for (const g of GENOME_KINDS) if (!run.hybrids[t] && canSplice(run, t, g)) run = splice(run, t, g);
  for (const t of towersOf(run)) run = splice(run, t, run.hybrids[t] as Genome);
  for (const slot of SLOTS) for (const t of towersOf(run)) if (!run.parts?.[t]?.some((p) => partsFor(t, slot).includes(p))) run = buyPart(run, t, partsFor(t, slot)[0]);
  return run;
}

/** Plays a run on paper until `until` holds: missions are won with different damage types, the workshop spends what there is. */
export function onPaper(run: Run, until: (r: Run) => boolean): Run {
  const types: DamageType[] = ["kinetic", "thermal", "shock", "acid"];
  while (!until(run) && run.phase !== "won" && run.phase !== "lost") {
    if (run.phase === "race") run = meet(run, HOMES[run.act - 1]);
    else if (run.phase === "map") run = choose(outfit(run), 0);
    else if (run.phase === "mission") {
      const dealt = { kinetic: 0, thermal: 0, shock: 0, acid: 0, [types[run.log.length % 4]]: 1 };
      run = finishMission(run, { status: "won", core: Math.max(1, run.core - 3), kills: 160, mined: 700, dealt });
    } else if (run.phase === "camp") {
      run = outfit(repair(run));
      run = leaveCamp(outfit(gather(run, GENOME_KINDS.reduce((top, g) => (run.genomes[g] > run.genomes[top] ? g : top)))));
    } else run = takeRelic(run, run.offers[0]);
  }
  return run;
}

/** A run that has just beaten the boss before an act and chooses its strong relic. */
export const wayInto = (act: number, seed: number, options?: Parameters<typeof newRun>[1]) => onPaper(homeRun(seed, options), (r) => r.phase === "act" && r.act === act - 1);

/** The record of someone who has won at normal difficulty and at the first two levels, lost a few times and played today's daily run. */
export function someRecord(today: string): RunRecord {
  const won = onPaper(homeRun(3), (r) => r.phase === "won");
  const lost = (missions: number, extra: Partial<Run> = {}): Run => ({ ...won, phase: "lost", core: 0, log: won.log.slice(0, missions), ...extra });
  const day = (back: number) => new Date(Date.parse(today) - back * 864e5).toISOString().slice(0, 10);
  return [
    lost(4), lost(9), won, lost(6, { difficulty: 1 }), { ...won, difficulty: 1, core: 11 }, lost(2, { difficulty: 2 }), { ...won, difficulty: 2, core: 6 },
    lost(8, { daily: today }),
  ].reduce((record, run, i) => settle(record, run, day(8 - i)).record, newRecord());
}
