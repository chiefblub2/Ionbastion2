import { ALIENS } from "../content/aliens";
import { fitOf } from "./fit";
import type { Game } from "./game";
import { swarmArmor, swarmHp, swarmRegrow, swarmRush, swarmSpeed } from "./mutation";
import { squadsOf, stopped } from "./troops";
import { dist, pathLength, pointAt } from "./path";
import type { Alien, AlienKind, BossPhase, DamageType, Drill, Hardship, Layer, Point, Swarm, Tower } from "./types";

type Optional<T> = { [K in keyof T]-?: undefined extends T[K] ? K : never }[keyof T];
/** Every field an alien can ever have. Objects that all have the same fields are much faster to read, so nothing is ever deleted either: absent is `undefined`. */
const BLANK: Record<Optional<Alien>, undefined> = {
  screech: undefined, heat: undefined, regrow: undefined, storm: undefined, spring: undefined, ice: undefined, risen: undefined, leap: undefined, leapt: undefined, winded: undefined,
  guard: undefined, adapt: undefined, hurt: undefined, held: undefined, free: undefined, crust: undefined, slow: undefined, acid: undefined, crack: undefined, spores: undefined, stun: undefined, down: undefined, drag: undefined,
};

export function spawn(game: Game, kind: AlienKind, distance = 0) {
  const s = game.state;
  const { hp: base, heal, phases } = ALIENS[kind];
  const hp = Math.round(base * (1 + game.mission.hpGrowth * (s.wave - 1)) * swarmHp(game.mission.swarm) * (game.mission.toughness ?? 1) * (phases ? (game.mission.bossHp ?? 1) : 1));
  const alien: Alien = { id: s.nextId++, kind, hp, maxHp: hp, distance: Math.max(0, distance), pace: 1, act: heal?.interval ?? phases?.[0].brood.every ?? 0, ...BLANK };
  const crust = ALIENS[kind].crust ?? phases?.[0].crust?.hits;
  if (crust) alien.crust = crust;
  s.aliens.push(alien);
  return alien;
}

export function burrowOf(alien: Pick<Alien, "kind" | "hp" | "maxHp">) {
  const def = ALIENS[alien.kind];
  return def.burrow ?? (def.phases && phaseOf(alien)?.burrow);
}

/** Underground it is out of reach of everything. Follows from the distance alone. */
export function isBelow(alien: Pick<Alien, "kind" | "distance" | "hp" | "maxHp">) {
  const burrow = burrowOf(alien);
  return !!burrow && alien.distance % burrow.period >= burrow.period - burrow.below;
}

/** On the ground or in the air right now. A flyer in a net is on the ground; some take off for a part of the way. */
export function layerOf(alien: Pick<Alien, "kind" | "distance" | "down">): Layer {
  if (alien.down) return "ground";
  const { layer, glide } = ALIENS[alien.kind];
  return glide && alien.distance % glide.period >= glide.period - glide.above ? "air" : layer;
}
/** A flyer in a net can be hit by everything, a frozen alien by nothing. */
export const canHit = (targets: Layer[], alien: Alien) => alien.hp > 0 && !alien.ice && (!!alien.down || targets.includes(layerOf(alien))) && !isBelow(alien);

export function phaseOf(alien: Pick<Alien, "kind" | "hp" | "maxHp">): BossPhase | undefined {
  const { phases } = ALIENS[alien.kind];
  return phases?.findLast((p) => alien.hp <= alien.maxHp * p.below);
}

/** Armor right now, its own and the swarm's; acid halves it. */
export function armorOf(alien: Alien, swarm?: Swarm) {
  const { armor = 0, brittle = 0, hardens = 0 } = ALIENS[alien.kind];
  const own = phaseOf(alien)?.armor ?? (alien.hp < alien.maxHp * brittle ? 0 : armor + hardens * (1 - alien.hp / alien.maxHp));
  return (own + swarmArmor(swarm)) * (alien.acid ? 0.5 : 1);
}

const EASY: Readonly<Record<Hardship, number>> = { cold: 0, dust: 0 };
/** What aliens nearby and storms take from a tower right now, as shares of its fire rate and range. The strongest of each counts. */
export function hardshipOf(game: Game, tower: Tower, callers = callersOf(game)): Readonly<Record<Hardship, number>> {
  if (!callers.length && !tower.cold && !tower.dust) return EASY;
  const worst = { cold: tower.cold?.share ?? 0, dust: tower.dust?.share ?? 0 };
  for (const { at, aura } of callers) if (aura.share > worst[aura.what] && dist(at, tower) <= aura.radius) worst[aura.what] = aura.share;
  return worst;
}
/** Aliens whose neighbourhood is hard on towers. Underground or frozen they do nothing. */
export function callersOf(game: Game) {
  const callers: { at: Point; aura: NonNullable<(typeof ALIENS)[AlienKind]["aura"]> }[] = [];
  for (const a of game.state.aliens) {
    const { aura } = ALIENS[a.kind];
    if (aura && a.hp > 0 && !a.ice && !isBelow(a)) callers.push({ at: pointAt(game.mission.map, a.distance), aura });
  }
  return callers;
}

/** A storm over the towers around: the worse one stays, an equal one starts over. */
export function storm(game: Game, at: Point, { what, radius, share, time }: { what: Hardship; radius: number; share: number; time: number }) {
  game.emit({ type: "storm", what, at, radius });
  for (const t of game.state.towers) if (dist(t, at) <= radius && (t[what]?.share ?? 0) <= share) t[what] = { share, left: Math.max(time * fitOf(game.mission, t.kind).stun, t[what]?.left ?? 0) };
}

/** Who on the board shields or links others. Every hit asks, and most waves have nobody who does, so it is looked up once per list: a tick makes a new one, and within a tick it only grows. */
const helpers = new WeakMap<Alien[], { count: number; weavers: Alien[]; binders: Alien[] }>();
function helpersOf({ state: { aliens } }: Game) {
  let now = helpers.get(aliens);
  if (now?.count !== aliens.length) {
    now = { count: aliens.length, weavers: aliens.filter((a) => ALIENS[a.kind].shield), binders: aliens.filter((a) => ALIENS[a.kind].link) };
    helpers.set(aliens, now);
  }
  return now;
}

/** Share of the damage an Ashweaver nearby keeps off. Weavers and bosses get none, so killing the weaver first always pays. */
export function shieldOn(game: Game, alien: Alien) {
  const { shield: own, phases } = ALIENS[alien.kind];
  if (own || phases) return 0;
  const { map } = game.mission;
  let at: Point | undefined;
  let share = 0;
  for (const other of helpersOf(game).weavers) {
    const shield = ALIENS[other.kind].shield!;
    if (other.hp <= 0 || shield.share <= share) continue;
    at ??= pointAt(map, alien.distance);
    if (dist(at, pointAt(map, other.distance)) <= shield.radius) share = shield.share;
  }
  return share;
}

/** Share of the damage a Shade shrugs off while nothing holds it. */
export const veilOn = (alien: Alien) => (alien.slow || (alien.stun?.left ?? 0) > 0 ? 0 : (ALIENS[alien.kind].veil ?? 0));

const NONE = { others: [] as Alien[], share: 0 };
const linkable = ({ kind }: Alien) => !ALIENS[kind].link && !ALIENS[kind].phases;

/** What stays true from the moment all have moved until the tick is over: who stands near whom. */
interface Standing {
  /** How many Binders there were when `near` was filled. */
  binders: number;
  near: Map<Alien, Alien[]>;
  /** Who can share a hit, and where, of the first `seen` aliens. */
  bodies: { alien: Alien; at: Point }[];
  seen: number;
  /** Per Binder all in its reach, of the first `seen` bodies. */
  crowds: Map<Alien, { seen: number; crowd: Alien[] }>;
}
const standing = new WeakMap<Alien[], Standing>();
/** Nobody moves for the rest of this tick, so `linkedTo` may remember who is near whom. The next tick has a new list and with it a clean slate. */
export const settle = ({ state }: Game) => void standing.set(state.aliens, fresh());
const fresh = (): Standing => ({ binders: 0, near: new Map(), bodies: [], seen: 0, crowds: new Map() });

/** Binders in whose reach an alien is, the oldest first; some may be dead. */
function bindersNear(game: Game, alien: Alien, binders: Alien[]) {
  const { map } = game.mission;
  const at = pointAt(map, alien.distance);
  return binders.filter((b) => dist(at, pointAt(map, b.distance)) <= ALIENS[b.kind].link!.radius);
}
/** Who can share a hit in reach of a Binder; some may be dead. Those born since the last question are added. */
function crowdOf(game: Game, binder: Alien, now: Standing) {
  const { aliens } = game.state;
  const { map } = game.mission;
  for (; now.seen < aliens.length; now.seen++) {
    const alien = aliens[now.seen];
    if (linkable(alien) && !isBelow(alien)) now.bodies.push({ alien, at: pointAt(map, alien.distance) });
  }
  let known = now.crowds.get(binder);
  if (!known) now.crowds.set(binder, (known = { seen: 0, crowd: [] }));
  if (known.seen === now.bodies.length) return known.crowd;
  const { radius } = ALIENS[binder.kind].link!;
  const center = pointAt(map, binder.distance);
  for (; known.seen < now.bodies.length; known.seen++) {
    const { alien, at } = now.bodies[known.seen];
    if (dist(center, at) <= radius) known.crowd.push(alien);
  }
  return known.crowd;
}

/** Whom a Binder nearby makes take a share of the damage. Binders and bosses stay out of it, so killing the Binder first always pays. */
export function linkedTo(game: Game, alien: Alien) {
  const { binders } = helpersOf(game);
  if (!binders.length || !linkable(alien)) return NONE;
  const now = standing.get(game.state.aliens) ?? fresh();
  if (now.binders !== binders.length) {
    now.binders = binders.length;
    now.near.clear();
  }
  let near = now.near.get(alien);
  if (!near) {
    near = bindersNear(game, alien, binders);
    now.near.set(alien, near);
  }
  const binder = near.find((b) => b.hp > 0);
  if (!binder) return NONE;
  return { others: crowdOf(game, binder, now).filter((a) => a !== alien && a.hp > 0 && !a.crust), share: ALIENS[binder.kind].link!.share };
}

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
    if (squads.size && !alien.leap && !isBelow(alien) && stopped(game, alien, def.speed * alien.pace * dt, dt, squads)) {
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

/** Towers fall silent; a longer silence is never cut short. */
export function silence(game: Game, at: Point, radius: number, time: number) {
  for (const t of game.state.towers) if (dist(t, at) <= radius) t.stunned = Math.max(t.stunned ?? 0, time * fitOf(game.mission, t.kind).stun);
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
