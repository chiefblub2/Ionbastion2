import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, type Object3D, Quaternion, Vector3 } from "three";
import type { Design } from "./models";
import { DARK, ION, LAMP, RUBBER, STEEL } from "./palette";
import { type Finish, Parts, ball, box, cyl, gem, limb, plate, ring, slab, turned } from "./surface";
import { CERAMIC, GILT, PI, SIDES } from "./towers/kit";

/** Five proposals for the drill, tried with `?drill=<name>`; pictures of all with `scripts/drills.ts`. */
type P3 = [number, number, number];

/** A piece of a drill that moves by itself. `axis` is where its own upwards points. */
export interface Gear {
  parts: Parts;
  at: P3;
  axis?: P3;
  /** Rides on the gear with this number, an earlier one. */
  on?: number;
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

const machine = (base: Parts, gears: Gear[]): Design => ({ base, head: new Parts(), barrel: new Parts(), headY: 0, barrelAt: [0, 0, 0], muzzle: 0, pitch: 0, recoil: 0, bores: [], bulk: 0, gears });

/** A bin full of ore, open at the top. */
function bin(p: Parts, coat: Finish, at: P3, [w, h, d]: P3, turn = 0) {
  const place = (x: number, y: number, z: number): P3 => [at[0] + Math.cos(turn) * x + Math.sin(turn) * z, at[1] + y, at[2] - Math.sin(turn) * x + Math.cos(turn) * z];
  p.add(box(w, h, d, 0.02), coat, { at: place(0, h / 2, 0), rot: [0, turn, 0] });
  p.add(box(w * 1.1, 0.03, d * 1.08, 0.01), DARK, { at: place(0, h - 0.015, 0), rot: [0, turn, 0] });
  const n = Math.max(2, Math.round(d / 0.08));
  for (let i = 0; i < n; i++) p.add(gem(Math.min(w, d) * 0.3), ORE, { at: place(((i % 2) - 0.5) * w * 0.25, h + 0.012, ((i + 0.5) / n - 0.5) * d * 0.86), rot: [i, i * 2, 0] });
}

/** 1: rams in a ring around the crystals, struck one after the other; one more with every level. */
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

/** 2: no drill at all: beams on a turning ring cut the crystals, the splinters float up into the collector. */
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

/** 3: cranes around the crystals, one after the other: down, close, up, over to the bin, open. */
function crane(level: number, coat: Finish): Design {
  const base = new Parts();
  const count = Math.min(level, 3);
  const r = 0.46;
  const reach = r;
  const start = PI * 0.96;
  const angle = (i: number) => start + (i / count) * PI * 2;
  const spot = (a: number, y: number, far = r): P3 => [Math.cos(a) * far, y, Math.sin(a) * far];
  base.add(ring(0.33, 0.028, 40), DARK, { at: [0, 0.03, 0] });
  const gears: Gear[] = [];
  const big = level > 3 ? 1.12 : 1;
  for (let i = 0; i < count; i++) {
    const a = angle(i);
    base.add(plate(0.15, 0.06, 8, 0.014), DARK, { at: spot(a, 0) });
    base.add(turned([[0.12, 0.05], [0.1, 0.1], [0.075, 0.14], [0.075, 0.3], [0.1, 0.32], [0, 0.32]], 18), coat, { at: spot(a, 0) });
    base.add(ring(0.08, 0.013, 24), level > 2 ? ION : LAMP, { at: spot(a, 0.25) });
    // A sixth of a turn further on, as far from the crane as the crystals are.
    bin(base, coat, spot(a - PI / 3, 0, r + 0.02), [0.19, 0.17, 0.24], PI / 3 - a);

    // It looks along x: the cab, two cheeks up to the tip, a weight behind.
    const arm = new Parts();
    arm.add(cyl(0.1, 0.1, 0.04, 20), DARK, { at: [0, 0.02, 0] });
    arm.add(box(0.22, 0.15, 0.2, 0.035), coat, { at: [-0.02, 0.11, 0] }).add(box(0.03, 0.06, 0.14, 0.01), LAMP, { at: [0.09, 0.13, 0] });
    arm.add(box(0.1, 0.17, 0.24, 0.025), DARK, { at: [-0.15, 0.13, 0] });
    for (const z of SIDES) arm.add(slab([[-0.08, 0.14], [0.06, 0.14], [0.24, 0.5], [reach + 0.05, 0.56], [reach + 0.05, 0.63], [0.2, 0.62]], 0.035, 0.01), coat, { at: [0, 0, z * 0.075] });
    arm.add(beam([0.03, 0.2, 0], [0.24, 0.5, 0], 0.05), { ...STEEL, rough: 0.2 });
    arm.add(box(0.13, 0.12, 0.16, 0.025), DARK, { at: [reach, 0.6, 0] }).add(cyl(0.035, 0.035, 0.175, 12), level > 2 ? ION : LAMP, { at: [reach, 0.6, 0], rot: [PI / 2, 0, 0] });
    if (level > 1) arm.add(cyl(0.022, 0.022, 0.16, 8), STEEL, { at: [-0.1, 0.27, 0.07] });
    if (level > 3) for (const z of SIDES) arm.add(slab([[0.22, 0.59], [reach + 0.07, 0.61], [reach + 0.07, 0.65], [0.18, 0.66], [-0.03, 0.4], [0.02, 0.37]], 0.05, 0.01), GILT, { at: [0, 0, z * 0.085] });

    const claw = new Parts();
    claw.add(cyl(0.028, 0.028, 0.42, 10), { ...STEEL, rough: 0.2 }, { at: [0, 0.25, 0] });
    claw.add(turned([[0, -0.03], [0.07, -0.02], [0.09, 0.02], [0.07, 0.07], [0, 0.08]], 16), DARK).add(ring(0.088, 0.012, 22), LAMP, { at: [0, 0.025, 0] });
    const fingers = new Parts();
    fingers.around(level > 1 ? 4 : 3, slab([[0.03, 0.03], [0.14, 0.04], [0.21, -0.09], [0.17, -0.22], [0.07, -0.3], [0.13, -0.2], [0.15, -0.1], [0.1, -0.02], [0.03, -0.03]], 0.075, 0.012), level > 3 ? GOLD : BLADE, { radius: 0 });
    const load = new Parts().add(gem(0.095, 0), ORE, { at: [0, -0.14, 0] }).add(gem(0.06), ORE, { at: [0.05, -0.08, 0.05] });

    // One round takes three seconds; with several cranes only one reaches in at a time.
    const at = (t: number) => { const p = t / 3 + 1 - i / count; return p - Math.floor(p); };
    const ramp = (p: number, from: number, to: number) => { const k = Math.min(1, Math.max(0, (p - from) / (to - from))); return k * k * (3 - 2 * k); };
    const shut = (p: number) => ramp(p, 0.2, 0.28) - ramp(p, 0.66, 0.72);
    const first = gears.length;
    gears.push(
      { parts: arm, at: spot(a, 0.32), move: (g, t) => { const p = at(t); g.rotation.y = PI - a - (ramp(p, 0.42, 0.62) - ramp(p, 0.76, 0.98)) * (PI / 3); } },
      { parts: claw, at: [reach, 0.34, 0], on: first, move: (g, t) => { const p = at(t); g.position.y = -0.17 * (ramp(p, 0, 0.18) - ramp(p, 0.3, 0.44)); g.scale.setScalar(big); } },
      { parts: fingers, at: [0, 0, 0], on: first + 1, move: (g, t) => { const s = 1.12 - shut(at(t)) * 0.45; g.scale.set(s, 1, s); } },
      { parts: load, at: [0, 0, 0], on: first + 1, move: (g, t, busy) => { const p = at(t); g.visible = busy && p > 0.26 && p < 0.7; } },
    );
  }
  return machine(base, gears);
}

/** 4: a hollow bit, wide enough to turn around the crystals; motors at its rim drive it. The next tiers turn the other way. */
function crown(level: number, coat: Finish): Design {
  const base = new Parts();
  const motors = [2, 3, 3, 4][level - 1];
  const start = PI / 2 + PI / motors;
  const r = 0.33;
  const hoop = (out: number, low: number, high: number, wall = 0.035) =>
    turned([[out - wall, low], [out - 0.008, low], [out, low + 0.008], [out, high - 0.008], [out - 0.008, high], [out - wall, high], [out - wall - 0.004, (low + high) / 2], [out - wall, low]], 44);
  base.around(motors, plate(0.14, 0.05, 6, 0.014), DARK, { radius: 0.5, start });
  base.around(motors, turned([[0.095, 0.04], [0.105, 0.07], [0.105, 0.22], [0.08, 0.26], [0, 0.26]], 18), coat, { radius: 0.5, start });
  base.around(motors, ring(0.107, 0.013, 24), LAMP, { radius: 0.5, at: [0, 0.15, 0], start });
  // Rollers on brackets keep it upright.
  base.around(motors, slab([[0.36, 0.4], [0.6, 0.34], [0.62, 0], [0.55, 0], [0.54, 0.29], [0.36, 0.33]], 0.12, 0.014), coat, { radius: 0, start: start + PI / motors });
  if (level > 1) base.around(motors, slab([[0.57, 0], [0.65, 0], [0.64, 0.1], [0.6, 0.26], [0.56, 0.26]], 0.15, 0.014), STEEL, { radius: 0, start });
  if (level > 2) base.around(motors, cyl(0.03, 0.03, 0.12, 12), ION, { radius: 0.585, at: [0, 0.2, 0], start: start + PI / motors });

  const gold = level > 3;
  const bit = new Parts();
  bit.add(hoop(r, 0.13, 0.33), coat);
  bit.add(ring(r + 0.004, 0.012, 48), LAMP, { at: [0, 0.255, 0] });
  // Cutting teeth below, a cogged rim above.
  bit.around(11, slab([[-0.075, 0.1], [0.06, 0.1], [0.045, 0.02], [0.07, -0.11], [-0.03, -0.02]], 0.055, 0.012), gold ? GOLD : BLADE, { radius: r - 0.015, at: [0, 0.1, 0], rot: [0, PI / 2, 0] });
  bit.add(hoop(r + 0.012, 0.32, 0.375, 0.06), CUTTER).around(26, new BoxGeometry(0.045, 0.05, 0.04), gold ? GOLD : BLADE, { radius: r + 0.026, at: [0, 0.348, 0] });
  const sink = (t: number) => Math.sin(t * 2.1) * 0.03;
  const gears: Gear[] = [{ parts: bit, at: [0, 0, 0], move: (g, t) => { g.rotation.y = -t * 1.9; g.position.y = sink(t); } }];
  // Each tier stands on the one below, narrower and turning against it.
  for (let i = 1; i < Math.min(level, 3); i++) {
    const [out, y] = [r - i * 0.055, 0.38 + (i - 1) * 0.12];
    const tier = new Parts().add(hoop(out, y, y + 0.1), i % 2 ? STEEL : coat);
    tier.around(12 - i * 2, slab([[0, 0], [0.07, 0.03], [0.05, 0.09], [0, 0.1]], 0.05, 0.01), gold ? GOLD : BLADE, { radius: out - 0.01, at: [0, y, 0], rot: [0, 0.5, 0] });
    tier.add(ring(out - 0.012, 0.012, 40), i % 2 ? ION : LAMP, { at: [0, y + 0.104, 0] });
    gears.push({ parts: tier, at: [0, 0, 0], move: (g, t) => { g.rotation.y = (i % 2 ? 1 : -1) * t * (1.9 + i * 0.7); g.position.y = sink(t); } });
  }
  // What it has cut loose fills the third tier, and splinters fly out.
  if (level > 2) base.add(cyl(0.18, 0.18, 0.02, 20), DARK, { at: [0, 0.5, 0] }).around(6, gem(0.075), ORE, { radius: 0.11, at: [0, 0.54, 0], rot: [0.5, 0, 0.3] }).add(gem(0.1), ORE, { at: [0, 0.58, 0] });
  const chips = new Parts();
  for (let k = 0; k < 5; k++) chips.add(gem(0.024 + (k % 3) * 0.008), ORE, { at: [Math.cos(k * 2.5) * 0.13, (k % 3) * 0.05, Math.sin(k * 2.5) * 0.13], rot: [k, k, 0] });
  gears.push({ parts: chips, at: [0, level > 2 ? 0.6 : 0.42, 0], move: (g, t, busy) => { const p = (t * 0.8) % 1; const wide = 0.7 + p * 0.9; g.position.y = p * (1.1 - p) * 1.1; g.scale.set(wide, 1, wide); g.rotation.y = Math.floor(t * 0.8) * 2.4; g.visible = busy; } });
  if (gold) base.around(motors, slab([[0.46, 0.36], [0.62, 0.32], [0.62, 0.4], [0.55, 0.52]], 0.09, 0.014), GILT, { radius: 0, start: start + PI / motors });
  // The pinions mesh with the rim and turn faster.
  const pinion = new Parts().add(cyl(0.028, 0.028, 0.2, 10), STEEL, { at: [0, 0.29, 0] }).add(cyl(0.085, 0.085, 0.06, 18), CUTTER, { at: [0, 0.345, 0] });
  pinion.around(8, new BoxGeometry(0.045, 0.055, 0.04), gold ? GOLD : BLADE, { radius: 0.095, at: [0, 0.345, 0] }).add(cyl(0.045, 0.05, 0.05, 14), coat, { at: [0, 0.395, 0] }).add(cyl(0.028, 0.028, 0.02, 10), LAMP, { at: [0, 0.42, 0] });
  for (let i = 0; i < motors; i++) {
    const a = start + (i / motors) * PI * 2;
    gears.push({ parts: pinion, at: [Math.cos(a) * 0.485, 0, Math.sin(a) * 0.485], move: (g, t) => void (g.rotation.y = t * 1.9 * 3.25) });
  }
  return machine(base, gears);
}

/** 5: a craft on four rotors with a drill hanging from it: it flies while it mines and lands in its cradle otherwise. */
function hover(level: number, coat: Finish): Design {
  const base = new Parts();
  const start = PI / 4;
  const [out, fan] = [0.38, 0.15 + level * 0.005];
  // Four pads it lands on.
  base.around(4, plate(0.13, 0.05, 8, 0.014), DARK, { radius: 0.46, start });
  base.around(4, slab([[0.4, 0.04], [0.54, 0.04], [0.5, 0.24], [0.52, 0.42], [0.46, 0.42], [0.43, 0.24]], 0.07, 0.014), coat, { radius: 0, start });
  base.around(4, ring(0.09, 0.012, 22), level > 2 ? ION : LAMP, { radius: 0.46, at: [0, 0.052, 0], start });
  if (level > 1) for (const k of level > 2 ? [0, 1, 2, 3] : [0, 2]) bin(base, coat, [Math.cos((k * PI) / 2) * 0.48, 0, Math.sin((k * PI) / 2) * 0.48], [0.17, 0.16, 0.26], (-k * PI) / 2);

  const craft = new Parts();
  craft.around(4, turned([[fan, -0.055], [fan + 0.035, -0.055], [fan + 0.035, 0.055], [fan, 0.055], [fan, -0.055]], 28), coat, { radius: out, start });
  // Its own face, so the paint is lit from the side and not from the rims.
  craft.around(4, new CylinderGeometry(fan + 0.04, fan + 0.04, 0.1, 30, 1, true), coat, { radius: out, start });
  craft.around(4, ring(fan + 0.018, 0.013, 30), level > 2 ? ION : LAMP, { radius: out, at: [0, -0.06, 0], start });
  craft.around(4, box(0.2, 0.045, 0.06, 0.012), DARK, { radius: 0.17, start }).around(4, box(fan * 2, 0.018, 0.025, 0.005), DARK, { radius: out, at: [0, -0.035, 0], start });
  craft.add(ball(0.14, 18), coat, { scale: [1, 0.75, 1] }).add(ring(0.14, 0.012, 28), LAMP);
  craft.add(ball(0.05, 12), level > 2 ? ION : LAMP, { at: [0, 0.1, 0] });
  if (level > 1) craft.around(4, slab([[0.1, 0.02], [0.3, 0.02], [0.4, 0.1], [0.12, 0.08]], 0.05, 0.01), STEEL, { radius: 0, start: 0 });
  if (level > 3) craft.around(4, slab([[out + fan, -0.03], [out + fan + 0.055, 0.02], [out + fan + 0.045, 0.16], [out + fan - 0.01, 0.06]], 0.1, 0.012), GILT, { radius: 0, start });

  const rotor = new Parts().add(turned([[0.03, -0.03], [0.035, 0.02], [0.015, 0.045], [0, 0.045]], 12), DARK);
  rotor.around(level > 2 ? 5 : 3, box(fan - 0.03, 0.01, 0.05, 0.004), level > 3 ? GOLD : BLADE, { radius: fan / 2 + 0.005, rot: [0.45, 0, 0] });
  const drill = new Parts();
  const wide = 0.085 + level * 0.012;
  drill.add(cyl(0.035, 0.035, 0.12, 12), STEEL, { at: [0, -0.12, 0] }).add(cyl(wide, wide * 0.9, 0.05, 18), DARK, { at: [0, -0.17, 0] });
  drill.add(cyl(wide * 0.62, 0.008, 0.36, 14), CUTTER, { at: [0, -0.37, 0] });
  for (const from of level > 2 ? [0, PI] : [0]) drill.add(thread(0.33, 2.6, 0.05, (k) => wide * (1.12 - k * 0.95), (k) => wide * 0.6 * (1 - k), from), level > 3 ? GOLD : BLADE, { at: [0, -0.2, 0] });
  const gears: Gear[] = [
    {
      parts: craft,
      at: [0, 0.49, 0],
      move: (g, t, busy) => {
        // How far it is between its cradle and the air.
        const up = (g.userData.up = (g.userData.up ?? 0) + ((busy ? 1 : 0) - (g.userData.up ?? 0)) * 0.07);
        g.position.y = up * (0.35 + Math.sin(t * 2.3) * 0.045);
        g.rotation.set(Math.sin(t * 1.7) * 0.07 * up, 0, Math.cos(t * 1.3) * 0.07 * up);
      },
    },
    { parts: drill, at: [0, 0, 0], on: 0, move: (g, t) => void (g.rotation.y = t * 10) },
  ];
  for (let i = 0; i < 4; i++) {
    const a = start + (i * PI) / 2;
    gears.push({ parts: rotor, at: [Math.cos(a) * out, 0, Math.sin(a) * out], on: 0, move: (g, t) => void (g.rotation.y = (i % 2 ? 1 : -1) * t * 17) });
  }
  return machine(base, gears);
}

export const DRILLS = { breaker, cutter, crane, crown, hover };
/** The one asked for in the address; the old drill without it. */
export const drillName = () => new URLSearchParams(globalThis.location?.search ?? "").get("drill") ?? "old";
export const chosenDrill = () => DRILLS[drillName() as keyof typeof DRILLS];
