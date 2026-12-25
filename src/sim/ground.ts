import { ICE_SLOW } from "../content/economy";
import { TOWERS } from "../content/towers";
import { towerStats } from "./combat";
import type { Game } from "./game";
import { graftsOf, pierceOf } from "./mutation";
import type { CellKind, Mission, Point, Tower } from "./types";

type Ground = Pick<Mission, "map" | "mods" | "parts" | "hybrids" | "potent" | "twins">;

/** The special cell under a tower, and whether that tower gets anything from it. */
export function groundOf(mission: Ground, { kind, level = 1, x, y }: Pick<Tower, "kind"> & Partial<Pick<Tower, "level">> & Point): { cell: CellKind; helps: boolean } | undefined {
  const cell = mission.map.cells[y * mission.map.width + x];
  // Towers without damage still kill with the spores of a genome.
  const kills = () => !!TOWERS[kind].type || graftsOf(mission, kind).some((g) => g.kind === "spores");
  switch (cell) {
    case "raised":
    case "vent":
      return { cell, helps: true };
    case "nerve":
      return { cell, helps: kills() && pierceOf({ hybrids: mission.hybrids, mods: mission.mods }, { kind }) < 1 };
    case "ruin":
      return { cell, helps: kills() };
    case "ice": {
      // Of two slows only the stronger one counts.
      const { attack } = towerStats(mission, { kind, level });
      const ice = 1 - (1 - ICE_SLOW.factor) * (mission.mods?.ground ?? 1);
      return { cell, helps: !("factor" in attack) || ice < attack.factor };
    }
  }
}

/** The free cells that make a tower type better, neighbours of the same kind together. */
export function boostsFor(game: Game, kind: Tower["kind"]): { cell: CellKind; at: Point[] }[] {
  const { map } = game.mission;
  const groups: { cell: CellKind; at: Point[] }[] = [];
  map.cells.forEach((_, i) => {
    const p = { x: i % map.width, y: Math.floor(i / map.width) };
    const ground = groundOf(game.mission, { kind, ...p });
    if (!ground?.helps || game.blocked(p.x, p.y)) return;
    const near = groups.filter((g) => g.cell === ground.cell && g.at.some((o) => Math.abs(o.x - p.x) <= 1 && Math.abs(o.y - p.y) <= 1));
    const joined = { cell: ground.cell, at: [...near.flatMap((g) => g.at), p] };
    groups.splice(0, groups.length, ...groups.filter((g) => !near.includes(g)), joined);
  });
  return groups;
}
