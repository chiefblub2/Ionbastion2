import { HOMES, RACE_IDS, stagesOf } from "../src/content/races";
import { BUILDER_IDS } from "../src/content/builders";
import type { RaceId } from "../src/sim/types";
import { crew } from "./crew";
import type { HoldJob } from "./jobs";

/**
 * How tough the aliens of a race may be in every mission of an act until the bot loses, against the race the act was tuned with (`Race.match`).
 * `-- 1 frost dune` measures those races in the first act; a builder's name plays with its towers. All cores work on it.
 */
const words = process.argv.slice(2);
const act = Number(words.find((w) => /^[123]$/.test(w)) ?? 1);
const races = RACE_IDS.filter((r) => words.includes(r));
const builders = BUILDER_IDS.filter((b) => words.includes(b));
const STEP = 1.12;

const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
const home = HOMES[act - 1];
const wanted = [...new Set([home, ...races])];
const jobs = wanted.flatMap((race) =>
  stagesOf(act, race).flatMap((m, stage) =>
    (builders.length ? builders : (["gunner"] as const)).flatMap((builder) => [m.waves, ...m.others].map((waves): HoldJob & { race: RaceId; stage: number } => ({
      do: "hold", race, stage, mission: { ...m, waves, builder }, towers: "smart", from: 0.2, step: STEP,
    })))));
const results = await crew(jobs, (j) => `${j.mission.id} against ${j.race}`);
const all = (race: RaceId) => stagesOf(act, race).map((_, stage) => mean(jobs.flatMap((j, i) => (j.race === race && j.stage === stage ? [results[i]?.area ?? NaN] : []))));
console.log(`act ${act}, ${home} holds ${all(home).map((n) => Math.exp(n).toFixed(2)).join(" ")}`);
for (const race of races) console.log(`${race.padEnd(7)} ${all(race).map((n, i) => Math.exp(n - all(home)[i]).toFixed(2)).join(" ")}  times what stands in \`match\``);
