import type { GameMap, Point } from "./types";

export const dist2 = (a: Point, b: Point) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
export const dist = (a: Point, b: Point) => Math.sqrt(dist2(a, b));

/** Path length in cells. Neighbouring path cells are one cell apart, so distance and index are the same scale. */
export const pathLength = (map: GameMap) => map.path.length - 1;

export function pointAt(map: GameMap, distance: number): Point {
  const last = pathLength(map);
  const d = Math.min(Math.max(distance, 0), last);
  const i = Math.min(Math.floor(d), last - 1);
  const a = map.path[i];
  const b = map.path[i + 1];
  return { x: a.x + (b.x - a.x) * (d - i), y: a.y + (b.y - a.y) * (d - i) };
}

/** Distance from a cell to the nearest path cell. */
export function pathDistance(map: GameMap, p: Point) {
  let least = Infinity;
  for (const q of map.path) least = Math.min(least, dist2(p, q));
  return Math.sqrt(least);
}

interface Reach {
  map: GameMap;
  x: number;
  y: number;
  range: number;
  cells: boolean[];
}
const reaches = new WeakMap<Point, Reach>();
/** Whether anything between path cell `i` and the next lies within range, for every `i`. A quick answer to "could it be in range at all?"; a hair too generous, never too strict. */
export function reachOf(map: GameMap, from: Point, range: number): boolean[] {
  const last = reaches.get(from);
  if (last && last.range === range && last.map === map && last.x === from.x && last.y === from.y) return last.cells;
  const cells = Array.from({ length: pathLength(map) }, (_, i) => {
    const [a, b] = [map.path[i], map.path[i + 1]];
    // Neighbouring cells share a row or a column, so the closest point is the clamped one.
    const x = Math.min(Math.max(from.x, Math.min(a.x, b.x)), Math.max(a.x, b.x));
    const y = Math.min(Math.max(from.y, Math.min(a.y, b.y)), Math.max(a.y, b.y));
    return dist(from, { x, y }) <= range + 1e-6;
  });
  reaches.set(from, { map, x: from.x, y: from.y, range, cells });
  return cells;
}

const walks = new WeakMap<GameMap, Point[]>();
/** Points along the path, `STRIDE` cells apart. */
const STRIDE = 0.1;
function walkOf(map: GameMap) {
  let walk = walks.get(map);
  if (!walk) {
    walk = [];
    for (let i = 0; i * STRIDE <= pathLength(map); i++) walk.push(pointAt(map, i * STRIDE));
    walks.set(map, walk);
  }
  return walk;
}

/** Stretches of the path within range, as `[from, to]` distances. For the build preview. */
export function coverage(map: GameMap, p: Point, range: number): [number, number][] {
  const out: [number, number][] = [];
  const walk = walkOf(map);
  const reach = reachOf(map, p, range);
  for (let i = 0; i < walk.length; i++) {
    if (!reach[Math.min(reach.length - 1, Math.floor(i * STRIDE))] || dist(p, walk[i]) > range) continue;
    const d = i * STRIDE;
    const last = out.at(-1);
    if (last && d - last[1] < STRIDE * 1.5) last[1] = d;
    else out.push([d, d]);
  }
  return out;
}
