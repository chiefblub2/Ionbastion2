import { HOMES, RACE_IDS, stagesOf } from "../src/content/races";
import { BUILDER_IDS } from "../src/content/builders";
import type { BuilderId, Mission, SpawnGroup } from "../src/sim/types";
import { play } from "./bot";

/**
 * How tough the aliens of a race may be in every mission of an act until the bot loses, against the race the act was tuned with (`Race.match`).
 * `-- 1 frost dune` measures those races in the first act; a builder's name plays with its towers. About three minutes per act, start several at once.
 */
const words = process.argv.slice(2);
const act = Number(words.find((w) => /^[123]$/.test(w)) ?? 1);
const races = RACE_IDS.filter((r) => words.includes(r));
const builders = BUILDER_IDS.filter((b) => words.includes(b));
const STEP = 1.12;

/** The logarithm of the toughness the bot holds; the core that is left smooths the steps. */
function holds(mission: Mission, waves: SpawnGroup[][], builder: BuilderId) {
  let area = Math.log(0.2);
  for (let toughness = 0.2, lost = 0; lost < 3; toughness *= STEP) {
    const { state } = play({ ...mission, waves, builder, toughness: mission.toughness! * toughness }, { drills: [1, 2, 2, 3], towers: "smart" }).game;
    const share = state.status === "won" ? state.core / mission.core : 0;
    lost = share ? 0 : lost + 1;
    area += share * Math.log(STEP);
  }
  return area;
}
const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
const all = (race: (typeof RACE_IDS)[number]) => stagesOf(act, race).map((m) => mean((builders.length ? builders : (["gunner"] as const)).flatMap((b) => [m.waves, ...m.others].map((waves) => holds(m, waves, b)))));
const home = all(HOMES[act - 1]);
console.log(`act ${act}, ${HOMES[act - 1]} holds ${home.map((n) => Math.exp(n).toFixed(2)).join(" ")}`);
for (const race of races) console.log(`${race.padEnd(7)} ${all(race).map((n, i) => Math.exp(n - home[i]).toFixed(2)).join(" ")}  times what stands in \`match\``);
