import { ALIENS } from "../content/aliens";
import { RUIN_BOUNTY } from "../content/economy";
import { BASE_MODS } from "../content/relics";
import { TOWERS } from "../content/towers";
import { armorOf, canHit, phaseOf, veilOn } from "./alien";
import { linkedTo, shieldOn, silence, spawn, storm } from "./aliens";
import { fitOf } from "./fit";
import type { Game } from "./game";
import { feed } from "./links";
import { damageFactor, infect, pierceOf } from "./mutation";
import { dist, pointAt } from "./path";
import type { Alien, DamageType, Point, Tower } from "./types";

/** A direct hit always does at least this share of its damage, however thick the armor. */
const ARMOR_FLOOR = 0.25;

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

/** The single way to hurt an alien: what the hit is worth, what a Binder passes on, the wound, and death if it was the last one. */
export function damage(game: Game, alien: Alien, hit: Hit) {
  if (alien.hp <= 0 || alien.ice) return;
  if (alien.crust) return hit.overTime ? undefined : chip(game, alien);
  const tower = towerOf(game.state.towers, hit.source);
  const { amount, factor } = worth(game, alien, hit, tower);
  const own = hit.shared ? amount : passOn(game, alien, amount, hit);
  // A neighbour that died of its share may have burst onto this one.
  if (alien.hp <= 0 || alien.ice) return;
  wound(game, alien, own, factor, hit, tower);
  if (alien.hp > 0 || rise(game, alien)) return;
  die(game, alien, hit, tower);
}

/** Crust swallows a hit whole, whatever it was. */
function chip(game: Game, alien: Alien) {
  alien.crust!--;
  game.emit({ type: "crust", alien: alien.id, at: pointAt(game.mission.map, alien.distance), left: alien.crust! });
  if (!alien.crust) alien.crust = undefined;
}

/** What a hit takes off this alien, after resistances, everything that clings to it, helpers nearby and armor. */
function worth(game: Game, alien: Alien, { amount, type, overTime, shared }: Hit, tower: Tower | undefined) {
  const { swarm, mods = BASE_MODS } = game.mission;
  if (shared && overTime) return { amount, factor: 1 };
  const pierce = tower ? pierceOf(game.mission, tower) : 0;
  const factor = damageFactor(swarm, type, pierce) * (alien.guard === type ? 1 - (phaseOf(alien)?.adapt?.share ?? 0) * (1 - pierce) : 1);
  const exposed = 1 + (alien.slow ? (mods.freeze ?? 0) + (alien.slow.expose ?? 0) : 0);
  amount *= factor * (1 + (alien.crack?.share ?? 0)) * exposed * (1 - shieldOn(game, alien)) * (1 - veilOn(alien));
  if (!overTime) amount = Math.max(amount * ARMOR_FLOOR, amount - armorOf(alien, swarm) * (1 - (tower ? fitOf(game.mission, tower.kind).armor : 0)));
  return { amount, factor };
}

/** A Binder nearby spreads a share of the hit among its neighbours; returns what is left for the alien itself. */
function passOn(game: Game, alien: Alien, amount: number, { type, source, echo }: Hit) {
  const { others, share } = linkedTo(game, alien);
  if (!others.length) return amount;
  const part = (amount * share) / others.length;
  for (const other of others) damage(game, other, { amount: part, type, source, overTime: true, echo, shared: true });
  return amount * (1 - share);
}

/** Takes the HP, and tells who did it and what it changed. */
function wound(game: Game, alien: Alien, amount: number, factor: number, { type, overTime }: Hit, tower: Tower | undefined) {
  const { mods = BASE_MODS } = game.mission;
  const def = ALIENS[alien.kind];
  const before = phaseOf(alien);
  const cap = before ? before.cap : def.cap;
  if (cap && !overTime) amount = Math.min(amount, alien.maxHp * cap);
  let dealt = Math.min(alien.hp, amount);
  if (mods.finish && !def.phases && alien.hp - dealt < alien.maxHp * mods.finish) dealt = alien.hp;
  alien.hp -= dealt;
  if (before?.adapt) alien.hurt = { ...alien.hurt, [type]: (alien.hurt?.[type] ?? 0) + dealt };
  game.state.dealt[type] += dealt;
  if (tower) tower.damageDealt += dealt;
  if (!overTime) game.emit({ type: "hit", alien: alien.id, at: pointAt(game.mission.map, alien.distance), amount: dealt, damage: type, factor });
  if (alien.hp <= 0) return;
  const after = phaseOf(alien);
  if (after && after !== before) game.emit({ type: "phase", alien: alien.id, phase: def.phases!.indexOf(after) + 1 });
}

/** Some stand frozen after their first death until they come back, and whatever clung to them is gone. */
function rise(game: Game, alien: Alien) {
  const { rises } = ALIENS[alien.kind];
  if (!rises || alien.risen) return false;
  alien.risen = true;
  alien.hp = alien.maxHp * rises.share;
  alien.ice = rises.time;
  for (const mark of ["slow", "acid", "crack", "spores", "stun", "drag"] as const) alien[mark] = undefined;
  game.emit({ type: "freeze", alien: alien.id, at: pointAt(game.mission.map, alien.distance) });
  return true;
}

/** Pays for it and lets out whatever comes of its death: offspring, storms, flares, bursts and spores. */
function die(game: Game, alien: Alien, { type, source, echo }: Hit, tower: Tower | undefined) {
  const s = game.state;
  const { map, mods = BASE_MODS } = game.mission;
  const def = ALIENS[alien.kind];
  const at = pointAt(map, alien.distance);
  if (tower) tower.kills++;
  s.kills++;
  const ruin = tower && map.cells[tower.y * map.width + tower.x] === "ruin" ? RUIN_BOUNTY * (mods.ground ?? 1) : 0;
  const bounty = Math.round(def.bounty * (mods.bounty ?? 1) * (1 + ruin));
  s.ore += bounty;
  s.income.kills += bounty;
  game.emit({ type: "death", alien: alien.id, kind: alien.kind, at, damage: type, bounty });
  for (let i = 0; i < (def.split?.count ?? 0); i++) spawn(game, def.split!.alien, alien.distance + 0.25 - i * 0.16, alien.wave);
  if (def.remains) storm(game, at, def.remains);
  if (def.flare) {
    silence(game, at, def.flare.radius, def.flare.time);
    game.emit({ type: "flare", at, radius: def.flare.radius });
  }
  /** Everyone alive within a radius. */
  const near = (radius: number, hurt: (other: Alien) => void) => {
    for (const other of [...s.aliens]) if (other.hp > 0 && dist(at, pointAt(map, other.distance)) <= radius) hurt(other);
  };
  const { burst } = mods;
  if (burst && !echo) {
    game.emit({ type: "pop", at, radius: burst.radius });
    near(burst.radius, (other) => damage(game, other, { amount: alien.maxHp * burst.share, type, source, overTime: true, echo: true }));
  }
  const { spores } = alien;
  if (!spores) return;
  game.emit({ type: "spores", at, radius: spores.radius });
  near(spores.radius, (other) => damage(game, other, { amount: alien.maxHp * spores.share, type: "acid", source: spores.source, overTime: true }));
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
