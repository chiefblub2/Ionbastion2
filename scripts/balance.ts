import { HOMES, stagesOf } from "../src/content/races";
import { type Plan, play } from "./bot";

/** Plays every mission with different build orders: neither "never mine" nor "mine first" should be the best one. */
const MINE = [1, 2, 2, 3];
const PLANS: Record<string, Plan> = {
  smart: { drills: MINE, towers: "smart" },
  "smart no drills": { drills: [0], towers: "smart" },
  "smart 4 drills": { drills: [3, 4], towers: "smart" },
  "rail mortar": { drills: MINE, towers: ["railgun", "mortar"] },
  railgun: { drills: MINE, towers: ["railgun"] },
  arc: { drills: MINE, towers: ["arc"] },
  "acid flak": { drills: MINE, towers: ["acid", "acid", "flak"] },
  mortar: { drills: MINE, towers: ["mortar"] },
  "no towers": { drills: [2], towers: [] },
};

for (const mission of HOMES.flatMap((_, i) => stagesOf(i + 1))) {
  console.log(mission.name);
  for (const [name, plan] of Object.entries(PLANS)) {
    const { game, lives } = play(mission, plan);
    const s = game.state;
    console.log(
      `  ${name.padEnd(16)} ${s.status.padEnd(5)} core ${lives.join(" ").padEnd(26)} mined ${String(s.mined).padStart(4)}  towers ${s.towers.length}  ${Math.round(s.tick / 30)} s`,
    );
  }
}
