import { TOWERS } from "../content/towers";
import { canHit } from "./alien";
import { around, strike } from "./combat";
import type { Game } from "./game";
import { linked } from "./links";
import { dist } from "./path";
import type { Alien, Attack, Point, Tower, TowerLevel } from "./types";

/** Burns everything between the pylon and its target, and in the beams to linked pylons. */
export function burn(game: Game, tower: Tower, stats: TowerLevel, spec: Extract<Attack, { kind: "beam" }>, target: Alien, at: (a: Alien) => Point) {
  const pylons = linked(game, tower).filter((t) => t.kind === tower.kind);
  const hits = game.state.aliens.filter((a) =>
    a === target || (canHit(TOWERS[tower.kind].targets, a) && (beside(tower, at(target), at(a)) <= spec.width || pylons.some((p) => beside(tower, p, at(a)) <= spec.width))));
  game.emit({ type: "beam", tower: tower.id, to: at(target), alien: target.id, pylons: pylons.map((p) => p.id) });
  for (const alien of hits) strike(game, tower, alien, stats.damage);
}
/** Distance of a point from the stretch between two others. */
function beside(a: Point, b: Point, p: Point) {
  const [x, y] = [b.x - a.x, b.y - a.y];
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y)));
  return dist(p, { x: a.x + x * t, y: a.y + y * t });
}

/** Lightning strikes the target, runs on through the links and strikes one more alien from every tower on its way. */
export function relay(game: Game, tower: Tower, stats: TowerLevel, spec: Extract<Attack, { kind: "relay" }>, target: Alien, at: (a: Alien) => Point) {
  const hits: [tower: number, alien: number][] = [[tower.id, target.id]];
  const legs: [from: number, to: number][] = [];
  const seen = [tower];
  const struck = [target];
  for (let i = 0; i < seen.length; i++) {
    for (const next of linked(game, seen[i])) {
      if (seen.includes(next) || seen.length > spec.jumps) continue;
      seen.push(next);
      legs.push([seen[i].id, next.id]);
      const near = around(game, tower, next, spec.reach, at)
        .filter((a) => !struck.includes(a))
        .sort((a, b) => dist(next, at(a)) - dist(next, at(b)) || a.id - b.id)[0];
      if (!near) continue;
      struck.push(near);
      hits.push([next.id, near.id]);
    }
  }
  game.emit({ type: "relay", tower: tower.id, legs, hits });
  for (const alien of struck) strike(game, tower, alien, stats.damage);
}
