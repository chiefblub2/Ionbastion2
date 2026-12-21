import { BufferAttribute, type BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import type { AlienKind } from "../sim/types";
import { BIO, BONE, FLESH, SHELL } from "./palette";
import { CHITIN, CHITIN_DEPTH, Parts, ball, limb } from "./surface";

/** Bodies look along +x. Legs move by vertex weights, so a whole swarm is one draw call per kind. */
const leg = (p: Parts, x: number, side: number, phase: number, size: number, reach: number, finish = SHELL) => {
  const s = size;
  p.add(
    limb([[x, 0.2 * s, side * 0.1 * s], [x + reach * 0.3, 0.42 * s, side * 0.32 * s], [x + reach * 0.8, 0.2 * s, side * 0.52 * s], [x + reach, 0, side * 0.6 * s]], 0.045 * s, 0.01 * s, 5, 6),
    finish,
    { limb: (v) => {
      const w = Math.min(1, Math.max(0, (Math.abs(v.z) / s - 0.1) / 0.5));
      return [phase, 0.13 * s * w, 0.13 * s * w, 0];
    } },
  );
};

function skitter() {
  const p = new Parts();
  for (const side of [-1, 1]) [0.13, 0, -0.13].forEach((x, i) => leg(p, x, side, i * 2.1 + (side > 0 ? Math.PI : 0), 0.52, 0.12 - i * 0.13));
  p.add(ball(0.13, 14), SHELL, { at: [0.06, 0.15, 0], scale: [1.15, 0.72, 0.85] });
  // A raised, glowing abdomen under overlapping plates.
  p.add(ball(0.13, 14), { ...BIO, glow: 0.9 }, { at: [-0.17, 0.17, 0], scale: [1.25, 0.78, 0.82] });
  for (let i = 0; i < 4; i++) p.add(ball(0.135, 12), SHELL, { at: [-0.06 - i * 0.075, 0.2 - i * 0.008, 0], scale: [0.4, 0.72 - i * 0.06, 0.92 - i * 0.1], rot: [0, 0, 0.35] });
  p.add(ball(0.08, 10), { ...SHELL, color: 0x3a2a58 }, { at: [0.22, 0.15, 0], scale: [1.1, 0.8, 1] });
  for (const side of [-1, 1]) {
    p.add(ball(0.022, 6), BIO, { at: [0.275, 0.178, side * 0.042] });
    p.add(ball(0.014, 6), BIO, { at: [0.25, 0.2, side * 0.055] });
    p.add(limb([[0.27, 0.13, side * 0.04], [0.35, 0.12, side * 0.07], [0.4, 0.1, side * 0.02]], 0.016, 0.002, 5, 6), BONE, { limb: (v) => [0, 0, 0, side * 0.03 * Math.max(0, v.x - 0.27) * 8] });
    p.add(limb([[0.22, 0.2, side * 0.03], [0.3, 0.3, side * 0.09], [0.4, 0.31, side * 0.14]], 0.008, 0.002, 4, 6), SHELL);
  }
  return p.build();
}

function gnawer() {
  const p = new Parts();
  const hide = { ...FLESH, color: 0x4a2a52 };
  const armour = { ...SHELL, color: 0x3b2f3f, rough: 0.42 };
  for (const side of [-1, 1]) [0.2, 0, -0.2].forEach((x, i) => leg(p, x, side, i * 2.1 + (side > 0 ? Math.PI : 0), 0.8, 0.14 - i * 0.14, hide));
  p.add(ball(0.27, 14), hide, { at: [-0.06, 0.25, 0], scale: [1.3, 0.75, 1] });
  // Humped back in ridged plates with light between them.
  p.add(ball(0.25, 14), { ...BIO, color: 0xff6a3a, glow: 0.9 }, { at: [-0.08, 0.31, 0], scale: [1.22, 0.76, 0.95] });
  for (const x of [-0.23, -0.115, 0, 0.115, 0.22]) {
    const cut = Math.sqrt(1 - (x / 0.33) ** 2);
    p.add(ball(0.25, 16), armour, { at: [x - 0.08, 0.315, 0], scale: [0.27, 0.87 * cut, 1.1 * cut], rot: [0, 0, 0.12 - x * 0.8] });
    const top = 0.3 + 0.2 * cut;
    for (const side of [-1, 1]) p.add(limb([[x - 0.08, top - 0.03, side * 0.09], [x - 0.13, top + 0.09, side * 0.13], [x - 0.22, top + 0.14, side * 0.14]], 0.03, 0.002, 5, 4), BONE);
  }
  p.add(ball(0.16, 14), armour, { at: [0.33, 0.24, 0], scale: [1, 0.8, 1.15] });
  p.add(ball(0.07, 12), { ...BIO, color: 0xff6a3a, glow: 1.6 }, { at: [0.45, 0.18, 0], scale: [0.6, 0.7, 1.2] });
  for (const side of [-1, 1]) {
    for (const [dx, dy, dz] of [[0.43, 0.3, 0.09], [0.4, 0.34, 0.05], [0.4, 0.29, 0.14]]) p.add(ball(0.021, 6), { ...BIO, color: 0xffa03a }, { at: [dx, dy, side * dz] });
    p.add(limb([[0.4, 0.18, side * 0.13], [0.56, 0.17, side * 0.2], [0.68, 0.15, side * 0.12], [0.72, 0.14, side * 0.015]], 0.05, 0.008, 6, 8), BONE, { limb: (v) => [0, 0, 0, side * 0.3 * Math.max(0, v.x - 0.4)] });
    for (let i = 0; i < 3; i++) p.add(limb([[0.54 + i * 0.05, 0.16, side * (0.18 - i * 0.03)], [0.56 + i * 0.05, 0.155, side * (0.1 - i * 0.02)]], 0.018, 0.002, 5, 3), BONE, { limb: (v) => [0, 0, 0, side * 0.3 * Math.max(0, v.x - 0.4)] });
  }
  return p.build();
}

const BODIES: Record<AlienKind, () => BufferGeometry> = { skitter, gnawer };

export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
  scale: number;
  stride: number;
  strength: number;
  bite: number;
  death: number;
  flash: number;
}

const CAPACITY = 400;
const UP = new Vector3(0, 1, 0);

/** One instanced body per kind; refilled every frame with `begin`, `put`, `end`. */
export class Swarm {
  readonly group = new Group();
  private meshes = new Map<AlienKind, { mesh: InstancedMesh; anim: InstancedBufferAttribute; flash: InstancedBufferAttribute }>();
  private m = new Matrix4();
  private q = new Quaternion();
  private p = new Vector3();
  private s = new Vector3();

  constructor(kinds: AlienKind[]) {
    for (const kind of kinds) {
      const g = BODIES[kind]();
      if (!g.attributes.limb) g.setAttribute("limb", new BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
      const anim = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
      const flash = new InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
      for (const a of [anim, flash]) a.setUsage(DynamicDrawUsage);
      g.setAttribute("anim", anim);
      g.setAttribute("flash", flash);
      const mesh = new InstancedMesh(g, CHITIN, CAPACITY);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.customDepthMaterial = CHITIN_DEPTH;
      mesh.castShadow = mesh.receiveShadow = true;
      // Instances cover the whole board, so culling by the first pose would hide them.
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.meshes.set(kind, { mesh, anim, flash });
      this.group.add(mesh);
    }
  }

  begin() {
    for (const { mesh } of this.meshes.values()) mesh.count = 0;
  }

  put(kind: AlienKind, pose: Pose) {
    const { mesh, anim, flash } = this.meshes.get(kind)!;
    const i = mesh.count;
    if (i >= CAPACITY) return;
    mesh.count++;
    this.m.compose(this.p.set(pose.x, pose.y, pose.z), this.q.setFromAxisAngle(UP, pose.heading), this.s.setScalar(pose.scale));
    mesh.setMatrixAt(i, this.m);
    anim.setXYZW(i, pose.stride, pose.strength, pose.bite, pose.death);
    flash.setX(i, pose.flash);
  }

  end() {
    for (const { mesh, anim, flash } of this.meshes.values()) {
      mesh.instanceMatrix.needsUpdate = anim.needsUpdate = flash.needsUpdate = true;
    }
  }
}
