import { BufferAttribute, BufferGeometry, type Object3D, Quaternion, Vector3 } from "three";
import type { Design } from "./models";
import { DARK, ION, LAMP, RUBBER, STEEL } from "./palette";
import { type Finish, Parts, ball, box, cyl, gem, limb, plate, ring, slab, turned } from "./surface";
import { CERAMIC, GILT, HAZARD, PI, SIDES } from "./towers/kit";

/** Five proposals for the drill, tried with `?drill=<name>`; pictures of all with `scripts/drills.ts`. */
type P3 = [number, number, number];

/** A piece of a drill that moves by itself. `axis` is where its own upwards points. */
export interface Gear {
  parts: Parts;
  at: P3;
  axis?: P3;
  /** Its place after `t` seconds of work; `busy` while it works. */
  move: (piece: Object3D, t: number, busy: boolean) => void;
}

const ORE: Finish = { color: 0x59f0c8, rough: 0.3, glow: 0.7 };
/** Blades and cones are painted: bare metal turns black in the shade of the machine. */
const BLADE: Finish = { color: 0xd3dbde, metal: 0.3, rough: 0.35 };
const GOLD: Finish = { color: 0xe6b14a, metal: 0.4, rough: 0.35 };
const CUTTER: Finish = { color: 0x66717a, metal: 0.4, rough: 0.4 };
const UP = new Vector3(0, 1, 0);

/** A straight square beam between two points. */
function beam(a: P3, b: P3, thick: number, flat = thick) {
  const [from, to] = [new Vector3(...a), new Vector3(...b)];
  const way = to.clone().sub(from);
  return box(flat, way.length(), thick, Math.min(thick, flat) * 0.25)
    .applyQuaternion(new Quaternion().setFromUnitVectors(UP, way.normalize()))
    .translate(...from.add(to).multiplyScalar(0.5).toArray());
}

/** The thread of a screw from y = 0 down to `-length`: turned forwards it carries upwards. `wide` and `core` are its radii at 0 to 1 of the way down. */
function thread(length: number, turns: number, thick: number, wide: (k: number) => number, core: (k: number) => number, start = 0) {
  const steps = Math.round(turns * 22);
  const points: number[] = [];
  const index: number[] = [];
  for (const side of [1, -1]) {
    const first = points.length / 3;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const a = start + k * turns * PI * 2;
      for (const [r, y] of [[core(k), (side * thick) / 2], [wide(k), side * thick * 0.12]]) points.push(Math.cos(a) * r, -k * length + y, -Math.sin(a) * r);
    }
    for (let i = 0; i < steps; i++) {
      const [i0, o0, i1, o1] = [0, 1, 2, 3].map((n) => first + i * 2 + n);
      index.push(...(side > 0 ? [i0, o0, o1, i0, o1, i1] : [i0, o1, o0, i0, i1, o1]));
    }
  }
  const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Slowly there, quickly back. */
const stroke = (t: number, slow = 0.78) => {
  const p = t - Math.floor(t);
  const k = p < slow ? p / slow : 1 - (p - slow) / (1 - slow);
  return k * k * (3 - 2 * k);
};
const machine = (base: Parts, gears: Gear[]): Design => ({ base, head: new Parts(), barrel: new Parts(), headY: 0, barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0, bores: [], bulk: 0, gears });

/** A bin full of ore, open at the top. */
function bin(p: Parts, coat: Finish, at: P3, [w, h, d]: P3, turn = 0) {
  const place = (x: number, y: number, z: number): P3 => [at[0] + Math.cos(turn) * x + Math.sin(turn) * z, at[1] + y, at[2] - Math.sin(turn) * x + Math.cos(turn) * z];
  p.add(box(w, h, d, 0.02), coat, { at: place(0, h / 2, 0), rot: [0, turn, 0] });
  p.add(box(w * 1.1, 0.03, d * 1.08, 0.01), DARK, { at: place(0, h - 0.015, 0), rot: [0, turn, 0] });
  const n = Math.max(2, Math.round(d / 0.08));
  for (let i = 0; i < n; i++) p.add(gem(Math.min(w, d) * 0.3), ORE, { at: place(((i % 2) - 0.5) * w * 0.25, h + 0.012, ((i + 0.5) / n - 0.5) * d * 0.86), rot: [i, i * 2, 0] });
}

/** 1: an open mast of four beams; the drive climbs up and rides down with a real auger under it. */
function derrick(level: number, coat: Finish): Design {
  const base = new Parts();
  const tall = 0.97 + level * 0.03;
  const thick = 0.05 + level * 0.005;
  const at = (k: number, t: number): P3 => {
    const a = PI / 4 + (k * PI) / 2;
    const r = 0.52 - 0.4 * t;
    return [Math.cos(a) * r, t * tall, Math.sin(a) * r];
  };
  for (let k = 0; k < 4; k++) {
    base.add(beam(at(k, 0), at(k, 1), thick), coat);
    for (const t of level > 2 ? [0.42, 0.66, 0.85] : [0.42, 0.72]) base.add(beam(at(k, t), at(k + 1, t), 0.032), DARK);
    base.add(beam(at(k, 0.42), at(k + 1, level > 2 ? 0.66 : 0.72), 0.022), STEEL).add(beam(at(k + 1, 0.42), at(k, level > 2 ? 0.66 : 0.72), 0.022), STEEL);
  }
  base.around(4, plate(0.1 + level * 0.006, 0.05, 6, 0.012), DARK, { radius: 0.51, start: PI / 4 });
  // The crown with the wheel the cable runs over.
  base.add(box(0.25, 0.07, 0.25, 0.02), level > 3 ? GILT : DARK, { at: [0, tall, 0] });
  base.add(ring(0.075, 0.02, 20), STEEL, { at: [0, tall + 0.08, 0], rot: [PI / 2, 0, 0] });
  base.add(cyl(0.03, 0.03, 0.1, 10), LAMP, { at: [0, tall + 0.08, 0], rot: [PI / 2, 0, 0] });
  // The engine beside it, then bins, armour and tanks.
  base.add(box(0.2, 0.16, 0.3, 0.03), coat, { at: [-0.47, 0.1, 0] });
  base.add(box(0.21, 0.03, 0.2, 0.008), LAMP, { at: [-0.47, 0.12, 0] });
  base.add(cyl(0.025, 0.025, 0.2, 10), STEEL, { at: [-0.49, 0.26, 0.09] });
  if (level > 1) bin(base, coat, [0.47, 0, 0], [0.2, 0.19, 0.36]);
  if (level > 2) {
    base.around(4, slab([[0.38, 0], [0.62, 0], [0.6, 0.12], [0.42, 0.42], [0.36, 0.42]], 0.11, 0.018), coat, { radius: 0, start: PI / 4 });
    for (const x of SIDES) base.add(cyl(0.085, 0.085, 0.3, 16), CERAMIC, { at: [x * 0.1, 0.17, -0.5] }).add(cyl(0.09, 0.09, 0.03, 16), ION, { at: [x * 0.1, 0.24, -0.5] });
  }
  if (level > 3) {
    bin(base, coat, [0, 0, 0.47], [0.2, 0.19, 0.36], PI / 2);
    base.around(4, slab([[0.1, 0], [0.2, 0.02], [0.2, 0.12], [0.1, 0.24]], 0.04, 0.01), GILT, { radius: 0, at: [0, tall - 0.02, 0], start: PI / 4 });
  }

  const drive = new Parts();
  drive.add(box(0.27, 0.17, 0.27, 0.035), coat);
  drive.add(box(0.28, 0.035, 0.18, 0.008), LAMP, { at: [0, 0.01, 0] }).add(box(0.18, 0.035, 0.28, 0.008), LAMP, { at: [0, 0.01, 0] });
  drive.add(cyl(0.07, 0.09, 0.07, 14), DARK, { at: [0, -0.11, 0] });
  drive.add(cyl(0.012, 0.012, 0.3, 6), DARK, { at: [0, 0.2, 0] });
  const bit = new Parts();
  const wide = 0.15 + level * 0.02;
  bit.add(cyl(0.04, 0.04, 0.32, 12), STEEL, { at: [0, -0.1, 0] });
  bit.add(cyl(0.045, 0.012, 0.4, 12), DARK, { at: [0, -0.44, 0] });
  for (const start of level > 2 ? [0, PI] : [0]) bit.add(thread(0.44, 2.6, 0.05, (k) => wide * (1 - k * k * 0.75), () => 0.03, start), level > 3 ? GOLD : BLADE, { at: [0, -0.18, 0] });
  const high = (t: number) => (0.5 - stroke(t * 0.4 + 0.5)) * 0.15;
  return machine(base, [
    { parts: drive, at: [0, 0.74, 0], move: (g, t) => void (g.position.y = high(t)) },
    { parts: bit, at: [0, 0.74, 0], move: (g, t) => { g.position.y = high(t); g.rotation.y = t * 9; } },
  ]);
}

/** 2: the drill everyone knows, huge and leaning into the crystals. */
function mole(level: number, coat: Finish): Design {
  const base = new Parts();
  const lean = 0.9;
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
  const wide = 0.21 + level * 0.018;
  const pivot: P3 = [-0.28, 0.6, 0];
  const cheek = wide + 0.09;
  // Skids left and right of the deposit, tied together behind it, and the cheeks that hold the drill.
  for (const z of SIDES) {
    base.add(slab([[-0.6, 0.02], [0.4, 0.02], [0.52, 0.11], [0.46, 0.13], [-0.56, 0.13]], 0.13, 0.02), DARK, { at: [0, 0, z * cheek] });
    base.add(slab([[-0.54, 0.1], [-0.04, 0.1], [-0.1, 0.34], [-0.19, 0.66], [-0.28, 0.71], [-0.37, 0.66], [-0.44, 0.4]], 0.07, 0.018), coat, { at: [0, 0, z * cheek] });
    base.add(cyl(0.095, 0.095, 0.06, 18), DARK, { at: [pivot[0], pivot[1], z * (cheek + 0.02)], rot: [PI / 2, 0, 0] });
    base.add(cyl(0.05, 0.05, 0.075, 14), level > 3 ? ION : LAMP, { at: [pivot[0], pivot[1], z * (cheek + 0.02)], rot: [PI / 2, 0, 0] });
    base.add(beam([0.2, 0.12, z * cheek], [-0.12, 0.44, z * cheek], 0.045), STEEL);
    // Claws that hold it down.
    if (level > 1) base.add(slab([[0.3, 0.12], [0.44, 0.24], [0.62, 0.1], [0.62, 0], [0.54, 0.02], [0.42, 0.1]], 0.09, 0.016), level > 3 ? GILT : STEEL, { at: [0, 0, z * cheek] });
  }
  base.add(box(0.2, 0.24, cheek * 2 + 0.1, 0.03), DARK, { at: [-0.5, 0.17, 0] });
  for (const z of [-1, 0, 1]) base.add(box(0.03, 0.12, 0.1, 0.01), z ? HAZARD : LAMP, { at: [-0.605, 0.18, z * 0.14] });
  if (level > 1) bin(base, coat, [-0.5, 0.28, 0], [0.18, 0.1, cheek * 1.8]);

  const away: P3 = [-sin, cos, 0];
  // The motor slides in its cradle, the cone turns in front of it.
  const motor = new Parts();
  const back = 0.2 + level * 0.022;
  motor.add(turned([[wide * 0.98, -0.06], [wide * 1.08, -0.03], [wide * 1.08, 0.06], [wide * 0.92, 0.09], [wide * 0.92, back], [wide * 0.6, back + 0.08], [0, back + 0.08]], 26), coat);
  motor.add(ring(wide * 1.09, 0.018, 32), LAMP, { at: [0, 0.015, 0] });
  motor.around(6, box(0.035, back - 0.14, 0.05, 0.01), DARK, { radius: wide * 0.94, at: [0, 0.03 + back / 2, 0] });
  motor.add(cyl(wide * 0.45, wide * 0.5, 0.06, 18), DARK, { at: [0, back + 0.09, 0] });
  if (level > 1) for (const z of SIDES) motor.add(limb([[-0.02, back, z * wide * 0.7], [-0.02, back + 0.13, z * wide * 0.8], [0.08, back + 0.22, z * wide * 0.85]], 0.035, 0.04, 8, 8), STEEL);
  if (level > 2) motor.add(ring(wide * 1.0, 0.02, 32), ION, { at: [0, back - 0.03, 0] });
  if (level > 3) motor.around(5, slab([[0, 0], [0.09, 0.05], [0.08, 0.2], [0, 0.26]], 0.035, 0.01), GILT, { radius: wide * 0.9, at: [0, 0.07, 0], start: 0.3 });

  const cone = new Parts();
  const long = 0.6 + level * 0.015;
  cone.add(cyl(wide * 0.96, wide * 0.96, 0.05, 26), DARK, { at: [0, -0.05, 0] });
  cone.add(turned([[0, -long - 0.03], [0.02, -long], [wide * 0.42, -long * 0.55], [wide * 0.8, -0.07], [0, -0.07]], 24), CUTTER);
  const flank = (k: number) => wide * (1.13 - k * 1.03);
  for (const start of level > 2 ? [0, PI] : [0]) cone.add(thread(long - 0.07, 3.2, 0.075, flank, (k) => flank(k) * 0.72, start), level > 3 ? GOLD : BLADE, { at: [0, -0.07, 0] });
  const push = (t: number) => Math.sin(t * 2.4) * 0.035;
  const gears: Gear[] = [
    { parts: motor, at: pivot, axis: away, move: (g, t, busy) => void (g.position.y = push(t) + (busy ? Math.sin(t * 61) * 0.004 : 0)) },
    { parts: cone, at: pivot, axis: away, move: (g, t) => { g.position.y = push(t); g.rotation.y = t * 7; } },
  ];
  // Two small ones beside it.
  if (level > 2) for (const z of SIDES) {
    base.add(cyl(0.075, 0.075, 0.24, 16), coat, { at: [0.2, 0.36, z * (cheek + 0.02)] }).add(ring(0.077, 0.012, 20), ION, { at: [0.2, 0.42, z * (cheek + 0.02)] });
    base.add(beam([-0.14, 0.46, z * cheek], [0.2, 0.38, z * cheek], 0.05), DARK);
    const small = new Parts().add(cyl(0.05, 0.008, 0.24, 12), CUTTER, { at: [0, -0.12, 0] }).add(thread(0.22, 3, 0.03, (k) => 0.08 * (1.05 - k), (k) => 0.045 * (1 - k)), level > 3 ? GOLD : BLADE);
    gears.push({ parts: small, at: [0.2, 0.25, z * (cheek + 0.02)], move: (g, t) => void (g.rotation.y = -z * t * 11) });
  }
  return machine(base, gears);
}

/** 3: a harvester on tracks with a bucket wheel; a belt carries the ore to the back. */
function wheel(level: number, coat: Finish): Design {
  const base = new Parts();
  const radius = 0.27 + level * 0.014;
  const hub: P3 = [0.1, 0.44 + level * 0.01, 0];
  const twin = level > 2;
  const half = twin ? 0.17 : 0.09 + level * 0.01;
  const side = Math.max(0.27, half + 0.1);
  for (const z of SIDES) {
    const track = z * (side + 0.11);
    base.add(slab([[-0.5, 0], [0.38, 0], [0.48, 0.09], [0.4, 0.18], [-0.52, 0.18], [-0.6, 0.09]], 0.15, 0.02), RUBBER, { at: [0, 0, track] });
    for (let i = 0; i < 8; i++) base.add(box(0.05, 0.02, 0.165, 0.006), STEEL, { at: [-0.49 + i * 0.12, 0.185, track] });
    for (let i = 0; i < 4; i++) base.add(cyl(0.055, 0.055, 0.02, 14), STEEL, { at: [-0.42 + i * 0.24, 0.09, track + z * 0.078], rot: [PI / 2, 0, 0] });
    if (level > 1) base.add(slab([[-0.56, 0.19], [0.34, 0.19], [0.44, 0.13], [0.36, 0.24], [-0.54, 0.26]], 0.18, 0.012), coat, { at: [0, 0, track] });
    // Arms from the engine to the hub.
    base.add(slab([[-0.52, 0.2], [-0.3, 0.2], [hub[0] + 0.06, hub[1] - 0.07], [hub[0] + 0.09, hub[1]], [hub[0] + 0.04, hub[1] + 0.08], [-0.32, 0.56], [-0.52, 0.5]], 0.06, 0.016), coat, { at: [0, 0, z * side] });
    base.add(cyl(0.085, 0.085, 0.05, 18), DARK, { at: [hub[0], hub[1], z * (side + 0.035)], rot: [PI / 2, 0, 0] });
    base.add(cyl(0.045, 0.045, 0.065, 14), level > 3 ? ION : LAMP, { at: [hub[0], hub[1], z * (side + 0.04)], rot: [PI / 2, 0, 0] });
    if (level > 3) base.add(slab([[-0.5, 0.52], [-0.3, 0.58], [-0.12, 0.54], [-0.4, 0.76], [-0.56, 0.74]], 0.035, 0.01), GILT, { at: [0, 0, z * (side + 0.03)] });
  }
  base.add(box(0.26, 0.28, side * 2, 0.035), DARK, { at: [-0.44, 0.33, 0] });
  base.add(box(0.03, 0.05, side * 1.5, 0.01), LAMP, { at: [-0.575, 0.38, 0] });
  for (const z of level > 1 ? SIDES : [1]) base.add(cyl(0.028, 0.028, 0.22, 10), STEEL, { at: [-0.5, 0.56, z * (side - 0.05)] });
  // The belt runs from behind the wheel up into the bin at the back.
  const [low, top]: P3[] = [[-0.2, 0.52, 0], [-0.52, 0.76, 0]];
  base.add(beam(low, top, half * 1.5, 0.04), RUBBER);
  for (const z of SIDES) base.add(beam([low[0], low[1] + 0.02, z * half * 0.8], [top[0], top[1] + 0.02, z * half * 0.8], 0.03, 0.07), STEEL);
  bin(base, coat, [-0.6, 0.5, 0], [0.17, 0.15 + level * 0.015, half * 2 + 0.14]);

  const digger = new Parts();
  const teeth = 7 + level;
  for (const z of twin ? [-half * 0.55, half * 0.55] : [0]) {
    const w = twin ? half * 0.85 : half * 1.6;
    for (const e of SIDES) digger.add(ring(radius * 0.9, 0.03, 36), coat, { at: [0, 0, z + (e * w) / 2.4], rot: [PI / 2, 0, 0] });
    digger.add(cyl(radius * 0.84, radius * 0.84, w * 0.5, 30), CUTTER, { at: [0, 0, z], rot: [PI / 2, 0, 0] });
    for (const e of SIDES) for (let i = 0; i < 5; i++) digger.add(box(radius * 0.62, 0.06, 0.02, 0.006), coat, { at: [Math.cos(i * 1.2566) * radius * 0.45, Math.sin(i * 1.2566) * radius * 0.45, z + e * w * 0.27], rot: [0, 0, i * 1.2566] });
    for (let i = 0; i < teeth; i++) {
      const a = ((i + (z > 0 ? 0.5 : 0)) / teeth) * PI * 2;
      // Its open side goes ahead.
      digger.add(slab([[-0.02, 0.05], [0.1, 0.055], [0.125, -0.05], [0.07, -0.01], [-0.02, 0]], w, 0.012), level > 3 ? GOLD : BLADE, { at: [Math.cos(a) * radius * 0.93, Math.sin(a) * radius * 0.93, z], rot: [0, 0, a] });
      if (i % 2) digger.add(gem(0.042), ORE, { at: [Math.cos(a - 0.07) * radius * 1.12, Math.sin(a - 0.07) * radius * 1.12, z] });
    }
  }
  digger.add(cyl(0.07, 0.07, side * 2, 16), STEEL, { rot: [PI / 2, 0, 0] });

  const load = new Parts();
  for (let i = 0; i < 4; i++) load.add(gem(0.045), ORE, { at: [((i % 2) - 0.5) * 0.02, i * 0.09, ((i * 7) % 3 - 1) * half * 0.35], rot: [i, i, 0] });
  const way = new Vector3(...top).sub(new Vector3(...low)).normalize();
  return machine(base, [
    { parts: digger, at: hub, move: (g, t) => { g.rotation.z = -t * 2.6; g.position.y = Math.sin(t * 1.7) * 0.02; } },
    { parts: load, at: [low[0] + 0.02, low[1] + 0.05, 0], axis: way.toArray(), move: (g, t) => void (g.position.y = (t * 0.22) % 0.09) },
  ]);
}

/** 4: rams in a ring around the crystals, struck one after the other; one more with every level. */
function breaker(level: number, coat: Finish): Design {
  const base = new Parts();
  const count = level + 2;
  const lean = 0.46;
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
  const fat = [0.105, 0.1, 0.098, 0.094][level - 1];
  const r = 0.35;
  const y = 0.47;
  const start = PI / 2;
  base.add(ring(r, 0.05, 40), DARK, { at: [0, 0.3, 0] });
  base.add(ring(r + 0.035, 0.016, 44), level > 2 ? ION : LAMP, { at: [0, 0.335, 0] });
  base.around(count, slab([[r - 0.08, 0.26], [r + 0.05, 0.36], [r + 0.2, 0.05], [r + 0.2, 0], [r + 0.04, 0]], 0.13, 0.02), coat, { radius: 0, start });
  base.around(count, plate(0.1, 0.045, 6, 0.012), DARK, { radius: r + 0.12, start });
  // The sleeves lean outwards.
  base.around(count, turned([[fat, -0.16], [fat * 1.22, -0.13], [fat * 1.22, -0.05], [fat, -0.02], [fat, 0.13], [fat * 1.18, 0.15], [fat * 1.18, 0.2], [fat * 0.7, 0.2]], 20), coat, { radius: r, at: [0, y, 0], rot: [0, 0, -lean], start });
  base.around(count, ring(fat * 1.03, 0.014, 22), LAMP, { radius: r + sin * 0.055, at: [0, y + cos * 0.055, 0], rot: [0, 0, -lean], start });
  // Hoses between them, then plates, then bins.
  const gap = PI / count;
  if (level > 1) base.around(count, limb([[r + 0.05, 0.42, -0.14], [r + 0.13, 0.5, 0], [r + 0.05, 0.42, 0.14]], 0.02, 0.02, 7, 8), RUBBER, { radius: 0, start: start + gap });
  if (level > 2) base.around(count, slab([[r - 0.02, 0.22], [r + 0.09, 0.2], [r + 0.13, 0.03], [r + 0.02, 0.03]], 0.2, 0.016), STEEL, { radius: 0, start: start + gap });
  if (level > 3) base.around(count, slab([[r - 0.02, 0.34], [r + 0.06, 0.34], [r + 0.12, 0.56], [r + 0.02, 0.44]], 0.07, 0.012), GILT, { radius: 0, start: start + gap });

  const ram = new Parts();
  ram.add(cyl(fat * 0.62, fat * 0.62, 0.38, 16), { ...STEEL, rough: 0.2 }, { at: [0, 0.1, 0] });
  ram.add(turned([[0, 0.25], [fat * 1.05, 0.25], [fat * 1.15, 0.28], [fat * 1.15, 0.36], [fat * 0.85, 0.4], [0, 0.4]], 20), level > 3 ? GILT : DARK);
  ram.add(cyl(fat * 0.5, fat * 0.5, 0.02, 14), LAMP, { at: [0, 0.405, 0] });
  ram.add(turned([[0, -0.52], [0.03, -0.46], [fat * 0.75, -0.28], [fat * 0.75, -0.1], [0, -0.1]], 6), CUTTER);
  // Drawn back over most of a turn, then it falls.
  const lift = (t: number) => { const p = t - Math.floor(t); return p < 0.7 ? 1 - (1 - p / 0.7) ** 2 : Math.max(0, 1 - ((p - 0.7) / 0.09) ** 2); };
  return machine(base, Array.from({ length: count }, (_, i) => {
    const a = start + (i / count) * PI * 2;
    return { parts: ram, at: [Math.cos(a) * r, y, Math.sin(a) * r], axis: [Math.cos(a) * sin, cos, Math.sin(a) * sin], move: (g, t) => void (g.position.y = lift(t * 0.85 + 1 - i / count) * 0.18 - 0.03) } satisfies Gear;
  }));
}

/** 5: no drill at all: beams on a turning ring cut the crystals, the splinters float up into the collector. */
function cutter(level: number, coat: Finish): Design {
  const base = new Parts();
  const high = 0.79 + level * 0.025;
  const legs = level > 2 ? 4 : 3;
  // The gap between two legs looks at the player.
  const start = PI / 2 + PI / legs;
  base.around(legs, slab([[0.4, 0], [0.62, 0], [0.62, 0.1], [0.58, 0.5], [0.42, high + 0.05], [0.29, high + 0.09], [0.29, high - 0.02], [0.4, high - 0.09], [0.48, 0.46], [0.47, 0.16]], 0.1 + level * 0.008, 0.022), coat, { radius: 0, start });
  base.around(legs, box(0.03, 0.26, 0.04, 0.008), ION, { radius: 0.605, at: [0, 0.27, 0], rot: [0, 0, 0.1], start });
  base.around(legs, plate(0.12, 0.05, 6, 0.012), DARK, { radius: 0.52, start });
  base.add(ring(0.3, 0.042, 40), DARK, { at: [0, high + 0.02, 0] });
  // The collector hangs in the middle.
  base.around(3, box(0.26, 0.03, 0.04, 0.008), DARK, { radius: 0.18, at: [0, high + 0.05, 0], start: start + 0.5 });
  base.add(turned([[0.05, -0.05], [0.13, -0.02], [0.14, 0.04], [0.1, 0.1], [0.05, 0.12], [0, 0.12]], 24), coat, { at: [0, high + 0.04, 0] });
  base.add(ball(0.055, 14), ORE, { at: [0, high + 0.16, 0] });
  // Cells for the power between the legs, a second ring, then fins.
  if (level > 1) base.around(legs, cyl(0.075, 0.085, 0.24, 14), CERAMIC, { radius: 0.47, at: [0, 0.12, 0], start: start + PI / legs }).around(legs, ring(0.08, 0.016, 20), ION, { radius: 0.47, at: [0, 0.18, 0], start: start + PI / legs });
  if (level > 3) base.around(legs, slab([[0.4, high], [0.55, 0.52], [0.63, 0.56], [0.6, high + 0.02], [0.47, high + 0.14]], 0.05, 0.012), GILT, { radius: 0, start });

  const beams = level + 1;
  const turn = (g: Object3D, t: number) => void (g.rotation.y = t * 1.5);
  const [from, to]: P3[] = [[0.24, high - 0.12, 0], [0.1, 0.1, 0]];
  const arm = Math.atan2(from[0] - to[0], from[1] - to[1]);
  const holder = new Parts().add(ring(0.24, 0.026, 36), STEEL, { at: [0, high - 0.05, 0] });
  holder.around(beams, turned([[0.02, -0.09], [0.045, -0.05], [0.06, 0], [0.06, 0.07], [0.03, 0.1], [0, 0.1]], 14), coat, { radius: from[0], at: [0, from[1], 0], rot: [0, 0, -arm] });
  holder.around(beams, ring(0.05, 0.012, 18), ION, { radius: from[0] - 0.01, at: [0, from[1] - 0.045, 0], rot: [0, 0, -arm] });
  const light = new Parts();
  light.around(beams, beam(from, to, 0.02 + level * 0.002), { ...ION, glow: 4 }, { radius: 0 });
  light.around(beams, ball(0.045, 8), { ...ION, glow: 3 }, { radius: to[0], at: [0, to[1], 0] });
  const gears: Gear[] = [
    { parts: holder, at: [0, 0, 0], move: turn },
    { parts: light, at: [0, 0, 0], move: (g, t, busy) => { turn(g, t); g.visible = busy; } },
  ];
  // Splinters on their way up.
  for (let i = 0; i < 2; i++) {
    const dust = new Parts();
    for (let k = 0; k < 3; k++) dust.add(gem(0.03 + k * 0.006), ORE, { at: [Math.cos(k * 2.1 + i) * 0.1, k * 0.07, Math.sin(k * 2.1 + i) * 0.1], rot: [k, i, k] });
    gears.push({ parts: dust, at: [0, 0.32, 0], move: (g, t, busy) => { const p = (t * 0.45 + i / 2) % 1; g.position.y = p * (high - 0.45); g.scale.set(1.1 - p, 1 - p * 0.6, 1.1 - p); g.rotation.y = t * 2 + i; g.visible = busy; } });
  }
  if (level > 2) gears.push({ parts: new Parts().add(ring(0.4, 0.02, 44), STEEL).around(level * 2, box(0.09, 0.05, 0.05, 0.012), level > 3 ? GILT : coat, { radius: 0.4 }), at: [0, high - 0.02, 0], move: (g, t) => { g.rotation.y = -t * 0.8; } });
  return machine(base, gears);
}

export const DRILLS = { derrick, mole, wheel, breaker, cutter };
/** The one asked for in the address; the old drill without it. */
export const drillName = () => new URLSearchParams(globalThis.location?.search ?? "").get("drill") ?? "old";
export const chosenDrill = () => DRILLS[drillName() as keyof typeof DRILLS];
