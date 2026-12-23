import { BufferAttribute, type BufferGeometry, DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { ALIENS } from "../content/aliens";
import type { AlienKind, Swarm as Mutations } from "../sim/types";
import { mutate } from "./xeno";
import { BIO, BONE, FLESH, SHELL } from "./palette";
import { CHITIN, CHITIN_DEPTH, type Finish, Parts, type Placement, ball, limb, ring, slab, turned } from "./surface";

type Weights = NonNullable<Placement["limb"]>;
type Spot = [number, number, number];

/** A leg with joints: thigh, knee cap, shin and claw. `at`: hip, knee, foot. */
function jointed(p: Parts, [hip, knee, foot]: [Spot, Spot, Spot], thick: number, finish: Finish, weights: Weights, cap: Finish = finish) {
  const mix = (a: Spot, b: Spot, t: number, up = 0): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + up, a[2] + (b[2] - a[2]) * t];
  const ankle = mix(knee, foot, 0.72);
  p.add(limb([hip, mix(hip, knee, 0.55, thick * 0.5), knee], thick, thick * 0.62, 5, 3), finish, { limb: weights });
  p.add(limb([mix(hip, knee, 0.86, thick * 0.35), knee, mix(knee, foot, 0.16)], thick * 0.95, thick * 0.85, 5, 2), cap, { limb: weights });
  p.add(limb([knee, mix(knee, foot, 0.4, thick * 0.25), ankle], thick * 0.72, thick * 0.4, 5, 3), finish, { limb: weights });
  p.add(limb([mix(knee, foot, 0.62), ankle, foot], thick * 0.55, 0.002, 5, 2), BONE, { limb: weights });
}

/** Bodies look along +x. Legs move by vertex weights, so a whole swarm is one draw call per kind. */
const leg = (p: Parts, x: number, side: number, phase: number, size: number, reach: number, finish = SHELL) => {
  const s = size;
  const weights: Weights = (v) => {
    const w = Math.min(1, Math.max(0, (Math.abs(v.z) / s - 0.1) / 0.5));
    return [phase, 0.13 * s * w, 0.13 * s * w, 0];
  };
  jointed(p, [[x, 0.2 * s, side * 0.1 * s], [x + reach * 0.45, 0.45 * s, side * 0.37 * s], [x + reach, 0, side * 0.62 * s]], 0.052 * s, finish, weights);
};

function skitter() {
  const p = new Parts();
  for (const side of [-1, 1]) [0.13, 0, -0.13].forEach((x, i) => leg(p, x, side, i * 2.1 + (side > 0 ? Math.PI : 0), 0.52, 0.12 - i * 0.13));
  p.add(ball(0.13, 14), SHELL, { at: [0.06, 0.15, 0], scale: [1.15, 0.72, 0.85] });
  // A raised, glowing abdomen under overlapping plates.
  p.add(ball(0.13, 14), { ...BIO, glow: 0.9 }, { at: [-0.17, 0.17, 0], scale: [1.25, 0.78, 0.82] });
  for (let i = 0; i < 4; i++) p.add(ball(0.135, 12), SHELL, { at: [-0.06 - i * 0.075, 0.2 - i * 0.008, 0], scale: [0.4, 0.72 - i * 0.06, 0.92 - i * 0.1], rot: [0, 0, 0.35] });
  for (let i = 0; i < 4; i++) p.add(limb([[-0.05 - i * 0.075, 0.27 - i * 0.012, 0], [-0.09 - i * 0.075, 0.325 - i * 0.014, 0], [-0.15 - i * 0.075, 0.345 - i * 0.02, 0]], 0.018, 0.002, 4, 3), BONE);
  for (const side of [-1, 1]) p.add(limb([[-0.3, 0.16, side * 0.03], [-0.4, 0.21, side * 0.07], [-0.47, 0.32, side * 0.05]], 0.02, 0.002, 4, 4), SHELL);
  // A brow plate juts over the eyes.
  p.add(slab([[-0.08, 0], [0.09, -0.02], [0.13, -0.035], [0.02, 0.03]], 0.1, 0.012), SHELL, { at: [0.21, 0.205, 0] });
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

const hue = (color: number, glow = 1.6) => ({ ...BIO, color, glow });

/** A skitter's young: few faces, because they come by the dozen. */
function mite() {
  const p = new Parts();
  for (const side of [-1, 1]) [0.06, -0.05].forEach((x, i) => p.add(
    limb([[x, 0.07, side * 0.03], [x + 0.02, 0.13, side * 0.09], [x + 0.03 - i * 0.05, 0, side * 0.15]], 0.014, 0.003, 4, 4),
    SHELL,
    { limb: (v) => [i * Math.PI + (side > 0 ? Math.PI : 0), 0.05 * Math.abs(v.z) * 6, 0.04 * Math.abs(v.z) * 6, 0] },
  ));
  p.add(ball(0.08, 10), SHELL, { at: [0.01, 0.085, 0], scale: [1.25, 0.7, 0.85] });
  p.add(ball(0.055, 8), hue(0xff3fa8, 1.2), { at: [-0.08, 0.1, 0], scale: [1.2, 0.8, 0.9] });
  for (const side of [-1, 1]) p.add(ball(0.013, 5), BIO, { at: [0.105, 0.1, side * 0.025] });
  return p.build();
}

/** A walking wall: layered slabs and a horned shield for a face. */
function bulwark() {
  const p = new Parts();
  const plateFinish = { color: 0x554a63, metal: 0.45, rough: 0.5, skin: "chitin" as const };
  const hide = { ...FLESH, color: 0x33203f };
  for (const side of [-1, 1]) [0.26, 0, -0.26].forEach((x, i) => jointed(p, [[x, 0.28, side * 0.18], [x + 0.05, 0.32, side * 0.4], [x + 0.02, 0, side * 0.44]], 0.1, hide, (v) => { const w = Math.min(1, Math.max(0, (0.34 - v.y) / 0.3)); return [i * 2.1 + (side > 0 ? Math.PI : 0), 0.09 * w, 0.07 * w, 0]; }));
  p.add(ball(0.33, 16), hide, { at: [-0.03, 0.32, 0], scale: [1.25, 0.72, 0.95] });
  p.add(ball(0.3, 14), hue(0x55c8ff, 0.8), { at: [-0.05, 0.37, 0], scale: [1.2, 0.75, 0.95] });
  // Domed plates overlap from the neck to the tail, each with a keel and spikes at its hem.
  for (let i = 0; i < 5; i++) {
    const x = 0.27 - i * 0.16;
    const w = [0.78, 0.98, 1.06, 0.98, 0.78][i];
    p.add(ball(0.36, 11), plateFinish, { at: [x, 0.33, 0], scale: [0.36, 0.86 * w, 1.1 * w], rot: [0, 0, 0.3 - i * 0.05] });
    p.add(limb([[x + 0.08, 0.33 + 0.29 * w, 0], [x - 0.03, 0.4 + 0.31 * w, 0], [x - 0.16, 0.38 + 0.31 * w, 0]], 0.045, 0.006, 4, 4), BONE);
    for (const side of [-1, 1]) p.add(limb([[x, 0.36, side * 0.37 * w], [x - 0.04, 0.3, side * 0.44 * w], [x - 0.12, 0.24, side * 0.46 * w]], 0.036, 0.004, 4, 3), BONE);
  }
  // The shield: a curved brow with a ridge down its middle.
  p.add(ball(0.29, 14), { ...plateFinish, color: 0x453a55 }, { at: [0.42, 0.29, 0], scale: [0.5, 0.86, 1.12], rot: [0, 0, -0.12] });
  p.add(slab([[-0.02, -0.18], [0.05, -0.2], [0.09, 0], [0.03, 0.2], [-0.06, 0.24]], 0.07, 0.02), BONE, { at: [0.52, 0.31, 0] });
  for (const side of [-1, 1]) {
    p.add(limb([[0.5, 0.42, side * 0.17], [0.68, 0.5, side * 0.23], [0.8, 0.66, side * 0.2]], 0.052, 0.006, 7, 8), BONE);
    p.add(ball(0.03, 7), hue(0x55c8ff, 2.2), { at: [0.555, 0.34, side * 0.12] });
  }
  p.add(limb([[0.5, 0.2, 0], [0.64, 0.22, 0], [0.74, 0.32, 0]], 0.045, 0.006, 6, 6), BONE);
  return p.build();
}

/** A gliding ray with light in its belly. Its wings beat with the stride. */
function drifter() {
  const p = new Parts();
  const skin = { color: 0x35306a, metal: 0.1, rough: 0.35, skin: "chitin" as const };
  const beat = (v: { z: number }): [number, number, number, number] => [0, 0, 0.34 * Math.max(0, Math.abs(v.z) - 0.05), 0];
  p.add(ball(0.14, 14), skin, { at: [0.02, 0, 0], scale: [1.7, 0.6, 0.9] });
  p.add(ball(0.11, 12), hue(0x7a6bff, 1.6), { at: [0.0, -0.045, 0], scale: [1.5, 0.5, 0.75] });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const t = i / 6;
      const chord = 0.23 * (1 - t) ** 0.7 + 0.03;
      p.add(ball(1, 8), i % 2 ? skin : { ...skin, color: 0x4a3f8c }, { at: [0.05 - t * t * 0.24, 0.01, side * (0.09 + t * 0.4)], scale: [chord, 0.022 - t * 0.012, 0.062], limb: beat });
    }
    p.add(limb([[0.2, 0.02, side * 0.08], [0.1, 0.03, side * 0.3], [-0.16, 0.01, side * 0.52]], 0.02, 0.004, 5, 8), BONE, { limb: beat });
    p.add(ball(0.02, 6), hue(0xb7a8ff, 2), { at: [0.23, 0.035, side * 0.05] });
    p.add(limb([[0.22, -0.02, side * 0.05], [0.33, -0.05, side * 0.1], [0.4, 0, side * 0.08]], 0.018, 0.003, 4, 4), BONE);
    p.add(limb([[-0.2, 0, side * 0.03], [-0.42, 0.03, side * 0.05], [-0.62, 0, side * 0.02]], 0.022, 0.002, 5, 8), skin);
  }
  return p.build();
}

/** A bloated sac of young on thin legs. */
function broodsac() {
  const p = new Parts();
  for (const side of [-1, 1]) [0.17, 0.02, -0.14].forEach((x, i) => leg(p, x, side, i * 2.1 + (side > 0 ? Math.PI : 0), 0.7, 0.14 - i * 0.14));
  p.add(ball(0.13, 12), SHELL, { at: [0.24, 0.2, 0], scale: [1.2, 0.8, 1] });
  for (const side of [-1, 1]) p.add(ball(0.022, 6), BIO, { at: [0.375, 0.225, side * 0.05] });
  p.add(ball(0.25, 16), { color: 0x74305f, rough: 0.22, skin: "flesh" }, { at: [-0.08, 0.32, 0], scale: [1.15, 0.95, 1] });
  for (let i = 0; i < 17; i++) {
    const y = 0.95 - (i / 17) * 1.25;
    const a = i * 2.4;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    p.add(ball(0.062 + (i % 3) * 0.012, 8), hue(i % 3 ? 0xff5fb8 : 0xffa0d0, 0.85), { at: [-0.08 + Math.cos(a) * r * 0.25, 0.32 + y * 0.21, Math.sin(a) * r * 0.22] });
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.3;
    p.add(limb([[-0.08, 0.57, 0], [-0.08 + Math.cos(a) * 0.22, 0.46, Math.sin(a) * 0.21], [-0.08 + Math.cos(a) * 0.3, 0.28, Math.sin(a) * 0.27]], 0.02, 0.012, 5, 7), SHELL);
  }
  return p.build();
}

/** A slender keeper with a glowing fan; green is the healers' colour alone. */
function mender() {
  const p = new Parts();
  const skin = { ...SHELL, color: 0x3a4a45 };
  const light = hue(0x58ff7a, 1.5);
  for (const side of [-1, 1]) [0.12, -0.08].forEach((x, i) => leg(p, x, side, i * Math.PI + (side > 0 ? Math.PI : 0), 0.72, 0.1 - i * 0.16, skin));
  p.add(ball(0.12, 12), skin, { at: [-0.04, 0.22, 0], scale: [1.7, 0.75, 0.8] });
  p.add(limb([[0.1, 0.22, 0], [0.2, 0.36, 0], [0.24, 0.5, 0]], 0.07, 0.045, 8, 8), skin);
  p.add(ball(0.075, 12), skin, { at: [0.28, 0.53, 0], scale: [1.35, 0.85, 0.9] });
  for (const side of [-1, 1]) p.add(ball(0.02, 6), light, { at: [0.36, 0.55, side * 0.04] });
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.3;
    p.add(limb([[-0.06, 0.28, 0], [-0.12, 0.28 + Math.cos(a) * 0.22, Math.sin(a) * 0.24], [-0.2, 0.28 + Math.cos(a) * 0.44, Math.sin(a) * 0.46]], 0.014, 0.008, 5, 6), BONE);
    p.add(ball(0.036, 8), light, { at: [-0.2, 0.28 + Math.cos(a) * 0.45, Math.sin(a) * 0.47] });
  }
  p.add(ball(0.08, 10), light, { at: [-0.14, 0.27, 0], scale: [1.2, 0.8, 0.8] });
  return p.build();
}

/** A segmented digger behind a ring of teeth. */
function burrower() {
  const p = new Parts();
  const armour = { color: 0x5a3b34, metal: 0.2, rough: 0.5, skin: "chitin" as const };
  for (let i = 0; i < 7; i++) {
    const x = 0.2 - i * 0.115;
    const r = 0.17 - Math.abs(i - 1.5) * 0.017;
    const wave = (): [number, number, number, number] => [i * 0.9, 0, 0.05, 0];
    p.add(ball(r * 0.93, 12), hue(0xff7a3a, 0.7), { at: [x, 0.17, 0], scale: [0.7, 0.9, 0.95], limb: wave });
    p.add(ball(r, 12), armour, { at: [x + 0.03, 0.18, 0], scale: [0.42, 0.95, 1.06], limb: wave });
    for (const side of [-1, 1]) p.add(limb([[x, 0.1, side * r * 0.8], [x - 0.03, 0.08, side * (r + 0.1)], [x - 0.06, 0, side * (r + 0.13)]], 0.022, 0.003, 4, 4), BONE, { limb: () => [i * 0.9 + (side > 0 ? Math.PI : 0), 0.05, 0.03, 0] });
  }
  p.add(turned([[0.09, 0], [0.17, 0.03], [0.16, 0.12], [0.1, 0.16], [0.06, 0.1]], 16), armour, { at: [0.24, 0.18, 0], rot: [0, 0, -Math.PI / 2] });
  p.add(ball(0.07, 8), hue(0xff7a3a, 1.8), { at: [0.33, 0.18, 0] });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047;
    p.add(limb([[0.36, 0.18 + Math.cos(a) * 0.13, Math.sin(a) * 0.13], [0.48, 0.18 + Math.cos(a) * 0.12, Math.sin(a) * 0.12], [0.55, 0.18 + Math.cos(a) * 0.03, Math.sin(a) * 0.03]], 0.028, 0.002, 5, 6), BONE);
  }
  return p.build();
}

/** The boss: a crowned queen dragging a brood chamber. */
function matriarch() {
  const p = new Parts();
  const armour = { color: 0x2a1c40, metal: 0.35, rough: 0.3, skin: "chitin" as const };
  const flesh = { ...FLESH, color: 0x6b2a60 };
  for (const side of [-1, 1]) [0.42, 0.22, 0.02, -0.18].forEach((x, i) => jointed(p, [[x, 0.5, side * 0.2], [x + 0.17 - i * 0.09, 0.98, side * 0.58], [x + 0.3 - i * 0.2, 0, side * 0.92]], 0.085, armour, (v) => { const w = Math.min(1, Math.max(0, (Math.abs(v.z) - 0.2) / 0.6)); return [i * 1.7 + (side > 0 ? Math.PI : 0), 0.15 * w, 0.17 * w, 0]; }));
  // Brood chamber: ribbed plates over glowing eggs.
  p.add(ball(0.48, 24), flesh, { at: [-0.62, 0.55, 0], scale: [1.35, 0.92, 1] });
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const y = 0.75 - (i / 26) * 1.3;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    p.add(ball(0.085 + (i % 3) * 0.018, 9), hue(i % 4 ? 0xff3fa0 : 0xffa24a, 1), { at: [-0.62 + Math.cos(a) * r * 0.6, 0.55 + y * 0.41, Math.sin(a) * r * 0.44] });
  }
  for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) {
    const cut = Math.sqrt(1 - (x / 0.72) ** 2);
    p.add(ball(0.48, 20), armour, { at: [-0.62 + x, 0.58, 0], scale: [0.15, 0.96 * cut, 1.08 * cut], rot: [0, 0, -x * 0.5] });
    p.add(limb([[-0.62 + x, 0.98 * cut + 0.02, 0], [-0.7 + x, 1.2 * cut, 0], [-0.86 + x, 1.32 * cut, 0]], 0.06, 0.004, 6, 7), BONE);
  }
  p.add(ball(0.3, 18), armour, { at: [0.15, 0.58, 0], scale: [1.4, 0.85, 1] });
  p.add(ball(0.2, 14), hue(0xff3fa0, 1.4), { at: [0.18, 0.72, 0], scale: [1.4, 0.7, 0.55] });
  p.add(limb([[0.42, 0.62, 0], [0.62, 0.86, 0], [0.76, 0.98, 0]], 0.17, 0.11, 9, 8), flesh);
  p.add(ball(0.2, 18), armour, { at: [0.86, 1, 0], scale: [1.35, 0.8, 0.95] });
  for (const side of [-1, 1]) {
    for (const [dx, dy, dz] of [[1.08, 1.05, 0.06], [1.03, 1.1, 0.11], [1.06, 0.98, 0.12]]) p.add(ball(0.032, 8), hue(0xffd24a, 2.4), { at: [dx, dy, side * dz] });
    p.add(limb([[1, 0.92, side * 0.12], [1.2, 0.84, side * 0.26], [1.36, 0.76, side * 0.12], [1.4, 0.74, side * 0.02]], 0.06, 0.008, 7, 10), BONE, { limb: (v) => [0, 0, 0, side * 0.3 * Math.max(0, v.x - 1)] });
    p.add(limb([[0.4, 0.52, side * 0.22], [0.8, 0.6, side * 0.5], [1.15, 0.35, side * 0.42], [1.35, 0.12, side * 0.2]], 0.07, 0.006, 7, 12), armour);
  }
  // Skin sags between the plates, feelers trail behind.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) p.add(limb([[-0.35 - i * 0.2, 0.2, side * 0.26], [-0.42 - i * 0.2, 0.06, side * 0.36], [-0.56 - i * 0.2, 0.1, side * 0.42]], 0.035, 0.006, 5, 5), flesh);
    p.add(limb([[-1.2, 0.5, side * 0.12], [-1.5, 0.62, side * 0.26], [-1.85, 0.4, side * 0.2]], 0.07, 0.006, 6, 8), armour);
    p.add(slab([[-0.2, -0.06], [0.12, -0.1], [0.24, 0], [0.08, 0.1], [-0.16, 0.08]], 0.09, 0.025), armour, { at: [0.3, 0.76, side * 0.24], rot: [side * -0.9, 0, -0.2] });
  }
  p.add(ball(0.09, 10), hue(0xff3fa0, 1.8), { at: [0.62, 0.78, 0], scale: [1.2, 0.8, 0.7] });
  // The crown.
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.36;
    const h = 0.62 - Math.abs(i) * 0.06;
    p.add(limb([[0.8, 1.1, Math.sin(a) * 0.13], [0.72, 1.1 + Math.cos(a) * h * 0.6, Math.sin(a) * h * 0.75], [0.5, 1.1 + Math.cos(a) * h, Math.sin(a) * h * 1.05]], 0.045, 0.005, 6, 8), BONE);
  }
  return p.build();
}

/** Everything of the Ember Rifts is charred black over a fire that shows in the gaps. */
const CHAR = { color: 0x2b1f1d, metal: 0, rough: 0.8, skin: "chitin" as const };
const SLAG = { color: 0x5a443b, metal: 0, rough: 0.82, skin: "chitin" as const };
const hot = (glow = 1.5) => hue(0xff5a1c, glow);
const spark = (glow = 2.4) => hue(0xffc24a, glow);

/** A runner carrying a coal that bursts when it dies. */
function cinderling() {
  const p = new Parts();
  for (const side of [-1, 1]) [0.14, -0.1].forEach((x, i) => leg(p, x, side, i * Math.PI + (side > 0 ? Math.PI : 0), 0.62, 0.2 - i * 0.26, CHAR));
  p.add(ball(0.11, 12), CHAR, { at: [0.08, 0.2, 0], scale: [1.6, 0.7, 0.75], rot: [0, 0, 0.12] });
  p.add(ball(0.155, 14), hot(2), { at: [-0.14, 0.27, 0], scale: [1.1, 1, 0.95] });
  // Cracked shell around the coal.
  for (let i = 0; i < 9; i++) {
    const y = 0.9 - (i / 9) * 1.3;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    p.add(ball(0.072, 6), CHAR, { at: [-0.14 + Math.cos(i * 2.4) * r * 0.145, 0.27 + y * 0.135, Math.sin(i * 2.4) * r * 0.13], scale: [1, 0.8, 1] });
  }
  for (const side of [-1, 1]) {
    p.add(limb([[-0.2, 0.36, side * 0.05], [-0.34, 0.48, side * 0.1], [-0.5, 0.5, side * 0.08]], 0.03, 0.003, 5, 6), CHAR);
    p.add(ball(0.022, 6), spark(), { at: [0.24, 0.225, side * 0.045] });
    p.add(limb([[0.22, 0.18, side * 0.04], [0.33, 0.17, side * 0.075], [0.4, 0.13, side * 0.02]], 0.018, 0.002, 5, 6), BONE, { limb: (v) => [0, 0, 0, side * 0.24 * Math.max(0, v.x - 0.22)] });
  }
  return p.build();
}

/** A boulder on legs: cooled slag over a molten body. */
function slagback() {
  const p = new Parts();
  for (const side of [-1, 1]) [0.26, 0.02, -0.24].forEach((x, i) => jointed(p, [[x, 0.26, side * 0.2], [x + 0.07, 0.34, side * 0.46], [x + 0.04, 0, side * 0.52]], 0.092, CHAR, (v) => { const w = Math.min(1, Math.max(0, (0.34 - v.y) / 0.3)); return [i * 2.1 + (side > 0 ? Math.PI : 0), 0.09 * w, 0.07 * w, 0]; }));
  p.add(ball(0.33, 16), hot(1.3), { at: [-0.04, 0.36, 0], scale: [1.22, 0.86, 1.02] });
  // Slabs of crust with gaps the fire shines through.
  for (let i = 0; i < 26; i++) {
    const y = 0.98 - (i / 26) * 1.25;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.4;
    p.add(slab([[-0.12, -0.09], [0.05, -0.13], [0.14, 0], [0.06, 0.12], [-0.1, 0.1]], 0.075, 0.02), i % 3 ? SLAG : CHAR, {
      at: [-0.04 + Math.cos(a) * r * 0.41, 0.36 + y * 0.29, Math.sin(a) * r * 0.345],
      rot: [Math.PI / 2 + Math.sin(a) * r * 1.2, 0, -Math.cos(a) * r * 1.2],
    });
  }
  for (const [x, h] of [[0.14, 0.2], [-0.06, 0.27], [-0.26, 0.19]]) p.add(turned([[0.085, -0.05], [0.05, h * 0.6], [0, h]], 5), CHAR, { at: [x, 0.62, 0], rot: [0, x * 9, 0.25] });
  p.add(ball(0.15, 12), CHAR, { at: [0.42, 0.28, 0], scale: [1.1, 0.8, 1.2] });
  for (const side of [-1, 1]) {
    p.add(ball(0.03, 7), spark(), { at: [0.55, 0.32, side * 0.09] });
    p.add(limb([[0.48, 0.2, side * 0.12], [0.64, 0.18, side * 0.17], [0.73, 0.2, side * 0.06]], 0.042, 0.006, 6, 6), BONE, { limb: (v) => [0, 0, 0, side * 0.2 * Math.max(0, v.x - 0.48)] });
  }
  return p.build();
}

/** Narrow burnt wings with embers along the edge. */
function emberwing() {
  const p = new Parts();
  const beat = (v: { z: number }): [number, number, number, number] => [0, 0, 0.42 * Math.max(0, Math.abs(v.z) - 0.05), 0];
  p.add(ball(0.12, 14), CHAR, { at: [0, 0, 0], scale: [2, 0.65, 0.8] });
  p.add(ball(0.09, 12), hot(1.8), { at: [-0.02, -0.05, 0], scale: [1.8, 0.6, 0.7] });
  p.add(ball(0.075, 10), CHAR, { at: [0.26, 0.03, 0], scale: [1.3, 0.8, 0.85] });
  p.add(limb([[0.32, 0.02, 0], [0.42, 0, 0], [0.48, -0.06, 0]], 0.03, 0.003, 5, 6), BONE);
  for (const side of [-1, 1]) {
    p.add(limb([[0.12, 0.03, side * 0.06], [0.2, 0.05, side * 0.28], [-0.02, 0.03, side * 0.56]], 0.03, 0.006, 6, 9), CHAR, { limb: beat });
    for (let i = 0; i < 5; i++) {
      const z = side * (0.12 + i * 0.095);
      const back = 0.36 - i * 0.045;
      const x = 0.16 - Math.abs(i - 1) * 0.045;
      p.add(limb([[x, 0.03, z], [x - back * 0.6, 0.02, z + side * 0.03], [x - back, 0, z + side * 0.07]], 0.05, 0.008, 4, 5), { ...CHAR, color: 0x3a2320 }, { limb: beat, scale: [1, 0.35, 1] });
      p.add(ball(0.017, 5), spark(1.8), { at: [x - back, 0, z + side * 0.07], limb: beat });
    }
    p.add(ball(0.018, 6), spark(), { at: [0.32, 0.055, side * 0.04] });
  }
  for (const z of [-0.05, 0, 0.05]) p.add(limb([[-0.2, 0, z * 0.5], [-0.38, 0.02, z * 1.6], [-0.56, 0, z * 3]], 0.025, 0.003, 5, 7), CHAR);
  return p.build();
}

/** A tall weaver under a glowing canopy: what stands below it is hard to hurt. */
function ashweaver() {
  const p = new Parts();
  const veil = { color: 0x9b8f8a, metal: 0, rough: 0.9, skin: "chitin" as const };
  for (const side of [-1, 1]) [0.13, 0, -0.13].forEach((x, i) => jointed(p, [[x, 0.34, side * 0.06], [x * 1.9, 0.6, side * 0.3], [x * 2.8, 0, side * 0.45]], 0.033, CHAR, (v) => { const w = Math.min(1, Math.max(0, (Math.abs(v.z) - 0.08) / 0.3)); return [i * 2.1 + (side > 0 ? Math.PI : 0), 0.08 * w, 0.08 * w, 0]; }));
  p.add(ball(0.12, 12), CHAR, { at: [0.03, 0.36, 0], scale: [1.4, 0.8, 0.85] });
  p.add(ball(0.13, 12), hot(1.5), { at: [-0.16, 0.42, 0], scale: [1.1, 1.1, 0.95] });
  for (let i = 0; i < 4; i++) p.add(ring(0.137 - Math.abs(i - 1.5) * 0.02, 0.016, 16), veil, { at: [-0.25 + i * 0.06, 0.42, 0], rot: [0, 0, Math.PI / 2] });
  // Canopy: ribs with light at their tips and a ring between them.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.add(limb([[-0.05, 0.46, 0], [-0.05 + c * 0.14, 0.78, s * 0.14], [-0.05 + c * 0.36, 0.76, s * 0.36]], 0.018, 0.006, 5, 8), CHAR);
    p.add(ball(0.03, 7), spark(2), { at: [-0.05 + c * 0.36, 0.76, s * 0.36] });
  }
  p.add(ring(0.24, 0.012, 28), hot(1.6), { at: [-0.05, 0.8, 0] });
  p.add(ring(0.36, 0.008, 32), veil, { at: [-0.05, 0.765, 0] });
  for (const side of [-1, 1]) for (const [dx, dy] of [[0.18, 0.4], [0.2, 0.36]]) p.add(ball(0.017, 6), spark(), { at: [dx, dy, side * 0.04] });
  return p.build();
}

/** The boss of the rifts: a furnace on six pillars, crowned with horns, jaws wide enough for a drill. */
function tyrant() {
  const p = new Parts();
  const plate = { color: 0x30211f, metal: 0, rough: 0.78, skin: "chitin" as const };
  for (const side of [-1, 1]) [0.5, 0.05, -0.45].forEach((x, i) => jointed(p, [[x, 0.6, side * 0.32], [x + 0.16, 0.95, side * 0.78], [x + 0.2 - i * 0.16, 0, side * 1.02]], 0.16, plate, (v) => { const w = Math.min(1, Math.max(0, (Math.abs(v.z) - 0.35) / 0.55)); return [i * 2.1 + (side > 0 ? Math.PI : 0), 0.15 * w, 0.15 * w, 0]; }));
  p.add(ball(0.52, 24), hot(1.2), { at: [-0.22, 0.72, 0], scale: [1.6, 0.88, 1.02] });
  for (let i = 0; i < 48; i++) {
    const y = 0.99 - (i / 48) * 1.35;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.4;
    p.add(slab([[-0.15, -0.1], [0.06, -0.15], [0.17, 0], [0.08, 0.14], [-0.13, 0.12]], 0.1, 0.025), i % 4 ? plate : SLAG, {
      at: [-0.22 + Math.cos(a) * r * 0.84, 0.72 + y * 0.47, Math.sin(a) * r * 0.55],
      rot: [Math.PI / 2 + Math.sin(a) * r * 1.2, 0, -Math.cos(a) * r],
    });
  }
  // Chimneys along the back.
  for (let i = 0; i < 5; i++) {
    const x = 0.3 - i * 0.25;
    const h = 0.42 - Math.abs(i - 1.5) * 0.07;
    for (const side of [-1, 1]) {
      p.add(turned([[0.11, -0.12], [0.075, h * 0.7], [0.085, h], [0.05, h], [0.04, h * 0.8]], 7), plate, { at: [x, 1.1, side * 0.2], rot: [side * 0.45, 0, 0.35] });
      p.add(ball(0.05, 8), spark(2.2), { at: [x - 0.36 * h, 1.1 + h * 0.86, side * (0.2 + h * 0.4)] });
    }
  }
  p.add(ball(0.3, 18), plate, { at: [0.82, 0.78, 0], scale: [1.25, 0.8, 1.05] });
  p.add(ball(0.17, 14), hot(2.4), { at: [1.05, 0.68, 0], scale: [0.9, 0.7, 1.15] });
  for (const side of [-1, 1]) {
    for (const [dx, dy, dz] of [[1.12, 0.9, 0.1], [1.06, 0.96, 0.17], [1.1, 0.84, 0.2]]) p.add(ball(0.036, 8), spark(2.6), { at: [dx, dy, side * dz] });
    p.add(limb([[0.98, 0.64, side * 0.22], [1.3, 0.56, side * 0.38], [1.52, 0.52, side * 0.2], [1.58, 0.52, side * 0.02]], 0.1, 0.012, 8, 10), BONE, { limb: (v) => [0, 0, 0, side * 0.32 * Math.max(0, v.x - 1)] });
    p.add(limb([[0.78, 0.98, side * 0.18], [0.86, 1.32, side * 0.36], [1.2, 1.5, side * 0.34]], 0.085, 0.008, 7, 10), BONE);
    p.add(limb([[0.66, 0.98, side * 0.24], [0.58, 1.22, side * 0.5], [0.78, 1.42, side * 0.6]], 0.06, 0.006, 6, 8), BONE);
  }
  // A segmented tail with a burning end, shoulder plates and a beard of drips under the jaw.
  p.add(limb([[-1, 0.7, 0], [-1.35, 0.72, 0], [-1.7, 0.95, 0]], 0.22, 0.05, 8, 10), hot(1.1));
  for (let i = 0; i < 4; i++) p.add(turned([[0.24 - i * 0.04, 0], [0.26 - i * 0.045, 0.05], [0.17 - i * 0.035, 0.17], [0.1, 0.16]], 8), i % 2 ? SLAG : plate, { at: [-1.02 - i * 0.19, 0.7 + i * i * 0.025, 0], rot: [0, 0, 1.55 - i * 0.2] });
  p.add(turned([[0.07, 0], [0.09, 0.08], [0, 0.34]], 5), BONE, { at: [-1.68, 0.92, 0], rot: [0, 0, 0.7] });
  for (const side of [-1, 1]) {
    p.add(slab([[-0.26, -0.08], [0.16, -0.14], [0.32, 0], [0.12, 0.14], [-0.2, 0.12]], 0.16, 0.035), SLAG, { at: [0.5, 1.02, side * 0.36], rot: [side * -0.85, 0, -0.25] });
    for (let i = 0; i < 3; i++) p.add(limb([[0.92 + i * 0.09, 0.55, side * (0.08 + i * 0.03)], [0.95 + i * 0.09, 0.42, side * (0.09 + i * 0.03)], [1.02 + i * 0.09, 0.32, side * 0.08]], 0.035, 0.004, 5, 3), BONE);
  }
  return p.build();
}

/** Everything born in the hive is pale: bone over raw flesh, so it stands out in the dark trench. */
const PALE = { color: 0xb8a593, metal: 0, rough: 0.46, skin: "chitin" as const };
const RAW = { ...FLESH, color: 0x9a4450 };
const walk = (i: number, side: number, s: number, from: number, to: number): Weights => (v) => {
  const w = Math.min(1, Math.max(0, (Math.abs(v.z) - from) / (to - from)));
  return [i * 2.1 + (side > 0 ? Math.PI : 0), 0.15 * s * w, 0.14 * s * w, 0];
};

/** A lean hunter leaning on two scythes, open red veins along its flanks. */
function ravager() {
  const p = new Parts();
  const vein = hue(0xff2636, 1.7);
  for (const side of [-1, 1]) {
    [-0.04, -0.24].forEach((x, i) => jointed(p, [[x, 0.3, side * 0.1], [x - 0.1, 0.5, side * 0.27], [x - 0.02 - i * 0.12, 0, side * 0.36]], 0.06, PALE, walk(i + 1, side, 0.9, 0.1, 0.3), PALE));
    // Scythes: a long arm folded high, its blade striking down in front.
    const arm = walk(0, side, 1, 0.1, 0.3);
    p.add(limb([[0.2, 0.36, side * 0.11], [0.2, 0.55, side * 0.24], [0.34, 0.68, side * 0.29]], 0.066, 0.05, 6, 7), PALE, { limb: arm });
    p.add(ball(0.06, 8), PALE, { at: [0.34, 0.68, side * 0.29], limb: arm });
    p.add(limb([[0.33, 0.7, side * 0.29], [0.56, 0.6, side * 0.32], [0.66, 0.3, side * 0.3], [0.6, 0, side * 0.27]], 0.055, 0.003, 6, 11), BONE, { limb: arm, scale: [1, 1, 1] });
    for (let i = 0; i < 3; i++) p.add(limb([[0.16 - i * 0.14, 0.3, side * 0.14], [0.1 - i * 0.14, 0.36, side * 0.15], [0.02 - i * 0.14, 0.31, side * 0.13]], 0.022, 0.012, 5, 6), vein);
  }
  p.add(ball(0.17, 14), RAW, { at: [0.12, 0.36, 0], scale: [1.35, 0.85, 0.9], rot: [0, 0, 0.25] });
  p.add(ball(0.13, 12), RAW, { at: [-0.18, 0.3, 0], scale: [1.6, 0.72, 0.78] });
  // Ribs close around the raw chest.
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) p.add(limb([[0.24 - i * 0.09, 0.49 - i * 0.02, side * 0.02], [0.27 - i * 0.09, 0.38, side * (0.175 - i * 0.01)], [0.29 - i * 0.09, 0.24, side * 0.07]], 0.03, 0.012, 5, 8), PALE);
  // Vertebrae stand out along the back and run into a whip of a tail.
  for (let i = 0; i < 8; i++) {
    const x = 0.28 - i * 0.095;
    const y = 0.5 - i * i * 0.0032 - i * 0.012;
    p.add(ball(0.075 - i * 0.004, 8), PALE, { at: [x, y, 0], scale: [0.62, 0.8, 1.15] });
    p.add(limb([[x, y + 0.03, 0], [x - 0.05, y + 0.14 - i * 0.008, 0], [x - 0.13, y + 0.18 - i * 0.012, 0]], 0.026, 0.002, 5, 4), BONE);
  }
  p.add(limb([[-0.36, 0.28, 0], [-0.58, 0.3, 0], [-0.8, 0.42, 0]], 0.05, 0.004, 6, 8), PALE);
  // A long skull, jaws wide open.
  p.add(limb([[0.24, 0.42, 0], [0.34, 0.45, 0], [0.42, 0.42, 0]], 0.085, 0.07, 8, 6), RAW);
  p.add(ball(0.1, 14), PALE, { at: [0.5, 0.43, 0], scale: [1.75, 0.62, 0.95], rot: [0, 0, -0.18] });
  p.add(ball(0.055, 10), hue(0xff2636, 1.1), { at: [0.55, 0.36, 0], scale: [1.4, 0.6, 1] });
  for (const side of [-1, 1]) {
    p.add(ball(0.02, 6), hue(0xff5a4a, 2.6), { at: [0.58, 0.455, side * 0.062] });
    p.add(limb([[0.44, 0.36, side * 0.06], [0.58, 0.3, side * 0.075], [0.69, 0.33, side * 0.02]], 0.026, 0.004, 5, 7), BONE, { limb: (v) => [0, 0, 0, side * 0.24 * Math.max(0, v.x - 0.44)] });
  }
  return p.build();
}

/** A tall cloaked thing: long tatters around a cold light. */
function shade() {
  const p = new Parts();
  const cloak = { color: 0x9aa6bd, metal: 0.05, rough: 0.3, skin: "chitin" as const };
  const dim = { ...cloak, color: 0x66708f };
  const cold = hue(0x9fd0ff, 2);
  for (const side of [-1, 1]) [0.08, -0.08].forEach((x, i) => p.add(limb([[x, 0.3, side * 0.05], [x + 0.05 - i * 0.1, 0.2, side * 0.17], [x + 0.08 - i * 0.16, 0, side * 0.2]], 0.026, 0.003, 5, 7), dim, { limb: walk(i, side, 0.8, 0.05, 0.18) }));
  p.add(ball(0.075, 12), cold, { at: [0.02, 0.4, 0], scale: [0.85, 1.5, 0.85] });
  // Tatters hang from the shoulders and sway with the steps.
  for (let i = 0; i < 13; i++) {
    const a = 0.65 + (i / 12) * 4.98;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const long = 0.13 + ((i * 7) % 5) * 0.022;
    p.add(limb([[c * 0.05, 0.66, s * 0.05], [c * 0.13, 0.52, s * 0.13], [c * 0.17 - 0.04, 0.34, s * 0.18], [c * 0.21 - 0.1, long, s * 0.21]], 0.05, 0.004, 5, 9), i % 2 ? cloak : dim, { limb: (v) => [i * 1.3, 0, 0.09 * Math.max(0, 0.6 - v.y), 0] });
  }
  // Arms folded in front, blades for hands.
  for (const side of [-1, 1]) {
    p.add(limb([[0.03, 0.62, side * 0.1], [0.16, 0.5, side * 0.19], [0.26, 0.56, side * 0.1]], 0.032, 0.02, 5, 8), cloak);
    p.add(limb([[0.25, 0.56, side * 0.1], [0.36, 0.52, side * 0.06], [0.4, 0.36, side * 0.05]], 0.03, 0.002, 5, 8), BONE);
  }
  // A hood drawn back to a point; three eyes in the dark below it.
  p.add(ball(0.1, 14), dim, { at: [0.05, 0.75, 0], scale: [1.1, 0.95, 0.9] });
  p.add(limb([[0.12, 0.82, 0], [-0.02, 0.88, 0], [-0.2, 0.92, 0], [-0.34, 0.86, 0]], 0.1, 0.004, 8, 9), cloak);
  for (const side of [-1, 1]) p.add(limb([[0.14, 0.86, side * 0.02], [0.16, 0.76, side * 0.085], [0.1, 0.64, side * 0.07]], 0.03, 0.012, 5, 8), cloak);
  for (const [y, z] of [[0.785, 0], [0.745, 0.038], [0.745, -0.038]]) p.add(ball(0.018, 7), cold, { at: [0.155, y, z] });
  return p.build();
}

/** A swollen flyer with its young hanging in clear sacs below it. */
function carrier() {
  const p = new Parts();
  const beat = (v: { z: number }): [number, number, number, number] => [0, 0, 0.3 * Math.max(0, Math.abs(v.z) - 0.2), 0];
  const membrane = { ...FLESH, color: 0xa8606a };
  p.add(ball(0.25, 18), PALE, { at: [-0.04, 0.03, 0], scale: [1.7, 0.66, 1] });
  p.add(ball(0.23, 16), RAW, { at: [-0.05, -0.05, 0], scale: [1.6, 0.62, 0.95] });
  for (let i = 0; i < 6; i++) p.add(ball(0.24, 12), PALE, { at: [0.26 - i * 0.12, 0.07, 0], scale: [0.2, 0.68 - Math.abs(i - 2) * 0.05, 1.02 - Math.abs(i - 2) * 0.09], rot: [0, 0, 0.22] });
  // Seven young, one per sac.
  for (let i = 0; i < 7; i++) {
    const x = 0.2 - Math.floor(i / 2) * 0.17;
    const z = i === 6 ? 0 : (i % 2 ? 1 : -1) * 0.12;
    const y = -0.2 - (i % 3) * 0.035;
    p.add(limb([[x, -0.08, z * 0.8], [x - 0.01, y * 0.6, z], [x, y, z]], 0.03, 0.016, 5, 4), RAW);
    p.add(ball(0.068, 10), hue(0xffa23c, 0.75), { at: [x, y - 0.05, z], scale: [0.92, 1.25, 0.92] });
    p.add(ball(0.03, 7), SHELL, { at: [x + 0.045, y - 0.06, z * 1.25], scale: [1, 1.3, 1] });
  }
  for (const side of [-1, 1]) {
    // Two pairs of stubby wings, stretched between fingers of bone.
    for (const [x0, reach, long] of [[0.16, 0.5, 0.3], [-0.2, 0.4, 0.24]]) {
      p.add(limb([[x0, 0.07, side * 0.2], [x0 + 0.07, 0.12, side * (0.2 + reach * 0.5)], [x0 - 0.05, 0.08, side * (0.2 + reach)]], 0.032, 0.008, 5, 8), BONE, { limb: beat });
      for (let k = 0; k < 5; k++) {
        const t = k / 5;
        const z = side * (0.23 + reach * t);
        p.add(ball(1, 8), membrane, { at: [x0 - long * (0.42 - t * 0.12), 0.08, z], scale: [long * (0.62 - t * 0.32), 0.012, reach * 0.14], limb: beat });
        p.add(limb([[x0 + 0.05 - t * 0.05, 0.1, z], [x0 - long * 0.5, 0.09, z + side * 0.02], [x0 - long * (1.1 - t * 0.45), 0.06, z + side * 0.05]], 0.013, 0.003, 4, 5), BONE, { limb: beat });
      }
    }
    for (const [dx, dy] of [[0.43, 0.05], [0.4, 0.1]]) p.add(ball(0.022, 6), hue(0xffc05a, 2.2), { at: [dx, dy, side * 0.08] });
    p.add(limb([[0.4, -0.02, side * 0.06], [0.52, -0.07, side * 0.1], [0.58, -0.05, side * 0.02]], 0.03, 0.004, 5, 7), BONE);
    p.add(limb([[-0.4, 0.02, side * 0.05], [-0.62, 0.05, side * 0.12], [-0.84, -0.02, side * 0.08]], 0.035, 0.003, 5, 8), RAW);
  }
  p.add(ball(0.11, 12), PALE, { at: [0.35, 0.04, 0], scale: [1.1, 0.8, 1.1] });
  return p.build();
}

/** A squat body under a crown of nerves, each ending in a light: the threads to the others start here. */
function binder() {
  const p = new Parts();
  const nerve = hue(0xb9a2ff, 1.9);
  for (const side of [-1, 1]) [0.18, 0, -0.18].forEach((x, i) => jointed(p, [[x, 0.2, side * 0.12], [x * 1.4, 0.32, side * 0.32], [x * 1.9, 0, side * 0.42]], 0.045, PALE, walk(i, side, 0.75, 0.12, 0.34)));
  p.add(ball(0.2, 16), PALE, { at: [0, 0.22, 0], scale: [1.35, 0.62, 1.05] });
  p.add(ball(0.17, 16), { ...RAW, color: 0x8f5a86 }, { at: [-0.03, 0.31, 0], scale: [1.15, 0.8, 1] });
  // Folds of a bare brain on its back.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.05 + (i % 3) * 0.045;
    p.add(ring(0.045, 0.02, 10), { ...RAW, color: 0xb27aa4 }, { at: [-0.03 + Math.cos(a) * r, 0.44 - r * 0.45, Math.sin(a) * r], rot: [1.57 + Math.sin(a) * r * 3, 0, a] });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.52;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const sway: Weights = (v) => [i * 1.05, 0, 0.12 * Math.max(0, v.y - 0.35), 0];
    p.add(limb([[-0.03 + c * 0.13, 0.33, s * 0.13], [-0.03 + c * 0.24, 0.5, s * 0.24], [-0.03 + c * 0.21, 0.68, s * 0.21], [-0.03 + c * 0.3, 0.82, s * 0.3]], 0.034, 0.012, 6, 11), PALE, { limb: sway });
    p.add(limb([[-0.03 + c * 0.15, 0.36, s * 0.15], [-0.03 + c * 0.265, 0.5, s * 0.265], [-0.03 + c * 0.23, 0.68, s * 0.23]], 0.01, 0.008, 4, 8), nerve, { limb: sway });
    p.add(ball(0.042, 9), nerve, { at: [-0.03 + c * 0.3, 0.83, s * 0.3], limb: sway });
  }
  p.add(ball(0.095, 12), PALE, { at: [0.29, 0.23, 0], scale: [1.15, 0.75, 1.05] });
  for (const side of [-1, 1]) {
    p.add(ball(0.02, 6), nerve, { at: [0.385, 0.255, side * 0.045] });
    p.add(limb([[0.34, 0.18, side * 0.05], [0.44, 0.14, side * 0.08], [0.5, 0.15, side * 0.015]], 0.022, 0.003, 5, 6), BONE, { limb: (v) => [0, 0, 0, side * 0.24 * Math.max(0, v.x - 0.34)] });
  }
  return p.build();
}

/** The boss of the hive: a bare brain the size of a tower, carried by a mask of bone on eight pillars. */
function hivemind() {
  const p = new Parts();
  const grey = { ...FLESH, color: 0xb07a8e, rough: 0.28 };
  const deep = hue(0xb48cff, 1.5);
  const spark = hue(0xe2d4ff, 2.6);
  for (const side of [-1, 1]) [0.5, 0.2, -0.12, -0.44].forEach((x, i) => jointed(p, [[x, 0.55, side * 0.3], [x * 1.3, 0.98, side * 0.72], [x * 1.9, 0, side * (1 - Math.abs(x) * 0.2)]], 0.12, PALE, walk(i, side, 1, 0.3, 0.85), BONE));
  // Underside of raw flesh with feelers, a rim of bone plates, and the brain above it.
  p.add(ball(0.5, 22), RAW, { at: [-0.08, 0.6, 0], scale: [1.45, 0.62, 1] });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.add(slab([[-0.13, -0.16], [0.13, -0.16], [0.16, 0.05], [0, 0.24], [-0.16, 0.05]], 0.09, 0.025), i % 2 ? PALE : BONE, { at: [-0.08 + c * 0.72, 0.68, s * 0.5], rot: [0, Math.PI / 2 - Math.atan2(s * 1.4, c), 0] });
    if (i % 2) p.add(limb([[-0.08 + c * 0.5, 0.42, s * 0.34], [-0.08 + c * 0.6, 0.24, s * 0.42], [-0.08 + c * 0.52, 0.08, s * 0.44]], 0.035, 0.004, 5, 7), RAW, { limb: (v) => [i, 0, 0.14 * Math.max(0, 0.45 - v.y), 0] });
  }
  p.add(ball(0.56, 26), deep, { at: [-0.1, 0.9, 0], scale: [1.18, 0.82, 0.84] });
  // Two halves of folds; light runs in the gaps between them.
  for (let i = 0; i < 62; i++) {
    const y = 0.97 - (i / 62) * 1.02;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.4;
    const z = Math.sin(a) * r;
    if (Math.abs(z) < 0.1) continue;
    p.add(ring(0.085 + (i % 3) * 0.012, 0.045, 11), grey, { at: [-0.1 + Math.cos(a) * r * 0.68, 0.9 + y * 0.47, z * 0.49], rot: [1.57 + z * 1.25, 0, i * 1.3], scale: [1.35, 0.85, 1] });
    p.add(ball(0.055, 8), grey, { at: [-0.1 + Math.cos(a) * r * 0.69, 0.9 + y * 0.475, z * 0.5], scale: [1.2, 0.9, 1.1] });
  }
  // Nerves rise out of the folds and wave.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.4;
    const r = 0.16 + (i % 3) * 0.14;
    const [x, z] = [-0.12 + Math.cos(a) * r, Math.sin(a) * r * 0.8];
    const h = 1.62 + ((i * 5) % 4) * 0.1;
    const sway: Weights = (v) => [i * 1.7, 0, 0.12 * Math.max(0, v.y - 1.2), 0];
    p.add(limb([[x, 1.2, z], [x * 1.3, 1.42, z * 1.4], [x * 1.2 - 0.06, h, z * 1.5]], 0.045, 0.012, 6, 9), PALE, { limb: sway });
    p.add(ball(0.05, 9), spark, { at: [x * 1.2 - 0.06, h + 0.03, z * 1.5], limb: sway });
  }
  // The mask: a long skull with a cluster of eyes and jaws that hang low.
  p.add(ball(0.32, 18), BONE, { at: [0.72, 0.72, 0], scale: [1.05, 1.05, 0.98], rot: [0, 0, -0.25] });
  p.add(ball(0.15, 12), hue(0xff3a5a, 1.2), { at: [0.93, 0.52, 0], scale: [0.8, 0.8, 1.05] });
  for (const side of [-1, 1]) {
    for (const [dx, dy, dz, r] of [[1.03, 0.82, 0.09, 0.05], [0.99, 0.94, 0.13, 0.034], [0.98, 0.78, 0.2, 0.034], [0.93, 0.92, 0.23, 0.026]]) p.add(ball(r, 9), spark, { at: [dx, dy, side * dz] });
    p.add(limb([[0.86, 0.56, side * 0.22], [1.12, 0.44, side * 0.34], [1.32, 0.3, side * 0.2], [1.36, 0.2, side * 0.04]], 0.085, 0.008, 7, 11), BONE, { limb: (v) => [0, 0, 0, side * 0.3 * Math.max(0, v.x - 0.88)] });
    p.add(limb([[0.6, 0.96, side * 0.24], [0.62, 1.28, side * 0.46], [0.88, 1.5, side * 0.5]], 0.08, 0.006, 7, 10), PALE);
    // Thick cords feed the brain from the flanks.
    for (const x of [0.25, -0.1, -0.45]) p.add(limb([[x, 0.6, side * 0.46], [x - 0.04, 0.86, side * 0.6], [x - 0.08, 1.12, side * 0.36]], 0.05, 0.035, 6, 8), RAW);
  }
  for (const z of [-0.12, 0, 0.12]) p.add(limb([[-0.75, 0.6, z], [-1.1, 0.5, z * 2.2], [-1.45, 0.16, z * 3]], 0.09, 0.008, 6, 9), RAW, { limb: (v) => [z * 9, 0, 0.12 * Math.max(0, -0.8 - v.x), 0] });
  return p.build();
}

const BODIES: Record<AlienKind, () => BufferGeometry> = { skitter, mite, gnawer, bulwark, drifter, broodsac, mender, burrower, matriarch, cinderling, slagback, emberwing, ashweaver, tyrant, ravager, shade, carrier, binder, hivemind };

/** Stride per cell walked; flyers beat their wings with time instead. */
export const STRIDE: Record<AlienKind, number> = { skitter: 15, mite: 22, gnawer: 10, bulwark: 9, drifter: 9, broodsac: 12, mender: 11, burrower: 9, matriarch: 7, cinderling: 13, slagback: 8, emberwing: 12, ashweaver: 10, tyrant: 6, ravager: 9, shade: 11, carrier: 7, binder: 11, hivemind: 6 };
/** Height of a flyer's body over the path. */
export const FLIGHT = 1.05;

export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
  scale: number;
  /** Turns about the own axes, in radians. */
  roll: number;
  pitch: number;
  stride: number;
  strength: number;
  bite: number;
  death: number;
  flash: number;
  /** 0 to 1: slowed, covered in acid. */
  frost: number;
  acid: number;
}

const CAPACITY = 400;

/** One instanced body per kind; refilled every frame with `begin`, `put`, `end`. */
export class Swarm {
  readonly group = new Group();
  private meshes = new Map<AlienKind, { mesh: InstancedMesh; anim: InstancedBufferAttribute; flash: InstancedBufferAttribute }>();
  private m = new Matrix4();
  private q = new Quaternion();
  private e = new Euler();
  private p = new Vector3();
  private s = new Vector3();

  constructor(kinds: AlienKind[], mutations: Mutations = {}) {
    for (const kind of kinds) {
      const g = mutate(BODIES[kind](), ALIENS[kind].size, mutations);
      if (!g.attributes.limb) g.setAttribute("limb", new BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
      const anim = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
      const flash = new InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3);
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
    this.m.compose(this.p.set(pose.x, pose.y, pose.z), this.q.setFromEuler(this.e.set(pose.roll, pose.heading, pose.pitch, "YZX")), this.s.setScalar(pose.scale));
    mesh.setMatrixAt(i, this.m);
    anim.setXYZW(i, pose.stride, pose.strength, pose.bite, pose.death);
    flash.setXYZ(i, pose.flash, pose.frost, pose.acid);
  }

  end() {
    for (const { mesh, anim, flash } of this.meshes.values()) {
      mesh.instanceMatrix.needsUpdate = anim.needsUpdate = flash.needsUpdate = true;
    }
  }
}
