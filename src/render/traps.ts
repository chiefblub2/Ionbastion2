import { Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import type { Trap } from "../sim/types";
import { EMBER } from "./palette";
import { shared } from "./shared";
import { Parts, SOLID } from "./surface";
import { mineShape, sawBlade } from "./towers/trapper";

const UP = new Vector3(0, 1, 0);
const AXLE = new Vector3(0, 0, 1);
const ROOM = 240;
const SHAPES = {
  blade: () => sawBlade(new Parts(), 0.24, [0, 0, 0], 16),
  mine: () => mineShape(new Parts(), 0.19, [0, 0, 0], { ...EMBER, glow: 3 }),
};
type Solid = keyof typeof SHAPES;
const cache: Partial<Record<Solid, ReturnType<Parts["build"]>>> = {};

/** Everything solid that lies or rolls on the path: one draw call per kind, none while there is nothing. */
export class TrapView {
  readonly group = new Group();
  private meshes = {} as Record<Solid, InstancedMesh>;
  private matrix = new Matrix4();
  private turn = new Quaternion();
  private spin = new Quaternion();
  private one = new Vector3(1, 1, 1);

  constructor() {
    for (const kind of Object.keys(SHAPES) as Solid[]) {
      const mesh = new InstancedMesh((cache[kind] ??= shared(SHAPES[kind]().build())), SOLID, ROOM);
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      this.meshes[kind] = mesh;
      this.group.add(mesh);
    }
    this.begin();
  }

  begin() {
    for (const mesh of Object.values(this.meshes)) mesh.count = 0;
  }

  /** `yaw`: its way over the ground; `roll`: how far a blade has turned. */
  put(kind: Exclude<Trap["kind"], "cloud">, at: Vector3, yaw: number, roll: number) {
    const mesh = this.meshes[kind];
    if (mesh.count >= ROOM) return;
    this.turn.setFromAxisAngle(UP, yaw).multiply(this.spin.setFromAxisAngle(AXLE, roll));
    mesh.setMatrixAt(mesh.count++, this.matrix.compose(at, this.turn, this.one));
  }

  end() {
    for (const mesh of Object.values(this.meshes)) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const mesh of Object.values(this.meshes)) mesh.dispose();
  }
}
