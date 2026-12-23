import { ALIENS } from "../src/content/aliens";
import { TOWERS, TOWER_KINDS } from "../src/content/towers";
import { RAISED_RANGE } from "../src/content/economy";
import { Game, topLevel } from "../src/sim/game";
import { damageFactor } from "../src/sim/mutation";
import { depositAt, drillPrice } from "../src/sim/mining";
import { coverage, pathDistance } from "../src/sim/path";
import type { Mission, Status, TowerKind } from "../src/sim/types";

export interface Plan {
  /** Drills wanted before the given wave (index 0: before the first). */
  drills: number[];
  /** Level wanted for ore drills before the given wave; no upgrades when absent. The last waves would not pay them back. */
  rigs?: number[];
  /** Towers built in rotation, or `"smart"`: whatever the next two waves call for. */
  towers: TowerKind[] | "smart";
}

/** How much of the spending each tower deserves against the next two waves. */
function demand(mission: Mission, wave: number): Record<TowerKind, number> {
  let all = 0;
  let air = 0;
  let armored = 0;
  let crowd = 0;
  for (const g of [...(mission.waves[wave] ?? []), ...(mission.waves[wave + 1] ?? [])]) {
    const def = ALIENS[g.alien];
    const hp = g.count * def.hp;
    all += hp;
    if (def.layer === "air") air += hp;
    if (def.armor || def.phases) armored += hp;
    if (def.hp < 60 || def.split) crowd += hp;
  }
  const ground = 1 - air / all;
  // A hybrid is worth more, a resisted damage type less.
  const factor = (k: TowerKind) => damageFactor(mission.swarm, TOWERS[k].type ?? "kinetic", !!mission.hybrids?.[k]) ** 2 * (mission.hybrids?.[k] ? 1.3 : 1);
  const want = { railgun: 1, arc: 0.4 + crowd / all, flak: (air / all) * 2.5, acid: ground * 0.5 + (armored / all) * 1.5, mortar: ground * (0.5 + crowd / all / 2), cryo: 0.35 };
  for (const k of TOWER_KINDS) want[k] *= factor(k);
  return want;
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
    TOWER_KINDS.map((kind) => [
      kind,
      cells.filter((c) => !game.blocked(c.x, c.y)).map((c) => ({ ...c, v: cover(kind, c.x, c.y) })).sort((a, b) => b.v - a.v || a.x - b.x || a.y - b.y),
    ]),
  );
  // Safe ore first: the bot does not defend its drills on purpose.
  const spots = map.deposits.filter((d) => d.kind === "ore").sort((a, b) => pathDistance(map, a) - pathDistance(map, b));
  // The third drill goes for Xenite.
  const xenite = map.deposits.find((d) => d.kind === "xenite");
  if (xenite) spots.splice(2, 0, xenite);
  const lives: number[] = [];
  while (game.state.status === "ready") {
    const s = game.state;
    for (const d of s.drills) game.command({ type: "repair", id: d.id });
    const wanted = plan.drills[Math.min(s.wave, plan.drills.length - 1)];
    for (const c of spots) {
      if (s.drills.length >= wanted || s.ore < drillPrice(s)) break;
      game.command({ type: "drill", x: c.x, y: c.y });
    }
    const level = plan.rigs?.[Math.min(s.wave, plan.rigs.length - 1)] ?? 1;
    if (s.wave < mission.waves.length - 2) {
      for (const d of s.drills) while (d.level < Math.min(level, topLevel(mission)) && depositAt(s, d.x, d.y)!.kind === "ore" && game.command({ type: "upgrade", id: d.id }).ok);
    }
    for (let done = false; !done; ) {
      done = true;
      let kind: TowerKind | undefined;
      let spare = s.towers;
      if (plan.towers === "smart") {
        const want = demand(mission, s.wave);
        const spent = (k: TowerKind) => s.towers.filter((t) => t.kind === k).reduce((sum, t) => sum + t.spent, 0);
        kind = TOWER_KINDS.filter((k) => want[k] > 0).sort((a, b) => (spent(a) + 40) / want[a] - (spent(b) + 40) / want[b])[0];
        spare = s.towers.filter((t) => t.kind === kind);
      } else kind = plan.towers[s.towers.length % plan.towers.length];
      if (!kind) break;
      const upgrade = spare
        .filter((t) => t.level < topLevel(mission))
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
