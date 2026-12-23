import { InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { spike } from "./bodies/kit";
import { shared } from "./shared";
import { Parts, atmosphere } from "./surface";

const UP = new Vector3(0, 1, 0);
const ROOM = 80;
/** Clear enough to see who waits inside. */
const CLEAR = shared(new MeshStandardMaterial({ color: 0x9cc4ec, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.62, emissive: 0x24408c, emissiveIntensity: 0.5 }));
CLEAR.onBeforeCompile = (shader) => atmosphere(shader);
let shape: ReturnType<Parts["build"]> | undefined;

/** A block of splinters around an alien of size 1. */
function block() {
  const p = new Parts();
  const ice = { color: 0xffffff };
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4;
    const r = i ? 0.3 + (i % 3) * 0.28 : 0;
    p.add(spike([Math.cos(a) * r, -0.05, Math.sin(a) * r], [Math.cos(a) * r * 1.5, i ? 1.1 + (i % 4) * 0.35 : 2.5, Math.sin(a) * r * 1.5], i ? 0.5 : 0.75, 6, i * 1.7), ice);
  }
  return p.build();
}

/** The ice around whoever is about to come back. */
export class IceView {
  readonly mesh = new InstancedMesh((shape ??= shared(block())), CLEAR, ROOM);
  private matrix = new Matrix4();
  private turn = new Quaternion();

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  begin() {
    this.mesh.count = 0;
  }

  put({ x, y, z, heading }: { x: number; y: number; z: number; heading: number }, size: number) {
    if (this.mesh.count < ROOM) this.mesh.setMatrixAt(this.mesh.count++, this.matrix.compose(new Vector3(x, y, z), this.turn.setFromAxisAngle(UP, heading), new Vector3(size, size, size)));
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.dispose();
  }
}
