import { ALIENS } from "../content/aliens";
import { RAISED_RANGE } from "../content/economy";
import { TOWERS } from "../content/towers";
import type { Game } from "./game";
import { dist, pathLength, pointAt } from "./path";
import type { Alien, DamageType, GameMap, Point, Tower, TowerLevel } from "./types";

/** A tower's values at its level, with the bonus of a raised cell. */
export function towerStats(map: GameMap, tower: Pick<Tower, "kind" | "level" | "x" | "y">): TowerLevel {
  const base = TOWERS[tower.kind].levels[tower.level - 1];
  const raised = map.cells[tower.y * map.width + tower.x] === "raised";
  return raised ? { ...base, range: base.range + RAISED_RANGE } : base;
}

/** The single way to hurt an alien. */
export function damage(game: Game, alien: Alien, amount: number, type: DamageType, source: number) {
  if (alien.hp <= 0) return;
  const dealt = Math.min(alien.hp, amount);
  const at = pointAt(game.mission.map, alien.distance);
  alien.hp -= dealt;
  const tower = game.state.towers.find((t) => t.id === source);
  if (tower) tower.damageDealt += dealt;
  game.emit({ type: "hit", alien: alien.id, at, amount: dealt, damage: type });
  if (alien.hp > 0) return;
  const { bounty } = ALIENS[alien.kind];
  if (tower) tower.kills++;
  game.state.kills++;
  game.state.ore += bounty;
  game.emit({ type: "death", alien: alien.id, kind: alien.kind, at, damage: type, bounty });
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
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    if (tower.cooldown > 0) continue;
    const def = TOWERS[tower.kind];
    const stats = towerStats(map, tower);
    const spec = stats.attack;
    const min = spec.kind === "shell" ? spec.minRange : 0;
    let target: Alien | undefined;
    for (const alien of s.aliens) {
      if (alien.hp <= 0 || !def.targets.includes(ALIENS[alien.kind].layer)) continue;
      const d = dist(tower, at(alien));
      if (d > stats.range || d < min) continue;
      if (!target || better(tower, alien, target, at)) target = alien;
    }
    if (!target) continue;
    tower.cooldown = stats.interval;
    const from = { x: tower.x, y: tower.y };
    if (spec.kind === "rail") {
      const to = at(target);
      const hits = [target, ...behind(from, to, target, s.aliens, at).slice(0, spec.pierce)];
      tower.aim = to;
      game.emit({ type: "rail", tower: tower.id, from, to: at(hits.at(-1)!), hits: hits.map((a) => a.id) });
      for (const hit of hits) damage(game, hit, stats.damage, def.type, tower.id);
    } else {
      // Aliens cannot leave the path, so the shell leads its target along it. Two rounds settle the flight time.
      const speed = ALIENS[target.kind].speed * target.pace;
      let to = at(target);
      let flight = 0;
      for (let i = 0; i < 2; i++) {
        flight = 0.35 + dist(from, to) / spec.speed;
        to = pointAt(map, target.distance + speed * flight);
      }
      tower.aim = to;
      s.shells.push({ id: s.nextId++, tower: tower.id, from, to, time: 0, flight, damage: stats.damage, type: def.type, radius: spec.radius });
      game.emit({ type: "launch", tower: tower.id, to });
    }
  }
}

/** Aliens close to the line of a rail shot beyond its target, nearest first. */
function behind(from: Point, to: Point, target: Alien, aliens: Alien[], at: (alien: Alien) => Point) {
  const length = dist(from, to) || 1;
  const dir = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  return aliens
    .filter((a) => a !== target && a.hp > 0)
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
    for (const alien of s.aliens) {
      const def = ALIENS[alien.kind];
      if (def.layer !== "ground") continue;
      const d = dist(shell.to, pointAt(game.mission.map, alien.distance));
      if (d > shell.radius + def.size) continue;
      // Full damage in the inner half, half of it at the rim.
      const share = d < shell.radius / 2 ? 1 : 0.5;
      damage(game, alien, shell.damage * share, shell.type, shell.tower);
    }
  }
  s.shells = s.shells.filter((shell) => shell.time < shell.flight);
}

export function moveAliens(game: Game, dt: number) {
  const s = game.state;
  const map = game.mission.map;
  const end = pathLength(map);
  for (const alien of s.aliens) {
    const def = ALIENS[alien.kind];
    alien.pace = 1;
    if (def.bite) {
      const { reach, slow, interval } = def.bite;
      alien.biteCooldown = Math.max(0, alien.biteCooldown - dt);
      const from = pointAt(map, alien.distance);
      const drill = s.drills
        .filter((d) => dist(d, from) <= reach)
        .sort((a, b) => dist(a, from) - dist(b, from) || a.id - b.id)[0];
      if (drill) {
        alien.pace = slow;
        if (!alien.biteCooldown) {
          alien.biteCooldown = interval;
          const at = { x: drill.x, y: drill.y };
          drill.hp -= def.bite.damage;
          game.emit({ type: "bite", alien: alien.id, drill: drill.id, from, at });
          if (drill.hp <= 0) {
            s.drills = s.drills.filter((d) => d !== drill);
            game.emit({ type: "drill-lost", at });
          }
        }
      }
    }
    alien.distance += def.speed * alien.pace * dt;
    if (alien.distance < end) continue;
    alien.hp = 0;
    const amount = Math.min(def.leak, s.core);
    s.core -= amount;
    game.emit({ type: "leak", at: pointAt(map, end), amount });
  }
}
