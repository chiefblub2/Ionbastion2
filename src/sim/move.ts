import { ALIENS } from "../content/aliens";
import { isBelow, phaseOf } from "./alien";
import { silence, spawn, storm } from "./aliens";
import type { Game } from "./game";
import { swarmRegrow, swarmRush, swarmSpeed } from "./mutation";
import { dist, pathLength, pointAt } from "./path";
import { squadsOf, stopped } from "./troops";
import type { Alien, BossPhase, DamageType, Drill } from "./types";

/** How fast gravity drags, in cells per second, and what is left of a flyer's speed on the ground. */
const PULL_SPEED = 3;
const DOWN_PACE = 0.5;
/** Cells per second in a leap. */
const LEAP_SPEED = 6;

export function moveAliens(game: Game, dt: number) {
  const s = game.state;
  const map = game.mission.map;
  const end = pathLength(map);
  const speed = swarmSpeed(game.mission.swarm);
  const regrow = swarmRegrow(game.mission.swarm);
  const rush = swarmRush(game.mission.swarm);
  const squads = squadsOf(game);
  for (const alien of [...s.aliens]) {
    const def = ALIENS[alien.kind];
    // The burst of a robot may have killed it on the way.
    if (alien.hp <= 0) continue;
    if (alien.ice) {
      alien.pace = 0;
      if ((alien.ice -= dt) <= 0) alien.ice = undefined;
      continue;
    }
    const phase = phaseOf(alien);
    if (def.dash && alien.hp < alien.maxHp) alien.winded = true;
    alien.pace = (phase?.speed ?? 1) * speed * (alien.winded ? 1 : (def.dash ?? 1)) * (1 + (def.fury ?? 0) * (1 - alien.hp / alien.maxHp)) * (alien.hp * 2 < alien.maxHp ? rush : 1);
    if (alien.slow) {
      alien.pace *= alien.slow.factor;
      alien.slow.left -= dt;
      if (alien.slow.left <= 0) alien.slow = undefined;
    }
    // Bosses are too big to regrow at the full rate, and never back into the phase before.
    if (regrow) alien.hp = Math.min(alien.maxHp * (phase?.below ?? 1), alien.hp + alien.maxHp * regrow * (phase ? 0.15 : 1) * dt);
    if (alien.crack && (alien.crack.left -= dt) <= 0) alien.crack = undefined;
    if (alien.spores && (alien.spores.left -= dt) <= 0) alien.spores = undefined;
    if (alien.stun) {
      if (alien.stun.left > 0) {
        alien.stun.left -= dt;
        alien.pace = 0;
        continue;
      }
      if ((alien.stun.rest -= dt) <= 0) alien.stun = undefined;
    }
    if (alien.drag) {
      if (alien.drag.left > 0) {
        const step = Math.min(alien.drag.left, alien.distance, PULL_SPEED * dt);
        alien.distance -= step;
        alien.drag.left = step ? alien.drag.left - step : 0;
        alien.pace = -step / (def.speed * dt);
        continue;
      }
      if (alien.distance >= alien.drag.until) alien.drag = undefined;
    }
    if (alien.down) {
      alien.pace *= DOWN_PACE;
      if ((alien.down.left -= dt) <= 0) alien.down = undefined;
    }
    alien.act = Math.max(0, alien.act - dt);
    if (def.bite) bite(game, alien);
    if (def.heal) heal(game, alien);
    if (phase) rage(game, alien, phase, dt);
    if (def.leap && !alien.leapt && alien.hp < alien.maxHp * def.leap.below) {
      alien.leapt = true;
      leap(game, alien, def.leap.cells);
    }
    if (alien.leap) {
      const step = Math.min(alien.leap, LEAP_SPEED * dt);
      alien.leap -= step;
      if (alien.leap <= 0) alien.leap = undefined;
      alien.pace = step / (def.speed * dt);
    }
    if (squads.of.size && !alien.leap && !isBelow(alien) && stopped(game, alien, def.speed * alien.pace * dt, dt, squads)) {
      alien.pace = 0;
      continue;
    }
    alien.distance += def.speed * alien.pace * dt;
    if (alien.distance < end) continue;
    alien.hp = 0;
    const { barrier } = game.mission.mods ?? {};
    if (barrier && !def.phases && (s.stopped ?? 0) < barrier) {
      s.stopped = (s.stopped ?? 0) + 1;
      game.emit({ type: "shielded", at: pointAt(map, end), left: barrier - s.stopped });
      continue;
    }
    const amount = Math.min(def.leak, s.core);
    s.core -= amount;
    const { light } = game.mission.mods ?? {};
    // Only for the hit that took the last of the core: whoever follows in the same tick must not undo what a boss did.
    if (light && amount && !s.core && !s.spared && !def.phases) {
      s.core = 1;
      s.spared = true;
      for (const a of s.aliens) a.stun = { left: light, rest: 0 };
      game.emit({ type: "spared", at: pointAt(map, end) });
    }
    game.emit({ type: "leak", at: pointAt(map, end), amount });
  }
}

function leap(game: Game, alien: Alien, cells: number) {
  alien.leap = cells;
  game.emit({ type: "leap", alien: alien.id, at: pointAt(game.mission.map, alien.distance) });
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
  game.emit({ type: "bite", alien: alien.id, drill: drill.id, from, at });
  hurtDrill(game, drill, damage);
}

function hurtDrill(game: Game, drill: Drill, damage: number) {
  drill.hp -= damage;
  if (drill.hp > 0) return;
  game.state.drills = game.state.drills.filter((d) => d !== drill);
  game.emit({ type: "drill-lost", at: { x: drill.x, y: drill.y } });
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
    for (let i = 0; i < phase.brood.count; i++) spawn(game, phase.brood.alien, alien.distance - 0.3 - i * 0.22, alien.wave);
    game.emit({ type: "brood", at, alien: alien.id });
  }
  if (phase.crust && !alien.crust) {
    alien.regrow = (alien.regrow ?? phase.crust.every) - dt;
    if (alien.regrow <= 0) {
      alien.crust = phase.crust.hits;
      alien.regrow = undefined;
    }
  } else if (!phase.crust) alien.crust = undefined;
  if (phase.adapt) {
    alien.adapt = (alien.adapt ?? phase.adapt.every / 2) - dt;
    if (alien.adapt <= 0) {
      alien.adapt = phase.adapt.every;
      const [top] = (Object.entries(alien.hurt ?? {}) as [DamageType, number][]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
      alien.hurt = undefined;
      if (top && top[0] !== alien.guard) {
        alien.guard = top[0];
        game.emit({ type: "adapt", alien: alien.id, at, damage: top[0] });
      }
    }
  } else if (alien.guard || alien.adapt !== undefined) {
    alien.guard = undefined;
    alien.adapt = undefined;
    alien.hurt = undefined;
  }
  if (phase.heat) {
    const { radius, time, every, burn } = phase.heat;
    alien.heat = (alien.heat ?? every / 2) - dt;
    if (alien.heat <= 0) {
      alien.heat = every;
      silence(game, at, radius, time);
      game.emit({ type: "heat", alien: alien.id, at, radius });
      for (const drill of game.state.drills.filter((d) => dist(d, at) <= radius)) hurtDrill(game, drill, burn);
    }
  }
  if (phase.storm) {
    alien.storm = (alien.storm ?? phase.storm.every / 2) - dt;
    if (alien.storm <= 0) {
      alien.storm = phase.storm.every;
      storm(game, at, phase.storm);
    }
  }
  if (phase.leap) {
    alien.spring = (alien.spring ?? phase.leap.every) - dt;
    if (alien.spring <= 0) {
      alien.spring = phase.leap.every;
      leap(game, alien, phase.leap.cells);
    }
  }
  if (!phase.screech) return;
  const { radius, time, every } = phase.screech;
  alien.screech = (alien.screech ?? every / 2) - dt;
  if (alien.screech > 0) return;
  alien.screech = every;
  silence(game, at, radius, time);
  game.emit({ type: "screech", alien: alien.id, at, radius });
}
