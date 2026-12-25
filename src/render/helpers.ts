import { Vector3 } from "three";
import { TOWERS } from "../content/towers";
import { towerStats } from "../sim/combat";
import { STEP } from "../sim/game";
import { linking, linksOf } from "../sim/links";
import { pointAt } from "../sim/path";
import { ROLL_SPEED as BLADE_SPEED, THROW } from "../sim/traps";
import { type Squad, placeOf } from "../sim/troops";
import type { GameMap, Point, TowerKind } from "../sim/types";
import type { Board } from "./board";
import type { Crowd } from "./crowd";
import { DroneView, isPilot } from "./drones";
import { LinkView } from "./links";
import { LOOKS } from "./models";
import { hash01 } from "./noise";
import { FX } from "./palette";
import { RobotView, isCommander } from "./robots";
import { PATH_DEPTH, cellHeight, smoothAt, toWorld, worldX, worldZ } from "./space";
import { LINK_EDGE, LINK_HEIGHT } from "./towers/engineer";
import { TrapView } from "./traps";
import type { Units } from "./units";

/** Drones and robots are larger once they have left their tower. */
const OUTSIDE = 1.1;

/** What towers send out or put between them: traps, robots, drones and links. */
export class Helpers {
  private map: GameMap;
  readonly traps = new TrapView();
  readonly drones = new DroneView();
  readonly robots = new RobotView();
  readonly links = new LinkView();
  /** Whom each robot fought last. */
  private foes = new Map<number, number>();
  /** The last time held aliens hit back. */
  private round = 0;
  /** What the player is about to place, to show what it would be linked to. */
  plan?: { kind: TowerKind; at: Point };

  constructor(private board: Board, private crowd: Crowd, private units: Units) {
    this.map = board.game.mission.map;
  }

  dispose() {
    for (const view of [this.traps, this.drones, this.robots, this.links]) view.dispose();
  }

  private toWorld = (p: Point, y = 0) => toWorld(this.map, p, y);

  /** What lies on the path: thrown there in an arc, then rolling, waiting or burning. */
  drawTraps(alpha: number, dt: number) {
    const s = this.board.game.state;
    this.traps.begin();
    for (const trap of s.traps) {
      if (trap.kind === "cloud") {
        const at = this.toWorld(pointAt(this.map, trap.distance), -PATH_DEPTH + 0.08);
        this.board.fx.lamp(at, FX.acid, 0.35 * Math.min(1, trap.left), trap.radius * 1.5);
        this.board.beats.each(0.75, trap.id, 0, () => this.board.fx.fume(at, trap.radius));
        continue;
      }
      const blade = trap.kind === "blade";
      // Between two ticks a blade is a little behind.
      const d = trap.distance + (blade && trap.arm <= 0 ? BLADE_SPEED * STEP * (1 - alpha) : 0);
      const p = smoothAt(this.map, d);
      const at = new Vector3(worldX(this.map, p.x), -PATH_DEPTH + (blade ? 0.24 : 0.01), worldZ(this.map, p.y));
      const a = smoothAt(this.map, d - 0.12);
      const b = smoothAt(this.map, d + 0.12);
      if (trap.arm > 0) {
        const from = this.units.get(trap.tower)?.model.root.position;
        const t = 1 - Math.max(0, trap.arm - alpha * STEP) / THROW;
        if (from) at.lerpVectors(from.clone().setY(from.y + 0.6), at, t);
        at.y += Math.sin(t * Math.PI) * 0.45;
      } else if (blade && dt) {
        const foot = at.clone().setY(-PATH_DEPTH + 0.03);
        this.board.fx.glow(foot);
        this.board.beats.each(0.5, trap.id, 1, () => this.board.fx.grind(foot));
      }
      this.traps.put(trap.kind, at, -Math.atan2(b.y - a.y, b.x - a.x), blade ? this.board.time * 22 : 0);
    }
    this.traps.end();
  }

  drawLinks() {
    const { towers } = this.board.game.state;
    const plan = this.plan && linking(this.plan.kind) ? { id: -1, kind: this.plan.kind, ...this.plan.at } : undefined;
    this.links.begin();
    if (!plan && !towers.some((t) => t.links?.length)) return this.links.end();
    const all = plan ? [...towers, plan] : towers;
    const links = plan ? linksOf(this.board.game.mission, all) : new Map(towers.map((t) => [t.id, t.links ?? []]));
    const mast = (t: { x: number; y: number }, height: number) => this.toWorld(t, cellHeight(this.map, t.x, t.y) + height);
    for (const a of all) for (const id of links.get(a.id) ?? []) {
      const b = all.find((t) => t.id === id)!;
      if (a.id > b.id) continue;
      const fresh = a.id < 0;
      this.links.put(mast(a, LINK_HEIGHT), mast(b, LINK_HEIGHT), fresh ? 0xffffff : 0x38e8bc, fresh ? 0.032 : 0.024, LINK_EDGE);
      // Between two pylons burns a beam, all the time.
      if (a.kind === "pylon" && b.kind === "pylon") this.links.put(mast(a, 0.72), mast(b, 0.72), 0xff6a1c, 0.035, 0.1);
    }
    this.links.end();
  }

  /** A robot turns to the alien it fights. Where its weapon is, if it is on the board. */
  attack(robot: number, alien: number) {
    this.foes.set(robot, alien);
    const key = this.robotKey(robot);
    const from = this.robots.at(key);
    this.robots.kick(key);
    return from;
  }
  lose(robot: number) {
    this.foes.delete(robot);
  }
  drone(id: number) {
    return this.drones.at(this.droneKey(id));
  }

  private robotKey(id: number) {
    const r = this.board.game.state.robots.find((o) => o.id === id);
    return r ? `${r.tower}-${r.slot}` : "";
  }

  /** Robots on the path, and those that still wait in their tower. */
  drawRobots(real: number, moving: boolean) {
    const s = this.board.game.state;
    this.robots.begin();
    for (const t of s.towers) {
      if (!isCommander(t.kind)) continue;
      const u = this.units.get(t.id)!;
      const { docks = [], head, root } = u.model;
      const scale = root.scale.x * OUTSIDE;
      const parked = root.scale.x * head.scale.x;
      const air = TOWERS[t.kind].targets[0] === "air";
      const max = s.robots.some((r) => r.hurt) ? (towerStats(this.board.game.mission, t).attack as Squad).hp : 1;
      root.updateMatrixWorld(true);
      docks.forEach((dock, slot) => {
        const key = `${t.id}-${slot}`;
        const r = s.robots.find((o) => o.tower === t.id && o.slot === slot);
        if (!r) {
          // One that was destroyed leaves its place empty until it is rebuilt.
          if (!t.lost) this.robots.put({ kind: t.kind as never, key, to: head.localToWorld(new Vector3(...dock)), yaw: u.yaw, scale: parked }, real);
          return;
        }
        const way = r.way ?? 0;
        const to = this.toWorld(placeOf(this.board.game, r, t), (air ? 0.95 : -PATH_DEPTH) * (1 - way) + (cellHeight(this.map, t.x, t.y) + (air ? docks[slot][1] : 0.1)) * way);
        if (air) to.y += Math.sin(this.board.time * 2.4 + r.id) * 0.05;
        const foe = this.crowd.at(this.foes.get(r.id) ?? -1);
        const front = pointAt(this.map, Math.max(0, r.distance - 0.4));
        const look = foe ?? this.toWorld(front);
        this.robots.put({ kind: t.kind as never, key, to, yaw: -Math.atan2(look.z - to.z, look.x - to.x), scale: scale * 1.14 }, real);
        if (r.hurt) this.board.bars.put(to.x, to.y + (t.kind === "crawler" ? 0.55 : 0.9) * scale, to.z, 0.42, 1 - r.hurt / max, "drill");
        if (air) this.board.beats.each(0.5, r.id, 0, () => this.board.fx.falling(new Vector3(to.x, to.y - 0.02, to.z)));
      });
    }
    this.robots.end();
    const round = Math.floor(s.tick / 14);
    if (!moving || round === this.round) return;
    this.round = round;
    // Aliens that are held hit back.
    for (const a of s.aliens) {
      if (!a.held || a.stun?.left || hash01(round, a.id) > 0.55) continue;
      this.crowd.bite(a.id);
      const r = this.robots.at(this.robotKey(a.held.by));
      if (r) this.board.fx.struck(r);
    }
  }

  private droneKey(id: number) {
    const d = this.board.game.state.drones.find((o) => o.id === id);
    return d ? `${d.tower}-${d.slot}` : "";
  }

  /** Every drone a tower has: over its target when it is out, on its place in the tower otherwise. `real` moves those that fly home after a wave. */
  drawDrones(real: number, moving: boolean) {
    const s = this.board.game.state;
    this.drones.begin();
    for (const t of s.towers) {
      if (!isPilot(t.kind)) continue;
      const u = this.units.get(t.id)!;
      const { docks = [], head, root } = u.model;
      const scale = root.scale.x * OUTSIDE;
      const parked = root.scale.x * head.scale.x;
      root.updateMatrixWorld(true);
      docks.forEach((dock, slot) => {
        const key = `${t.id}-${slot}`;
        const out = s.drones.find((d) => d.tower === t.id && d.slot === slot);
        if (!out || s.status !== "wave") {
          this.drones.put({ kind: t.kind as never, key, to: head.localToWorld(new Vector3(...dock)), yaw: u.yaw, scale: parked }, real);
          return;
        }
        const target = out.target === undefined ? undefined : this.crowd.at(out.target);
        const to = this.toWorld(out, (target && target.y > 0.5 ? target.y + 0.45 : 1.05) + Math.sin(this.board.time * 2.6 + out.id) * 0.05);
        // They circle what they fight; bombers keep to their line.
        if (!out.run && target) {
          const a = this.board.time * 1.5 + slot * 2.1 + t.id;
          const r = t.kind === "shocker" ? 0.12 : 0.42;
          to.x += Math.cos(a) * r;
          to.z += Math.sin(a) * r;
        }
        this.drones.put({ kind: t.kind as never, key, to, scale }, moving ? real : 0);
        if (!moving) return;
        const at = this.drones.at(key)!;
        this.board.fx.lamp(at, LOOKS[t.kind].gleam, 0.3, 0.8);
        if (t.kind === "tractor" && target) this.board.beats.each(0.5, out.id, 0, () => this.board.fx.towing(at, new Vector3(target.x, Math.max(target.y, 0), target.z)));
      });
    }
    this.drones.end();
  }
}
