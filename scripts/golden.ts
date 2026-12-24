import { homeRun } from "../src/run/sample";
import { type Run, actOf, choose, finishMission, leaveCamp, missionOf, takeRelic } from "../src/run/run";
import { fnv, stable } from "../src/sim/hash";
import { type Plan, play } from "./bot";

/** Fingerprint of act one: a change that must not touch it leaves this output as it was. `golden.ts > before.txt`, then diff. */
const PLANS: Plan[] = [{ drills: [1, 2, 2, 3], towers: "smart" }, { drills: [2], towers: ["mortar", "arc", "flak", "cryo"] }];
for (let seed = 1; seed <= 6; seed++) {
  let run: Run = homeRun(seed * 104729);
  const line: (string | number)[] = [];
  for (let missions = 0; missions < 4 && run.phase !== "lost"; ) {
    if (run.phase === "map") run = choose(run, actOf(run)[run.column].length > 1 ? seed % 2 : 0);
    else if (run.phase === "mission") {
      const { game } = play(missionOf(run), PLANS[seed % 2]);
      missions++;
      // Lists the Gunner never fills do not count, so new rules for others leave it as it is.
      const state = Object.fromEntries(Object.entries(game.state).filter(([k, v]) => !["traps", "drones", "robots"].includes(k) || v.length));
      line.push(game.mission.id, fnv(stable(state)));
      run = finishMission(run, { ...game.state, status: "won", core: Math.max(5, game.state.core) });
      if (missions < 4) line.push(run.offers.join("+"), JSON.stringify(run.swarm));
    } else if (run.phase === "reward") run = takeRelic(run, run.offers[0]);
    else run = leaveCamp(run);
  }
  console.log(line.join(" "));
}
