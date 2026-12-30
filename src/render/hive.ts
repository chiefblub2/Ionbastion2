import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from "three";
import type { GameMap } from "../sim/types";
import { hash01 } from "./noise";
import { type Finish, Parts, SOLID, TISSUE, ball, gem, limb, turned } from "./surface";
import { wildHeight } from "./terrain";

/** What the inside of the hive is made of: raw flesh, bone and skin with light behind it. */
const MEAT: Finish = { color: 0x5e2b2b, rough: 0.46, skin: "flesh" };
const DEEP: Finish = { color: 0x3a1c1f, rough: 0.5, skin: "flesh" };
const BONE: Finish = { color: 0xd2c9b8, rough: 0.55, skin: "chitin" };
const OLD: Finish = { color: 0x9c9282, rough: 0.7, skin: "chitin" };
const SAC: Finish = { color: 0xcaa593, rough: 0.3, glow: 0.3 };
const PALE: Finish = { color: 0xfff0dc, rough: 0.35, glow: 1.5 };

type P = [number, number, number];

/** A swelling of sacs with light inside. */
export function cysts(seed: number, far = false) {
  const p = new Parts();
  p.add(ball(0.46, far ? 8 : 18), MEAT, { at: [0, -0.04, 0], scale: [1, 0.5, 0.92] });
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + seed;
    const r = i ? 0.13 + (i % 3) * 0.085 : 0;
    const size = (i ? 0.09 + hash01(i, seed, 201) * 0.08 : 0.19) * (1.05 - r);
    p.add(ball(size, far ? 6 : 14), i % 3 === 1 ? MEAT : SAC, { at: [Math.cos(a) * r, 0.22 - r * 0.3 + size * 0.4, Math.sin(a) * r], scale: [1, 1.15, 1] });
  }
  if (!far) p.around(6, limb([[0.12, 0.3, 0], [0.3, 0.2, 0.05], [0.42, 0.03, 0], [0.55, -0.08, 0.06]], 0.035, 0.015, 5, 6), DEEP, { radius: 0, start: seed });
  return p.build();
}

/** Part of a spine with its ribs, half sunk in. */
export function spine(seed: number, far = false) {
  const p = new Parts();
  p.add(ball(0.42, far ? 7 : 14), DEEP, { at: [0, -0.1, 0], scale: [1.1, 0.42, 0.8] });
  for (let i = 0; i < 5; i++) {
    const t = i / 4 - 0.5;
    const y = 0.27 - t * t * 0.55;
    p.add(gem(0.1, far ? 0 : 2), BONE, { at: [t * 0.86, y, 0], scale: [0.8, 0.9, 1.15] });
    p.add(limb([[t * 0.86, y + 0.05, 0], [t * 0.9 - 0.04, y + 0.15, 0], [t * 0.94 - 0.1, y + 0.2, 0]], 0.036, 0.008, 5, 3), BONE);
    for (const side of [-1, 1]) {
      const long = 0.36 - Math.abs(t) * 0.22 + hash01(i, seed, 202 + side) * 0.06;
      p.add(
        limb([[t * 0.86, y, side * 0.06], [t * 0.94, y + 0.07, side * long * 0.7], [t * 0.98, y - 0.08, side * long], [t * 0.96, -0.08, side * long * 0.92]], 0.036, 0.016, far ? 4 : 6, far ? 4 : 8),
        i % 2 ? BONE : OLD
      );
    }
  }
  return p.build();
}

/** Tall horns of bone that break through a swollen root. */
export function horns(seed: number, far = false) {
  const p = new Parts();
  p.add(ball(0.36, far ? 7 : 14), MEAT, { at: [0, 0.02, 0], scale: [1, 0.6, 1] });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + seed;
    const tall = i ? 0.75 + hash01(i, seed, 204) * 0.5 : 1.9;
    const r = i ? 0.2 : 0.03;
    const at = (out: number, y: number, k: number): P => [Math.cos(a + k) * (r + out), y, Math.sin(a + k) * (r + out)];
    p.add(limb([at(0, -0.1, 0), at(0.16, tall * 0.35, 0.1), at(0.17, tall * 0.72, 0.4), at(-0.05, tall, 0.8)], i ? 0.07 : 0.13, 0.006, far ? 4 : 8, far ? 4 : 12), i % 2 ? OLD : BONE);
    if (!far) p.add(limb([at(0.03, -0.05, 0.3), at(0.11, tall * 0.2, 0.42), at(0.15, tall * 0.42, 0.2)], 0.05, 0.008, 5, 6), MEAT);
  }
  return p.build();
}

/** A stalk of muscle that hangs its lights over the ground. */
export function stalk(seed: number, far = false) {
  const p = new Parts();
  const lean = (hash01(seed, 205) - 0.5) * 0.5;
  p.add(limb([[0, -0.12, 0], [0.1, 0.5, 0.06], [lean - 0.05, 1.05, -0.05], [lean, 1.55, 0]], 0.17, 0.1, far ? 4 : 9, far ? 4 : 12), MEAT);
  if (!far) p.around(5, limb([[0.05, 0.4, 0], [0.18, 0.14, 0.04], [0.36, 0.02, 0.1], [0.52, -0.08, 0.06]], 0.07, 0.02, 6, 6), DEEP, { radius: 0, start: seed });
  p.add(ball(0.2, far ? 7 : 14), DEEP, { at: [lean, 1.58, 0], scale: [1.15, 0.75, 1.15] });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + seed;
    const r = 0.42 + hash01(i, seed, 206) * 0.2;
    const drop = 1.25 - hash01(i, seed, 207) * 0.35;
    const at = (k: number, y: number): P => [lean + Math.cos(a) * r * k, y, Math.sin(a) * r * k];
    p.add(limb([at(0.2, 1.6), at(0.65, 1.78), at(1, 1.6), at(1.08, drop)], 0.05, 0.012, far ? 3 : 5, far ? 3 : 8), MEAT);
    p.add(ball(0.06, far ? 5 : 10), PALE, { at: at(1.08, drop - 0.04), scale: [1, 1.35, 1] });
  }
  return p.build();
}

/** A clutch of leathery eggs, one of them hatched. */
export function eggs() {
  const p = new Parts();
  p.add(ball(0.42, 14), DEEP, { at: [0, -0.08, 0], scale: [1, 0.34, 1] });
  for (const [x, z, size, tilt] of [[0, 0, 1, 0.1], [0.24, 0.1, 0.72, -0.3], [-0.2, 0.17, 0.8, 0.35], [-0.08, -0.24, 0.66, 0.2], [0.17, -0.21, 0.55, -0.35]]) {
    p.add(
      turned([[0, 0], [0.09, 0.02], [0.14, 0.12], [0.13, 0.24], [0.07, 0.34], [0.035, 0.36]], 14),
      { color: 0xc49a80, rough: 0.4, skin: "flesh" },
      { at: [x, 0.02, z], scale: size, rot: [tilt * 0.4, 0, tilt] }
    );
    p.add(ball(0.04, 8), PALE, { at: [x - Math.sin(tilt) * 0.35 * size, 0.02 + 0.345 * size, z], scale: [1, 0.6, 1] });
    p.around(4, limb([[0.11, 0.02, 0], [0.15, 0.13, 0.03], [0.12, 0.27, 0.01]], 0.016, 0.006, 4, 4), MEAT, { radius: 0, at: [0, 0.02, 0], start: x * 9 });
  }
  return p.build();
}

/** Splinters of bone. */
export function splinters(seed: number) {
  const p = new Parts();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const r = 0.1 + (i % 3) * 0.09;
    const long = 0.1 + hash01(i, seed, 208) * 0.14;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    p.add(limb([[c * r, 0.01, s * r], [c * r + long * 0.5, 0.05, s * r + long * 0.3], [c * r + long, 0.015, s * r + long * 0.4]], 0.026, 0.01, 5, 3), i % 2 ? BONE : OLD);
  }
  return p.build();
}

/** A tooth as high as a house, for the walls. */
export function fang(seed: number) {
  const p = new Parts();
  p.add(ball(0.5, 9), DEEP, { at: [0, 0.1, 0], scale: [1.1, 0.7, 1] });
  p.add(limb([[0, -0.2, 0], [0.12, 0.8, 0.05], [0.02, 1.5, 0.1], [-0.35, 2.1, 0.15]], 0.3, 0.01, 7, 8), seed % 2 ? BONE : OLD);
  p.add(limb([[0.3, -0.2, 0.1], [0.45, 0.4, 0.15], [0.35, 0.95, 0.25]], 0.16, 0.01, 6, 5), OLD);
  return p.build();
}

/** Something that filters the air: a cup with a fringe. */
export function polyp() {
  const p = new Parts();
  p.add(turned([[0.05, 0], [0.035, 0.08], [0.07, 0.15], [0.1, 0.18], [0.06, 0.16], [0, 0.12]], 10), { color: 0x7a3f3e, rough: 0.5, skin: "flesh" });
  p.around(7, limb([[0.085, 0.17, 0], [0.13, 0.24, 0.01], [0.12, 0.31, 0.03]], 0.01, 0.003, 3, 3), { color: 0xb89a8c, rough: 0.5 }, { radius: 0 });
  return p.build();
}

/** Small lights on stems. */
export function lights() {
  const p = new Parts();
  for (const [x, z, h, r] of [[0, 0, 0.2, 0.04], [0.09, 0.05, 0.13, 0.03], [-0.07, 0.07, 0.1, 0.026]]) {
    p.add(limb([[x * 0.4, 0, z * 0.4], [x * 0.8, h * 0.6, z], [x, h, z]], 0.012, 0.008, 4, 4), MEAT);
    p.add(ball(r, 8), PALE, { at: [x, h + r * 0.6, z], scale: [1, 1.2, 1] });
  }
  return p.build();
}

/** A sheet of skin between two bent ribs, with the light behind it. */
function membrane(from: (t: number) => P, to: (t: number) => P, sag: number) {
  const [across, up] = [8, 10];
  const at: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      const [u, t] = [i / across, 0.04 + (j / up) * 0.74];
      const [a, b] = [from(t), to(t)];
      const slack = Math.sin(u * Math.PI);
      // Its upper hem hangs, torn a little deeper here and there.
      const y = a[1] + (b[1] - a[1]) * u - slack * (j / up) ** 3 * (0.9 + 0.3 * Math.sin(u * 19 + a[0]));
      at.push(a[0] + (b[0] - a[0]) * u, y, a[2] + (b[2] - a[2]) * u - slack * sag);
    }
  }
  for (let j = 0; j < up; j++)
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i;
      index.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
    }
  const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The chest the board lies in: ribs as high as towers behind it and at its sides, skin between them, vessels along the walls. */
export function createChest(map: GameMap) {
  const bone = new Parts();
  const skin = new Parts();
  const [w, h] = [map.width / 2, map.height / 2];
  /** A rib from the ground outwards, up and back over the edge of the board. */
  const rib = (x: number, z: number, dx: number, dz: number, tall: number) => (t: number): P => {
    const out = Math.sin(t * Math.PI * 0.72) * 1 - t * t * 2.7;
    return [x + dx * out, wildHeight(map, x, z) * (1 - t) - 0.4 + tall * Math.sin(t * Math.PI * 0.5) ** 0.9, z + dz * out];
  };
  const curve = (f: (t: number) => P) => Array.from({ length: 7 }, (_, i) => f(i / 6));
  const back: ((t: number) => P)[] = [];
  const count = Math.round(map.width / 3.1);
  for (let i = 0; i <= count; i++) {
    const x = (i / count - 0.5) * (map.width + 3);
    const f = rib(x, -h - 1.9, (x / w) * 0.25, -1, 3 + hash01(i, 210) * 0.5);
    back.push(f);
    bone.add(limb(curve(f), 0.34, 0.05, 9, 20), i % 3 === 1 ? OLD : BONE);
    bone.add(ball(0.62, 12), MEAT, { at: [f(0)[0], f(0)[1] + 0.35, f(0)[2]], scale: [1, 0.8, 1] });
  }
  for (let i = 0; i < count; i++) skin.add(membrane(back[i], back[i + 1], 0.55), { color: 0x8a3830, rough: 0.4, skin: "flesh", glow: 0.14 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = -h + 0.3 + i * 2.15;
      const f = rib(side * (w + 2.1), z, side, 0.12 * (i - 2), 3.9 - i * 0.36);
      bone.add(limb(curve(f), 0.36 - i * 0.025, 0.05, 9, 20), i % 2 ? OLD : BONE);
      bone.add(ball(0.62, 14), DEEP, { at: [f(0)[0], f(0)[1] + 0.22, f(0)[2]], scale: [1.1, 0.7, 1.25] });
    }
    // The muscle that carries them runs along the edge of the board.
    const x = (z: number, k: number) => side * (w + 2.2 + 0.25 * Math.sin(z * 0.9 + k));
    for (const [k, lift, thick] of [[0, 0.02, 0.42], [2, 0.3, 0.2], [4, -0.12, 0.3]])
      bone.add(
        limb(
          Array.from({ length: 9 }, (_, i): P => [x(-h - 2 + i * 1.7, k) + side * k * 0.16, wildHeight(map, x(-h - 2 + i * 1.7, k), -h - 2 + i * 1.7) + lift, -h - 2 + i * 1.7]),
          thick,
          thick * 0.7,
          9,
          40
        ),
        k === 2 ? DEEP : MEAT
      );
  }
  // Vessels lie over the walls behind the ribs.
  for (let i = 0; i < 9; i++) {
    const x = (hash01(i, 211) - 0.5) * (map.width + 14);
    const points = Array.from({ length: 6 }, (_, k): P => {
      const [px, pz] = [x + Math.sin(k * 1.7 + i) * 1.1, -h - 1.6 - k * 1.8];
      return [px, wildHeight(map, px, pz) + 0.06, pz];
    });
    skin.add(limb(points, 0.2 - (i % 3) * 0.04, 0.07, 7, 22), i % 3 ? DEEP : MEAT);
  }
  const group = new Group();
  const [bones, skins] = [new Mesh(bone.build(), SOLID), new Mesh(skin.build(), TISSUE)];
  bones.castShadow = bones.receiveShadow = skins.receiveShadow = true;
  group.add(bones, skins);
  return group;
}
