import { type BufferGeometry, type Group, InstancedMesh, type Material, type Matrix4 } from "three";

/** Many copies of one model in one draw call, set anew for every picture with `begin`, `put` and `end`. Makes room by itself, so nobody stays unseen. */
export class Flock {
  private mesh: InstancedMesh;

  /** `room`: how many it can hold at first. */
  constructor(private group: Group, shape: BufferGeometry, material: Material, room: number, private shadows: Partial<Pick<InstancedMesh, "castShadow" | "receiveShadow">> = {}) {
    this.mesh = this.make(shape, material, room);
  }

  private make(shape: BufferGeometry, material: Material, room: number) {
    const mesh = Object.assign(new InstancedMesh(shape, material, room), this.shadows, { frustumCulled: false, count: 0, visible: false });
    this.group.add(mesh);
    return mesh;
  }

  begin() {
    this.mesh.count = 0;
  }

  put(matrix: Matrix4) {
    const old = this.mesh;
    const room = old.instanceMatrix.count;
    if (old.count === room) {
      this.mesh = this.make(old.geometry, old.material as Material, room * 2);
      this.mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      this.mesh.count = room;
      this.group.remove(old);
      old.dispose();
    }
    this.mesh.setMatrixAt(this.mesh.count++, matrix);
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.dispose();
  }
}
