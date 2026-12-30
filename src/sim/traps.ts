import { ALIENS } from "../content/aliens";
import { TOWERS } from "../content/towers";
import { statsOf } from "./stats";
import { canHit } from "./alien";
import { blast, strike } from "./combat";
import type { Game } from "./game";
import { infect } from "./mutation";
import { coverage, dist, pathLength, pointAt } from "./path";
import type { Alien, Attack, Layer, Point, Tower, TowerLevel, Trap } from "./types";

/** Cells per second a blade rolls, seconds everything thrown is in the air, and how close an alien must come to a mine. */
export const ROLL_SPEED = 4;
export const THROW = 0.3;
const STEP_ON = 0.3;
/** Cells between two mines, and between a mine and either end of the path. */
const APART = 0.45;

type Spec<K extends Attack["kind"]> = Extract<Attack, { kind: K }>;

/** The blade lands a little ahead of its target and rolls towards the nest, through everyone behind it. */
export function throwBlade(game: Game, tower: Tower, stats: TowerLevel, spec: Spec<"saw">, target: Alien) {
  const { map } = game.mission;
  const distance = Math.min(pathLength(map), target.distance + Math.max(0, ALIENS[target.kind].speed * target.pace) * THROW + 0.4);
  game.state.traps.push({ id: game.state.nextId++, tower: tower.id, kind: "blade", distance, arm: THROW, roll: spec.roll, count: spec.count, cut: [], damage: stats.damage, charged: tower.charged });
  tower.aim = pointAt(map, distance);
  game.emit({ type: "saw", tower: tower.id, to: tower.aim });
}

const places = new WeakMap<object, Map<string, number[]>>();
/** Every place on the path in range where a mine could lie, from the core to the nest. */
function placesOf(game: Game, at: Point, range: number) {
  const { map } = game.mission;
  let known = places.get(map);
  if (!known) places.set(map, (known = new Map()));
  const key = `${at.x}-${at.y}-${range}`;
  let list = known.get(key);
  if (!list) {
    list = coverage(map, at, range).flatMap(([a, b]) => Array.from({ length: Math.floor((b - a) / 0.15) + 1 }, (_, i) => b - i * 0.15)).filter((d) => d > 1 && d < pathLength(map) - APART);
    known.set(key, list.sort((a, b) => b - a));
  }
  return list;
}

/** Where a tower lays its next mine: as far as possible from all others, so they spread over the path. Nothing when it may not lay more. */
export function placeFor(game: Game, tower: Tower, range: number, count: number): number | undefined {
  const mines = game.state.traps.filter((t) => t.kind === "mine");
  if (mines.filter((m) => m.tower === tower.id).length >= count) return;
  let best: number | undefined;
  let room = APART;
  for (const d of placesOf(game, tower, range)) {
    const free = mines.reduce((min, m) => Math.min(min, Math.abs(m.distance - d)), 3);
    if (free > room + 1e-9) [best, room] = [d, free];
  }
  return best;
}

export function lay(game: Game, tower: Tower, distance: number) {
  game.state.traps.push({ id: game.state.nextId++, tower: tower.id, kind: "mine", distance, arm: THROW, charged: tower.charged });
  tower.aim = pointAt(game.mission.map, distance);
  game.emit({ type: "lay", tower: tower.id, to: tower.aim });
}

export function leaveCloud(game: Game, tower: Tower, stats: TowerLevel, spec: Spec<"cloud">, target: Alien) {
  const to = pointAt(game.mission.map, target.distance);
  const trap: Trap = { id: game.state.nextId++, tower: tower.id, kind: "cloud", distance: target.distance, arm: 0, left: spec.duration, radius: spec.radius, dps: spec.dps };
  game.state.traps.push(trap);
  game.emit({ type: "cloud", tower: tower.id, to, radius: spec.radius, time: spec.duration });
  for (const alien of inside(game, trap)) strike(game, tower, alien, stats.damage);
}

const GROUND: Layer[] = ["ground"];
const walkers = (game: Game) => game.state.aliens.filter((a) => canHit(GROUND, a));
const inside = (game: Game, { distance, radius }: Extract<Trap, { kind: "cloud" }>) => {
  const { map } = game.mission;
  const at = pointAt(map, distance);
  return walkers(game).filter((a) => dist(at, pointAt(map, a.distance)) <= radius);
};

export function moveTraps(game: Game, dt: number) {
  const s = game.state;
  const { map } = game.mission;
  if (!s.traps.length) return;
  const gone = new Set<Trap>();
  for (const trap of s.traps) {
    if (trap.arm > 0) {
      trap.arm -= dt;
      continue;
    }
    const tower = s.towers.find((t) => t.id === trap.tower);
    // The shot that made it decides whether it stuns, not the tower's latest one.
    const maker = tower && { ...tower, charged: trap.charged };
    if (trap.kind === "blade") {
      const from = trap.distance;
      const step = Math.min(trap.roll, from, ROLL_SPEED * dt);
      trap.distance -= step;
      trap.roll -= step;
      const met = walkers(game)
        .filter((a) => !trap.cut.includes(a.id) && a.distance <= from + reach(a) && a.distance >= trap.distance - reach(a))
        .sort((a, b) => b.distance - a.distance || a.id - b.id);
      for (const alien of met) {
        if (!trap.count) break;
        trap.cut.push(alien.id);
        // Bosses are so large that a blade cuts them twice.
        for (let i = ALIENS[alien.kind].phases ? 2 : 1; i && trap.count; i--) {
          trap.count--;
          game.emit({ type: "cut", at: pointAt(map, trap.distance), broken: !trap.count });
          if (maker) strike(game, maker, alien, trap.damage);
        }
      }
      if (!trap.count || trap.roll <= 0 || trap.distance <= 0 || !tower) gone.add(trap);
    } else if (trap.kind === "mine") {
      if (!tower || !maker || !s.aliens.some((a) => Math.abs(a.distance - trap.distance) <= STEP_ON && canHit(GROUND, a))) continue;
      gone.add(trap);
      const { damage, attack } = statsOf(game, tower);
      blast(game, { at: pointAt(map, trap.distance), radius: (attack as Spec<"mines">).radius, amount: damage, type: TOWERS[tower.kind].type!, source: tower.id }, maker);
    } else {
      for (const alien of inside(game, trap)) {
        if (maker) infect(game.mission, { ...maker, charged: false }, alien);
        // It goes on burning for a moment outside of the cloud.
        if (!alien.acid || alien.acid.dps <= trap.dps) alien.acid = { dps: trap.dps, left: 0.8, source: trap.tower };
      }
      if ((trap.left -= dt) <= 0) gone.add(trap);
    }
  }
  if (gone.size) s.traps = s.traps.filter((t) => !gone.has(t));
}
const reach = (alien: Alien) => ALIENS[alien.kind].size + 0.12;
