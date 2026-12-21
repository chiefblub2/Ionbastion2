import { pathDistance } from "../sim/path";
import type { Rng } from "../sim/rng";
import type { CellKind, GameMap } from "../sim/types";

/**
 * The same path with its surroundings dealt anew: deposits, raised cells and rocks swap places with free cells
 * equally far from the path, so a map keeps its worth.
 */
export function vary(map: GameMap, random: Rng): GameMap {
  const kindAt = new Map(map.deposits.map((d) => [d.y * map.width + d.x, d.kind]));
  const bands = new Map<number, number[]>();
  map.cells.forEach((cell, i) => {
    if (cell === "path") return;
    const band = Math.min(4, Math.round(pathDistance(map, { x: i % map.width, y: Math.floor(i / map.width) })));
    bands.set(band, [...(bands.get(band) ?? []), i]);
  });
  const cells = [...map.cells];
  const deposits: GameMap["deposits"] = [];
  for (const band of [...bands.keys()].sort((a, b) => a - b)) {
    const places = bands.get(band)!;
    const dealt: { cell: CellKind; from: number }[] = places.map((i) => ({ cell: map.cells[i], from: i }));
    for (let i = dealt.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [dealt[i], dealt[j]] = [dealt[j], dealt[i]];
    }
    places.forEach((i, k) => {
      cells[i] = dealt[k].cell;
      const kind = kindAt.get(dealt[k].from);
      if (kind) deposits.push({ x: i % map.width, y: Math.floor(i / map.width), kind });
    });
  }
  return { ...map, cells, deposits };
}
