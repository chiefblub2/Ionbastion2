import { ALIENS } from "../content/aliens";
import type { Game } from "./game";
import { swarmHp, swarmRegrow, swarmSpeed } from "./mutation";
import { dist, pathLength, pointAt } from "./path";
import type { Alien, AlienKind, BossPhase, Layer } from "./types";

export function spawn(game: Game, kind: AlienKind, distance = 0) {
  const s = game.state;
  const { hp: base, heal, phases } = ALIENS[kind];
  const hp = Math.round(base * (1 + game.mission.hpGrowth * (s.wave - 1)) * swarmHp(game.mission.swarm) * (game.mission.toughness ?? 1));
  const alien: Alien = { id: s.nextId++, kind, hp, maxHp: hp, distance: Math.max(0, distance), pace: 1, act: heal?.interval ?? phases?.[0].brood.every ?? 0 };
  s.aliens.push(alien);
  return alien;
}

/** Underground it is out of reach of everything. Follows from the distance alone. */
export function isBelow(alien: Pick<Alien, "kind" | "distance">) {
  const burrow = ALIENS[alien.kind].burrow;
  return !!burrow && alien.distance % burrow.period >= burrow.period - burrow.below;
}

export const canHit = (targets: Layer[], alien: Alien) => alien.hp > 0 && targets.includes(ALIENS[alien.kind].layer) && !isBelow(alien);

export function phaseOf(alien: Alien): BossPhase | undefined {
  return ALIENS[alien.kind].phases?.findLast((p) => alien.hp <= alien.maxHp * p.below);
}

/** Armor right now; acid halves it. */
export const armorOf = (alien: Alien) => (phaseOf(alien)?.armor ?? ALIENS[alien.kind].armor ?? 0) * (alien.acid ? 0.5 : 1);

export function moveAliens(game: Game, dt: number) {
  const s = game.state;
  const map = game.mission.map;
  const end = pathLength(map);
  const speed = swarmSpeed(game.mission.swarm);
  const regrow = swarmRegrow(game.mission.swarm);
  for (const alien of [...s.aliens]) {
    const def = ALIENS[alien.kind];
    const phase = phaseOf(alien);
    alien.pace = (phase?.speed ?? 1) * speed;
    if (alien.slow) {
      alien.pace *= alien.slow.factor;
      alien.slow.left -= dt;
      if (alien.slow.left <= 0) delete alien.slow;
    }
    // Bosses are too big to regrow at the full rate.
    if (regrow) alien.hp = Math.min(alien.maxHp, alien.hp + alien.maxHp * regrow * (phase ? 0.15 : 1) * dt);
    if (alien.crack && (alien.crack.left -= dt) <= 0) delete alien.crack;
    if (alien.spores && (alien.spores.left -= dt) <= 0) delete alien.spores;
    if (alien.stun) {
      if (alien.stun.left > 0) {
        alien.stun.left -= dt;
        alien.pace = 0;
        continue;
      }
      if ((alien.stun.rest -= dt) <= 0) delete alien.stun;
    }
    alien.act = Math.max(0, alien.act - dt);
    if (def.bite) bite(game, alien);
    if (def.heal) heal(game, alien);
    if (phase) rage(game, alien, phase, dt);
    alien.distance += def.speed * alien.pace * dt;
    if (alien.distance < end) continue;
    alien.hp = 0;
    const amount = Math.min(def.leak, s.core);
    s.core -= amount;
    game.emit({ type: "leak", at: pointAt(map, end), amount });
  }
}

function bite(game: Game, alien: Alien) {
  const s = game.state;
  const { damage, interval, reach, slow } = ALIENS[alien.kind].bite!;
  const from = pointAt(game.mission.map, alien.distance);
  const drill = s.drills.filter((d) => dist(d, from) <= reach).sort((a, b) => dist(a, from) - dist(b, from) || a.id - b.id)[0];
  if (!drill) return;
  alien.pace *= slow;
  if (alien.act) return;
  alien.act = interval;
  const at = { x: drill.x, y: drill.y };
  drill.hp -= damage;
  game.emit({ type: "bite", alien: alien.id, drill: drill.id, from, at });
  if (drill.hp > 0) return;
  s.drills = s.drills.filter((d) => d !== drill);
  game.emit({ type: "drill-lost", at });
}

/** Menders heal others, never themselves or each other: killing them first always pays. */
function heal(game: Game, alien: Alien) {
  if (alien.act) return;
  const map = game.mission.map;
  const { share, radius, interval } = ALIENS[alien.kind].heal!;
  const at = pointAt(map, alien.distance);
  const hurt = game.state.aliens.filter((a) => {
    const def = ALIENS[a.kind];
    return a.hp > 0 && a.hp < a.maxHp && !def.heal && !def.phases && dist(at, pointAt(map, a.distance)) <= radius;
  });
  if (!hurt.length) return;
  alien.act = interval;
  for (const a of hurt) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * share);
  game.emit({ type: "heal", alien: alien.id, targets: hurt.map((a) => a.id) });
}

function rage(game: Game, alien: Alien, phase: BossPhase, dt: number) {
  const at = pointAt(game.mission.map, alien.distance);
  if (!alien.act) {
    alien.act = phase.brood.every;
    for (let i = 0; i < phase.brood.count; i++) spawn(game, phase.brood.alien, alien.distance - 0.3 - i * 0.22);
    game.emit({ type: "brood", at, alien: alien.id });
  }
  if (!phase.screech) return;
  const { radius, time, every } = phase.screech;
  alien.screech = (alien.screech ?? every / 2) - dt;
  if (alien.screech > 0) return;
  alien.screech = every;
  for (const t of game.state.towers) if (dist(t, at) <= radius) t.stunned = time;
  game.emit({ type: "screech", alien: alien.id, at, radius });
}
