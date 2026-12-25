import { Vector3 } from "three";
import type { GameMap, Point } from "../sim/types";
import { pathLength, pointAt } from "../sim/path";

/** How far the path lies below the ground and a raised cell above it. */
export const PATH_DEPTH = 0.16;
export const RAISED_HEIGHT = 0.36;

/** Board cells to world units: one cell is one unit, the board is centred, y points up. */
export const worldX = (map: GameMap, x: number) => x - (map.width - 1) / 2;
export const worldZ = (map: GameMap, y: number) => y - (map.height - 1) / 2;
/** A point of the board, in cells, as a place in the world at some height. */
export const toWorld = (map: GameMap, p: Point, y = 0) => new Vector3(worldX(map, p.x), y, worldZ(map, p.y));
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

/** The angle nearest to `from` that looks the same way as `to`. */
export const turnTo = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
