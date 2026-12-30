import { ACTS } from "../src/content/act";
import { BUILDERS } from "../src/content/builders";
import { RACES, RACE_IDS } from "../src/content/races";
import type { BuilderId, Genome, RaceId } from "../src/sim/types";
import { type Plan, type Role, towerFor } from "./bot";
import { crew } from "./crew";
import type { RunJob, RunResult } from "./jobs";

/**
 * The bot plays whole runs, on all cores at once. `-- 40` sets the number of seeds (`-- 41-80` plays those), `-- 40 smart` picks the plan of that name or all that contain the word.
 * The names of builders play with their towers, one after the other; `builders` takes all of them.
 */
const words = process.argv.slice(2).filter((a) => a !== "--");
const [low, high] = (words.find((a) => /^\d+(-\d+)?$/.test(a)) ?? "30").split("-").map(Number);
const [first, last] = high ? [low, high] : [1, low];
const seeds = last - first + 1;
const named = words.filter((a) => a in BUILDERS) as BuilderId[];
const builders = words.includes("builders") ? (Object.keys(BUILDERS) as BuilderId[]) : named.length ? named : (["gunner"] as BuilderId[]);
/** `-- once`: every run ends with its first act. */
const once = words.includes("once");
/** The names of races: only these are played, the first in the first act of the call, the next in the act after it, the last from there on. Otherwise the bot takes one of the two on offer. */
const races = words.filter((a) => a in RACES) as RaceId[];
/** `-- act2`, `-- act3`: every run starts on paper at the way into that act, so plans that never get there can be judged too. */
const from = Number(words.find((a) => /^act\d$/.test(a))?.[3] ?? 1);
/** `-- level3`: difficulty of the runs. */
const difficulty = Number(words.find((a) => /^level\d$/.test(a))?.[5] ?? 0);
const filter = words.find((a) => /^[a-z ]+$/.test(a) && !["once", "builders"].includes(a) && !(a in BUILDERS) && !(a in RACES)) ?? "";

const MINE = [1, 2, 2, 3];
/** Drill levels wave by wave. */
const RIGS = [1, 1, 2, 2, 3];
function plansOf(builder: BuilderId): Record<string, Plan & { lab?: boolean }> {
  const team = (...roles: Role[]) => roles.map((r) => towerFor(builder, r));
  return {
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
}

const sets = builders.flatMap((builder) =>
  Object.entries(plansOf(builder))
    .filter(([name]) => (filter in plansOf(builder) ? name === filter : name.includes(filter)))
    .map(([name, plan]) => ({ builder, name, plan })),
);
const jobs = sets.flatMap(({ builder, name, plan }) =>
  Array.from({ length: seeds }, (_, i): RunJob & { name: string } => ({ do: "run", seed: first + i, builder, name, plan, from, difficulty, races, once })));
const start = performance.now();
const open = sets.map(() => seeds);

function report(i: number, all: (RunResult | undefined)[]) {
  const { builder, name } = sets[i];
  const runs = all.slice(i * seeds, (i + 1) * seeds).filter((r) => !!r);
  const won = runs.filter((r) => r.won);
  const mean = (n: number[]) => (n.reduce((a, b) => a + b, 0) / (n.length || 1)).toFixed(1);
  const reached = Array.from({ length: (ACTS.length + 1 - from) * 4 }, (_, m) => runs.filter((r) => r.missions > m).length);
  const met = ACTS.map((_, a) => RACE_IDS.flatMap((race) => {
    const all = runs.flatMap((r) => r.races.filter((x) => x.act === a + 1 && x.race === race));
    return all.length ? [`${race} ${all.filter((x) => x.beaten).length}/${all.length}`] : [];
  }).join(" "));
  const used = (g: Genome) => won.filter((r) => r.hybrids.includes(g)).length;
  console.log(`${`${builder} ${name}`.padEnd(28)} won ${String(won.length).padStart(3)} of ${runs.length}, missions won ${reached.join(" ")}  races ${met.join(" | ")}  mutated towers ${mean(runs.map((r) => r.hybrids.length))}, in won runs at level II ${mean(won.map((r) => r.potent))}, with two genomes ${mean(won.map((r) => r.twins))}, genomes left ${mean(won.map((r) => r.spare))}, genomes ${(["chitin", "spore", "synapse"] as const).map((g) => `${g} ${used(g)}`).join(" ")}`);
}
// A set is printed as soon as its last run is over.
await crew(jobs, (j) => `${j.builder} "${j.name}" seed ${j.seed}`, (job, all) => {
  const i = Math.floor(job / seeds);
  if (!--open[i]) report(i, all);
});
console.log(`${jobs.length} runs in ${((performance.now() - start) / 1000).toFixed(0)} s`);
