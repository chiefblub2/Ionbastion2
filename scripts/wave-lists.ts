import { stagesOf } from "../src/content/races";
import { actOf, choose, finishMission, missionOf, takeRelic, type Run } from "../src/run/run";
import { wayInto, homeRun } from "../src/run/sample";
import type { TowerKind } from "../src/sim/types";
import { TOWER_KINDS } from "../src/content/towers";
import { camp, play } from "./bot";

/** How hard each wave list and special wave is: the bot plays runs in which every mission counts as won, so all of them are met equally often. `-- 1-30 act2`, `act3` picks seeds and the act. */
const [first, last] = (process.argv.slice(2).find((a) => /^\d+-\d+$/.test(a)) ?? "1-30").split("-").map(Number);
const act = Number(process.argv.find((a) => /^act\d$/.test(a))?.[3] ?? 1);
const rows: Record<string, { n: number; lost: number; leak: number; waves: number[] }> = {};
const count = (key: string, lost: boolean, leak: number) => {
  const r = (rows[key] ??= { n: 0, lost: 0, leak: 0, waves: [] });
  r.n++;
  r.lost += Number(lost);
  r.leak += leak;
  return r;
};
for (let seed = first; seed <= last; seed++) {
  let run: Run = act > 1 ? wayInto(act, seed * 7919) : homeRun(seed * 7919);
  let main: TowerKind[] = [];
  if (run.phase === "act") run = takeRelic(run, run.offers[seed % 3]);
  while (run.act === act && run.phase !== "won" && run.phase !== "act") {
    if (run.phase === "map") run = choose(run, actOf(run)[run.column].length > 1 ? seed % 2 : 0);
    else if (run.phase === "mission") {
      // A fresh core every time: only the mission itself is judged.
      run = { ...run, core: run.maxCore };
      const mission = missionOf(run);
      const stage = [0, 1, 1, 2, 2, 3][run.column];
      const { waves, others } = stagesOf(act)[stage];
      const { game, lives } = play(mission, { drills: [1, 2, 2, 3], towers: "smart" });
      const lost = game.state.status === "lost";
      const leak = run.core - Math.max(0, game.state.core);
      const list = [waves, ...others].findIndex((l) => l.filter((w, i) => w === mission.waves[i]).length > 2);
      const row = count(`${stage + 1} list ${list + 1}`, lost, leak);
      lives.forEach((left, i) => (row.waves[i] = (row.waves[i] ?? 0) + (i ? lives[i - 1] : run.core) - Math.max(0, left)));
      for (const s of mission.specials ?? []) if (lives[s.wave] !== undefined) count(`special ${s.kind}`, lives[s.wave] <= 0, (s.wave ? lives[s.wave - 1] : run.core) - Math.max(0, lives[s.wave]));
      const spent = (k: TowerKind) => game.state.towers.filter((t) => t.kind === k).reduce((sum, t) => sum + t.spent, 0);
      main = TOWER_KINDS.filter(spent).sort((a, b) => spent(b) - spent(a));
      run = finishMission(run, { ...game.state, status: "won", core: 12 });
    } else if (run.phase === "reward") run = takeRelic(run, run.offers[seed % run.offers.length]);
    else run = camp(run, main);
  }
}
for (const key of Object.keys(rows).sort())
  console.log(
    key.padEnd(20),
    "played",
    String(rows[key].n).padStart(3),
    "lost",
    String(rows[key].lost).padStart(2),
    "core lost",
    (rows[key].leak / rows[key].n).toFixed(1).padStart(4),
    rows[key].waves.length ? `by wave ${rows[key].waves.map((w) => (w / rows[key].n).toFixed(1)).join(" ")}` : ""
  );
