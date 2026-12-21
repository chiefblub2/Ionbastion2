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
export const pathDistance = (map: GameMap, p: Point) => Math.min(...map.path.map((q) => dist(p, q)));

/** Stretches of the path within range, as `[from, to]` distances. For the build preview. */
export function coverage(map: GameMap, p: Point, range: number, step = 0.1): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i * step <= pathLength(map); i++) {
    const d = i * step;
    if (dist(p, pointAt(map, d)) > range) continue;
    const last = out.at(-1);
    if (last && d - last[1] < step * 1.5) last[1] = d;
    else out.push([d, d]);
  }
  return out;
}
