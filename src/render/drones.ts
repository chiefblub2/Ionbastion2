import { Group, Matrix4, Quaternion, Vector3 } from "three";
import type { PilotTower, TowerKind } from "../sim/types";
import { Flock } from "./flock";
import { shared } from "./shared";
import { Parts, SOLID } from "./surface";
import { DRONES } from "./towers/pilot";

const ROOM = 30;
const UP = new Vector3(0, 1, 0);
const cache: Partial<Record<PilotTower, ReturnType<Parts["build"]>>> = {};

/** Where a drone is drawn: it follows its place in the state softly, so it never jumps, and flies home when the wave is over. */
interface Seen {
  at: Vector3;
  yaw: number;
  bank: number;
  nose: number;
  used: number;
}
export interface Wish {
  kind: PilotTower;
  key: string;
  /** Where it should be. */
  to: Vector3;
  /** Parked: it comes down slowly and turns to the nose of the tower. */
  yaw?: number;
  scale: number;
}

/** All drones on the board, one draw call per kind. */
export class DroneView {
  readonly group = new Group();
  private flocks = new Map<PilotTower, Flock>();
  private seen = new Map<string, Seen>();
  private beat = 0;
  private matrix = new Matrix4();
  private turn = new Quaternion();
  private lean = new Quaternion();
  private size = new Vector3();
  private way = new Vector3();

  private flock(kind: PilotTower) {
    let flock = this.flocks.get(kind);
    if (!flock) this.flocks.set(kind, (flock = new Flock(this.group, (cache[kind] ??= shared(DRONES[kind](new Parts()).build())), SOLID, ROOM, { castShadow: true })));
    return flock;
  }

  begin() {
    this.beat++;
    for (const flock of this.flocks.values()) flock.begin();
  }

  put({ kind, key, to, yaw, scale }: Wish, dt: number) {
    let d = this.seen.get(key);
    if (!d) this.seen.set(key, (d = { at: to.clone(), yaw: yaw ?? 0, bank: 0, nose: 0, used: 0 }));
    d.used = this.beat;
    this.way.subVectors(to, d.at);
    const flat = Math.hypot(this.way.x, this.way.z);
    // Home at the pace of a drone, down only when it is over its place.
    const most = yaw === undefined ? Infinity : 4.5 * dt;
    const go = Math.min(flat * (1 - Math.exp(-dt * 9)), most);
    if (flat > 1e-4) {
      d.at.x += (this.way.x / flat) * go;
      d.at.z += (this.way.z / flat) * go;
    }
    const high = yaw !== undefined && flat > 0.25 ? Math.max(to.y, 1.15) : to.y;
    d.at.y += (high - d.at.y) * (1 - Math.exp(-dt * (yaw === undefined ? 6 : 4)));
    const speed = dt ? go / dt : 0;
    const goal = speed > 0.35 ? -Math.atan2(this.way.z, this.way.x) : (yaw ?? d.yaw);
    const by = Math.atan2(Math.sin(goal - d.yaw), Math.cos(goal - d.yaw));
    d.yaw += by * (1 - Math.exp(-dt * 7));
    d.bank += (Math.max(-0.7, Math.min(0.7, by * 0.9)) * Math.min(1, speed) - d.bank) * (1 - Math.exp(-dt * 6));
    d.nose += (Math.min(0.35, speed * 0.09) - d.nose) * (1 - Math.exp(-dt * 6));
    this.turn.setFromAxisAngle(UP, d.yaw).multiply(this.lean.setFromAxisAngle(this.way.set(1, 0, 0), -d.bank)).multiply(this.lean.setFromAxisAngle(this.way.set(0, 0, 1), -d.nose));
    this.flock(kind).put(this.matrix.compose(d.at, this.turn, this.size.setScalar(scale)));
  }

  /** Where a drone is seen, once it was `put`. */
  at(key: string) {
    return this.seen.get(key)?.at.clone();
  }

  end() {
    for (const flock of this.flocks.values()) flock.end();
    for (const [key, d] of this.seen) if (d.used !== this.beat) this.seen.delete(key);
  }

  dispose() {
    for (const flock of this.flocks.values()) flock.dispose();
  }
}

export const isPilot = (kind: TowerKind): kind is PilotTower => kind in DRONES;
