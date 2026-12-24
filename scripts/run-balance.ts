import { ACTS } from "../src/content/act";
import { BUILDERS } from "../src/content/builders";
import { RACES, RACE_IDS } from "../src/content/races";
import { actOf, choose, finishMission, meet, missionOf, newRun, racesFor, takeRelic, type Run } from "../src/run/run";
import { wayInto } from "../src/run/sample";
import type { BuilderId, Genome, RaceId, TowerKind } from "../src/sim/types";
import { type Plan, type Role, camp, play, towerFor, workshop } from "./bot";

/** The bot plays whole runs. `-- 40` sets the number of seeds (`-- 41-80` plays those), `-- 40 smart` picks the plan of that name or all that contain the word; several calls at once are faster. The name of a builder plays with its towers. */
const [low, high] = (process.argv.slice(2).find((a) => /^\d+(-\d+)?$/.test(a)) ?? "30").split("-").map(Number);
const [first, last] = high ? [low, high] : [1, low];
const seeds = last - first + 1;
const words = process.argv.slice(2);
const builder = (words.find((a) => a in BUILDERS) ?? "gunner") as BuilderId;
/** `-- once`: every run ends with its first act. */
const once = words.includes("once");
const filter = words.find((a) => /^[a-z ]+$/.test(a) && a !== "once" && a !== builder && !(a in RACES)) ?? "";
/** The names of races: only these are played, the first in the first act of the call, the next in the act after it, the last from there on. Otherwise the bot takes one of the two on offer. */
const wanted = words.filter((a) => a in RACES) as RaceId[];
const team = (...roles: Role[]) => roles.map((r) => towerFor(builder, r));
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
  "smart no air": { drills: MINE, towers: "smart", without: team("air") },
  "smart no slow": { drills: MINE, towers: "smart", without: team("slow") },
  "smart no lab": { drills: MINE, towers: "smart", lab: false },
  "smart no drills": { drills: [0], towers: "smart" },
  "smart drills first": { drills: [2, 4], towers: "smart" },
  "only kinetic": { drills: MINE, towers: team("lead", "lead", "air") },
  "only shock": { drills: MINE, towers: team("shock") },
  "acid air": { drills: MINE, towers: team("acid", "acid", "air") },
  "thermal air": { drills: MINE, towers: team("blast", "blast", "air") },
};

const takeStrong = (run: Run, seed: number) => takeRelic(run, run.offers[seed % run.offers.length]);

for (const [name, plan] of Object.entries(PLANS)) {
  if (filter in PLANS ? name !== filter : !name.includes(filter)) continue;
  let won = 0;
  const reached = Array((ACTS.length + 1 - from) * 4).fill(0);
  const acts = [0, 0];
  /** By act and race: how often met, how often beaten. */
  const met: Record<string, [number, number]> = {};
  let hybrids = 0;
  let potent = 0;
  let twins = 0;
  let spare = 0;
  const used: Record<Genome, number> = { chitin: 0, spore: 0, synapse: 0 };
  for (let seed = first; seed <= last; seed++) {
    let run: Run = from > 1 ? takeStrong(wayInto(from, seed * 7919, { difficulty, builder }), seed) : newRun(seed * 7919, { difficulty, builder });
    let main: TowerKind[] = [];
    let missions = 0;
    while (run.phase !== "won" && run.phase !== "lost" && !(once && run.phase === "act")) {
      if (run.phase === "race") {
        // Each on offer is as likely, whatever way the bot takes on the map.
        run = meet(run, wanted[Math.min(run.act - from, wanted.length - 1)] ?? racesFor(run)[(seed >> 1) % 2]);
        (met[`${run.act} ${run.races.at(-1)}`] ??= [0, 0])[0]++;
      } else if (run.phase === "map") run = choose(plan.lab === false ? run : workshop(run, main), actOf(run)[run.column].length > 1 ? seed % 2 : 0);
      else if (run.phase === "mission") {
        const { game } = play(missionOf(run), plan);
        const spent = (k: TowerKind) => game.state.towers.filter((t) => t.kind === k).reduce((sum, t) => sum + t.spent, 0);
        main = BUILDERS[builder].towers.filter(spent).sort((a, b) => spent(b) - spent(a));
        run = finishMission(run, game.state);
        reached[missions++] += Number(run.phase !== "lost");
        if (run.phase === "act" || run.phase === "won") met[`${run.act} ${run.races.at(-1)}`][1]++;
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
  console.log(`${name.padEnd(20)} won ${String(won).padStart(3)} of ${seeds}, reached act II ${acts[0]}, act III ${acts[1]}  missions won ${reached.join(" ")}  races ${ACTS.map((_, i) => RACE_IDS.flatMap((r) => (met[`${i + 1} ${r}`] ? [`${r} ${met[`${i + 1} ${r}`].slice().reverse().join("/")}`] : [])).join(" ")).join(" | ")}  hybrids per run ${(hybrids / seeds).toFixed(1)}, in won runs at level II ${(potent / (won || 1)).toFixed(1)}, with two genomes ${(twins / (won || 1)).toFixed(1)}, genomes left ${(spare / (won || 1)).toFixed(1)}  genomes in won runs ${JSON.stringify(used)}`);
}
