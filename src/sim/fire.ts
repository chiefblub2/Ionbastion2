import { ALIENS } from "../content/aliens";
import { TOWERS } from "../content/towers";
import { burn, relay } from "./grid";
import { statsOf } from "./stats";
import { canHit, layerOf } from "./alien";
import { count, pick } from "./aim";
import { callersOf, hardshipOf } from "./aliens";
import { around, strike } from "./combat";
import { command, hasDrones } from "./drones";
import type { Game } from "./game";
import { hold, infect, swarmChill } from "./mutation";
import { dist, pointAt } from "./path";
import { countDown } from "./timer";
import { hasRobots, lead } from "./troops";
import { lay, leaveCloud, placeFor, throwBlade } from "./traps";
import type { Alien, Attack, Point, Tower, TowerLevel } from "./types";

export function attack(game: Game, dt: number) {
  const s = game.state;
  const map = game.mission.map;
  const at = (alien: Alien) => pointAt(map, alien.distance);
  const callers = callersOf(game);
  for (const tower of s.towers) {
    const { cold, dust } = hardshipOf(game, tower, callers);
    for (const what of ["cold", "dust"] as const) if (tower[what] && (tower[what].left -= dt) <= 0) tower[what] = undefined;
    if (tower.stunned) {
      tower.stunned -= dt;
      if (tower.stunned <= 0) tower.stunned = undefined;
      continue;
    }
    // Cold lets time pass slower for a tower, whatever it counts.
    const pass = dt * (1 - cold);
    tower.cooldown = countDown(tower.cooldown, pass);
    const { attack: sort } = TOWERS[tower.kind].levels[0];
    const flight = hasDrones(sort) || hasRobots(sort);
    // A gate loads all the time, also in the pause after a shock.
    if (tower.cooldown > 0 && !flight && !tower.charge) continue;
    const own = statsOf(game, tower);
    const stats = dust ? { ...own, range: own.range * (1 - dust) } : own;
    if (hasDrones(stats.attack)) {
      command(game, tower, stats, stats.attack, dt, pass);
      continue;
    }
    if (hasRobots(stats.attack)) {
      lead(game, tower, stats, stats.attack, dt, pass);
      continue;
    }
    const min = stats.attack.kind === "shell" ? stats.attack.minRange : 0;
    // Mines need no target, only a free place on the path.
    if (stats.attack.kind === "mines") {
      const most = stats.attack.count;
      if (placeFor(game, tower, stats.range, most) === undefined) {
        // Everything is full: look again in a moment.
        tower.cooldown = 0.5;
        continue;
      }
      tower.cooldown += stats.interval;
      count(game, tower, () => {
        const place = placeFor(game, tower, stats.range, most);
        if (place !== undefined) lay(game, tower, place);
      });
      continue;
    }
    if (stats.attack.kind === "gate" && (!load(tower, stats, pass) || tower.cooldown > 0)) continue;
    const wants = WANTS[stats.attack.kind] as ((a: Alien, s: Attack) => boolean) | undefined;
    const target = pick(game, tower, TOWERS[tower.kind].targets, stats.range, at, wants && ((a) => wants(a, stats.attack)), min);
    if (!target) continue;
    tower.cooldown += stats.attack.kind === "gate" ? GATE_PACE : stats.interval;
    tower.aim = at(target);
    // A shot repeated by a relic costs no charge.
    if (stats.attack.kind === "gate") (tower.charge ??= { left: stats.attack.count, next: stats.interval }).left--;
    count(game, tower, () => fire(game, tower, stats, target, at));
  }
}

/** Aliens a kind of attack leaves out because it would do nothing to them. */
const WANTS: { [K in Attack["kind"]]?: (alien: Alien, spec: Extract<Attack, { kind: K }>) => boolean } = {
  cloud: (a, spec) => !a.acid || a.acid.dps < spec.dps,
  harpoon: (a) => !a.down,
};

/** Seconds between two shocks of a gate that has charges left. */
const GATE_PACE = 0.2;
/** Loads a gate; whether it has a charge. */
function load(tower: Tower, { interval, attack }: TowerLevel, dt: number) {
  const { charge } = tower;
  if (!charge) return true;
  charge.next -= dt;
  if (charge.next <= 0) {
    charge.left++;
    charge.next += interval;
  }
  if (attack.kind === "gate" && charge.left >= attack.count) tower.charge = undefined;
  return charge.left > 0;
}

type Fire = { [K in Attack["kind"]]: (game: Game, tower: Tower, stats: TowerLevel, spec: Extract<Attack, { kind: K }>, target: Alien, at: (a: Alien) => Point) => void };

function spray(game: Game, tower: Tower, stats: TowerLevel, spec: { radius: number; dps: number; duration: number }, target: Alien, at: (a: Alien) => Point) {
  const to = at(target);
  game.emit({ type: "spray", tower: tower.id, to, radius: spec.radius, alien: target.id });
  for (const alien of around(game, tower, to, spec.radius, at)) {
    strike(game, tower, alien, stats.damage);
    // The stronger acid stays; an equal one starts over.
    if (!alien.acid || alien.acid.dps <= spec.dps) alien.acid = { dps: spec.dps, left: spec.duration, source: tower.id };
  }
}
function burst(game: Game, tower: Tower, stats: TowerLevel, spec: { radius: number }, target: Alien, at: (a: Alien) => Point) {
  const to = at(target);
  game.emit({ type: "burst", tower: tower.id, to, radius: spec.radius, alien: target.id });
  for (const alien of around(game, tower, to, spec.radius, at)) strike(game, tower, alien, stats.damage);
}
function chill(game: Game, tower: Tower, stats: TowerLevel, spec: { factor: number; duration: number; expose: number }, _target: Alien, at: (a: Alien) => Point) {
  game.emit({ type: "frost", tower: tower.id, radius: stats.range });
  for (const alien of around(game, tower, tower, stats.range, at)) {
    hold(game.mission, alien, spec);
    infect(game.mission, tower, alien);
  }
}

const FIRE: Fire = {
  rail(game, tower, stats, spec, target, at) {
    const from = { x: tower.x, y: tower.y };
    const hits = [target, ...behind(from, at(target), target, game.state.aliens.filter((a) => canHit(TOWERS[tower.kind].targets, a)), at).slice(0, spec.pierce)];
    game.emit({ type: "rail", tower: tower.id, from, to: at(hits.at(-1)!), hits: hits.map((a) => a.id) });
    for (const hit of hits) strike(game, tower, hit, stats.damage);
  },
  shell(game, tower, stats, spec, target, at) {
    // Aliens cannot leave the path, so the shell leads its target along it. Two rounds settle the flight time.
    const from = { x: tower.x, y: tower.y };
    const speed = ALIENS[target.kind].speed * target.pace;
    let to = at(target);
    let flight = 0;
    for (let i = 0; i < 2; i++) {
      flight = 0.35 + dist(from, to) / spec.speed;
      to = pointAt(game.mission.map, target.distance + speed * flight);
    }
    tower.aim = to;
    game.state.shells.push({ id: game.state.nextId++, tower: tower.id, from, to, time: 0, flight, damage: stats.damage, type: TOWERS[tower.kind].type!, radius: spec.radius, charged: tower.charged });
    game.emit({ type: "launch", tower: tower.id, to });
  },
  chain(game, tower, stats, spec, target, at) {
    const hits = [target];
    while (hits.length <= spec.jumps) {
      const last = at(hits.at(-1)!);
      const next = game.state.aliens
        .filter((a) => canHit(TOWERS[tower.kind].targets, a) && !hits.includes(a) && dist(last, at(a)) <= spec.reach)
        .sort((a, b) => dist(last, at(a)) - dist(last, at(b)) || a.id - b.id)[0];
      if (!next) break;
      hits.push(next);
    }
    game.emit({ type: "arc", tower: tower.id, hits: hits.map((a) => a.id) });
    let amount = stats.damage;
    for (const hit of hits) {
      strike(game, tower, hit, amount);
      amount *= spec.falloff;
    }
  },
  spray,
  burst,
  frost: chill,
  saw: throwBlade,
  gate(game, tower, stats, _spec, target) {
    game.emit({ type: "arc", tower: tower.id, hits: [target.id] });
    strike(game, tower, target, stats.damage);
  },
  cloud: leaveCloud,
  harpoon(game, tower, stats, spec, target, at) {
    const to = at(target);
    game.emit({ type: "harpoon", tower: tower.id, to, alien: target.id, radius: spec.radius });
    for (const alien of around(game, tower, to, spec.radius, at)) {
      if (layerOf(alien) !== "air" && !alien.down) continue;
      // A longer net is never cut short.
      if ((alien.down?.left ?? 0) < spec.duration) alien.down = { left: spec.duration, time: spec.duration };
      strike(game, tower, alien, stats.damage);
    }
  },
  pull(game, tower, stats, spec, _target, at) {
    const near = around(game, tower, tower, stats.range, at);
    for (const alien of near) {
      hold(game.mission, alien, spec);
      infect(game.mission, tower, alien);
    }
    const caught = near.filter((a) => !a.drag);
    game.emit({ type: "pull", tower: tower.id, radius: stats.range, aliens: caught.map((a) => a.id) });
    for (const alien of caught) {
      // Bosses are too heavy to be moved far.
      alien.drag = { left: spec.pull * swarmChill(game.mission.swarm) * (ALIENS[alien.kind].phases ? 0.2 : 1), until: alien.distance + PULL_AGAIN };
    }
  },
  pulse(game, tower, stats, _spec, target, at) {
    game.emit({ type: "pulse", tower: tower.id, to: at(target), alien: target.id });
    strike(game, tower, target, stats.damage);
  },
  beam: burn,
  relay,
  pump: spray,
  volley(game, tower, stats, spec, target, at) {
    const marks = [target];
    // Those its other bursts do not reach first, then anyone.
    for (const far of [true, false]) {
      while (marks.length <= (tower.links?.length ?? 0)) {
        const next = pick(game, tower, TOWERS[tower.kind].targets, stats.range, at, (a) => !marks.includes(a) && (!far || marks.every((m) => dist(at(m), at(a)) > spec.radius)));
        if (!next) break;
        marks.push(next);
      }
    }
    for (const mark of marks) burst(game, tower, stats, spec, mark, at);
  },
  stasis: chill,
  // Handled before a target is looked for.
  mines() {},
  strafe() {},
  bombs() {},
  clamp() {},
  douse() {},
  tow() {},
  // Robots fight on their own, see `lead`.
  rifle() {},
  flame() {},
  baton() {},
  crawl() {},
  jet() {},
  guard() {},
};
/** Cells an alien must get beyond the point where it was caught before any tower drags it again, so none is held for ever. */
const PULL_AGAIN = 1.2;

function fire<K extends Attack["kind"]>(game: Game, tower: Tower, stats: TowerLevel, target: Alien, at: (a: Alien) => Point) {
  const spec = stats.attack as Extract<Attack, { kind: K }>;
  (FIRE[spec.kind as K] as Fire[K])(game, tower, stats, spec, target, at);
}

/** Aliens close to the line of a rail shot beyond its target, nearest first. */
function behind(from: Point, to: Point, target: Alien, aliens: Alien[], at: (alien: Alien) => Point) {
  const length = dist(from, to) || 1;
  const dir = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  return aliens
    .filter((a) => a !== target)
    .map((alien) => {
      const p = at(alien);
      const along = (p.x - from.x) * dir.x + (p.y - from.y) * dir.y;
      const off = Math.abs((p.x - from.x) * dir.y - (p.y - from.y) * dir.x);
      return { alien, along, off };
    })
    .filter((h) => h.along > length && h.along < length + 2 && h.off < ALIENS[h.alien.kind].size + 0.1)
    .sort((a, b) => a.along - b.along || a.alien.id - b.alien.id)
    .map((h) => h.alien);
}
