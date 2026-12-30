import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import { hash01 } from "../noise";
import { BIO, BONE, SHELL } from "../palette";
import { type Finish, type Parts, type Placement, limb } from "../surface";

export type Weights = NonNullable<Placement["limb"]>;
export type Spot = [number, number, number];

/** A leg with joints: thigh, knee cap, shin and claw. `at`: hip, knee, foot. */
export function jointed(p: Parts, [hip, knee, foot]: [Spot, Spot, Spot], thick: number, finish: Finish, weights: Weights, cap: Finish = finish) {
  const mix = (a: Spot, b: Spot, t: number, up = 0): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + up, a[2] + (b[2] - a[2]) * t];
  const ankle = mix(knee, foot, 0.72);
  p.add(limb([hip, mix(hip, knee, 0.55, thick * 0.5), knee], thick, thick * 0.62, 5, 3), finish, { limb: weights });
  p.add(limb([mix(hip, knee, 0.86, thick * 0.35), knee, mix(knee, foot, 0.16)], thick * 0.95, thick * 0.85, 5, 2), cap, { limb: weights });
  p.add(limb([knee, mix(knee, foot, 0.4, thick * 0.25), ankle], thick * 0.72, thick * 0.4, 5, 3), finish, { limb: weights });
  p.add(limb([mix(knee, foot, 0.62), ankle, foot], thick * 0.55, 0.002, 5, 2), BONE, { limb: weights });
}

/** Bodies look along +x. Legs move by vertex weights, so a whole swarm is one draw call per kind. */
export const leg = (p: Parts, x: number, side: number, phase: number, size: number, reach: number, finish = SHELL) => {
  const s = size;
  const weights: Weights = (v) => {
    const w = Math.min(1, Math.max(0, (Math.abs(v.z) / s - 0.1) / 0.5));
    return [phase, 0.13 * s * w, 0.13 * s * w, 0];
  };
  jointed(p, [[x, 0.2 * s, side * 0.1 * s], [x + reach * 0.45, 0.45 * s, side * 0.37 * s], [x + reach, 0, side * 0.62 * s]], 0.052 * s, finish, weights);
};

/** Something that glows. */
export const hue = (color: number, glow = 1.6) => ({ ...BIO, color, glow });

/** Weights of a leg by how far out a point lies: still at `from` the middle, all of the step at `to`. */
export const walk = (i: number, side: number, s: number, from: number, to: number): Weights => (v) => {
  const w = Math.min(1, Math.max(0, (Math.abs(v.z) - from) / (to - from)));
  return [i * 2.1 + (side > 0 ? Math.PI : 0), 0.15 * s * w, 0.14 * s * w, 0];
};

/** A splinter from one point to another: hard faces, thickest at a third of its way. For ice, glass and crystal. */
export function spike(from: Spot, to: Spot, wide: number, sides = 5, seed = 0) {
  const [a, b] = [new Vector3(...from), new Vector3(...to)];
  const axis = b.clone().sub(a);
  const u = new Vector3(0, 1, 0).cross(axis);
  if (u.length() < 1e-4) u.set(1, 0, 0);
  u.normalize();
  const v = axis.clone().cross(u).normalize();
  const corner = (k: number, t: number, r: number) => {
    const turn = ((k % sides) / sides) * Math.PI * 2 + seed;
    const own = r * wide * (0.75 + 0.5 * hash01(k % sides, seed * 10, 301));
    return a
      .clone()
      .addScaledVector(axis, t * (1 + 0.16 * (hash01(k % sides, seed * 10, 302) - 0.5) * Number(t > 0)))
      .addScaledVector(u, Math.cos(turn) * own)
      .addScaledVector(v, Math.sin(turn) * own);
  };
  const at: number[] = [];
  const face = (...points: Vector3[]) => points.forEach((p) => at.push(p.x, p.y, p.z));
  for (let k = 0; k < sides; k++) {
    const [a0, a1, b0, b1] = [corner(k, 0, 0.8), corner(k + 1, 0, 0.8), corner(k, 0.45, 1), corner(k + 1, 0.45, 1)];
    face(a0, a1, b0); face(a1, b1, b0); face(b0, b1, b);
  }
  const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}
