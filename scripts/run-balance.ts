import { GENOME_KINDS } from "../src/content/genomes";
import { TOWER_KINDS } from "../src/content/towers";
import { actOf, canSplice, choose, finishMission, leaveCamp, missionOf, newRun, repair, splice, takeRelic, type Run } from "../src/run/run";
import { secondAct } from "../src/run/sample";
import type { Genome, TowerKind } from "../src/sim/types";
import { type Plan, play } from "./bot";

/** The bot plays whole runs. `-- 40` sets the number of seeds, `-- 40 smart` picks the plan of that name or all that contain the word; several calls at once are faster. */
const seeds = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 30);
const filter = process.argv.slice(2).find((a) => /^[a-z ]+$/.test(a)) ?? "";
const MINE = [1, 2, 2, 3];
/** Drill levels wave by wave. */
const RIGS = [1, 1, 2, 2, 3];
/** `-- act2`: every run starts on paper at the way into the second act, so plans that never get there can be judged too. */
const late = process.argv.includes("act2");
const PLANS: Record<string, Plan & { lab?: boolean }> = {
  smart: { drills: MINE, towers: "smart" },
  "smart rigs": { drills: MINE, rigs: RIGS, towers: "smart" },
  "smart rigs early": { drills: MINE, rigs: [1, 2, 3, 3, 4], towers: "smart" },
  "smart no lab": { drills: MINE, towers: "smart", lab: false },
  "smart no drills": { drills: [0], towers: "smart" },
  "smart drills first": { drills: [2, 4], towers: "smart" },
  "only kinetic": { drills: MINE, towers: ["railgun", "railgun", "flak"] },
  "only shock": { drills: MINE, towers: ["arc"] },
  "acid flak": { drills: MINE, towers: ["acid", "acid", "flak"] },
  "thermal flak": { drills: MINE, towers: ["mortar", "mortar", "flak"] },
};

for (const [name, plan] of Object.entries(PLANS)) {
  if (filter in PLANS ? name !== filter : !name.includes(filter)) continue;
  let won = 0;
  const reached = Array(8).fill(0);
  let second = 0;
  let hybrids = 0;
  const used: Record<Genome, number> = { chitin: 0, spore: 0, synapse: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    let run: Run = late ? secondAct(seed * 7919) : newRun(seed * 7919);
    let main: TowerKind[] = [];
    let missions = 0;
    while (run.phase !== "won" && run.phase !== "lost") {
      if (run.phase === "map") run = choose(run, actOf(run.seed, run.act)[run.column].length > 1 ? seed % 2 : 0);
      else if (run.phase === "mission") {
        const { game } = play(missionOf(run), plan);
        const spent = (k: TowerKind) => game.state.towers.filter((t) => t.kind === k).reduce((sum, t) => sum + t.spent, 0);
        main = TOWER_KINDS.filter(spent).sort((a, b) => spent(b) - spent(a));
        run = finishMission(run, game.state);
        reached[missions++] += Number(run.phase !== "lost");
      } else if (run.phase === "reward" || run.phase === "act") {
        if (run.phase === "act") second++;
        run = takeRelic(run, run.offers[seed % run.offers.length]);
      }
      else {
        if (run.core < run.maxCore * 0.4 || run.relics.includes("crew")) run = repair(run);
        if (plan.lab !== false) for (const tower of main) {
          const genome = GENOME_KINDS.filter((g) => canSplice(run, tower, g)).sort((a, b) => run.genomes[b] - run.genomes[a])[0];
          if (genome && !run.hybrids[tower]) run = splice(run, tower, genome);
        }
        run = leaveCamp(run);
      }
    }
    hybrids += Object.keys(run.hybrids).length;
    if (run.phase !== "won") continue;
    won++;
    for (const g of new Set(Object.values(run.hybrids))) used[g]++;
  }
  console.log(`${name.padEnd(20)} won ${String(won).padStart(3)} of ${String(second).padStart(3)} in act two, ${seeds} runs  missions won ${reached.join(" ")}  hybrids per run ${(hybrids / seeds).toFixed(1)}  genomes in won runs ${JSON.stringify(used)}`);
}
