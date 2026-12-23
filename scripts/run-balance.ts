import { ACTS } from "../src/content/missions";
import { TOWER_KINDS } from "../src/content/towers";
import { actOf, choose, finishMission, missionOf, newRun, takeRelic, type Run } from "../src/run/run";
import { wayInto } from "../src/run/sample";
import type { Genome, TowerKind } from "../src/sim/types";
import { type Plan, camp, play, workshop } from "./bot";

/** The bot plays whole runs. `-- 40` sets the number of seeds (`-- 41-80` plays those), `-- 40 smart` picks the plan of that name or all that contain the word; several calls at once are faster. */
const [low, high] = (process.argv.slice(2).find((a) => /^\d+(-\d+)?$/.test(a)) ?? "30").split("-").map(Number);
const [first, last] = high ? [low, high] : [1, low];
const seeds = last - first + 1;
const filter = process.argv.slice(2).find((a) => /^[a-z ]+$/.test(a)) ?? "";
const MINE = [1, 2, 2, 3];
/** Drill levels wave by wave. */
const RIGS = [1, 1, 2, 2, 3];
/** `-- act2`, `-- act3`: every run starts on paper at the way into that act, so plans that never get there can be judged too. */
const from = Number(process.argv.find((a) => /^act\d$/.test(a))?.[3] ?? 1);
/** `-- level3`: difficulty of the runs. */
const difficulty = Number(process.argv.find((a) => /^level\d$/.test(a))?.[5] ?? 0);
const PLANS: Record<string, Plan & { lab?: boolean }> = {
  smart: { drills: MINE, towers: "smart" },
  "smart rigs": { drills: MINE, rigs: RIGS, towers: "smart" },
  "smart rigs early": { drills: MINE, rigs: [1, 2, 3, 3, 4], towers: "smart" },
  "smart no flak": { drills: MINE, towers: "smart", without: ["flak"] },
  "smart no cryo": { drills: MINE, towers: "smart", without: ["cryo"] },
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
  const reached = Array((ACTS.length + 1 - from) * 4).fill(0);
  const acts = [0, 0];
  let hybrids = 0;
  let potent = 0;
  let twins = 0;
  let spare = 0;
  const used: Record<Genome, number> = { chitin: 0, spore: 0, synapse: 0 };
  for (let seed = first; seed <= last; seed++) {
    let run: Run = from > 1 ? wayInto(from, seed * 7919, { difficulty }) : newRun(seed * 7919, { difficulty });
    let main: TowerKind[] = [];
    let missions = 0;
    while (run.phase !== "won" && run.phase !== "lost") {
      if (run.phase === "map") run = choose(plan.lab === false ? run : workshop(run, main), actOf(run.seed, run.act)[run.column].length > 1 ? seed % 2 : 0);
      else if (run.phase === "mission") {
        const { game } = play(missionOf(run), plan);
        const spent = (k: TowerKind) => game.state.towers.filter((t) => t.kind === k).reduce((sum, t) => sum + t.spent, 0);
        main = TOWER_KINDS.filter(spent).sort((a, b) => spent(b) - spent(a));
        run = finishMission(run, game.state);
        reached[missions++] += Number(run.phase !== "lost");
      } else if (run.phase === "reward" || run.phase === "act") {
        if (run.phase === "act") acts[run.act - 1]++;
        run = takeRelic(run, run.offers[seed % run.offers.length]);
      }
      else run = camp(run, main, plan.lab);
    }
    hybrids += Object.keys(run.hybrids).length;
    if (run.phase !== "won") continue;
    potent += run.potent?.length ?? 0;
    twins += Object.keys(run.twins ?? {}).length;
    spare += Object.values(run.genomes).reduce((a, b) => a + b, 0);
    won++;
    for (const g of new Set(Object.values(run.hybrids))) used[g]++;
  }
  console.log(`${name.padEnd(20)} won ${String(won).padStart(3)} of ${seeds}, reached act II ${acts[0]}, act III ${acts[1]}  missions won ${reached.join(" ")}  hybrids per run ${(hybrids / seeds).toFixed(1)}, in won runs at level II ${(potent / (won || 1)).toFixed(1)}, with two genomes ${(twins / (won || 1)).toFixed(1)}, genomes left ${(spare / (won || 1)).toFixed(1)}  genomes in won runs ${JSON.stringify(used)}`);
}
