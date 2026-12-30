import { Group, Matrix4, Quaternion, Vector3 } from "three";
import type { Trap } from "../sim/types";
import { Flock } from "./flock";
import { EMBER } from "./palette";
import { shared } from "./shared";
import { Parts, SOLID } from "./surface";
import { mineShape, sawBlade } from "./towers/trapper";

const UP = new Vector3(0, 1, 0);
const AXLE = new Vector3(0, 0, 1);
const ROOM = 60;
const SHAPES = {
  blade: () => sawBlade(new Parts(), 0.24, [0, 0, 0], 16),
  mine: () => mineShape(new Parts(), 0.19, [0, 0, 0], { ...EMBER, glow: 3 }),
};
type Solid = keyof typeof SHAPES;
const cache: Partial<Record<Solid, ReturnType<Parts["build"]>>> = {};

/** Everything solid that lies or rolls on the path: one draw call per kind, none while there is nothing. */
export class TrapView {
  readonly group = new Group();
  private flocks = {} as Record<Solid, Flock>;
  private matrix = new Matrix4();
  private turn = new Quaternion();
  private spin = new Quaternion();
  private one = new Vector3(1, 1, 1);

  constructor() {
    for (const kind of Object.keys(SHAPES) as Solid[])
      this.flocks[kind] = new Flock(this.group, (cache[kind] ??= shared(SHAPES[kind]().build())), SOLID, ROOM, { castShadow: true, receiveShadow: true });
  }

  begin() {
    for (const flock of Object.values(this.flocks)) flock.begin();
  }

  /** `yaw`: its way over the ground; `roll`: how far a blade has turned. */
  put(kind: Exclude<Trap["kind"], "cloud">, at: Vector3, yaw: number, roll: number) {
    this.turn.setFromAxisAngle(UP, yaw).multiply(this.spin.setFromAxisAngle(AXLE, roll));
    this.flocks[kind].put(this.matrix.compose(at, this.turn, this.one));
  }

  end() {
    for (const flock of Object.values(this.flocks)) flock.end();
  }

  dispose() {
    for (const flock of Object.values(this.flocks)) flock.dispose();
  }
}
