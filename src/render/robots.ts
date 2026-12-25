import { Group, Matrix4, Quaternion, Vector3 } from "three";
import type { CommanderTower, TowerKind } from "../sim/types";
import { Flock } from "./flock";
import { shared } from "./shared";
import { Parts, SOLID } from "./surface";
import { MACHINES } from "./towers/commander";

const ROOM = 30;
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(0, 0, 1);
const cache: Partial<Record<CommanderTower, { body: ReturnType<Parts["build"]>; leg?: ReturnType<Parts["build"]> }>> = {};

interface Seen {
  at: Vector3;
  yaw: number;
  /** Cells walked, for its steps, and how fast it goes. */
  walked: number;
  pace: number;
  kick: number;
  used: number;
}
export interface Stand {
  kind: CommanderTower;
  key: string;
  to: Vector3;
  /** Where it looks while it stands. */
  yaw?: number;
  scale: number;
}

/** All robots on the board: per kind one draw call for the bodies and one for the legs. */
export class RobotView {
  readonly group = new Group();
  private flocks = new Map<CommanderTower, { body: Flock; leg?: Flock }>();
  private seen = new Map<string, Seen>();
  private beat = 0;
  private matrix = new Matrix4();
  private part = new Matrix4();
  private turn = new Quaternion();
  private lean = new Quaternion();
  private size = new Vector3();
  private way = new Vector3();

  private flock(kind: CommanderTower) {
    let flock = this.flocks.get(kind);
    if (!flock) {
      const { body, leg, legs } = MACHINES[kind];
      const shapes = (cache[kind] ??= { body: shared(body(new Parts()).build()), leg: leg && shared(leg(new Parts()).build()) });
      const make = (shape: ReturnType<Parts["build"]>, room: number) => new Flock(this.group, shape, SOLID, room, { castShadow: true });
      this.flocks.set(kind, (flock = { body: make(shapes.body, ROOM), leg: shapes.leg && make(shapes.leg, ROOM * legs.length) }));
    }
    return flock;
  }

  /** Bodies and legs of all kinds. */
  private all() {
    return [...this.flocks.values()].flatMap(({ body, leg }) => (leg ? [body, leg] : [body]));
  }

  begin() {
    this.beat++;
    for (const flock of this.all()) flock.begin();
  }

  put({ kind, key, to, yaw, scale }: Stand, dt: number) {
    const { body, leg } = this.flock(kind);
    let r = this.seen.get(key);
    if (!r) this.seen.set(key, (r = { at: to.clone(), yaw: yaw ?? 0, walked: 0, pace: 0, kick: 0, used: 0 }));
    r.used = this.beat;
    this.way.subVectors(to, r.at);
    const share = 1 - Math.exp(-dt * 12);
    const step = Math.hypot(this.way.x, this.way.z) * share;
    const speed = dt ? step / dt : 0;
    r.at.addScaledVector(this.way, share);
    r.walked += step;
    r.pace += (Math.min(1, speed / 0.8) - r.pace) * (1 - Math.exp(-dt * 10));
    const goal = speed > 0.25 ? -Math.atan2(this.way.z, this.way.x) : (yaw ?? r.yaw);
    r.yaw += Math.atan2(Math.sin(goal - r.yaw), Math.cos(goal - r.yaw)) * (1 - Math.exp(-dt * 9));
    r.kick = Math.max(0, r.kick - dt * 5);
    const { hip, legs, stride } = MACHINES[kind];
    const beat = (r.walked / stride) * Math.PI * 2;
    // It sinks a little with every step and leans back when it fires.
    const bob = legs.length ? (Math.abs(Math.sin(beat)) - 1) * 0.018 * r.pace : 0;
    this.turn.setFromAxisAngle(UP, r.yaw).multiply(this.lean.setFromAxisAngle(SIDE, r.kick * r.kick * 0.16 - r.pace * (legs.length ? 0.07 : 0.3)));
    this.way.copy(r.at).y += bob * scale;
    body.put(this.matrix.compose(this.way, this.turn, this.size.setScalar(scale)));
    if (!leg) return;
    this.turn.setFromAxisAngle(UP, r.yaw);
    this.matrix.compose(r.at, this.turn, this.size);
    for (const { x, z, step: phase } of legs) {
      const swing = Math.sin(beat + phase * Math.PI * 2) * (kind === "crawler" ? 0.4 : 0.62) * r.pace;
      const lift = Math.max(0, Math.cos(beat + phase * Math.PI * 2)) * 0.04 * r.pace;
      // Legs of a crawler point outwards, so those on the other side are turned round.
      const back = kind === "crawler" && z < 0;
      this.part.compose(this.way.set(x, hip + lift, z), this.lean.setFromAxisAngle(kind === "crawler" ? UP : SIDE, back ? Math.PI - swing : swing), this.size.setScalar(1));
      leg.put(this.part.premultiply(this.matrix));
    }
  }

  /** It hit or shot. */
  kick(key: string) {
    const r = this.seen.get(key);
    if (r) r.kick = 1;
  }

  /** Where the weapon of a robot is. */
  at(key: string) {
    const r = this.seen.get(key);
    return r && new Vector3(Math.cos(r.yaw) * 0.3, 0.38, -Math.sin(r.yaw) * 0.3).add(r.at);
  }

  end() {
    for (const flock of this.all()) flock.end();
    for (const [key, r] of this.seen) if (r.used !== this.beat) this.seen.delete(key);
  }

  dispose() {
    for (const flock of this.all()) flock.dispose();
  }
}

export const isCommander = (kind: TowerKind): kind is CommanderTower => kind in MACHINES;
