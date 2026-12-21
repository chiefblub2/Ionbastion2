import type { GameMap, Point } from "../sim/types";
import { pathLength, pointAt } from "../sim/path";

/** How far the path lies below the ground and a raised cell above it. */
export const PATH_DEPTH = 0.16;
export const RAISED_HEIGHT = 0.36;

/** Board cells to world units: one cell is one unit, the board is centred, y points up. */
export const worldX = (map: GameMap, x: number) => x - (map.width - 1) / 2;
export const worldZ = (map: GameMap, y: number) => y - (map.height - 1) / 2;
export const cellAt = (map: GameMap, x: number, z: number): Point => ({
  x: Math.round(x + (map.width - 1) / 2),
  y: Math.round(z + (map.height - 1) / 2),
});
export const cellHeight = (map: GameMap, x: number, y: number) => (map.cells[y * map.width + x] === "raised" ? RAISED_HEIGHT : 0);

/** The path with rounded bends: the mean of nearby points cuts every corner. Only drawing uses it. */
export function smoothAt(map: GameMap, distance: number): Point {
  let x = 0;
  let y = 0;
  const offsets = [-0.45, -0.22, 0, 0.22, 0.45];
  for (const o of offsets) {
    const p = pointAt(map, distance + o);
    x += p.x / offsets.length;
    y += p.y / offsets.length;
  }
  return { x, y };
}

/** Sampled path for distance queries while building the terrain. */
export function samplePath(map: GameMap, step = 0.12) {
  const out: (Point & { d: number })[] = [];
  for (let d = 0; d <= pathLength(map) + 1e-6; d += step) out.push({ ...smoothAt(map, d), d });
  return out;
}
