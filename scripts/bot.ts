import { TOWERS } from "../src/content/towers";
import { RAISED_RANGE } from "../src/content/economy";
import { Game } from "../src/sim/game";
import { drillPrice } from "../src/sim/mining";
import { coverage, pathDistance } from "../src/sim/path";
import type { Mission, Status, TowerKind } from "../src/sim/types";

export interface Plan {
  /** Drills wanted before the given wave (index 0: before the first). */
  drills: number[];
  /** Towers built in rotation. */
  towers: TowerKind[];
}

/** Plays a mission between waves only: drills first up to the plan, then the best free cell or the cheapest upgrade. */
export function play(mission: Mission, plan: Plan) {
  const game = new Game(mission);
  const { map } = mission;
  const cover = (kind: TowerKind, x: number, y: number) => {
    const range = TOWERS[kind].levels[0].range + (map.cells[y * map.width + x] === "raised" ? RAISED_RANGE : 0);
    return coverage(map, { x, y }, range).reduce((sum, [a, b]) => sum + b - a, 0);
  };
  const cells = map.cells.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
  const best = Object.fromEntries(
    plan.towers.map((kind) => [
      kind,
      cells.filter((c) => !game.blocked(c.x, c.y)).map((c) => ({ ...c, v: cover(kind, c.x, c.y) })).sort((a, b) => b.v - a.v || a.x - b.x || a.y - b.y),
    ]),
  );
  // Safe ore first: the bot does not defend its drills on purpose.
  const spots = map.deposits.filter((d) => d.kind === "ore").sort((a, b) => pathDistance(map, a) - pathDistance(map, b));
  const lives: number[] = [];
  while (game.state.status === "ready") {
    const s = game.state;
    for (const d of s.drills) game.command({ type: "repair", id: d.id });
    const wanted = plan.drills[Math.min(s.wave, plan.drills.length - 1)];
    for (const c of spots) {
      if (s.drills.length >= wanted || s.ore < drillPrice(s)) break;
      game.command({ type: "drill", x: c.x, y: c.y });
    }
    for (let done = false; !done; ) {
      done = true;
      const kind = plan.towers[s.towers.length % plan.towers.length];
      if (!kind) break;
      const upgrade = s.towers
        .filter((t) => TOWERS[t.kind].levels[t.level])
        .sort((a, b) => TOWERS[a.kind].levels[a.level].cost - TOWERS[b.kind].levels[b.level].cost)[0];
      if (upgrade && s.towers.length >= 3 + s.wave && game.command({ type: "upgrade", id: upgrade.id }).ok) done = false;
      else {
        const cell = best[kind].find((c) => !game.blocked(c.x, c.y));
        if (cell && game.command({ type: "build", tower: kind, x: cell.x, y: cell.y }).ok) done = false;
      }
    }
    game.command({ type: "wave" });
    while ((game.state.status as Status) === "wave") game.tick();
    lives.push(game.state.core);
  }
  return { game, lives };
}
