import { expect, test } from "vitest";
import { parseMap } from "../content/maps";
import { TOWERS } from "../content/towers";
import { spawn } from "./aliens";
import { attack } from "./fire";
import { Game, STEP } from "./game";
import { dist, pathLength, pointAt } from "./path";
import type { Alien, AlienKind, Point, Priority } from "./types";

/** The path leads around the towers: ahead of them, beside them and behind their backs. */
const map = parseMap("r", "R", "========..\n=......=..\nN...====..\n....=.....\n....=====C");
/** The distance along the path at which an alien stands closest to a point. */
function along(p: Point) {
  let best = 0;
  for (let d = 0; d <= pathLength(map); d += 0.05) if (dist(pointAt(map, d), p) < dist(pointAt(map, best), p) - 1e-9) best = d;
  expect(dist(pointAt(map, best), p)).toBeLessThan(0.03);
  return best;
}

/** One shot of a Railgun at its highest level; the aliens stand where they are told to. */
function shot(tower: Point, priority: Priority, aliens: [x: number, y: number, kind?: AlienKind][], { level = 4, change = (_: Alien[]) => {} } = {}) {
  const game = new Game({ id: "r", name: "R", map, ore: 5000, core: 50, hpGrowth: 0, toughness: 100, maxLevel: 4, waves: [[{ alien: "skitter", count: 1, interval: 1, delay: 9999 }]] });
  const built = game.command({ type: "build", tower: "railgun", ...tower });
  if (!built.ok) throw new Error(built.reason);
  for (let i = 1; i < level; i++) expect(game.command({ type: "upgrade", id: built.id! }).ok).toBe(true);
  game.command({ type: "priority", id: built.id!, priority });
  game.command({ type: "wave" });
  game.state.towers[0].cooldown = 0;
  const all = aliens.map(([x, y, kind = "skitter"]) => spawn(game, kind, along({ x, y })));
  change(all);
  game.drain();
  attack(game, STEP);
  const rail = game.drain().find((e) => e.type === "rail");
  // What the picture shows is what was hurt.
  const hits = rail?.hits.map((id) => all.findIndex((a) => a.id === id)) ?? [];
  expect(all.flatMap((a, i) => (a.hp < a.maxHp ? [i] : []))).toEqual([...hits].sort((a, b) => a - b));
  if (rail) expect(rail.to).toEqual(pointAt(map, all[hits.at(-1)!].distance));
  return hits;
}
/** Left of the way that comes towards it, above the one that leads away from it, and across the corner. */
const [LEFT, ABOVE, ACROSS] = [{ x: 2, y: 2 }, { x: 4, y: 1 }, { x: 6, y: 1 }];

test("a shot goes on through the aliens behind its target, nearest first, in every direction", () => {
  expect(shot(LEFT, "first", [[5.8, 2], [4, 2], [5, 2]])).toEqual([1, 2, 0]);
  expect(shot(ABOVE, "close", [[4, 3.8], [4, 2], [4, 3]])).toEqual([1, 2, 0]);
  expect(shot(ACROSS, "last", [[4, 3], [5, 2]])).toEqual([1, 0]);
});

test("aliens beside the line, in front of the target or behind the tower are spared", () => {
  // As far away as the target or a little further, but on other parts of the path.
  expect(shot(LEFT, "close", [[4, 2], [5, 0], [5, 4]])).toEqual([0]);
  expect(shot(ABOVE, "close", [[4, 2], [5, 2], [6, 4]])).toEqual([0]);
  expect(shot(ACROSS, "last", [[5, 2], [4, 2]])).toEqual([0]);
  // Between the tower and its target.
  expect(shot(LEFT, "last", [[4, 2], [5.5, 2]])).toEqual([1]);
  // On the same line, behind the tower.
  expect(shot(LEFT, "first", [[4, 2], [0, 2], [0, 1.8]])).toEqual([0]);
});

test("a shot that passes close by hits large aliens and misses small ones", () => {
  // The path turns up here, half a cell away from the line.
  expect(shot(LEFT, "last", [[5.5, 2], [7, 1.5, "bulwark"]])).toEqual([0, 1]);
  expect(shot(LEFT, "last", [[5.5, 2], [7, 1.5]])).toEqual([0]);
  expect(shot(LEFT, "last", [[5.5, 2], [7, 1.9]])).toEqual([0, 1]);
});

test("a shot ends soon after its target, however many it could still go through", () => {
  expect(shot(LEFT, "first", [[4, 2], [5.9, 2]])).toEqual([0, 1]);
  expect(shot(LEFT, "first", [[4, 2], [6.2, 2]])).toEqual([0]);
});

test("a shot goes through as many aliens as its level says, and no further", () => {
  const row: [number, number][] = [[4, 2], [4.3, 2], [4.6, 2], [4.9, 2], [5.2, 2], [5.5, 2]];
  for (const [i, { attack: rail }] of TOWERS.railgun.levels.entries()) {
    const most = 1 + (rail as { pierce: number }).pierce;
    expect(most).toBeLessThan(row.length);
    expect(shot(LEFT, "first", row, { level: i + 1 }), `level ${i + 1}`).toEqual(row.map((_, at) => at).slice(0, most));
  }
});

test("a shot takes flyers along and leaves out what nothing can hit", () => {
  expect(shot(LEFT, "first", [[4, 2], [4.6, 2, "drifter"], [5.2, 2]])).toEqual([0, 1, 2]);
  expect(shot(LEFT, "first", [[4, 2], [4.6, 2], [5.2, 2]], { change: ([, frozen]) => void (frozen.ice = 1) })).toEqual([0, 2]);
});
