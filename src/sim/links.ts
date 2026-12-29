import { TOWERS } from "../content/towers";
import type { Game } from "./game";
import { dist } from "./path";
import { linking, mostLinks, statsOf } from "./stats";
import type { Alien, Mission, Tower } from "./types";

/** Cells between two towers that can link. */
export const LINK_RANGE = 2.9;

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

export const linked = (game: Game, tower: Tower) => (tower.links ?? []).map((id) => game.state.towers.find((t) => t.id === id)!);

/** Acid a tower gets from the strongest pump it is linked to. A stunned pump gives none. */
export function feed(game: Game, tower: Tower, alien: Alien) {
  let best: { dps: number; duration: number; source: number } | undefined;
  for (const pump of linked(game, tower)) {
    if (pump.stunned || TOWERS[pump.kind].levels[0].attack.kind !== "pump") continue;
    const { attack } = statsOf(game, pump);
    if (attack.kind === "pump" && attack.dps * attack.share > (best?.dps ?? 0)) best = { dps: attack.dps * attack.share, duration: attack.duration, source: pump.id };
  }
  if (best && (!alien.acid || alien.acid.dps <= best.dps)) alien.acid = { dps: best.dps, left: best.duration, source: best.source };
}
