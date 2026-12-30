import { TOWERS } from "../content/towers";
import { canHit } from "./alien";
import { count, pick } from "./aim";
import { around, strike } from "./combat";
import type { Game } from "./game";
import { hold, infect } from "./mutation";
import { dist, pathLength, pointAt } from "./path";
import { countDown } from "./timer";
import type { Alien, Attack, Drone, Point, Tower, TowerLevel } from "./types";

/** The attacks that send drones. */
export type Flight = Extract<Attack, { drones: number }>;
type Spec<K extends Flight["kind"]> = Extract<Flight, { kind: K }>;
export const hasDrones = (attack: Attack): attack is Flight => "drones" in attack;

/** Seconds between two drones that leave the same tower. */
const LAUNCH = 0.35;
/** Cells between a drone and what it works on, and between two bombs. */
const NEAR = 0.7;
const BOMBS_APART = 0.5;
/** Seconds a bomb falls. */
const FALL = 0.35;

const place = (game: Game) => (alien: Alien) => pointAt(game.mission.map, alien.distance);

/** Moves a drone towards a point; whether it is closer than `near` then. */
function fly(drone: Drone, to: Point, step: number, near: number) {
  const d = dist(drone, to);
  const go = Math.min(step, Math.max(0, d - near * 0.6));
  if (d > 0) {
    drone.x += ((to.x - drone.x) / d) * go;
    drone.y += ((to.y - drone.y) / d) * go;
  }
  return d - go <= near;
}

/** Whether an alien is worth a drone's way; the others would gain nothing from it. */
const WANTS: { [K in Flight["kind"]]?: (alien: Alien, spec: Spec<K>) => boolean } = {
  // A little acid left means it is time to come back.
  douse: (a, spec) => !a.acid || a.acid.dps < spec.dps || a.acid.left < 0.8,
};

/** Everything a tower with drones does in a tick. `pass`: its own time, slower in the cold. */
export function command(game: Game, tower: Tower, stats: TowerLevel, spec: Flight, dt: number, pass: number) {
  const s = game.state;
  const at = place(game);
  const { targets } = TOWERS[tower.kind];
  const mine = s.drones.filter((d) => d.tower === tower.id);
  /** What a drone goes for: something no other drone of this tower has, if there is anything. */
  const choose = (drone?: Drone) => {
    const taken = mine.flatMap((d) => (d !== drone && d.target !== undefined ? [d.target] : []));
    const wants = (a: Alien) => (WANTS[spec.kind] as ((a: Alien, s: Flight) => boolean) | undefined)?.(a, spec) !== false;
    return (SPREAD.has(spec.kind) && pick(game, tower, targets, stats.range, at, (a) => wants(a) && !taken.includes(a.id)))
      || pick(game, tower, targets, stats.range, at, wants)
      || pick(game, tower, targets, stats.range, at);
  };

  if (mine.length < spec.drones && tower.cooldown <= 0) {
    const target = choose();
    if (target) {
      const slot = [0, 1, 2, 3, 4, 5].find((n) => !mine.some((d) => d.slot === n))!;
      const drone: Drone = { id: s.nextId++, tower: tower.id, slot, x: tower.x, y: tower.y, wait: 0, target: target.id, streak: undefined, run: undefined };
      if (spec.kind === "bombs") drone.run = { left: spec.count };
      s.drones.push(drone);
      mine.push(drone);
      // A bomber loads again before the next one starts; the others only keep their distance.
      tower.cooldown += spec.kind === "bombs" ? stats.interval : LAUNCH;
      game.emit({ type: "takeoff", tower: tower.id });
    }
  }

  const gone = new Set<Drone>();
  for (const drone of mine) {
    // Cold does not slow a flight, so it must not spread the bombs either.
    drone.wait = countDown(drone.wait, drone.run?.at === undefined ? pass : dt);
    const step = spec.speed * dt;
    if (drone.run && drone.run.at !== undefined) {
      bombRun(game, tower, stats, spec as Spec<"bombs">, drone, step);
      continue;
    }
    let target = s.aliens.find((a) => a.id === drone.target);
    if (target && (!canHit(targets, target) || dist(tower, at(target)) > stats.range + 0.3)) target = undefined;
    if (!target && (!drone.run || drone.run.left)) target = choose(drone);
    if (target?.id !== drone.target) {
      drone.streak = undefined;
      if (target) drone.target = target.id;
      else drone.target = undefined;
    }
    if (!target) {
      if (fly(drone, tower, step, 0.05)) gone.add(drone);
      continue;
    }
    const there = fly(drone, at(target), step, spec.kind === "bombs" ? 0.25 : NEAR);
    if (!there || drone.wait > 0) continue;
    if (drone.run) {
      // It turns towards the nest a little ahead of its target and flies against the stream.
      drone.run.at = Math.min(pathLength(game.mission.map), target.distance + 0.3);
      continue;
    }
    drone.wait += stats.interval;
    const aim = target;
    count(game, tower, () => act(game, tower, stats, spec, drone, aim));
  }
  if (gone.size) s.drones = s.drones.filter((d) => !gone.has(d));
}

/** Drones that each look for a target of their own. */
const SPREAD = new Set<Flight["kind"]>(["clamp", "douse", "tow", "bombs"]);

function bombRun(game: Game, tower: Tower, stats: TowerLevel, spec: Spec<"bombs">, drone: Drone, step: number) {
  const run = drone.run!;
  const { map } = game.mission;
  if (drone.wait <= 0 && run.left > 0) {
    run.left--;
    drone.wait = BOMBS_APART / spec.speed;
    count(game, tower, () => {
      const to = pointAt(map, run.at!);
      game.state.shells.push({
        id: game.state.nextId++, tower: tower.id, from: { x: drone.x, y: drone.y }, to, time: 0, flight: FALL, damage: stats.damage,
        type: TOWERS[tower.kind].type!, radius: spec.radius, charged: tower.charged, bomb: true,
      });
      game.emit({ type: "drone", tower: tower.id, drone: drone.id, at: { x: drone.x, y: drone.y }, to, radius: spec.radius });
    });
  }
  run.at = Math.max(0, run.at! - step);
  const to = pointAt(map, run.at);
  drone.x = to.x;
  drone.y = to.y;
  if (run.left && run.at > 0) return;
  // Empty: home, without looking for anything on the way.
  run.left = 0;
  run.at = undefined;
  drone.target = undefined;
}

type Act = { [K in Exclude<Flight["kind"], "bombs">]: (game: Game, tower: Tower, stats: TowerLevel, spec: Spec<K>, drone: Drone, target: Alien) => void };
const ACT: Act = {
  strafe(game, tower, stats, spec, _drone, target) {
    if (!spec.radius) return strike(game, tower, target, stats.damage);
    for (const alien of around(game, tower, place(game)(target), spec.radius, place(game))) strike(game, tower, alien, stats.damage);
  },
  clamp(game, tower, stats, spec, drone, target) {
    const streak = drone.streak ?? 0;
    strike(game, tower, target, stats.damage * (1 + Math.min(spec.most, streak * spec.ramp)));
    drone.streak = streak + 1;
  },
  douse(game, tower, stats, spec, drone, target) {
    // On to the next one.
    drone.target = undefined;
    for (const alien of around(game, tower, place(game)(target), spec.radius, place(game))) {
      strike(game, tower, alien, stats.damage);
      if (!alien.acid || alien.acid.dps <= spec.dps) alien.acid = { dps: spec.dps, left: spec.duration, source: tower.id };
    }
  },
  tow(game, tower, _stats, spec, _drone, target) {
    for (const alien of around(game, tower, place(game)(target), spec.radius, place(game))) {
      hold(game.mission, alien, spec);
      infect(game.mission, tower, alien);
    }
  },
};

function act(game: Game, tower: Tower, stats: TowerLevel, spec: Flight, drone: Drone, target: Alien) {
  if (spec.kind === "bombs") return;
  game.emit({ type: "drone", tower: tower.id, drone: drone.id, at: { x: drone.x, y: drone.y }, to: place(game)(target), alien: target.id, radius: "radius" in spec ? spec.radius : 0 });
  (ACT[spec.kind] as (g: Game, t: Tower, s: TowerLevel, a: Flight, d: Drone, x: Alien) => void)(game, tower, stats, spec, drone, target);
}
