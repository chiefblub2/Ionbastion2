import { ALIENS } from "../content/aliens";
import { RAISED_RANGE, RUIN_BOUNTY, VENT_PACE } from "../content/economy";
import { TOWERS } from "../content/towers";
import { BASE_MODS } from "../content/relics";
import { armorOf, canHit, linkedTo, phaseOf, shieldOn, silence, spawn, storm, veilOn } from "./aliens";
import { fitOf, fitted } from "./fit";
import type { Game } from "./game";
import { feed, linking, mostLinks } from "./links";
import { damageFactor, infect, pierceOf } from "./mutation";
import { dist, pointAt } from "./path";
import type { Alien, DamageType, Mission, Point, Tower, TowerKind, TowerLevel } from "./types";

/** A direct hit always does at least this share of its damage, however thick the armor. */
const ARMOR_FLOOR = 0.25;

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

const ids = new WeakMap<Tower[], Map<number, Tower>>();
/** The tower a hit came from, if it still stands. */
function towerOf(towers: Tower[], id: number) {
  let byId = ids.get(towers);
  if (byId?.size !== towers.length) ids.set(towers, (byId = new Map(towers.map((t) => [t.id, t]))));
  return byId.get(id);
}

/** The single way to hurt an alien. */
export function damage(game: Game, alien: Alien, { amount, type, source, overTime, echo, shared }: Hit) {
  if (alien.hp <= 0 || alien.ice) return;
  const s = game.state;
  const { swarm, map, mods = BASE_MODS } = game.mission;
  if (alien.crust) {
    if (overTime) return;
    alien.crust--;
    game.emit({ type: "crust", alien: alien.id, at: pointAt(map, alien.distance), left: alien.crust });
    if (!alien.crust) alien.crust = undefined;
    return;
  }
  const before = phaseOf(alien);
  const tower = towerOf(s.towers, source);
  const pierce = tower && !shared ? pierceOf(game.mission, tower) : 0;
  const factor = shared ? 1 : damageFactor(swarm, type, pierce) * (alien.guard === type ? 1 - (before?.adapt?.share ?? 0) * (1 - pierce) : 1);
  if (!shared) amount *= factor * (1 + (alien.crack?.share ?? 0)) * (1 + (alien.slow ? (mods.freeze ?? 0) + (alien.slow.expose ?? 0) : 0)) * (1 - shieldOn(game, alien)) * (1 - veilOn(alien));
  if (!overTime) amount = Math.max(amount * ARMOR_FLOOR, amount - armorOf(alien, swarm) * (1 - (tower ? fitOf(game.mission, tower.kind).armor : 0)));
  const { others, share } = shared ? { others: [], share: 0 } : linkedTo(game, alien);
  if (others.length) {
    const part = (amount * share) / others.length;
    amount *= 1 - share;
    for (const other of others) damage(game, other, { amount: part, type, source, overTime: true, echo, shared: true });
    // A neighbour that died of its share may have burst onto this one.
    if (alien.hp <= 0 || alien.ice) return;
  }
  const at = pointAt(map, alien.distance);
  const def = ALIENS[alien.kind];
  const cap = before ? before.cap : def.cap;
  if (cap && !overTime) amount = Math.min(amount, alien.maxHp * cap);
  let dealt = Math.min(alien.hp, amount);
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
  if (def.rises && !alien.risen) {
    // Its first death: it stands frozen until it comes back, and whatever clung to it is gone.
    alien.risen = true;
    alien.hp = alien.maxHp * def.rises.share;
    alien.ice = def.rises.time;
    for (const mark of ["slow", "acid", "crack", "spores", "stun", "drag"] as const) alien[mark] = undefined;
    game.emit({ type: "freeze", alien: alien.id, at });
    return;
  }
  if (tower) tower.kills++;
  s.kills++;
  const ruin = tower && map.cells[tower.y * map.width + tower.x] === "ruin" ? RUIN_BOUNTY * (mods.ground ?? 1) : 0;
  const bounty = Math.round(def.bounty * (mods.bounty ?? 1) * (1 + ruin));
  s.ore += bounty;
  s.income.kills += bounty;
  game.emit({ type: "death", alien: alien.id, kind: alien.kind, at, damage: type, bounty });
  for (let i = 0; i < (def.split?.count ?? 0); i++) spawn(game, def.split!.alien, alien.distance + 0.25 - i * 0.16);
  if (def.remains) storm(game, at, def.remains);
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
  for (const alien of game.state.aliens.filter((a) => a.acid)) {
    const acid = alien.acid;
    if (!acid || alien.ice) continue;
    damage(game, alien, { amount: acid.dps * Math.min(dt, acid.left), type: "acid", source: acid.source, overTime: true });
    acid.left -= dt;
    if (acid.left <= 0) alien.acid = undefined;
  }
}

/** A direct hit. The genome works before the damage, so spores also count for the killing shot. */
export function strike(game: Game, tower: Tower, alien: Alien, amount: number) {
  infect(game.mission, tower, alien);
  if (tower.links?.length) feed(game, tower, alien);
  damage(game, alien, { amount, type: TOWERS[tower.kind].type!, source: tower.id });
}

export const around = (game: Game, tower: Tower, center: Point, radius: number, at: (a: Alien) => Point) =>
  game.state.aliens.filter((a) => dist(center, at(a)) <= radius && canHit(TOWERS[tower.kind].targets, a));

/** Full damage in the inner half of a blast, half of it at the rim. */
export function blast(game: Game, { at, radius, amount, type, source }: { at: Point; radius: number; amount: number; type: DamageType; source: number }, tower?: Tower) {
  game.emit({ type: "blast", at, radius });
  for (const alien of [...game.state.aliens]) {
    if (!canHit(["ground"], alien)) continue;
    const d = dist(at, pointAt(game.mission.map, alien.distance));
    if (d > radius + ALIENS[alien.kind].size) continue;
    if (tower) infect(game.mission, tower, alien);
    damage(game, alien, { amount: amount * (d < radius / 2 ? 1 : 0.5), type, source });
  }
}

export function moveShells(game: Game, dt: number) {
  const s = game.state;
  for (const shell of s.shells) {
    shell.time += dt;
    if (shell.time < shell.flight) continue;
    const { to: at, radius, damage: amount, type, tower: source } = shell;
    const tower = s.towers.find((t) => t.id === source);
    // The shot itself decides whether it stuns, not the tower's latest one.
    blast(game, { at, radius, amount, type, source }, tower && { ...tower, charged: shell.charged });
  }
  s.shells = s.shells.filter((shell) => shell.time < shell.flight);
}
