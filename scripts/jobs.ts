import { parentPort } from "node:worker_threads";
import { BUILDERS } from "../src/content/builders";
import { actOf, choose, finishMission, meet, missionOf, newRun, racesFor, takeRelic, type Run } from "../src/run/run";
import { wayInto } from "../src/run/sample";
import type { BuilderId, Genome, Mission, RaceId, TowerKind } from "../src/sim/types";
import { type Plan, camp, play, workshop } from "./bot";

/** One whole run of the bot. */
export interface RunJob {
  do: "run";
  seed: number;
  builder: BuilderId;
  plan: Plan & { lab?: boolean };
  /** Act it starts at, on paper. */
  from: number;
  difficulty: number;
  /** Races act by act, the last from there on; none lets the bot take one of the two on offer. */
  races: RaceId[];
  /** Ends with its first act. */
  once: boolean;
}
export interface RunResult {
  won: boolean;
  /** Missions won, one after the other. */
  missions: number;
  /** Acts it has beaten, and the races it met. */
  acts: number;
  races: { act: number; race: RaceId; beaten: boolean }[];
  hybrids: Genome[];
  potent: number;
  twins: number;
  spare: number;
}

/** How tough the aliens of a mission may be until the bot loses. */
export interface HoldJob {
  do: "hold";
  mission: Mission;
  towers: TowerKind[] | "smart";
  /** First toughness, and the factor from one try to the next. */
  from: number;
  step: number;
  /** Towers of a builder made up for a comparison (`mission.builder` "mixed"). */
  mixed?: TowerKind[];
}
export interface HoldResult {
  /** The logarithm of the toughness it holds; the core that is left smooths the steps. */
  area: number;
  /** The highest toughness it holds without a scratch: a stronger defense may start here. */
  safe: number;
}

export type Job = RunJob | HoldJob;
export type Result<J extends Job> = J extends RunJob ? RunResult : HoldResult;

const takeOne = (run: Run, seed: number) => takeRelic(run, run.offers[seed % run.offers.length]);

function wholeRun({ seed, builder, plan, from, difficulty, races, once }: RunJob): RunResult {
  let run: Run = from > 1 ? takeOne(wayInto(from, seed * 7919, { difficulty, builder }), seed) : newRun(seed * 7919, { difficulty, builder });
  let main: TowerKind[] = [];
  const out: RunResult = { won: false, missions: 0, acts: 0, races: [], hybrids: [], potent: 0, twins: 0, spare: 0 };
  while (run.phase !== "won" && run.phase !== "lost" && !(once && run.phase === "act")) {
    if (run.phase === "race") {
      // Each on offer is as likely, whatever way the bot takes on the map.
      run = meet(run, races[Math.min(run.act - from, races.length - 1)] ?? racesFor(run)[(seed >> 1) % 2]);
      out.races.push({ act: run.act, race: run.races.at(-1)!, beaten: false });
    } else if (run.phase === "map") run = choose(plan.lab === false ? run : workshop(run, main), actOf(run)[run.column].length > 1 ? seed % 2 : 0);
    else if (run.phase === "mission") {
      const { game } = play(missionOf(run), plan);
      const spent = (k: TowerKind) => game.state.towers.filter((t) => t.kind === k).reduce((sum, t) => sum + t.spent, 0);
      main = BUILDERS[builder].towers.filter(spent).sort((a, b) => spent(b) - spent(a));
      run = finishMission(run, game.state);
      if (run.phase !== "lost") out.missions++;
      if (run.phase === "act" || run.phase === "won") {
        out.acts++;
        out.races.at(-1)!.beaten = true;
      }
    } else if (run.phase === "reward" || run.phase === "act") run = takeOne(run, seed);
    else run = camp(run, main, plan.lab);
  }
  return { ...out, won: run.phase === "won", hybrids: Object.values(run.hybrids), potent: run.potent?.length ?? 0, twins: Object.keys(run.twins ?? {}).length, spare: Object.values(run.genomes).reduce((a, b) => a + b, 0) };
}

const DRILLS = [1, 2, 2, 3];
function hold({ mission, towers, from, step, mixed }: HoldJob): HoldResult {
  if (mixed) BUILDERS["mixed" as BuilderId] = { ...BUILDERS.gunner, towers: mixed };
  let area = Math.log(from);
  let safe = from;
  let whole = true;
  for (let toughness = from, lost = 0; lost < 3; toughness *= step) {
    const { state } = play({ ...mission, toughness: (mission.toughness ?? 1) * toughness }, { drills: DRILLS, towers }).game;
    const share = state.status === "won" ? state.core / mission.core : 0;
    whole &&= share === 1;
    if (whole) safe = toughness;
    lost = share ? 0 : lost + 1;
    area += share * Math.log(step);
  }
  return { area, safe };
}

parentPort?.on("message", (job: Job) => {
  try {
    parentPort!.postMessage({ result: job.do === "run" ? wholeRun(job) : hold(job) });
  } catch (e) {
    parentPort!.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
});
