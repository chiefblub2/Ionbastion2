import { BoxGeometry, ConeGeometry, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, type Material, Matrix4, Mesh, Quaternion, Vector3 } from "three";
import { depositSize } from "../content/economy";
import { pathDistance } from "../sim/path";
import type { Biome, GameMap } from "../sim/types";
import { lookOf } from "./biome";
import { createChest, cysts, eggs, fang, horns, lights, polyp, spine, splinters, stalk } from "./hive";
import { fbm, hash01 } from "./noise";
import { BIO, BONE, CONCRETE, DARK, FLESH, ION, LAMP, ORANGE, PAINT, ROCK, RUBBER, SHELL, STEEL } from "./palette";
import { PATH_DEPTH, worldX, worldZ } from "./space";
import { type Finish, GLASS, Parts, PLANT, SOLID, ball, box, cyl, gem, limb, plate, ring, slab, turned } from "./surface";
import { outside, nestOf, wildHeight } from "./terrain";

interface Spot {
  x: number;
  y: number;
  z: number;
  turn: number;
  scale: number;
  tint?: number;
}

const UP = new Vector3(0, 1, 0);

function scatter(geometry: BufferGeometry, material: Material, spots: Spot[], shadow = true) {
  const mesh = new InstancedMesh(geometry, material, Math.max(1, spots.length));
  mesh.count = spots.length;
  const m = new Matrix4();
  const c = new Color();
  spots.forEach((s, i) => {
    m.compose(new Vector3(s.x, s.y, s.z), new Quaternion().setFromAxisAngle(UP, s.turn), new Vector3(s.scale, s.scale, s.scale));
    mesh.setMatrixAt(i, m);
    const v = s.tint ?? 1;
    mesh.setColorAt(i, c.setRGB(v, v, v));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** A boulder: a fine ball cut by random planes into hard faces, with ledges where its layers wear unevenly. */
function lump(seed: number, detail = 5) {
  const g = gem(1, detail);
  const p = g.attributes.position;
  const v = new Vector3();
  const cuts = Array.from({ length: 13 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 13;
    const a = i * 2.4 + hash01(seed, i, 60) * 1.6;
    const r = Math.sqrt(1 - y * y);
    return { n: new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), d: 0.58 + hash01(seed, i, 61) * 0.34 };
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 1.12;
    for (const { n, d } of cuts) {
      const c = v.dot(n);
      if (c > 0.05) r = Math.min(r, d / c);
    }
    const ledge = (v.y * r * 3.2 + fbm(v.x * 2 + seed, v.z * 2, seed, 2) * 1.4) % 1;
    r *= 0.95 + 0.05 * Math.min(1, Math.abs(ledge) * 4) + 0.07 * (fbm(v.x * 5 + seed * 7 + v.y * 4, v.z * 5 + v.y * 5.3 + seed, seed, 3) - 0.5);
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  g.computeVertexNormals();
  return g;
}

/** `fine`: 5 close by, less far from the board. */
const rocks = (seed: number, fine = 5) =>
  new Parts()
    .add(lump(seed, fine), ROCK, { at: [0, 0.16, 0], scale: [0.44, 0.42, 0.38] })
    .add(lump(seed + 3, fine - 2), { ...ROCK, color: 0x4d565c }, { at: [0.26, 0.06, 0.2], scale: [0.22, 0.2, 0.2], rot: [0.3, 1, 0] })
    .add(lump(seed + 5, fine - 2), { ...ROCK, color: 0x67706f }, { at: [-0.28, 0.04, 0.18], scale: [0.16, 0.15, 0.14] })
    .add(lump(seed + 8, fine - 2), { color: 0x2b4a34, rough: 0.95, skin: "moss" }, { at: [-0.05, 0.33, -0.02], scale: [0.31, 0.16, 0.28] })
    .build();

/** A leaning tooth of rock in broken layers, for the edge of the land. */
function crag(seed: number, color: number) {
  const p = new Parts();
  const finish: Finish = { color, rough: 0.9, skin: "rock", grain: 0.5 };
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4 + seed;
    const r = i ? 0.42 : 0;
    const h = i ? 0.55 + hash01(i, seed, 80) * 0.6 : 1.7;
    p.add(lump(seed + i * 7, i ? 2 : 3), finish, { at: [Math.cos(a) * r, h * 0.42, Math.sin(a) * r], scale: [0.42 - i * 0.03, h * 0.62, 0.36], rot: [(hash01(i, seed, 81) - 0.5) * 0.4, a, 0.18] });
  }
  return p.build();
}

/** Broken slabs, bent bars and gravel. */
function debris(seed: number) {
  const p = new Parts();
  for (let i = 0; i < 4; i++) {
    const a = i * 1.9 + seed;
    const w = 0.12 + hash01(i, seed, 82) * 0.16;
    p.add(new BoxGeometry(w, 0.05, w * 0.7), { ...CONCRETE, color: 0x596063 }, { at: [Math.cos(a) * 0.2, 0.03 + (i % 2) * 0.04, Math.sin(a) * 0.17], rot: [(hash01(i, seed, 83) - 0.5) * 0.9, a, (hash01(i, seed, 84) - 0.5) * 0.7] });
  }
  for (let i = 0; i < 2; i++) p.add(limb([[-0.02, 0.04, 0.05 * i], [0.1, 0.16, 0.06], [0.16 + i * 0.08, 0.17 + i * 0.07, 0.14]], 0.009, 0.007, 4, 4), { color: 0x6b3a22, metal: 0.6, rough: 0.8 }, { rot: [0, seed + i * 2, 0] });
  for (let i = 0; i < 6; i++) p.add(gem(0.025 + hash01(i, seed, 85) * 0.025), CONCRETE, { at: [Math.cos(i * 2.4) * 0.3, 0.015, Math.sin(i * 2.4) * 0.28] });
  return p.build();
}

/** Six-sided basalt columns, some with a glowing foot. */
function columns(seed: number) {
  const p = new Parts();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + seed;
    const r = i ? 0.17 + (i % 3) * 0.1 : 0;
    const h = (i ? 0.25 + hash01(i, seed, 70) * 0.5 : 0.85) * (1.1 - r);
    p.add(cyl(0.115, 0.125, h, 6).toNonIndexed(), { color: [0x35343a, 0x2a2a30, 0x403c3e][i % 3], rough: 0.75, skin: "crust" }, { at: [Math.cos(a) * r, h / 2 - 0.04, Math.sin(a) * r], rot: [0, hash01(i, seed, 71), 0] });
  }
  return p.build(true);
}

/** A boulder that is still molten inside. */
const cinders = (seed: number, fine = 5) =>
  new Parts()
    .add(lump(seed, fine), { color: 0x2b272a, rough: 0.8 }, { at: [0, 0.17, 0], scale: [0.45, 0.42, 0.4] })
    .add(lump(seed + 3, fine - 2), { color: 0x3b3435, rough: 0.9 }, { at: [0.28, 0.06, 0.2], scale: [0.22, 0.2, 0.2], rot: [0.3, 1, 0] })
    .add(ball(0.4, 18), { color: 0xff4a10, glow: 1.4 }, { at: [0.01, 0.09, 0], scale: [0.98, 0.42, 0.88] })
    .add(lump(seed + 6, fine - 2), { color: 0x1c1a1e, rough: 0.35 }, { at: [-0.3, 0.05, 0.16], scale: [0.17, 0.16, 0.14] })
    .build();

/** What is left of a tree: a black trunk with glowing tips. */
function charredTree(seed: number, far = false) {
  const p = new Parts();
  const coal = { color: 0x241d1b, rough: 0.9, skin: "crust" as const };
  const lean = (hash01(seed, 1) - 0.5) * 0.6;
  p.add(limb([[0, -0.1, 0], [lean * 0.3, 0.6, 0.05], [lean * 0.7, 1.15, -0.05], [lean, 1.6, 0.05]], 0.13, 0.045, far ? 4 : 7, far ? 4 : 8), coal);
  if (!far) p.around(4, limb([[0.02, 0.2, 0], [0.18, 0.06, 0.03], [0.36, -0.06, 0]], 0.05, 0.015, 5, 4), coal, { radius: 0, start: seed });
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const y = 0.6 + i * 0.17;
    const r = 0.62 - i * 0.055;
    const x = lean * (y / 1.6);
    const tip: [number, number, number] = [x + Math.cos(a) * r, y + 0.42, Math.sin(a) * r];
    p.add(limb([[x, y, 0], [x + Math.cos(a) * r * 0.5, y + 0.12, Math.sin(a) * r * 0.5], tip], 0.045, 0.012, far ? 3 : 5, far ? 2 : 6), coal);
    p.add(far ? gem(0.024) : ball(0.022, 6), { color: 0xff5a18, glow: 1.7 }, { at: tip });
  }
  return p.build();
}

/** Thin mineral fingers that glow at the tip, the only thing that grows here. */
const sinter = () => {
  const p = new Parts();
  for (const [x, z, h, r] of [[0, 0, 0.26, 0.05], [0.1, 0.05, 0.17, 0.04], [-0.08, 0.08, 0.13, 0.036], [0.03, -0.1, 0.1, 0.03]]) {
    p.add(cyl(r * 0.35, r, h, 7), { color: 0x5b4038, rough: 0.85 }, { at: [x, h / 2, z] });
    p.add(ball(r * 0.42, 8), { color: 0xff4a10, glow: 1.4 }, { at: [x, h, z] });
  }
  return p.build();
};

/** Leaves on the outside of a round crown: folded diamonds that point outwards and hang a little. They are lit like the crown they lie on. */
function foliage(r: number, count: number, size: number, seed: number) {
  const at: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i < count; i++) {
    // The underside stays bare, nobody sees it.
    const y = 1 - (1.35 * (i + 0.5)) / count;
    const a = i * 2.4 + seed;
    const flat = Math.sqrt(1 - y * y);
    const out = new Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat);
    const turn = hash01(seed, i, 41) * 6.28;
    const across = new Vector3(Math.cos(turn), 0, Math.sin(turn)).cross(out).normalize();
    const dir = across.clone().cross(out).addScaledVector(out, 0.45).add(new Vector3(0, -0.3, 0)).normalize();
    const side = dir.clone().cross(out).normalize();
    const long = size * (0.75 + hash01(seed, i, 42) * 0.5);
    const from = out.clone().multiplyScalar(r * (0.9 + hash01(seed, i, 43) * 0.16));
    const mid = from.clone().addScaledVector(dir, long * 0.45);
    const [tip, left, right] = [from.clone().addScaledVector(dir, long), mid.clone().addScaledVector(side, long * 0.27), mid.clone().addScaledVector(side, -long * 0.27)];
    const up = side.clone().cross(dir).dot(out) > 0;
    for (const v of up ? [from, left, tip, from, tip, right] : [from, tip, left, from, right, tip]) at.push(v.x, v.y, v.z);
    const lit = out.clone().addScaledVector(dir, 0.35).normalize();
    for (let k = 0; k < 6; k++) normals.push(lit.x, lit.y, lit.z);
  }
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at, 3)).setAttribute("normal", new Float32BufferAttribute(normals, 3));
}

const LEAVES = [0x2c5a38, 0x437a3f, 0x62954a];

/** A dark jungle tree: thick roots, a twisted trunk, branches that each carry a dense crown of leaves. `far`: the same outline for a fraction of the triangles. */
function jungleTree(seed: number, far = false) {
  const parts = new Parts();
  const bark = { color: 0x3b3129, rough: 0.92, skin: "crust" as const };
  const r = (k: number, i = 0) => hash01(seed, k, i);
  const lean = (r(1) - 0.5) * 0.5;
  const tall = seed % 2 ? 1.25 : 1.5;
  parts.add(limb([[0, -0.15, 0], [0.09, tall * 0.35, 0.07], [lean * 0.4 - 0.07, tall * 0.7, -0.05], [lean, tall, 0]], 0.17, 0.09, far ? 4 : 7, far ? 3 : 8), bark);
  if (!far) parts.around(6, limb([[0.04, 0.32, 0], [0.17, 0.12, 0.03], [0.34, 0, 0.09], [0.5, -0.08, 0.05]], 0.075, 0.02, 5, 5), bark, { radius: 0, start: seed });
  const crown = (x: number, y: number, z: number, size: number, i: number) => {
    // A shaded heart, so the gaps between the leaves are dark and not empty.
    parts.add(gem(1, 1), { color: far ? LEAVES[i % 2] : 0x1b3a26, rough: 0.95, skin: "flesh" }, { at: [x, y, z], scale: [size * 0.95, size * 0.66, size * 0.95] });
    LEAVES.forEach((color, k) => {
      const count = far ? 9 : 26;
      parts.add(foliage(1, count, (far ? 0.75 : 0.44) + k * 0.03, seed * 7 + i * 3 + k), { color, rough: 0.72, skin: "flesh", grain: 3 }, { at: [x, y + k * 0.015, z], scale: [size, size * 0.7, size] });
    });
  };
  crown(lean, tall + 0.28, 0, 0.46, 0);
  const branches = seed % 2 ? 4 : 3;
  for (let i = 0; i < branches; i++) {
    const a = (i / branches) * 6.28 + seed + r(2, i) * 0.7;
    const reach = 0.42 + r(3, i) * 0.14;
    const y = tall * (0.72 + r(4, i) * 0.24) + (seed % 2 ? 0.1 : 0);
    const [x, z] = [lean * 0.8 + Math.cos(a) * reach, Math.sin(a) * reach];
    if (!far) parts.add(limb([[lean * 0.5, tall * 0.55, 0], [(lean * 0.6 + x) / 2, (tall * 0.6 + y) / 2, z / 2], [x, y, z]], 0.06, 0.03, 5, 5), bark);
    crown(x, y + 0.08, z, 0.3 + r(5, i) * 0.1, i + 1);
  }
  return parts.build();
}

/** One half of a leaf that rises and falls along +x. */
function leaf(length: number, width: number, side: number) {
  const steps = 5;
  const at: number[] = [];
  const rib = (i: number) => {
    const t = i / steps;
    return { x: t * length * 1.1, y: Math.sin(t * 2.5) * length * 0.72 + 0.01, w: width * Math.sin(Math.min(1, t * 1.25 + 0.08) * Math.PI) ** 0.7 };
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = [rib(i), rib(i + 1)];
    const [p, q] = [[a.x, a.y, 0], [b.x, b.y, 0]];
    const [r, s] = [[b.x - 0.02, b.y + b.w * 0.45, b.w * side], [a.x - 0.02, a.y + a.w * 0.45, a.w * side]];
    // Seen from above: the outer edge lies clockwise of the rib on one side.
    for (const v of side > 0 ? [p, r, q, p, s, r] : [p, q, r, p, r, s]) at.push(...v);
  }
  const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}

function fern() {
  const parts = new Parts();
  // Broad arching leaves, folded along the rib.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.3;
    const r = 0.24 + (i % 3) * 0.06;
    for (const side of [-1, 1]) parts.add(leaf(r, 0.05 + (i % 2) * 0.014, side), { color: i % 2 ? 0x2f7048 : 0x1f5a48, rough: 0.55, skin: "flesh", grain: 3 }, { rot: [0, -a, 0] });
  }
  return parts.build();
}

const tuft = (colors: number[]) => {
  const parts = new Parts();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4;
    const r = 0.03 + (i % 3) * 0.018;
    const h = 0.11 + (i % 4) * 0.028;
    // Three faces and no caps: thousands of these stand around.
    parts.add(new ConeGeometry(0.009, h, 3, 1, true), { color: colors[i % 3], rough: 0.8 }, { at: [Math.cos(a) * r, h / 2, Math.sin(a) * r], rot: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4] });
  }
  return parts.build();
};

const bulbs = () => {
  const parts = new Parts();
  for (const [x, z, h, r] of [[0, 0, 0.24, 0.05], [0.09, 0.05, 0.16, 0.036], [-0.07, 0.07, 0.12, 0.03]]) {
    parts.add(limb([[x * 0.4, 0, z * 0.4], [x * 0.8, h * 0.6, z], [x, h, z]], 0.012, 0.008, 5, 5), { color: 0x35604f, rough: 0.7 });
    parts.add(ball(r, 10), { color: 0x2fd9ac, glow: 1 }, { at: [x, h + r * 0.7, z], scale: [1, 1.3, 1] });
  }
  return parts.build();
};

/** An abandoned colony habitat, in the jungle overgrown. */
function ruin(vines?: number) {
  const p = new Parts();
  p.add(plate(0.5, 0.07, 8, 0.02), DARK);
  p.add(turned([[0.43, 0], [0.43, 0.3], [0.4, 0.42], [0.28, 0.54], [0.12, 0.6], [0, 0.61]], 16), PAINT, { at: [0, 0.06, 0] });
  p.add(ring(0.435, 0.022, 16), ORANGE, { at: [0, 0.3, 0] });
  p.around(8, box(0.03, 0.34, 0.07, 0.01), STEEL, { radius: 0.435, at: [0, 0.2, 0] });
  p.add(box(0.1, 0.27, 0.21, 0.02), DARK, { at: [0.42, 0.2, 0] });
  p.add(box(0.02, 0.05, 0.12, 0.005), LAMP, { at: [0.475, 0.37, 0] });
  p.add(cyl(0.012, 0.018, 0.5, 8), STEEL, { at: [-0.12, 0.85, 0.1], rot: [0.12, 0, 0.1] });
  p.add(ball(0.022, 8), { color: 0xff3b30, glow: 2 }, { at: [-0.145, 1.1, 0.13] });
  p.add(box(0.2, 0.14, 0.24, 0.03), STEEL, { at: [0.02, 0.66, -0.12], rot: [0.2, 0.4, 0] });
  for (let i = 0; vines && i < 5; i++) {
    const a = 1.6 + i * 0.8;
    const c = Math.cos(a);
    const s = Math.sin(a);
    p.add(limb([[c * 0.6, 0, s * 0.6], [c * 0.47, 0.2, s * 0.47], [c * 0.38, 0.45, s * 0.38], [c * 0.15, 0.62, s * 0.15 + 0.05]], 0.035, 0.01, 6, 9), { color: vines, rough: 0.7, skin: "flesh" });
  }
  return p.build();
}

const crates = () => {
  const p = new Parts();
  const crate = (x: number, y: number, z: number, t: number, paint = PAINT) => {
    p.add(box(0.4, 0.26, 0.28, 0.025), paint, { at: [x, y + 0.13, z], rot: [0, t, 0] });
    p.add(box(0.42, 0.04, 0.3, 0.012), DARK, { at: [x, y + 0.06, z], rot: [0, t, 0] });
    p.add(box(0.42, 0.04, 0.3, 0.012), DARK, { at: [x, y + 0.21, z], rot: [0, t, 0] });
  };
  crate(-0.16, 0, 0.13, 0.2, ORANGE);
  crate(0.2, 0, -0.14, -0.5);
  crate(0, 0.265, 0, 0.7);
  p.add(cyl(0.1, 0.1, 0.27, 16), { color: 0x2f6f7c, metal: 0.4, rough: 0.5 }, { at: [-0.25, 0.135, -0.25] });
  p.add(cyl(0.1, 0.1, 0.27, 16), { color: 0x2f6f7c, metal: 0.4, rough: 0.5 }, { at: [0.3, 0.1, 0.3], rot: [Math.PI / 2, 0, 0.6] });
  return p.build();
};

interface Pieces {
  /** Two low pieces, two tall ones, two that lie inside the board; the first four again, simple, for far away. */
  models: BufferGeometry[];
  far: (BufferGeometry | undefined)[];
  /** The first tall piece does not bend in the wind. */
  rigid?: true;
  rubble: BufferGeometry[];
  teeth: BufferGeometry[];
  grass: BufferGeometry;
  ferns: BufferGeometry;
  /** Lights between the plants; without them the ferns stand in their place. */
  glowing?: BufferGeometry;
}
const PIECES: Record<Biome, () => Pieces> = {
  colony: () => ({
    models: [rocks(1), rocks(12), jungleTree(1), jungleTree(4), ruin(0x245444), crates()],
    far: [rocks(1, 3), rocks(12, 3), jungleTree(1, true), jungleTree(4, true)],
    rubble: [debris(5), debris(1)],
    teeth: [crag(9, 0x565d5e), crag(2, 0x565d5e)],
    grass: tuft([0x3a7048, 0x55803f, 0x2a5a45]),
    ferns: fern(),
    glowing: bulbs(),
  }),
  ember: () => ({
    models: [cinders(1), columns(2), charredTree(1), charredTree(4), ruin(), crates()],
    far: [cinders(1, 3), undefined, charredTree(1, true), charredTree(4, true)],
    rubble: [debris(5), debris(1)],
    teeth: [crag(9, 0x35323a), crag(2, 0x35323a)],
    grass: tuft([0x3a2e2a, 0x54423a, 0x2a2322]),
    ferns: sinter(),
  }),
  hive: () => ({
    models: [cysts(1), spine(2), horns(1), stalk(4), ruin(0x5e2b2b), eggs()],
    far: [cysts(1, true), spine(2, true), horns(1, true), stalk(4, true)],
    rigid: true,
    rubble: [splinters(5), splinters(1)],
    teeth: [fang(1), fang(2)],
    grass: tuft([0x8a3a32, 0xb8685a, 0x5e2024]),
    ferns: polyp(),
    glowing: lights(),
  }),
};

export function createScenery(map: GameMap, pathDistance: (x: number, z: number) => number, density: number) {
  const group = new Group();
  const cells = map.cells.flatMap((kind, i) => (kind === "rock" ? [{ x: i % map.width, y: Math.floor(i / map.width) }] : []));
  const groups: Spot[][] = [[], [], [], [], [], []];
  for (const c of cells) {
    const edge = c.x === 0 || c.y === 0 || c.x === map.width - 1 || c.y === map.height - 1;
    const roll = hash01(c.x, c.y, 1);
    // Tall trees only at the far and side edges; near and inside the board low pieces keep the view open.
    const kind = edge && c.y < map.height - 2 ? (roll < 0.45 ? 2 : roll < 0.6 ? 3 : roll < 0.8 ? 0 : 1) : roll < 0.35 ? 4 : roll < 0.6 ? 5 : roll < 0.8 ? 0 : 1;
    groups[kind].push({ x: worldX(map, c.x), y: 0, z: worldZ(map, c.y), turn: hash01(c.x, c.y, 2) * 6.28, scale: 0.92 + hash01(c.x, c.y, 3) * 0.2 });
  }
  for (let i = 0; i < 520; i++) {
    const x = (hash01(i, 5) - 0.5) * (map.width + 44);
    const z = (hash01(i, 6) - 0.62) * (map.height + 30);
    const out = outside(map, x, z);
    if (out < 0.9) continue;
    const tree = hash01(i, 7) < 0.42 && out > 2.6 && z < map.height / 2 - 2;
    if (!tree && hash01(i, 8) < 0.45) continue;
    const scale = tree ? 0.8 + hash01(i, 9) * Math.min(1.5, out * 0.2) : 0.7 + hash01(i, 9) ** 2 * Math.min(3, out * 0.5);
    groups[(tree ? 2 : 0) + (hash01(i, 10) < 0.5 ? 1 : 0)].push({ x, y: wildHeight(map, x, z) - 0.05, z, turn: hash01(i, 11) * 6.28, scale, tint: 0.7 + hash01(i, 12) * 0.5 });
  }
  const { models, far, rigid, rubble: broken, teeth: peaks, grass: hair, ferns: herbs, glowing: glow } = PIECES[map.biome ?? "colony"]();
  models.forEach((g, i) => {
    const material = (i === 2 && !rigid) || i === 3 ? PLANT : SOLID;
    // Only pieces whose shadow can reach the picture's centre pay for one.
    const near = (p: Spot) => outside(map, p.x, p.z) < 4.5;
    group.add(scatter(g, material, groups[i].filter(near)), scatter(far[i] ?? g, material, groups[i].filter((p) => !near(p)), false));
  });

  // Broken floor round the board, teeth of rock towards the horizon.
  const rubble: Spot[] = [];
  const teeth: Spot[] = [];
  for (let i = 0; i < 150; i++) {
    const x = (hash01(i, 90) - 0.5) * (map.width + 5);
    const z = (hash01(i, 91) - 0.5) * (map.height + 5);
    const out = outside(map, x, z);
    if (out > 0.15 && out < 2.4 && pathDistance(x, z) > 1.3) rubble.push({ x, y: wildHeight(map, x, z), z, turn: hash01(i, 92) * 6.28, scale: 0.8 + hash01(i, 93) * 0.8, tint: 0.75 + hash01(i, 94) * 0.4 });
  }
  for (let i = 0; i < 80; i++) {
    const x = (hash01(i, 95) - 0.5) * (map.width + 40);
    const z = -hash01(i, 96) * (map.height / 2 + 16) + map.height / 2 - 3;
    const out = outside(map, x, z);
    if (out > 4) teeth.push({ x, y: wildHeight(map, x, z) - 0.3, z, turn: hash01(i, 97) * 6.28, scale: 0.9 + hash01(i, 98) * Math.min(2.4, out * 0.22), tint: 0.7 + hash01(i, 99) * 0.4 });
  }
  broken.forEach((g, i) => group.add(scatter(g, SOLID, rubble.filter((_, k) => k % 2 === i))));
  peaks.forEach((g, i) => group.add(scatter(g, SOLID, teeth.filter((_, k) => k % 2 === i), false)));

  const grass: Spot[] = [];
  const ferns: Spot[] = [];
  const glowing: Spot[] = [];
  const count = Math.round(16000 * density * lookOf(map).growth);
  for (let i = 0; i < count; i++) {
    const x = (hash01(i, 21) - 0.5) * (map.width + 16);
    const z = (hash01(i, 22) - 0.5) * (map.height + 14);
    const out = outside(map, x, z);
    const cx = Math.round(x + (map.width - 1) / 2);
    const cy = Math.round(z + (map.height - 1) / 2);
    const cell = out ? "rock" : map.cells[cy * map.width + cx];
    if (cell === "raised" || cell === "vent" || cell === "deposit" || pathDistance(x, z) < 0.85) continue;
    const lush = fbm(x * 0.45 + 9, z * 0.45 + 3, 31, 3);
    // Building cells stay readable: plants keep to their seams.
    const seam = Math.max(Math.abs(x + map.width / 2 - 0.5 - cx), Math.abs(z + map.height / 2 - 0.5 - cy));
    if (cell !== "rock" && (seam < 0.4 || lush < 0.5)) continue;
    if (cell === "rock" && lush < 0.4) continue;
    const spot = { x, y: out ? wildHeight(map, x, z) : 0, z, turn: hash01(i, 23) * 6.28, scale: 0.7 + hash01(i, 24) * 0.8, tint: 0.65 + lush * 0.7 };
    const roll = hash01(i, 25);
    if (cell === "rock" && roll < 0.1) ferns.push({ ...spot, scale: spot.scale * 1.2 });
    else if (cell === "rock" && roll < 0.125) glowing.push(spot);
    else grass.push(spot);
  }
  group.add(scatter(hair, PLANT, grass, false));
  if (glow) group.add(scatter(herbs, PLANT, ferns), scatter(glow, PLANT, glowing, false));
  else group.add(scatter(herbs, SOLID, [...ferns, ...glowing]));
  if (map.biome === "hive") group.add(createChest(map));
  return group;
}

/** A skin over a grid of points, closed around: `at(turn, along)` with both from 0 to 1. */
function skinned(around: number, along: number, at: (turn: number, t: number) => [number, number, number]) {
  const points: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= along; j++) for (let i = 0; i < around; i++) points.push(...at(i / around, j / along));
  for (let j = 0; j < along; j++) {
    for (let i = 0; i < around; i++) {
      const [a, b, c, d] = [j * around + i, j * around + ((i + 1) % around), (j + 1) * around + i, (j + 1) * around + ((i + 1) % around)];
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * The wound the swarm crawls out of: a maw torn into the ground, low towards the path and hooded behind, between the floor slabs it lifted.
 * `terrain.ts` digs its throat, `ground.ts` grows its flesh over the floor around.
 */
export function createNest(map: GameMap) {
  const { nest: tone } = lookOf(map);
  const flesh = { ...FLESH, color: tone.flesh };
  const shell = { ...SHELL, color: tone.shell };
  const bio = { ...BIO, color: tone.glow };
  const p = new Parts();
  /** How far a direction points away from the path: 0 in front, 1 behind. */
  const behind = (a: number) => (1 - Math.cos(a)) / 2;
  const lumpy = (a: number, k: number) => 0.55 * Math.sin(a * 3 + k) + 0.3 * Math.sin(a * 7 + k * 2.3) + 0.15 * Math.sin(a * 13 + k * 4.1);
  // From the outer hem under the floor over the lip and down the throat.
  const rim = (a: number) => {
    const back = behind(a);
    return { r: 0.84 + 0.1 * back + 0.07 * lumpy(a, 1), h: -0.1 + 0.92 * back ** 1.6 + 0.09 * lumpy(a, 2) * (0.3 + back) };
  };
  p.add(
    skinned(56, 22, (turn, t) => {
      const a = -turn * Math.PI * 2;
      const back = behind(a);
      const { r, h } = rim(a);
      const hem = 1.12 + 0.5 * back + 0.16 * lumpy(a, 3);
      // Folds run up to the lip and down again inside.
      const fold = 0.035 * Math.sin(a * 19 + Math.sin(a * 4) * 2) * Math.sin(Math.min(1, t * 1.6) * Math.PI);
      const [out, up] = t < 0.5
        ? [hem + (r - hem) * (t / 0.5) ** 0.75, -0.24 + (h + 0.24) * (t / 0.5) ** 1.7]
        : [r - 0.05 - (0.36 + 0.12 * back) * ((t - 0.5) / 0.5) ** 0.7, h + 0.03 - (h + 1.05) * ((t - 0.5) / 0.5) ** 1.35];
      return [Math.cos(a) * (out + fold) - (t < 0.5 ? 0 : 0.0), up + fold, Math.sin(a) * (out + fold)];
    }),
    flesh,
  );
  // The light deep down, and veins that carry it up the throat.
  p.add(ball(0.56, 20), { ...bio, glow: 1.5 }, { at: [0, -0.86, 0], scale: [1, 0.5, 1] });
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + hash01(i, 17) * 0.3;
    const { r, h } = rim(a);
    const at = (d: number, y: number, k: number): [number, number, number] => [Math.cos(a + k) * d, y, Math.sin(a + k) * d];
    p.add(limb([at(0.45, -0.75, 0), at(0.58, -0.4, 0.1), at(r - 0.16, h * 0.35 - 0.12, -0.05), at(r - 0.07, h - 0.04, 0.08)], 0.036, 0.008, 5, 9), { ...bio, glow: 0.55 });
  }
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + 0.21;
    const back = behind(a);
    const { r, h } = rim(a);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    // Teeth line the lip, long ribs arch over it from behind.
    if (back > 0.12) p.add(limb([[c * r, h - 0.05, s * r], [c * (r - 0.1), h + 0.13, s * (r - 0.1)], [c * (r - 0.3), h + 0.12 + 0.06 * back, s * (r - 0.3)]], 0.05, 0.003, 6, 7), BONE);
    if (i % 2 && back > 0.3) {
      const top = 0.45 + back * 0.95 + hash01(i, 3) * 0.25;
      p.add(limb([[c * 1.5, -0.2, s * 1.5], [c * 1.42, top * 0.55, s * 1.42], [c * 1.05, top, s * 1.05], [c * 0.42 + 0.1, top * 1.04, s * 0.42]], 0.13, 0.012, 8, 16), i % 4 === 1 ? shell : { ...flesh, color: tone.ridge });
    }
    if (back > 0.2) p.add(ball(0.075 + hash01(i, 5) * 0.05, 10), bio, { at: [c * (r + 0.2), h * 0.55, s * (r + 0.2)], scale: [1, 0.75, 1] });
  }
  // Roots break in and out of the ground, away from the path.
  for (let i = 0; i < 11; i++) {
    const a = 0.75 + (i / 10) * (Math.PI * 2 - 1.5);
    const long = 0.7 + behind(a) * 1.5 + hash01(i, 7) * 0.5;
    const bend = (hash01(i, 8) - 0.5) * 0.7;
    const at = (d: number, y: number, k: number): [number, number, number] => [Math.cos(a + bend * k) * (1.05 + d * long), y, Math.sin(a + bend * k) * (1.05 + d * long)];
    p.add(limb([at(-0.1, 0.12, 0), at(0.25, 0.1, 0.2), at(0.5, -0.09, 0.5), at(0.72, 0.05, 0.8), at(1, -0.14, 1)], 0.12, 0.03, 7, 16), i % 3 ? flesh : { ...flesh, color: tone.ridge });
  }
  // Floor slabs the maw has heaved up lean against its flanks.
  const slabs = { ...CONCRETE, color: lookOf(map).slab[0] };
  for (let i = 0; i < 9; i++) {
    const a = 0.62 + (i / 8) * (Math.PI * 2 - 1.24);
    const d = 1.12 + 0.42 * behind(a) + hash01(i, 11) * 0.1;
    const w = 0.3 + hash01(i, 12) * 0.2;
    p.add(slab([[-0.2, -0.04], [0.2, -0.04], [0.24, 0.02], [0.12, 0.04], [-0.2, 0.04]], w, 0.012), slabs, {
      at: [Math.cos(a) * d, 0.05 + 0.05 * hash01(i, 13), Math.sin(a) * d],
      rot: [(hash01(i, 14) - 0.5) * 0.5, -a, -0.35 - hash01(i, 15) * 0.45],
    });
    for (let k = 0; k < 3; k++) p.add(gem(0.04 + hash01(i, k, 16) * 0.05), k % 2 ? slabs : ROCK, { at: [Math.cos(a + k * 0.13) * (d + 0.3 + k * 0.07), 0.01, Math.sin(a + k * 0.13) * (d + 0.3)] });
  }
  const mesh = new Mesh(p.build(), SOLID);
  mesh.castShadow = mesh.receiveShadow = true;
  const { at, turn } = nestOf(map);
  const group = new Group();
  group.position.set(at.x, 0, at.z);
  group.rotation.y = turn;
  group.add(mesh);
  /** The throat breathes light. */
  return { group, light: (time: number) => ({ at: group.position, color: tone.glow, power: 0.9 + Math.sin(time * 1.7) * 0.35, radius: 2.6 }) };
}

/** The reactor to defend. */
export function createCore(map: GameMap) {
  const { x, y } = map.path.at(-1)!;
  const group = new Group();
  group.position.set(worldX(map, x), -PATH_DEPTH, worldZ(map, y));
  const p = new Parts();
  p.add(plate(0.86, 0.16, 8, 0.04), DARK);
  // Set into the floor: a cast collar, and supply lines that dive into it.
  p.add(turned([[1.06, 0.1], [1.03, 0.18], [0.9, 0.2], [0.84, 0.12]], 8), CONCRETE, { rot: [0, Math.PI / 8, 0] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const at = (r: number, y: number, k: number): [number, number, number] => [Math.cos(a + k) * r, y, Math.sin(a + k) * r];
    p.add(limb([at(0.6, 0.3, 0), at(0.86, 0.3, 0.05), at(1.02, 0.22, 0.12), at(1.12, 0.06, 0.18)], 0.045, 0.045, 7, 10), i % 2 ? RUBBER : DARK);
    p.add(ring(0.06, 0.018, 12), DARK, { at: at(1.08, 0.165, 0.16) });
  }
  p.add(plate(0.74, 0.12, 8, 0.03), STEEL, { at: [0, 0.14, 0] });
  p.add(ring(0.6, 0.02, 40), ION, { at: [0, 0.27, 0] });
  p.add(plate(0.42, 0.14, 12, 0.03), DARK, { at: [0, 0.24, 0] });
  p.around(4, box(0.2, 0.72, 0.17, 0.04), PAINT, { radius: 0.56, at: [0, 0.56, 0], rot: [0, 0, 0.18], start: Math.PI / 4 });
  p.around(4, box(0.1, 0.5, 0.19, 0.02), ORANGE, { radius: 0.62, at: [0, 0.52, 0], rot: [0, 0, 0.18], start: Math.PI / 4 });
  p.around(4, box(0.035, 0.36, 0.05, 0.01), ION, { radius: 0.455, at: [0, 0.62, 0], rot: [0, 0, 0.18], start: Math.PI / 4 });
  p.add(turned([[0.2, 1.34], [0.27, 1.3], [0.27, 1.2], [0.16, 1.14], [0, 1.14]], 20), STEEL);
  p.add(cyl(0.05, 0.18, 0.12, 16), DARK, { at: [0, 1.38, 0] });
  const body = new Mesh(p.build(), SOLID);
  const plasma = new Mesh(new Parts().add(ball(0.23, 24), { color: 0x2fc4f5, glow: 1.7 }).add(cyl(0.035, 0.035, 0.8, 10), { color: 0x9feaff, glow: 1.8 }).build(), SOLID);
  plasma.position.y = 0.78;
  const rings = [0.36, 0.3].map((r, i) => {
    const mesh = new Mesh(new Parts().add(ring(r, 0.016, 40), i ? ION : COPPER_RING).around(3, box(0.07, 0.05, 0.05, 0.01), DARK, { radius: r }).build(), SOLID);
    mesh.position.y = 0.78;
    return mesh;
  });
  body.castShadow = body.receiveShadow = true;
  group.add(body, plasma, ...rings);
  const calm = new Color(0x4fd9ff);
  const glow = new Color();
  let alarm = 0;
  return {
    group,
    hit: () => void (alarm = 1),
    update: (time: number, dt: number) => {
      alarm = Math.max(0, alarm - dt * 1.2);
      rings[0].rotation.set(Math.sin(time * 0.7) * 0.5, time * 0.9, 0);
      rings[1].rotation.set(Math.PI / 2 + Math.sin(time) * 0.4, 0, time * 1.4);
      plasma.scale.set(1 + Math.sin(time * 3) * 0.05, 1, 1 + Math.sin(time * 3) * 0.05);
    },
    light: (time: number) => ({ at: group.position, color: glow.copy(calm).lerp(DANGER, alarm).getHex(), power: 0.8 + Math.sin(time * 3) * 0.15 + alarm * 4, radius: 2.4 + alarm * 1.5 }),
  };
}
const DANGER = new Color(0xff3020);
const COPPER_RING = { color: 0xd08a55, metal: 0.95, rough: 0.28 };

/** What the ore breaks out of: mossy rock, black slag, or a swelling in the flesh with a crust of bone. */
function matrix(biome: Biome, seed: number) {
  const p = new Parts();
  const [body, crumbs]: [Finish, Finish] = {
    colony: [{ color: 0x3d4548, rough: 0.92, skin: "rock" }, { color: 0x4d565a, rough: 0.92, skin: "rock" }] as [Finish, Finish],
    ember: [{ color: 0x232126, rough: 0.8, skin: "crust" }, { color: 0x35323a, rough: 0.85, skin: "crust" }] as [Finish, Finish],
    hive: [{ color: 0x4a2426, rough: 0.5, skin: "flesh" }, { color: 0xb9b0a0, rough: 0.62, skin: "concrete" }] as [Finish, Finish],
  }[biome];
  p.add(lump(seed + 20, 4), body, { at: [0, -0.03, 0], scale: [0.4, 0.14, 0.38] });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + seed * 1.7;
    const r = 0.25 + hash01(i, seed, 53) * 0.13;
    const size = 0.055 + hash01(i, seed, 54) * 0.06;
    p.add(lump(seed + i, 2), i % 3 ? crumbs : body, { at: [Math.cos(a) * r, size * 0.35, Math.sin(a) * r], scale: [size * 1.3, size, size], rot: [0, a, 0.3] });
  }
  if (biome === "hive")
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + seed;
      const at = (r: number, y: number, k: number): [number, number, number] => [Math.cos(a + k) * r, y, Math.sin(a + k) * r];
      p.add(limb([at(0.46, -0.05, 0), at(0.36, 0.09, 0.15), at(0.2, 0.17, 0.05), at(0.13, 0.27, 0.3)], 0.05, 0.01, 6, 7), body);
    }
  return p.build();
}

/** The ore on every deposit: the richer it is, the more and the taller. It shrinks as the drill empties it. */
export function createDeposits(map: GameMap) {
  return map.deposits.map((d, i) => {
    const group = new Group();
    group.position.set(worldX(map, d.x), 0, worldZ(map, d.y));
    group.rotation.y = hash01(i, 40) * 6;
    const base = new Mesh(matrix(map.biome ?? "colony", i), SOLID);
    const mesh = new Mesh(shards(i, depositSize(pathDistance(map, d)) / depositSize(0)), GLASS);
    for (const m of [base, mesh]) m.castShadow = m.receiveShadow = true;
    group.add(base, mesh);
    return { group, setLeft: (share: number) => mesh.scale.set(0.5 + share * 0.5, Math.max(0.05, share), 0.5 + share * 0.5) };
  });
}

/** The crystals of one deposit: six uneven sides each and a slanting point. `facet` is explained at `GLASS`. */
function shards(seed: number, rich: number) {
  const points: number[] = [];
  const facet: number[] = [];
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < Math.round(3 + 15 * rich * rich); i++) {
    const a = i * 2.4 + seed;
    const r = i ? 0.07 + (i % 4) * 0.062 : 0;
    const h = (0.56 + 0.7 * rich) * (i ? 0.2 + hash01(i, seed, 50) * 0.32 : 0.62) * (1 - r * 0.9);
    const w = (0.055 + hash01(i, seed, 51) * 0.04) * (i ? 1 : 1.35);
    const lean = new Vector3(Math.cos(a) * r * 2.3 + (hash01(i, seed, 59) - 0.5) * 0.25, 1, Math.sin(a) * r * 2.3 + (hash01(i, seed, 60) - 0.5) * 0.25).normalize();
    const turn = new Quaternion().setFromUnitVectors(up, lean);
    const put = (p: Vector3, left: number, right: number, shoulder: number) => {
      facet.push(left, right, shoulder, p.y / h);
      const q = p.clone().applyQuaternion(turn);
      points.push(q.x + Math.cos(a) * r, q.y + 0.03, q.z + Math.sin(a) * r);
    };
    const corner = (k: number, top: boolean) => {
      const angle = (k % 6) * 1.047 + i;
      const wide = w * (0.72 + hash01(k % 6, i, seed + 55) * 0.56) * (top ? 1 : 0.86);
      return new Vector3(Math.cos(angle) * wide, top ? h * (0.68 + hash01(k % 6, i, seed + 158) * 0.17) : 0, Math.sin(angle) * wide);
    };
    const tip = new Vector3((hash01(i, seed, 56) - 0.5) * w, h, (hash01(i, seed, 57) - 0.5) * w);
    for (let k = 0; k < 6; k++) {
      const [a0, b0, a1, b1] = [corner(k, false), corner(k + 1, false), corner(k, true), corner(k + 1, true)];
      put(a0, 0, 1, 1); put(a1, 0, 1, 0); put(b0, 1, 0, 1);
      put(b0, 1, 0, 1); put(a1, 0, 1, 0); put(b1, 1, 0, 0);
      put(a1, 0, 1, 0); put(tip, 0, 0, 1); put(b1, 1, 0, 0);
    }
  }
  const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3)).setAttribute("facet", new Float32BufferAttribute(facet, 4));
  g.computeVertexNormals();
  return g;
}
