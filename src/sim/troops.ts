import { ALIENS } from "../content/aliens";
import { TOWERS } from "../content/towers";
import { statsOf } from "./stats";
import { canHit, layerOf } from "./alien";
import { rankBelow, ranksOf } from "./aliens";
import { count, pick } from "./aim";
import { around, strike } from "./combat";
import type { Game } from "./game";
import { RECOVERY, hold, infect, swarmChill } from "./mutation";
import { coverage, dist, pathLength, pointAt } from "./path";
import { countDown } from "./timer";
import type { Alien, Attack, Layer, Point, Robot, Tower, TowerLevel } from "./types";

/** The attacks that send robots. */
export type Squad = Extract<Attack, { robots: number }>;
type Spec<K extends Squad["kind"]> = Extract<Squad, { kind: K }>;
export const hasRobots = (attack: Attack): attack is Squad => "robots" in attack;

/** Cells per second a robot walks, and seconds between two that leave the same tower at the start of a wave. */
const WALK = 1.7;
const LAUNCH = 0.4;
/** Cells between the posts of two robots, and between a post and either end of the path. */
const APART = 0.45;
/** Seconds an alien stays in a fight before it breaks through, and cells it walks until a robot can hold it again. */
export const PATIENCE = 6;
const BREAK = 1.2;

/** Damage per second an alien does to the robot that holds it: the more it would hurt the core, the more. */
const forceOf = (alien: Pick<Alien, "kind">) => 3 + 3 * ALIENS[alien.kind].leak;
/** How far in front of a robot an alien stops. */
const reachOf = (alien: Alien) => ALIENS[alien.kind].size + 0.16;

/** Where a robot is: on its way from the tower to its post, or on the path. */
export function placeOf(game: Game, robot: Robot, tower: Point | undefined = game.state.towers.find((t) => t.id === robot.tower)): Point {
  const at = pointAt(game.mission.map, robot.distance);
  if (!robot.way || !tower) return at;
  return { x: at.x + (tower.x - at.x) * robot.way, y: at.y + (tower.y - at.y) * robot.way };
}

/** The place on the path closest to the tower that no other robot has; when all are taken they stand closer together. */
function postFor(game: Game, tower: Tower, range: number) {
  const { map } = game.mission;
  const taken = game.state.robots.map((r) => r.post);
  const spots = coverage(map, tower, range).flatMap(([a, b]) => {
    const [from, to] = [Math.max(a, 1), Math.min(b, pathLength(map) - APART)];
    return Array.from({ length: Math.max(0, Math.floor((to - from) / 0.15) + 1) }, (_, i) => ({ post: to - i * 0.15, from, to }));
  });
  for (const apart of [APART, APART / 2, 0]) {
    let best: ((typeof spots)[number] & { d: number }) | undefined;
    for (const spot of spots) {
      const d = dist(tower, pointAt(map, spot.post));
      if ((!best || d < best.d - 1e-9) && taken.every((t) => Math.abs(t - spot.post) >= apart - 1e-9)) best = { ...spot, d };
    }
    if (best) return best;
  }
}

/** How far a robot may walk from its post: as far as its tower reaches, also after an upgrade. */
export function patrol(game: Game, robot: Robot, tower: Tower) {
  const { map } = game.mission;
  const span = coverage(map, tower, statsOf(game, tower).range).find(([a, b]) => robot.post > a - 1e-6 && robot.post < b + 1e-6);
  if (span) [robot.from, robot.to] = [Math.max(span[0], 1), Math.min(span[1], pathLength(map) - APART)];
}

/** Everything a tower with robots does in a tick. `pass`: its own time, slower in the cold. */
export function lead(game: Game, tower: Tower, stats: TowerLevel, spec: Squad, dt: number, pass: number) {
  const s = game.state;
  const { map } = game.mission;
  const { targets } = TOWERS[tower.kind];
  const mine = s.robots.filter((r) => r.tower === tower.id);
  if (mine.length < spec.robots && tower.cooldown <= 0) {
    const place = postFor(game, tower, stats.range);
    if (!place) tower.cooldown = 1;
    else {
      const { post, from, to } = place;
      const slot = [0, 1, 2, 3, 4, 5].find((n) => !mine.some((r) => r.slot === n))!;
      const robot: Robot = { id: s.nextId++, tower: tower.id, slot, post, from, to, distance: post, way: 1, hurt: 0, wait: 0, hits: undefined };
      patrol(game, robot, tower);
      s.robots.push(robot);
      mine.push(robot);
      if (tower.lost && !--tower.lost) tower.lost = undefined;
      tower.cooldown = tower.lost ? spec.rebuild : LAUNCH;
      game.emit({ type: "deploy", tower: tower.id, robot: robot.id });
    }
  }

  for (const robot of mine) {
    robot.wait = countDown(robot.wait, pass);
    if (robot.way) {
      const long = dist(tower, pointAt(map, robot.distance));
      robot.way = Math.max(0, robot.way - (WALK * dt) / Math.max(0.1, long));
      if (robot.way) continue;
      robot.way = undefined;
    }
    const here = pointAt(map, robot.distance);
    const at = (a: Alien) => pointAt(map, a.distance);
    /** The oldest alien it holds, the next one that comes, and a boss on the way. */
    const ranks = ranksOf(game);
    let held: Alien | undefined;
    for (const a of ranks.held.get(robot.id) ?? []) if ((!held || a.id < held.id) && canHit(targets, a)) held = a;
    const comes = (a: Alien) => layerOf(a) === targets[0] && canHit(targets, a);
    let next: Alien | undefined;
    for (let i = rankBelow(ranks.line, robot.distance + 0.2); !next && ranks.line[i]?.distance > robot.from - 1.5; i++) if (comes(ranks.line[i])) next = ranks.line[i];
    const boss = ranks.bosses.find((a) => {
      const ahead = robot.distance - a.distance;
      return ahead > 0 && ahead < Math.max(spec.reach, 1.2) + ALIENS[a.kind].size && comes(a);
    });
    // It fights whoever it holds, then whoever is close enough.
    const inReach = (a: Alien) => dist(here, at(a)) <= spec.reach + ALIENS[a.kind].size;
    // Only asked for when it could change what the robot does.
    const target = held ?? (robot.wait > 0 && (boss || !next) ? undefined : pick(game, tower, targets, stats.range + spec.reach, at, inReach));
    if (!held) {
      // Towards the next alien that comes, never further than the tower's range; otherwise back to its post.
      // It falls back in front of a boss and keeps firing for as long as the tower's range allows.
      const goal = boss
        ? Math.min(robot.to, Math.max(robot.distance, boss.distance + ALIENS[boss.kind].size + spec.reach * 0.7))
        : next
        ? Math.max(robot.from, Math.min(robot.to, next.distance + reachOf(next)))
        : robot.post;
      const way = goal - robot.distance;
      if (boss || !target || !next) robot.distance += Math.max(-WALK * pass, Math.min(WALK * pass, way));
    }
    if (!target || robot.wait > 0) continue;
    robot.wait += stats.interval;
    count(game, tower, () => act(game, tower, stats, spec, robot, target));
  }
}

type Act = { [K in Squad["kind"]]: (game: Game, tower: Tower, stats: TowerLevel, spec: Spec<K>, robot: Robot, target: Alien) => void };
const ACT: Act = {
  rifle: (game, tower, stats, _spec, _robot, target) => strike(game, tower, target, stats.damage),
  flame(game, tower, stats, spec, _robot, target) {
    for (const alien of near(game, tower, target, spec.radius)) strike(game, tower, alien, stats.damage);
  },
  baton(game, tower, stats, spec, robot, target) {
    robot.hits = (robot.hits ?? 0) + 1;
    strike(game, tower, target, stats.damage);
    if (robot.hits % spec.every || target.hp <= 0 || target.stun) return;
    target.stun = { left: spec.time * swarmChill(game.mission.swarm) * (ALIENS[target.kind].phases ? 0.3 : 1), rest: RECOVERY };
  },
  crawl(game, tower, stats, spec, _robot, target) {
    strike(game, tower, target, stats.damage);
    corrode(target, spec, tower);
  },
  jet(game, tower, stats, spec, _robot, target) {
    for (const alien of near(game, tower, target, spec.radius)) strike(game, tower, alien, stats.damage);
  },
  guard(game, tower, _stats, spec, robot) {
    for (const alien of around(game, tower, pointAt(game.mission.map, robot.distance), spec.radius, (a) => pointAt(game.mission.map, a.distance))) {
      hold(game.mission, alien, spec);
      infect(game.mission, tower, alien);
    }
  },
};
const near = (game: Game, tower: Tower, target: Alien, radius: number) => around(game, tower, pointAt(game.mission.map, target.distance), radius, (a) => pointAt(game.mission.map, a.distance));
const corrode = (alien: Alien, { dps, duration }: Spec<"crawl">, tower: Tower) => {
  if (!alien.acid || alien.acid.dps <= dps) alien.acid = { dps, left: duration, source: tower.id };
};

function act(game: Game, tower: Tower, stats: TowerLevel, spec: Squad, robot: Robot, target: Alien) {
  const { map } = game.mission;
  game.emit({ type: "robot", tower: tower.id, robot: robot.id, at: pointAt(map, robot.distance), to: pointAt(map, target.distance), alien: target.id, radius: "radius" in spec ? spec.radius : 0 });
  (ACT[spec.kind] as (g: Game, t: Tower, s: TowerLevel, a: Squad, r: Robot, x: Alien) => void)(game, tower, stats, spec, robot, target);
}

/** A robot falls; its tower builds a new one. Whoever it held walks on. */
function fall(game: Game, robot: Robot, tower: Tower, stats: TowerLevel, spec: Squad) {
  const s = game.state;
  const at = pointAt(game.mission.map, robot.distance);
  s.robots = s.robots.filter((r) => r !== robot);
  for (const alien of s.aliens) if (alien.held?.by === robot.id) release(alien);
  if (!tower.lost) tower.cooldown = spec.rebuild;
  tower.lost = (tower.lost ?? 0) + 1;
  game.emit({ type: "wreck", tower: tower.id, robot: robot.id, at, radius: spec.kind === "crawl" ? spec.radius : 0 });
  if (spec.kind !== "crawl") return;
  for (const alien of around(game, tower, at, spec.radius, (a) => pointAt(game.mission.map, a.distance))) {
    // Its last breath counts as no shot, so it never stuns.
    strike(game, { ...tower, charged: false }, alien, stats.damage * spec.burst);
    corrode(alien, spec, tower);
  }
}
function release(alien: Alien) {
  alien.held = undefined;
  alien.free = alien.distance + BREAK;
}

/** Whether a robot stops an alien that is about to walk `step` cells. Bosses walk through robots and destroy them. */
export function stopped(game: Game, alien: Alien, step: number, dt: number, squads: Squads) {
  const s = game.state;
  if (alien.free !== undefined && alien.distance >= alien.free) alien.free = undefined;
  const layer = layerOf(alien);
  const boss = !!ALIENS[alien.kind].phases;
  const reach = reachOf(alien) + 1e-9;
  for (const robot of standingNear(s.robots, alien.distance, reach + step, squads)) {
    const gap = robot.distance - alien.distance;
    if (gap < 0 || gap - step > reach || robot.way || (alien.held && alien.held.by !== robot.id)) continue;
    const squad = squads.of.get(robot.tower);
    if (!squad || squad.layer !== layer) continue;
    if (boss) {
      if (gap < ALIENS[alien.kind].size) fall(game, robot, squad.tower, squad.stats, squad.spec);
      continue;
    }
    if (!alien.held) {
      if (alien.free !== undefined || s.aliens.filter((a) => a.held?.by === robot.id && a.hp > 0).length >= squad.spec.holds) continue;
      alien.held = { by: robot.id, left: PATIENCE };
    }
    alien.held.left -= dt;
    robot.hurt += forceOf(alien) * dt;
    if (robot.hurt >= squad.spec.hp) fall(game, robot, squad.tower, squad.stats, squad.spec);
    else if (alien.held.left <= 0) release(alien);
    return true;
  }
  // The robot has walked off, or was sold.
  if (alien.held) alien.held = undefined;
  return false;
}

/** The robots on the path between `from` and `far` cells further, in the order they came; a few too many are fine. No robot walks while aliens do. */
function standingNear(robots: Robot[], from: number, far: number, squads: Squads) {
  // One that falls leaves a new list.
  if (squads.robots !== robots) {
    squads.robots = robots;
    squads.cells = [];
    robots.forEach((robot, order) => robot.way || (squads.cells[Math.floor(robot.distance)] ??= []).push({ robot, order }));
  }
  const near = [];
  for (let cell = Math.floor(from); cell <= from + far; cell++) if (squads.cells[cell]) near.push(...squads.cells[cell]);
  return near.sort((a, b) => a.order - b.order).map((n) => n.robot);
}

/** What `stopped` needs to know about every tower with robots, once per tick. */
export interface Squads {
  of: Map<number, Unit>;
  robots?: Robot[];
  /** Who stands on which cell of the path. */
  cells: { robot: Robot; order: number }[][];
}
type Unit = { tower: Tower; stats: TowerLevel; spec: Squad; /** Of the aliens its robots hold. */ layer: Layer };
export function squadsOf(game: Game): Squads {
  const all: Squads = { of: new Map(), cells: [] };
  if (!game.state.robots.length) return all;
  for (const tower of game.state.towers) {
    if (!hasRobots(TOWERS[tower.kind].levels[0].attack)) continue;
    const own = statsOf(game, tower);
    all.of.set(tower.id, { tower, stats: own, spec: own.attack as Squad, layer: TOWERS[tower.kind].targets[0] });
  }
  return all;
}

/** After a wave everyone is repaired, and those lost are back at the start of the next one. */
export function rally(game: Game) {
  for (const robot of game.state.robots) {
    robot.hurt = 0;
    robot.wait = 0;
    robot.distance = robot.post;
    robot.way = undefined;
  }
  for (const tower of game.state.towers) {
    if (!tower.lost) continue;
    tower.lost = undefined;
    tower.cooldown = 0;
  }
}
