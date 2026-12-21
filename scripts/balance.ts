import { MISSION_LANDFALL } from "../src/content/missions";
import { type Plan, play } from "./bot";

/** Plays every mission with different build orders: neither "never mine" nor "mine first" should be the best one. */
const PLANS: Record<string, Plan> = {
  "no drills": { drills: [0], towers: ["railgun", "mortar"] },
  "one early": { drills: [1], towers: ["railgun", "mortar"] },
  balanced: { drills: [1, 2, 2, 3], towers: ["railgun", "mortar"] },
  "drills first": { drills: [3, 4, 5], towers: ["railgun", "mortar"] },
  "only railgun": { drills: [1, 2, 2, 3], towers: ["railgun"] },
  "only mortar": { drills: [1, 2, 2, 3], towers: ["mortar"] },
  "no towers": { drills: [2], towers: [] },
};

for (const mission of [MISSION_LANDFALL]) {
  console.log(mission.name);
  for (const [name, plan] of Object.entries(PLANS)) {
    const { game, lives } = play(mission, plan);
    const s = game.state;
    console.log(
      `  ${name.padEnd(13)} ${s.status.padEnd(5)} core ${lives.join(" ").padEnd(26)} mined ${String(s.mined).padStart(4)}  towers ${s.towers.length}  ${Math.round(s.tick / 30)} s`,
    );
  }
}
