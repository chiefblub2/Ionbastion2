import { ALIENS } from "../content/aliens";
import { RAISED_RANGE, VENT_PACE } from "../content/economy";
import { TOWERS } from "../content/towers";
import { BASE_MODS } from "../content/relics";
import { armorOf, canHit, linkedTo, phaseOf, shieldOn, silence, spawn, veilOn } from "./aliens";
import { fitOf, fitted } from "./fit";
import type { Game } from "./game";
import { damageFactor, graftsOf, infect, pierceOf, swarmChill } from "./mutation";
import { dist, pointAt } from "./path";
import type { Alien, Attack, DamageType, Mission, Point, Tower, TowerKind, TowerLevel } from "./types";

/** A direct hit always does at least this share of its damage, however thick the armor. */
const ARMOR_FLOOR = 0.25;

/** A tower's values at its level, with its parts, relics and cell; without a cell those every tower of its type has. */
export function towerStats({ map, mods = BASE_MODS, parts }: Partial<Pick<Mission, "map">> & Pick<Mission, "mods" | "parts">, tower: Pick<Tower, "kind" | "level"> & Partial<Point>): TowerLevel {
  const { type, levels } = TOWERS[tower.kind];
  const base = levels[tower.level - 1];
  const ground = mods.ground ?? 1;
  const cell = map && tower.x !== undefined && tower.y !== undefined ? map.cells[tower.y * map.width + tower.x] : undefined;
  const fit = fitOf({ parts }, tower.kind);
  const power = type ? mods.damage[type] : 1;
  return {
    ...base,
    cost: Math.round(base.cost * mods.price * fit.price),
    damage: base.damage * power * fit.damage,
    range: base.range + (cell === "raised" ? RAISED_RANGE * ground : 0) + mods.range + fit.range,
    interval: base.interval * (cell === "vent" ? 1 - (1 - VENT_PACE) * ground : 1) / fit.rate,
    attack: fitted(base.attack, fit, power),
  };
}

/** What a new tower costs; it may start above the first level. */
export function buildPrice({ mods = BASE_MODS, parts }: Pick<Mission, "mods" | "parts">, kind: TowerKind) {
  const { level, price } = mods.start ?? { level: 1, price: 1 };
  return Math.round(TOWERS[kind].levels.slice(0, level).reduce((sum, l) => sum + l.cost, 0) * price * mods.price * fitOf({ parts }, kind).price);
}

interface Hit {
  amount: number;
  type: DamageType;
  source: number;
  /** Damage over time: ignores armor and makes no hit event. */
  overTime?: boolean;
  /** From an alien that burst: it sets off no further bursts. */
  echo?: boolean;
  /** Passed on by a Binder: resistances and armor have had their say. */
  shared?: boolean;
}

/** The single way to hurt an alien. */
export function damage(game: Game, alien: Alien, { amount, type, source, overTime, echo, shared }: Hit) {
  if (alien.hp <= 0) return;
  const s = game.state;
  const { swarm, map, mods = BASE_MODS } = game.mission;
  if (alien.crust) {
    if (overTime) return;
    alien.crust--;
    game.emit({ type: "crust", alien: alien.id, at: pointAt(map, alien.distance), left: alien.crust });
    if (!alien.crust) delete alien.crust;
    return;
  }
  const before = phaseOf(alien);
  const tower = s.towers.find((t) => t.id === source);
  const pierce = tower ? pierceOf(game.mission, tower) : 0;
  const factor = shared ? 1 : damageFactor(swarm, type, pierce) * (alien.guard === type ? 1 - (before?.adapt?.share ?? 0) * (1 - pierce) : 1);
  if (!shared) amount *= factor * (1 + (alien.crack?.share ?? 0)) * (1 + (alien.slow ? (mods.freeze ?? 0) + (alien.slow.expose ?? 0) : 0)) * (1 - shieldOn(game, alien)) * (1 - veilOn(alien));
  if (!overTime) amount = Math.max(amount * ARMOR_FLOOR, amount - armorOf(alien, swarm) * (1 - (tower ? fitOf(game.mission, tower.kind).armor : 0)));
  const { others, share } = shared ? { others: [], share: 0 } : linkedTo(game, alien);
  if (others.length) {
    const part = (amount * share) / others.length;
    amount *= 1 - share;
    for (const other of others) damage(game, other, { amount: part, type, source, overTime: true, echo, shared: true });
  }
  let dealt = Math.min(alien.hp, amount);
  const at = pointAt(map, alien.distance);
  const def = ALIENS[alien.kind];
  if (mods.finish && !def.phases && alien.hp - dealt < alien.maxHp * mods.finish) dealt = alien.hp;
  alien.hp -= dealt;
  if (before?.adapt) alien.hurt = { ...alien.hurt, [type]: (alien.hurt?.[type] ?? 0) + dealt };
  s.dealt[type] += dealt;
  if (tower) tower.damageDealt += dealt;
  if (!overTime) game.emit({ type: "hit", alien: alien.id, at, amount: dealt, damage: type, factor });
  if (alien.hp > 0) {
    const after = phaseOf(alien);
    if (after && after !== before) game.emit({ type: "phase", alien: alien.id, phase: def.phases!.indexOf(after) + 1 });
    return;
  }
  if (tower) tower.kills++;
  s.kills++;
  const bounty = Math.round(def.bounty * (mods.bounty ?? 1));
  s.ore += bounty;
  s.income.kills += bounty;
  game.emit({ type: "death", alien: alien.id, kind: alien.kind, at, damage: type, bounty });
  for (let i = 0; i < (def.split?.count ?? 0); i++) spawn(game, def.split!.alien, alien.distance + 0.25 - i * 0.16);
  if (def.flare) {
    silence(game, at, def.flare.radius, def.flare.time);
    game.emit({ type: "flare", at, radius: def.flare.radius });
  }
  if (mods.burst && !echo) {
    game.emit({ type: "pop", at, radius: mods.burst.radius });
    for (const other of [...s.aliens]) {
      if (other.hp > 0 && dist(at, pointAt(map, other.distance)) <= mods.burst.radius) damage(game, other, { amount: alien.maxHp * mods.burst.share, type, source, overTime: true, echo: true });
    }
  }
  const { spores } = alien;
  if (!spores) return;
  game.emit({ type: "spores", at, radius: spores.radius });
  for (const other of [...s.aliens]) {
    if (other.hp <= 0 || dist(at, pointAt(map, other.distance)) > spores.radius) continue;
    damage(game, other, { amount: alien.maxHp * spores.share, type: "acid", source: spores.source, overTime: true });
  }
}

export function tickAcid(game: Game, dt: number) {
  for (const alien of [...game.state.aliens]) {
    const acid = alien.acid;
    if (!acid) continue;
    damage(game, alien, { amount: acid.dps * Math.min(dt, acid.left), type: "acid", source: acid.source, overTime: true });
    acid.left -= dt;
    if (acid.left <= 0) delete alien.acid;
  }
}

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
    let target: Alien | undefined;
    for (const alien of s.aliens) {
      if (!canHit(def.targets, alien)) continue;
      const d = dist(tower, at(alien));
      if (d > stats.range || d < min) continue;
      if (!target || better(tower, alien, target, at)) target = alien;
    }
    if (!target) continue;
    tower.cooldown = stats.interval;
    tower.aim = at(target);
    const stun = graftsOf(game.mission, tower.kind).find((g) => g.kind === "stun");
    const { twice } = game.mission.mods ?? {};
    if (stun || twice) tower.shots = (tower.shots ?? 0) + 1;
    if (stun) tower.charged = tower.shots! % stun.every === 0;
    fire(game, tower, stats, target, at);
    if (twice && tower.shots! % twice === 0) fire(game, tower, stats, target, at);
  }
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
      // Bosses shrug off half of it.
      const full = ALIENS[alien.kind].phases ? 1 - (1 - spec.factor) / 2 : spec.factor;
      const chill = swarmChill(game.mission.swarm);
      const factor = chill === 1 ? full : 1 - (1 - full) * chill;
      if (!ALIENS[alien.kind].warm && (!alien.slow || alien.slow.factor >= factor)) alien.slow = { factor, left: spec.duration, expose: spec.expose };
      infect(game.mission, tower, alien);
    }
  },
};

function fire<K extends Attack["kind"]>(game: Game, tower: Tower, stats: TowerLevel, target: Alien, at: (a: Alien) => Point) {
  const spec = stats.attack as Extract<Attack, { kind: K }>;
  (FIRE[spec.kind as K] as Fire[K])(game, tower, stats, spec, target, at);
}

/** A direct hit. The genome works before the damage, so spores also count for the killing shot. */
function strike(game: Game, tower: Tower, alien: Alien, amount: number) {
  infect(game.mission, tower, alien);
  damage(game, alien, { amount, type: TOWERS[tower.kind].type!, source: tower.id });
}

const around = (game: Game, tower: Tower, center: Point, radius: number, at: (a: Alien) => Point) =>
  game.state.aliens.filter((a) => canHit(TOWERS[tower.kind].targets, a) && dist(center, at(a)) <= radius);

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

export function moveShells(game: Game, dt: number) {
  const s = game.state;
  for (const shell of s.shells) {
    shell.time += dt;
    if (shell.time < shell.flight) continue;
    game.emit({ type: "blast", at: shell.to, radius: shell.radius });
    const tower = s.towers.find((t) => t.id === shell.tower);
    for (const alien of [...s.aliens]) {
      if (!canHit(["ground"], alien)) continue;
      const d = dist(shell.to, pointAt(game.mission.map, alien.distance));
      if (d > shell.radius + ALIENS[alien.kind].size) continue;
      // Full damage in the inner half, half of it at the rim.
      const share = d < shell.radius / 2 ? 1 : 0.5;
      if (tower) infect(game.mission, tower, alien);
      damage(game, alien, { amount: shell.damage * share, type: shell.type, source: shell.tower });
    }
  }
  s.shells = s.shells.filter((shell) => shell.time < shell.flight);
}
