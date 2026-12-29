import { ALIENS } from "../content/aliens";
import { isBelow } from "./alien";
import { fitOf } from "./fit";
import type { Game } from "./game";
import { swarmHp } from "./mutation";
import { dist, pointAt } from "./path";
import { statsOf } from "./stats";
import type { Alien, AlienKind, Hardship, Point, Tower } from "./types";

type Optional<T> = { [K in keyof T]-?: undefined extends T[K] ? K : never }[keyof T];
/** Every field an alien can ever have. Objects that all have the same fields are much faster to read, so nothing is ever deleted either: absent is `undefined`. */
const BLANK: Record<Optional<Alien>, undefined> = {
  screech: undefined, heat: undefined, regrow: undefined, storm: undefined, spring: undefined, ice: undefined, risen: undefined, leap: undefined, leapt: undefined, winded: undefined,
  guard: undefined, adapt: undefined, hurt: undefined, held: undefined, free: undefined, crust: undefined, slow: undefined, acid: undefined, crack: undefined, spores: undefined, stun: undefined, down: undefined, drag: undefined,
};

/** `wave`: which one it belongs to, for how tough it is; the last one started unless it is born of an alien. */
export function spawn(game: Game, kind: AlienKind, distance = 0, wave = game.state.wave) {
  const s = game.state;
  const { hp: base, heal, phases } = ALIENS[kind];
  const hp = Math.round(base * (1 + game.mission.hpGrowth * (wave - 1)) * swarmHp(game.mission.swarm) * (game.mission.toughness ?? 1) * (phases ? (game.mission.bossHp ?? 1) : 1));
  const alien: Alien = { id: s.nextId++, kind, hp, maxHp: hp, wave, distance: Math.max(0, distance), pace: 1, act: heal?.interval ?? phases?.[0].brood.every ?? 0, ...BLANK };
  const crust = ALIENS[kind].crust ?? phases?.[0].crust?.hits;
  if (crust) alien.crust = crust;
  s.aliens.push(alien);
  return alien;
}

const EASY: Readonly<Record<Hardship, number>> = { cold: 0, dust: 0 };
/** What aliens nearby and storms take from a tower right now, as shares of its fire rate and range. The strongest of each counts. */
export function hardshipOf(game: Game, tower: Tower, callers = callersOf(game)): Readonly<Record<Hardship, number>> {
  if (!callers.length && !tower.cold && !tower.dust) return EASY;
  const worst = { cold: tower.cold?.share ?? 0, dust: tower.dust?.share ?? 0 };
  for (const { at, aura } of callers) if (aura.share > worst[aura.what] && dist(at, tower) <= aura.radius) worst[aura.what] = aura.share;
  return worst;
}
/** How far a tower reaches right now. */
export const rangeNow = (game: Game, tower: Tower) => statsOf(game, tower).range * (1 - hardshipOf(game, tower).dust);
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

const NONE = { others: [] as Alien[], share: 0 };
const linkable = ({ kind }: Alien) => !ALIENS[kind].link && !ALIENS[kind].phases;

/** What stays true from the moment all have moved until the tick is over: where everyone is, and who stands near whom. */
interface Standing {
  /** How many Binders there were when `near` was filled. */
  binders: number;
  near: Map<Alien, Alien[]>;
  /** Who can share a hit, and where, of the first `seen` aliens. */
  bodies: { alien: Alien; at: Point }[];
  seen: number;
  /** Per Binder all in its reach, of the first `seen` bodies. */
  crowds: Map<Alien, { seen: number; crowd: Alien[] }>;
  ranks?: Ranks;
}
const standing = new WeakMap<Alien[], Standing>();
/** Nobody moves for the rest of this tick, so `linkedTo` and `ranksOf` may remember who is where. The next tick has a new list and with it a clean slate. */
export const settle = ({ state }: Game) => void standing.set(state.aliens, fresh());
const fresh = (): Standing => ({ binders: 0, near: new Map(), bodies: [], seen: 0, crowds: new Map() });

/** All aliens as robots look at them. */
interface Ranks {
  /** Of how many aliens. */
  count: number;
  /** The furthest first, of two at the same place the older one; without bosses. */
  line: Alien[];
  bosses: Alien[];
  /** Whom every robot holds, by its ID. */
  held: Map<number, Alien[]>;
}
export function ranksOf({ state: { aliens } }: Game): Ranks {
  const now = standing.get(aliens);
  if (now?.ranks?.count === aliens.length) return now.ranks;
  const boss = (a: Alien) => !!ALIENS[a.kind].phases;
  const held = new Map<number, Alien[]>();
  for (const a of aliens) if (a.held) held.set(a.held.by, [...(held.get(a.held.by) ?? []), a]);
  const ranks = { count: aliens.length, line: aliens.filter((a) => !boss(a)).sort((a, b) => b.distance - a.distance || a.id - b.id), bosses: aliens.filter(boss), held };
  if (now) now.ranks = ranks;
  return ranks;
}
/** Where in `line` the first alien stands that is not as far as `distance`. */
export function rankBelow(line: Alien[], distance: number) {
  let [low, high] = [0, line.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (line[middle].distance < distance) high = middle;
    else low = middle + 1;
  }
  return low;
}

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

/** Towers fall silent; a longer silence is never cut short. */
export function silence(game: Game, at: Point, radius: number, time: number) {
  for (const t of game.state.towers) if (dist(t, at) <= radius) t.stunned = Math.max(t.stunned ?? 0, time * fitOf(game.mission, t.kind).stun);
}
