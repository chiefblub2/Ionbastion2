import { canHit } from "./aliens";
import { graftsOf } from "./mutation";
import type { Game } from "./game";
import { dist, reachOf } from "./path";
import type { Alien, Layer, Point, Tower } from "./types";

/** Order of preference; ties go to the alien further along, then to the older one. */
function better(tower: Tower, a: Alien, b: Alien, at: (alien: Alien) => Point) {
  let d = 0;
  if (tower.priority === "last") d = b.distance - a.distance;
  else if (tower.priority === "strong") d = a.hp - b.hp;
  else if (tower.priority === "close") d = dist(tower, at(b)) - dist(tower, at(a));
  return (d || a.distance - b.distance || b.id - a.id) > 0;
}

/** The alien between `min` and `range` cells that a tower prefers, of those it can hit and wants. */
export function pick(game: Game, tower: Tower, targets: Layer[], range: number, at: (alien: Alien) => Point, wants?: (alien: Alien) => boolean, min = 0) {
  let target: Alien | undefined;
  const reach = reachOf(game.mission.map, tower, range);
  const end = reach.length - 1;
  for (const alien of game.state.aliens) {
    // Most aliens are too far away, which their cell of the path already tells.
    if (!reach[Math.min(end, Math.max(0, Math.floor(alien.distance)))]) continue;
    const d = dist(tower, at(alien));
    if (d > range || d < min || !canHit(targets, alien) || wants?.(alien) === false) continue;
    if (!target || better(tower, alien, target, at)) target = alien;
  }
  return target;
}

/** One shot, with everything that happens every so many shots. */
export function count(game: Game, tower: Tower, shot: () => void) {
  const stun = graftsOf(game.mission, tower.kind).find((g) => g.kind === "stun");
  const { twice } = game.mission.mods ?? {};
  if (stun || twice) tower.shots = (tower.shots ?? 0) + 1;
  if (stun) tower.charged = tower.shots! % stun.every === 0;
  shot();
  if (twice && tower.shots! % twice === 0) shot();
}
