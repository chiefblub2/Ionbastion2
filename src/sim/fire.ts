import { ALIENS } from "../content/aliens";
import { TOWERS } from "../content/towers";
import { canHit } from "./aliens";
import { around, strike, towerStats } from "./combat";
import type { Game } from "./game";
import { graftsOf, infect, swarmChill } from "./mutation";
import { dist, pointAt } from "./path";
import { lay, leaveCloud, placeFor, throwBlade } from "./traps";
import type { Alien, Attack, Point, Tower, TowerLevel } from "./types";

/** Order of preference; ties go to the alien further along, then to the older one. */
function better(tower: Tower, a: Alien, b: Alien, at: (alien: Alien) => Point) {
  let d = 0;
  if (tower.priority === "last") d = b.distance - a.distance;
  else if (tower.priority === "strong") d = a.hp - b.hp;
  else if (tower.priority === "close") d = dist(tower, at(b)) - dist(tower, at(a));
  return (d || a.distance - b.distance || b.id - a.id) > 0;
}

export function attack(game: Game, dt: number) {
  const s = game.state;
  const map = game.mission.map;
  const at = (alien: Alien) => pointAt(map, alien.distance);
  for (const tower of s.towers) {
    if (tower.stunned) {
      tower.stunned -= dt;
      if (tower.stunned <= 0) delete tower.stunned;
      continue;
    }
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    if (tower.cooldown > 0) continue;
    const def = TOWERS[tower.kind];
    const stats = towerStats(game.mission, tower);
    const min = stats.attack.kind === "shell" ? stats.attack.minRange : 0;
    // Mines need no target, only a free place on the path.
    if (stats.attack.kind === "mines") {
      const most = stats.attack.count;
      if (placeFor(game, tower, stats.range, most) === undefined) {
        // Everything is full: look again in a moment.
        tower.cooldown = 0.5;
        continue;
      }
      tower.cooldown = stats.interval;
      count(game, tower, () => {
        const place = placeFor(game, tower, stats.range, most);
        if (place !== undefined) lay(game, tower, place);
      });
      continue;
    }
    if (stats.attack.kind === "gate" && !load(tower, stats, dt)) continue;
    let target: Alien | undefined;
    for (const alien of s.aliens) {
      if (!canHit(def.targets, alien) || (WANTS[stats.attack.kind] as ((a: Alien, s: Attack) => boolean) | undefined)?.(alien, stats.attack) === false) continue;
      const d = dist(tower, at(alien));
      if (d > stats.range || d < min) continue;
      if (!target || better(tower, alien, target, at)) target = alien;
    }
    if (!target) continue;
    const aim = target;
    tower.cooldown = stats.attack.kind === "gate" ? GATE_PACE : stats.interval;
    tower.aim = at(aim);
    count(game, tower, () => fire(game, tower, stats, aim, at));
  }
}

/** One shot, with everything that happens every so many shots. */
function count(game: Game, tower: Tower, shot: () => void) {
  const stun = graftsOf(game.mission, tower.kind).find((g) => g.kind === "stun");
  const { twice } = game.mission.mods ?? {};
  if (stun || twice) tower.shots = (tower.shots ?? 0) + 1;
  if (stun) tower.charged = tower.shots! % stun.every === 0;
  shot();
  if (twice && tower.shots! % twice === 0) shot();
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
  if (attack.kind === "gate" && charge.left >= attack.count) delete tower.charge;
  return charge.left > 0;
}

/** Slows an alien and lets it take more damage, unless something holds it better already. */
function hold({ mission }: Game, alien: Alien, spec: { factor: number; duration: number; expose: number }) {
  const def = ALIENS[alien.kind];
  // Bosses shrug off half of it.
  const full = def.phases ? 1 - (1 - spec.factor) / 2 : spec.factor;
  const chill = swarmChill(mission.swarm);
  const factor = chill === 1 ? full : 1 - (1 - full) * chill;
  if (!def.warm && (!alien.slow || alien.slow.factor >= factor)) alien.slow = { factor, left: spec.duration, expose: spec.expose };
}

type Fire = { [K in Attack["kind"]]: (game: Game, tower: Tower, stats: TowerLevel, spec: Extract<Attack, { kind: K }>, target: Alien, at: (a: Alien) => Point) => void };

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
    game.state.shells.push({ id: game.state.nextId++, tower: tower.id, from, to, time: 0, flight, damage: stats.damage, type: TOWERS[tower.kind].type!, radius: spec.radius });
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
  spray(game, tower, stats, spec, target, at) {
    const to = at(target);
    game.emit({ type: "spray", tower: tower.id, to, radius: spec.radius, alien: target.id });
    for (const alien of around(game, tower, to, spec.radius, at)) {
      strike(game, tower, alien, stats.damage);
      // The stronger acid stays; an equal one starts over.
      if (!alien.acid || alien.acid.dps <= spec.dps) alien.acid = { dps: spec.dps, left: spec.duration, source: tower.id };
    }
  },
  burst(game, tower, stats, spec, target, at) {
    const to = at(target);
    game.emit({ type: "burst", tower: tower.id, to, radius: spec.radius, alien: target.id });
    for (const alien of around(game, tower, to, spec.radius, at)) strike(game, tower, alien, stats.damage);
  },
  frost(game, tower, stats, spec, _target, at) {
    game.emit({ type: "frost", tower: tower.id, radius: stats.range });
    for (const alien of around(game, tower, tower, stats.range, at)) {
      hold(game, alien, spec);
      infect(game.mission, tower, alien);
    }
  },
  saw: throwBlade,
  gate(game, tower, stats, spec, target) {
    tower.charge ??= { left: spec.count, next: stats.interval };
    tower.charge.left--;
    game.emit({ type: "arc", tower: tower.id, hits: [target.id] });
    strike(game, tower, target, stats.damage);
  },
  cloud: leaveCloud,
  harpoon(game, tower, stats, spec, target, at) {
    const to = at(target);
    game.emit({ type: "harpoon", tower: tower.id, to, alien: target.id, radius: spec.radius });
    for (const alien of around(game, tower, to, spec.radius, at)) {
      if (ALIENS[alien.kind].layer !== "air") continue;
      alien.down = { left: spec.duration, time: spec.duration };
      strike(game, tower, alien, stats.damage);
    }
  },
  pull(game, tower, stats, spec, _target, at) {
    const near = around(game, tower, tower, stats.range, at);
    for (const alien of near) {
      hold(game, alien, spec);
      infect(game.mission, tower, alien);
    }
    const caught = near.filter((a) => !a.drag);
    game.emit({ type: "pull", tower: tower.id, radius: stats.range, aliens: caught.map((a) => a.id) });
    for (const alien of caught) {
      // Bosses are too heavy to be moved far.
      alien.drag = { left: spec.pull * swarmChill(game.mission.swarm) * (ALIENS[alien.kind].phases ? 0.2 : 1), until: alien.distance + PULL_AGAIN };
    }
  },
  // Handled before a target is looked for.
  mines() {},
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
