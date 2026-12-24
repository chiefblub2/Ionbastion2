import { TOWERS } from "../content/towers";
import { canHit } from "./aliens";
import { around, strike, towerStats } from "./combat";
import { fitOf } from "./fit";
import type { Game } from "./game";
import { dist } from "./path";
import type { Alien, Attack, Mission, Point, Tower, TowerKind, TowerLevel } from "./types";

/** Cells between two towers that can link, and how many links one has. */
export const LINK_RANGE = 2.9;
export const LINKS = 3;

const GRID: ReadonlySet<Attack["kind"]> = new Set(["pulse", "beam", "relay", "pump", "volley", "stasis"]);
/** Whether towers of a type link to each other. */
export const linking = (kind: TowerKind) => GRID.has(TOWERS[kind].levels[0].attack.kind);
export const mostLinks = (mission: Pick<Mission, "parts">, kind: TowerKind) => LINKS + fitOf(mission, kind).port;

type Node = Pick<Tower, "id" | "kind" | "x" | "y">;
/** Who is linked to whom: the closest pairs first, but beams need two pylons, so those come before all others. */
export function linksOf(mission: Pick<Mission, "parts">, towers: Node[]) {
  const nodes = towers.filter((t) => linking(t.kind));
  const links = new Map(nodes.map((t) => [t.id, [] as number[]]));
  const beam = (t: Node) => TOWERS[t.kind].levels[0].attack.kind === "beam";
  nodes
    .flatMap((a, i) => nodes.slice(i + 1).map((b) => ({ a, b, d: dist(a, b), beam: beam(a) && beam(b) })))
    .filter((p) => p.d <= LINK_RANGE)
    .sort((p, q) => Number(q.beam) - Number(p.beam) || p.d - q.d || p.a.id - q.a.id || p.b.id - q.b.id)
    .forEach(({ a, b }) => {
      const [x, y] = [links.get(a.id)!, links.get(b.id)!];
      if (x.length >= mostLinks(mission, a.kind) || y.length >= mostLinks(mission, b.kind)) return;
      x.push(b.id);
      y.push(a.id);
    });
  return links;
}
/** After a tower has been built or sold. */
export function relink(game: Game) {
  const links = linksOf(game.mission, game.state.towers);
  for (const t of game.state.towers) if (links.has(t.id)) t.links = links.get(t.id)!;
}

const linked = (game: Game, tower: Tower) => (tower.links ?? []).map((id) => game.state.towers.find((t) => t.id === id)!);

/** Burns everything between the pylon and its target, and in the beams to linked pylons. */
export function burn(game: Game, tower: Tower, stats: TowerLevel, spec: Extract<Attack, { kind: "beam" }>, target: Alien, at: (a: Alien) => Point) {
  const pylons = linked(game, tower).filter((t) => t.kind === tower.kind);
  const hits = game.state.aliens.filter((a) => a === target || (canHit(TOWERS[tower.kind].targets, a) && (beside(tower, at(target), at(a)) <= spec.width || pylons.some((p) => beside(tower, p, at(a)) <= spec.width))));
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

/** Acid a tower gets from the strongest pump it is linked to. A stunned pump gives none. */
export function feed(game: Game, tower: Tower, alien: Alien) {
  let best: { dps: number; duration: number; source: number } | undefined;
  for (const pump of linked(game, tower)) {
    if (pump.stunned || TOWERS[pump.kind].levels[0].attack.kind !== "pump") continue;
    const { attack } = towerStats(game.mission, pump);
    if (attack.kind === "pump" && attack.dps * attack.share > (best?.dps ?? 0)) best = { dps: attack.dps * attack.share, duration: attack.duration, source: pump.id };
  }
  if (best && (!alien.acid || alien.acid.dps <= best.dps)) alien.acid = { dps: best.dps, left: best.duration, source: best.source };
}
