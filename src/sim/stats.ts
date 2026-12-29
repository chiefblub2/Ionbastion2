import { RAISED_RANGE, VENT_PACE } from "../content/economy";
import { BASE_MODS } from "../content/relics";
import { TOWERS } from "../content/towers";
import { fitOf, fitted } from "./fit";
import type { Game } from "./game";
import type { Attack, Mission, Point, Tower, TowerKind, TowerLevel } from "./types";

/** How many links a tower has. */
export const LINKS = 3;

const GRID: ReadonlySet<Attack["kind"]> = new Set(["pulse", "beam", "relay", "pump", "volley", "stasis"]);
/** Whether towers of a type link to each other. */
export const linking = (kind: TowerKind) => GRID.has(TOWERS[kind].levels[0].attack.kind);
export const mostLinks = (mission: Pick<Mission, "parts">, kind: TowerKind) => LINKS + fitOf(mission, kind).port;

/** A tower's values at its level, with its parts, relics and cell; without a cell those every tower of its type has. */
export function towerStats({ map, mods = BASE_MODS, parts }: Partial<Pick<Mission, "map">> & Pick<Mission, "mods" | "parts">, tower: Pick<Tower, "kind" | "level" | "links"> & Partial<Point>): TowerLevel {
  const { type, levels } = TOWERS[tower.kind];
  const base = levels[tower.level - 1];
  const ground = mods.ground ?? 1;
  const cell = map && tower.x !== undefined && tower.y !== undefined ? map.cells[tower.y * map.width + tower.x] : undefined;
  const fit = fitOf({ parts }, tower.kind);
  const power = type ? mods.damage[type] : 1;
  const attack = fitted(base.attack, fit, power);
  const links = tower.links?.length ?? 0;
  return {
    ...base,
    cost: Math.round(base.cost * mods.price * fit.price),
    damage: base.damage * power * fit.damage,
    range: base.range + (cell === "raised" ? RAISED_RANGE * ground : 0) + mods.range + fit.range + (attack.kind === "stasis" ? attack.grow * links : 0),
    interval: base.interval * (cell === "vent" ? 1 - (1 - VENT_PACE) * ground : 1) / fit.rate / (attack.kind === "pulse" ? 1 + attack.haste * links : 1),
    attack,
    ...(linking(tower.kind) && { ports: mostLinks({ parts }, tower.kind) }),
  };
}

type Known = Pick<Tower, "kind" | "level" | "x" | "y" | "links"> & Pick<Mission, "map" | "mods" | "parts"> & { stats: TowerLevel };
const known = new WeakMap<Tower, Known>();
/** The values of a tower that stands, worked out again only when something about it has changed. Not to be written to. */
export function statsOf({ mission }: Game, tower: Tower): TowerLevel {
  const { map, mods, parts } = mission;
  const { kind, level, x, y, links } = tower;
  const last = known.get(tower);
  if (last && last.level === level && last.links === links && last.map === map && last.mods === mods && last.parts === parts && last.x === x && last.y === y && last.kind === kind) return last.stats;
  const stats = towerStats(mission, tower);
  known.set(tower, { kind, level, x, y, links, map, mods, parts, stats });
  return stats;
}

/** What a new tower costs; it may start above the first level. */
export function buildPrice({ mods = BASE_MODS, parts }: Pick<Mission, "mods" | "parts">, kind: TowerKind) {
  const { level, price } = mods.start ?? { level: 1, price: 1 };
  return Math.round(TOWERS[kind].levels.slice(0, level).reduce((sum, l) => sum + l.cost, 0) * price * mods.price * fitOf({ parts }, kind).price);
}
