import { Vector3 } from "three";
import { ALIENS } from "../content/aliens";
import { kindsIn } from "../content/race";
import { burrowOf, isBelow, phaseOf, veilOn } from "../sim/alien";
import { STEP } from "../sim/game";
import { dist, pointAt } from "../sim/path";
import type { Alien, AlienKind, GameMap } from "../sim/types";
import { FLIGHT, type Pose, STRIDE, Swarm } from "./aliens";
import type { Board } from "./board";
import { IceView } from "./ice";
import { hash01 } from "./noise";
import { barHeight } from "./overlay";
import { FX } from "./palette";
import { PATH_DEPTH, smoothAt, turnTo, worldX, worldZ } from "./space";

const DEATH_TIME = 0.85;

/** 0 to 1 with a soft start and end. */
const ease = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** `low`: how far a flyer has been pulled down, 1 on the ground. */
export type Seen = Pose & { kind: AlienKind; low: number };

/** All aliens: where they are in this picture, how they move, what they show, and how they fall apart. */
export class Crowd {
  private map: GameMap;
  readonly swarm: Swarm;
  readonly ice = new IceView();
  private poses = new Map<number, Seen>();
  private flashes = new Map<number, number>();
  private bites = new Map<number, number>();
  /** Who stands frozen, to show how it breaks out. */
  private frozen = new Set<number>();
  readonly dying: { kind: AlienKind; pose: Pose; age: number }[] = [];

  constructor(private board: Board, simple = false) {
    const { mission } = board.game;
    this.map = mission.map;
    this.swarm = new Swarm(kindsIn(mission.waves), mission.swarm, simple);
  }

  dispose() {
    this.ice.dispose();
  }

  /** How an alien stood in the last picture. */
  at(id: number) {
    return this.poses.get(id);
  }

  /** Middle of a drawn alien, where shots land. */
  body(id: number) {
    const p = this.poses.get(id);
    return p && new Vector3(p.x, p.y + (p.y > 0.5 ? 0 : ALIENS[p.kind].size * 0.75), p.z);
  }

  /** Threads from a Binder to whoever shares damage with it. Needs the positions of all of them. */
  private tether(binder: Alien, dt: number) {
    const s = this.board.game.state;
    const { fx } = this.board;
    const from = this.body(binder.id);
    if (!from) return;
    from.y += 0.4;
    const at = pointAt(this.map, binder.distance);
    for (const a of s.aliens) {
      // A new thread just before the last one fades.
      const beat = this.board.time / 0.28 + hash01(a.id, binder.id);
      if (Math.floor(beat) === Math.floor(beat - dt / 0.28) || ALIENS[a.kind].link || ALIENS[a.kind].phases || dist(at, pointAt(this.map, a.distance)) > ALIENS[binder.kind].link!.radius) continue;
      const to = this.body(a.id);
      if (to) fx.thread(from, to);
    }
  }

  /** How much the way turns ahead. */
  private lean(d: number, heading: number) {
    const [a, b] = [smoothAt(this.map, d + 0.4), smoothAt(this.map, d + 0.64)];
    return turnTo(heading, Math.atan2(b.y - a.y, b.x - a.x)) - heading;
  }

  private pose(alien: Alien, alpha: number, dt: number): Seen {
    const { fx, time } = this.board;
    const def = ALIENS[alien.kind];
    const d = alien.distance - def.speed * alien.pace * STEP * (1 - alpha);
    const p = smoothAt(this.map, d);
    const a = smoothAt(this.map, d - 0.12);
    const b = smoothAt(this.map, d + 0.12);
    const heading = Math.atan2(b.y - a.y, b.x - a.x);
    // Everyone keeps a lane, so a crowd fills the path instead of a line.
    const lane = (hash01(alien.id, 3) - 0.5) * Math.max(0, 0.66 - def.size * 0.7);
    const { glide } = def;
    // Some take off for part of the way: up and down over half a cell.
    const along = glide ? d % glide.period : 0;
    const flight = def.layer === "air" ? 1 : glide ? ease(Math.min((along - glide.period + glide.above) / 0.6 + 0.5, (glide.period - along) / 0.6 + 0.5)) : 0;
    const air = flight > 0.5;
    // A leap is an arc over the way.
    const far = alien.leap && (def.leap?.cells ?? phaseOf(alien)?.leap?.cells ?? alien.leap);
    const jump = far ? Math.sin((1 - alien.leap! / far) * Math.PI) : 0;
    // A flyer in a net drops fast and rises slowly.
    const low = alien.down ? Math.min(1, (alien.down.time - alien.down.left) / 0.22, alien.down.left / 0.45) : 0;
    const height = FLIGHT * (1 - low) + (0.12 - PATH_DEPTH) * low;
    // A burrower sinks and comes up over half a cell.
    const burrow = burrowOf(alien);
    const { period, below } = burrow ?? { period: 1, below: 0 };
    const phase = d % period;
    const sunk = burrow ? Math.min(1, Math.max(0, Math.min((phase - (period - below)) / 0.5 + 0.5, 1)) + Math.max(0, 1 - phase / 0.5) * Number(d > period)) : 0;
    const flash = Math.max(0, (this.flashes.get(alien.id) ?? 0) - dt * 7);
    const bite = Math.max(0, (this.bites.get(alien.id) ?? 0) - dt * 0.9);
    this.flashes.set(alien.id, flash);
    this.bites.set(alien.id, bite);
    // Out of the nest they rise from below.
    const rise = Math.min(1, Math.max(0, d / 0.7));
    const stride = (air ? time : d) * STRIDE[alien.kind] + alien.id;
    // Heavy bodies roll from foot to foot and shake the dust out of the ground.
    const heavy = air ? 0 : Math.max(0, def.size - 0.3);
    if (heavy && !sunk && dt && Math.floor(stride / Math.PI) !== Math.floor((stride - def.speed * alien.pace * dt * STRIDE[alien.kind]) / Math.PI)) {
      const side = Math.cos(stride) > 0 ? 1 : -1;
      fx.step(
        new Vector3(worldX(this.map, p.x) - Math.sin(heading) * (lane + side * def.size * 0.8), 0.04 - PATH_DEPTH, worldZ(this.map, p.y) + Math.cos(heading) * (lane + side * def.size * 0.8)),
        def.size
      );
    }
    return {
      kind: alien.kind,
      x: worldX(this.map, p.x) - Math.sin(heading) * lane,
      low,
      y:
        (height * (0.25 + 0.75 * rise) + Math.sin(time * 2.2 + alien.id) * 0.06 * (1 - low)) * flight +
        (-PATH_DEPTH - (1 - rise) * 0.45 - sunk * (def.phases ? 1.9 : 0.62) + jump * (0.55 + def.size * 0.5)) * (1 - flight),
      z: worldZ(this.map, p.y) + Math.cos(heading) * lane,
      heading: -heading,
      scale: 0.92 + hash01(alien.id, 4) * 0.2,
      stride,
      // Flyers lean into their curves.
      roll: air ? Math.max(-0.5, Math.min(0.5, turnTo(0, this.lean(d, heading)) * 1.3)) : Math.sin(stride) * Math.min(0.09, 0.02 + heavy * 0.13),
      pitch: air ? 0 : jump ? Math.cos((1 - alien.leap! / far!) * Math.PI) * 0.4 : Math.sin(stride * 2 + 0.6) * Math.min(0.045, 0.015 + heavy * 0.05),
      strength: 1,
      bite,
      death: 0,
      flash,
      frost: alien.slow ? (def.phases ? 0.35 : 1) : 0,
      acid: alien.acid ? 1 : 0,
    };
  }

  /** A hit lights it up, `strength` 0 to 1. */
  flash(id: number, strength: number) {
    this.flashes.set(id, strength);
  }
  /** Its jaws snap. */
  bite(id: number) {
    this.bites.set(id, 1);
  }
  freeze(id: number) {
    this.frozen.add(id);
  }
  /** Leaves a body that dissolves, and says where. */
  die(id: number) {
    const pose = this.poses.get(id);
    if (pose) this.dying.push({ kind: pose.kind, pose: { ...pose, flash: 0.5, bite: 0 }, age: 0 });
    return pose;
  }

  /** `after`: seconds for what goes on when the wave is over. */
  render(alpha: number, dt: number, after: number) {
    const s = this.board.game.state;
    const { bars, beats, fx } = this.board;
    this.swarm.begin();
    this.ice.begin();
    this.poses.clear();
    for (const alien of s.aliens) {
      const pose = this.pose(alien, alpha, dt);
      this.poses.set(alien.id, pose);
      // Unheld, a Shade is only half there.
      this.swarm.put(alien.kind, veilOn(alien) ? { ...pose, death: -0.3 } : pose);
      if (alien.crack || alien.stun) beats.each(0.12, alien.id, 0, () => fx.mark(this.body(alien.id)!, alien.stun && alien.stun.left > 0 ? 0xc58bff : 0xffb35a));
      const def = ALIENS[alien.kind];
      const foot = (height: number) => new Vector3(pose.x, -PATH_DEPTH + height, pose.z);
      const { guard } = alien;
      if (guard) beats.each(0.6, alien.id, 7, () => fx.guard(foot(0.1), FX[guard]));
      const hidden = isBelow(alien);
      if (hidden) beats.each(0.35, alien.id, 1, () => fx.dirt(foot(0.05)));
      const crust = alien.crust && alien.crust / (def.crust ?? phaseOf(alien)?.crust?.hits ?? alien.crust);
      if ((crust || alien.hp < alien.maxHp) && !hidden && !def.phases)
        bars.put(pose.x, barHeight(def, pose, !!alien.leap), pose.z, 0.24 + def.size * 0.75, crust || alien.hp / alien.maxHp, crust ? "crust" : "alien");
      const { shield, aura } = def;
      if (shield) beats.each(0.3, alien.id, 2, () => fx.veil(foot(0.1), shield.radius));
      if (aura && !alien.ice && !hidden) beats.each(0.55, alien.id, 3, () => fx.gust(foot(0.1), aura.radius, aura.what));
      if (alien.ice) this.ice.put(pose, def.size);
      else if (this.frozen.delete(alien.id)) fx.ice(new Vector3(pose.x, pose.y + def.size, pose.z), def.size);
      if (def.phases && def.warm) beats.each(0.4, alien.id, 5, () => fx.furnace(new Vector3(pose.x, pose.y + 1.4, pose.z)));
    }
    if (dt) for (const alien of s.aliens) if (ALIENS[alien.kind].link) this.tether(alien, dt);
    for (const id of this.flashes.keys()) if (!this.poses.has(id)) this.flashes.delete(id);
    for (const id of this.bites.keys()) if (!this.poses.has(id)) this.bites.delete(id);
    // The last death ends the wave and stops its clock, so bodies go on in real time then, like the effects.
    for (const d of this.dying) {
      d.age += after;
      const death = d.age / DEATH_TIME;
      if (death < 1) this.swarm.put(d.kind, { ...d.pose, death, strength: 1 - death, flash: Math.max(0, 0.5 - d.age * 4) });
    }
    // The oldest are always in front.
    while (this.dying.length && this.dying[0].age >= DEATH_TIME) this.dying.shift();
    this.swarm.end();
    this.ice.end();
  }
}
