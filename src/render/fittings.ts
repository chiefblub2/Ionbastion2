import type { PartId, TowerKind } from "../sim/types";
import type { Design } from "./models";
import { ACID, COPPER, DARK, EMBER, FROST, ION, ORANGE, STEEL, VOLT } from "./palette";
import { type Finish, ball, box, cyl, limb, ring, slab, turned } from "./surface";

/** Fitted parts are made of brighter metal than the towers, so they are found at a glance. */
const ALLOY: Finish = { color: 0xb4bec4, metal: 0.9, rough: 0.3 };
const TUNGSTEN: Finish = { color: 0x565d66, metal: 0.95, rough: 0.22 };
const BRASS: Finish = { color: 0xd6a548, metal: 0.95, rough: 0.28 };
const CERAMIC: Finish = { color: 0xd8d2c4, rough: 0.3 };
/** Ice so cold that it turns dark. */
const DEEP: Finish = { color: 0x1c4fb8, rough: 0.05, glow: 0.45 };

const PI = Math.PI;
const SIDES = [-1, 1];
/** Turns something standing so that it points forward. */
const AHEAD: [number, number, number] = [0, 0, -PI / 2];

type Fitting = (design: Design, level: number, coat: Finish, kind: TowerKind) => void;

/** Half the width of a tower's foot. */
const FOOT: Record<TowerKind, number> = { railgun: 0.5, mortar: 0.56, arc: 0.5, acid: 0.52, flak: 0.52, cryo: 0.5 };

const FITTINGS: Record<PartId, Fitting> = {
  "long-rail": (d) => {
    const from = d.muzzle;
    const more = 0.34;
    const { barrel } = d;
    // Rails go on through two clamps and end in a ported brake.
    for (const y of SIDES) barrel.add(box(more + 0.1, 0.042, 0.075, 0.012), ALLOY, { at: [from + more / 2 - 0.06, y * 0.052, 0] });
    barrel.add(box(more, 0.026, 0.032, 0.006), ION, { at: [from + more / 2 - 0.04, 0, 0] });
    for (const x of [-0.05, 0.13]) barrel.add(box(0.06, 0.19, 0.15, 0.02), ORANGE, { at: [from + x, 0, 0] });
    barrel.add(box(0.15, 0.2, 0.17, 0.028), DARK, { at: [from + more - 0.05, 0, 0] });
    for (const x of [-0.085, -0.045, -0.005]) for (const z of SIDES) barrel.add(box(0.018, 0.12, 0.012, 0.004), ION, { at: [from + more + x, 0, z * 0.084] });
    barrel.add(cyl(0.05, 0.05, 0.012, 16), ION, { at: [from + more + 0.026, 0, 0], rot: AHEAD });
    // A strut underneath carries the weight.
    barrel.add(limb([[0.08, -0.13, 0], [from * 0.55, -0.16, 0], [from + 0.02, -0.09, 0]], 0.02, 0.016, 7, 10), STEEL);
    d.muzzle += more;
    d.recoil *= 1.15;
  },
  "twin-rail": (d) => {
    d.barrel.double(0.108, 0.74);
    for (const x of [0.16, d.muzzle * 0.62]) {
      d.barrel.add(box(0.075, 0.075, 0.38, 0.02), ORANGE, { at: [x, 0.1, 0] });
      d.barrel.add(box(0.055, 0.055, 0.34, 0.016), DARK, { at: [x, -0.1, 0] });
    }
    // A wider breech holds both.
    for (const z of SIDES) d.head.add(slab([[-0.24, 0.05], [0.14, 0.06], [0.26, 0.15], [0.16, 0.26], [-0.2, 0.28]], 0.045, 0.014), ALLOY, { at: [0, 0, z * 0.215] });
    d.head.add(box(0.05, 0.03, 0.36, 0.01), ION, { at: [-0.05, 0.31, 0] });
    d.recoil *= 0.7;
  },
  slugs: (d) => {
    // A flat drum on top; the noses of its slugs look out all around.
    const [x, y] = [0.02, 0.35];
    d.head.add(cyl(0.05, 0.07, 0.08, 14), STEEL, { at: [x, y - 0.03, 0] });
    d.head.add(turned([[0, 0], [0.17, 0], [0.19, 0.02], [0.19, 0.1], [0.17, 0.12], [0, 0.12]], 24), DARK, { at: [x, y, 0] });
    d.head.add(ring(0.178, 0.016, 28), ORANGE, { at: [x, y + 0.118, 0] });
    d.head.around(9, turned([[0.034, -0.05], [0.034, 0.03], [0.024, 0.07], [0, 0.085]], 10), BRASS, { radius: 0.185, at: [0, y + 0.06, 0], rot: AHEAD });
    d.head.add(cyl(0.055, 0.055, 0.03, 14), BRASS, { at: [x, y + 0.13, 0] });
  },
  darts: (d) => {
    // Long needles wait in a rack; the next one looks out of the muzzle.
    for (const [i, z] of [-0.105, -0.035, 0.035, 0.105].entries()) {
      const lift = 0.375 + (i % 3 ? 0.035 : 0);
      d.head.add(cyl(0.021, 0.021, 0.44, 10), TUNGSTEN, { at: [-0.06, lift, z], rot: AHEAD });
      d.head.add(turned([[0.021, 0], [0.014, 0.07], [0, 0.17]], 10), ION, { at: [0.16, lift, z], rot: AHEAD });
      for (const y of SIDES) d.head.add(box(0.1, 0.03, 0.006, 0.002), ORANGE, { at: [-0.24, lift + y * 0.024, z] });
    }
    for (const x of [-0.18, 0.06]) d.head.add(box(0.05, 0.06, 0.3, 0.014), STEEL, { at: [x, 0.34, 0] });
    const needle = turned([[0.034, 0], [0.026, 0.06], [0, 0.26]], 10);
    d.barrel.add(needle, { ...ION, glow: 1.9 }, { at: [d.muzzle - 0.02, 0, 0], rot: AHEAD });
    for (let i = 0; i < 3; i++) d.barrel.add(slab([[0, 0], [0.12, 0], [0, 0.07]], 0.012, 0.004), TUNGSTEN, { at: [d.muzzle - 0.06, 0, 0], rot: [(i / 3) * PI * 2 + 0.5, 0, 0] });
  },

  "wide-bore": (d) => {
    // One wide bell over all barrels.
    const r = d.bulk * 1.55;
    const end = d.muzzle;
    const wide: [number, number, number] = [1, 1, 1 + (Math.max(...d.bores.map(([, z]) => z)) / r) * 0.95];
    const bell = turned([[d.bulk * 1.2, -0.12], [d.bulk * 1.34, -0.04], [r * 1.12, 0.1], [r * 1.16, 0.14], [r * 1.02, 0.15], [d.bulk * 1.05, 0.02], [d.bulk * 0.7, -0.03]], 26);
    d.barrel.add(bell, ALLOY, { at: [end, 0, 0], rot: AHEAD, scale: wide });
    d.barrel.add(cyl(d.bulk * 1.02, d.bulk * 1.02, 0.012, 24), { ...EMBER, glow: 1.5 }, { at: [end + 0.03, 0, 0], rot: AHEAD, scale: wide });
    for (const x of [0.13, -0.1]) d.barrel.add(turned([[(x > 0 ? r * 1.14 : d.bulk * 1.28) + 0.018, -0.022], [(x > 0 ? r * 1.14 : d.bulk * 1.28) + 0.018, 0.022], [d.bulk, 0.022], [d.bulk, -0.022]], 28), ORANGE, { at: [end + x, 0, 0], rot: AHEAD, scale: wide });
    d.muzzle += 0.14;
  },
  "short-bore": (d) => {
    // Sawn off, with a thick collar and two dampers beside it.
    const cut = (x: number) => (x > 0.04 ? 0.04 + (x - 0.04) * 0.56 : x);
    d.barrel.reshape(0, cut);
    d.muzzle = cut(d.muzzle);
    for (const [y, z] of d.bores) {
      d.barrel.add(turned([[d.bulk * 0.86, -0.05], [d.bulk * 1.42, -0.05], [d.bulk * 1.5, -0.02], [d.bulk * 1.5, 0.05], [d.bulk * 1.36, 0.075], [d.bulk * 0.86, 0.075]], 8), ORANGE, { at: [d.muzzle - 0.02, y, z], rot: AHEAD });
      d.barrel.add(turned([[d.bulk * 1.2, 0], [d.bulk * 1.34, 0], [d.bulk * 1.34, 0.05], [d.bulk * 1.2, 0.05]], 8), ALLOY, { at: [0.02, y, z], rot: AHEAD });
    }
    const side = Math.max(...d.bores.map(([, z]) => z)) + d.bulk * 1.05;
    for (const z of SIDES) {
      d.barrel.add(cyl(0.032, 0.032, d.muzzle * 0.8, 12), DARK, { at: [d.muzzle * 0.42, 0.1, z * side], rot: AHEAD });
      d.barrel.add(cyl(0.018, 0.018, d.muzzle * 1.1, 10), ALLOY, { at: [d.muzzle * 0.62, 0.1, z * side], rot: AHEAD });
    }
    d.recoil *= 0.8;
  },
  "heavy-shells": (d) => {
    // A huge shell lies ready on each side.
    const z = Math.max(...d.bores.map(([, side]) => side)) + d.bulk + 0.215;
    for (const side of SIDES) {
      d.head.add(turned([[0, -0.2], [0.072, -0.2], [0.072, -0.17], [0.062, -0.16], [0.078, -0.13], [0.078, 0.08], [0.058, 0.17], [0.024, 0.24], [0, 0.25]], 18), BRASS, { at: [-0.04, 0.25, side * z], rot: AHEAD });
      d.head.add(turned([[0.0785, -0.02], [0.081, -0.02], [0.081, 0.03], [0.0785, 0.03]], 18), EMBER, { at: [0, 0.25, side * z], rot: AHEAD });
      for (const x of [-0.14, 0.09]) {
        d.head.add(box(0.045, 0.06, 0.19, 0.012), ORANGE, { at: [x - 0.03, 0.165, side * z] });
        d.head.add(box(0.03, 0.05, 0.16, 0.01), DARK, { at: [x - 0.03, 0.12, side * (z - 0.08)] });
      }
    }
  },
  autoloader: (d) => {
    // A revolver of shells turns behind the breech, an arm lifts them over it.
    const [x, y] = [-0.42, 0.33];
    d.head.add(cyl(0.2, 0.2, 0.05, 24), DARK, { at: [x - 0.06, y, 0], rot: AHEAD });
    d.head.add(cyl(0.2, 0.2, 0.04, 24), STEEL, { at: [x + 0.1, y, 0], rot: AHEAD });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 2 * PI;
      d.head.add(turned([[0, -0.13], [0.046, -0.13], [0.046, 0.12], [0.03, 0.19], [0, 0.22]], 12), BRASS, { at: [x, y + Math.cos(a) * 0.138, Math.sin(a) * 0.138], rot: AHEAD });
    }
    d.head.add(cyl(0.05, 0.05, 0.34, 14), ORANGE, { at: [x + 0.02, y, 0], rot: AHEAD });
    for (const z of SIDES) d.head.add(limb([[x + 0.12, y + 0.1, z * 0.15], [x + 0.2, y + 0.28, z * 0.13], [-0.1, y + 0.2, z * 0.1]], 0.026, 0.02, 8, 9), ALLOY);
    d.head.add(box(0.1, 0.05, 0.27, 0.014), ORANGE, { at: [-0.12, y + 0.2, 0] });
    d.head.add(box(0.05, y - 0.04, 0.12, 0.014), DARK, { at: [x + 0.02, y / 2, 0] });
  },

  "wide-coil": (d) => {
    // One more ring, far wider than the others, on arms.
    const r = d.bulk + 0.14;
    d.head.add(ring(r, 0.046, 44), COPPER, { at: [0, -0.05, 0] });
    d.head.add(ring(r + 0.012, 0.018, 44), VOLT, { at: [0, 0, 0] });
    d.head.around(6, box(0.1, 0.12, 0.07, 0.018), ORANGE, { radius: r, at: [0, -0.05, 0] });
    d.head.around(6, limb([[0.05, -0.08, 0], [r * 0.6, -0.12, 0], [r, -0.06, 0]], 0.02, 0.016, 7, 7), ALLOY, { radius: 0 });
  },
  "focus-coil": (d) => {
    // Rings narrow towards a needle; lightning leaves from its point.
    const y = d.barrelAt[1];
    const steps = [0.19, 0.145, 0.1, 0.06];
    for (const [i, r] of steps.entries()) d.head.add(ring(r, 0.022, 28), i % 2 ? ORANGE : COPPER, { at: [0, y + 0.06 + i * 0.085, 0] });
    d.head.around(4, limb([[0.215, 0, 0], [0.13, 0.17, 0], [0.05, 0.33, 0]], 0.016, 0.01, 6, 7), ALLOY, { radius: 0, at: [0, y + 0.03, 0], start: PI / 4 });
    d.head.add(turned([[0.03, 0], [0.036, 0.26], [0.024, 0.44], [0.008, 0.56]], 12), TUNGSTEN, { at: [0, y + 0.05, 0] });
    d.head.add(ball(0.028, 10), { ...VOLT, glow: 3 }, { at: [0, y + 0.61, 0] });
    d.barrelAt = [0, y + 0.61, 0];
  },
  bank: (d) => {
    // Six cans of charge around the foot, wired to the mast.
    d.base.around(6, turned([[0.08, 0], [0.08, 0.34], [0.066, 0.36], [0, 0.36]], 16), { color: 0x2d3040, metal: 0.4, rough: 0.35 }, { radius: 0.37, at: [0, 0.03, 0] });
    for (const y of [0.1, 0.3]) d.base.around(6, cyl(0.084, 0.084, 0.03, 16), y > 0.2 ? ORANGE : ALLOY, { radius: 0.37, at: [0, y, 0] });
    d.base.around(6, box(0.012, 0.11, 0.035, 0.004), VOLT, { radius: 0.451, at: [0, 0.2, 0] });
    d.base.around(6, turned([[0.03, 0], [0.018, 0.03], [0.03, 0.05], [0.018, 0.07], [0.024, 0.09], [0, 0.1]], 10), CERAMIC, { radius: 0.37, at: [0, 0.38, 0] });
    d.base.around(6, limb([[0.37, 0.46, 0], [0.24, 0.54, 0], [0.1, 0.44, 0]], 0.013, 0.013, 6, 8), COPPER, { radius: 0 });
  },
  discharge: (d) => {
    // A wheel of contacts half way up; sparks jump to two brushes.
    const y = d.headY * 0.7;
    const r = 0.25;
    d.base.add(cyl(r - 0.04, r - 0.04, 0.045, 28), DARK, { at: [0, y, 0] });
    d.base.add(ring(r - 0.05, 0.02, 32), ORANGE, { at: [0, y + 0.028, 0] });
    d.base.around(10, turned([[0.018, -0.03], [0.026, 0], [0.026, 0.035], [0, 0.055]], 10), BRASS, { radius: r - 0.03, at: [0, y, 0], rot: AHEAD });
    d.base.around(10, ball(0.017, 8), VOLT, { radius: r + 0.045, at: [0, y, 0] });
    d.base.around(2, limb([[0.43, 0.06, 0], [0.45, y * 0.6, 0], [0.36, y - 0.02, 0]], 0.026, 0.02, 8, 9), ALLOY, { radius: 0 });
    d.base.around(2, box(0.08, 0.1, 0.09, 0.016), ORANGE, { radius: 0.36, at: [0, y, 0] });
  },

  "wide-nozzle": (d) => {
    // A flat fan that joins all nozzles.
    const at = d.muzzle - 0.05;
    const w = 0.25 + Math.max(...d.bores.map(([, z]) => z)) * 0.4;
    d.barrel.add(slab([[-0.06, -w * 0.4], [0.05, -w * 0.5], [0.2, -w], [0.25, -w], [0.25, w], [0.2, w], [0.05, w * 0.5], [-0.06, w * 0.4]], 0.1, 0.022), ALLOY, { at: [at, 0, 0], rot: [PI / 2, 0, 0] });
    d.barrel.add(box(0.014, 0.045, w * 1.8, 0.006), { ...ACID, glow: 2.1 }, { at: [at + 0.274, 0, 0] });
    for (const y of SIDES) d.barrel.add(box(0.05, 0.03, w * 2.08, 0.01), ORANGE, { at: [at + 0.215, y * 0.062, 0] });
    for (let i = -2; i <= 2; i++) d.barrel.add(slab([[0, 0], [0.17, 0], [0.13, 0.045], [0.03, 0.03]], 0.018, 0.005), DARK, { at: [at + 0.01, 0.055, i * w * 0.24], rot: [0, -i * 0.22, 0] });
    d.muzzle = at + 0.29;
  },
  pressure: (d) => {
    // A thin lance fed by a pump underneath.
    const from = d.muzzle - 0.03;
    for (const [y, z] of d.bores) {
      d.barrel.add(turned([[0.1, -0.05], [0.1, 0.02], [0.045, 0.09], [0.034, 0.32], [0.046, 0.33], [0.046, 0.38], [0.022, 0.4], [0, 0.4]], 16), ALLOY, { at: [from, y, z], rot: AHEAD });
      d.barrel.add(cyl(0.106, 0.106, 0.035, 18), ORANGE, { at: [from - 0.02, y, z], rot: AHEAD });
      for (const x of [0.15, 0.21]) d.barrel.add(cyl(0.05, 0.05, 0.018, 14), COPPER, { at: [from + x, y, z], rot: AHEAD });
      d.barrel.add(cyl(0.022, 0.022, 0.012, 10), { ...ACID, glow: 2.4 }, { at: [from + 0.404, y, z], rot: AHEAD });
    }
    d.barrel.add(cyl(0.055, 0.055, 0.24, 16), DARK, { at: [0.12, -0.14, 0], rot: AHEAD }).add(ball(0.055, 12), ORANGE, { at: [0.24, -0.14, 0] });
    d.barrel.add(limb([[0.26, -0.14, 0], [from * 0.9 + 0.04, -0.13, 0], [from + 0.06, -0.04, 0]], 0.02, 0.018, 7, 8), COPPER);
    d.muzzle = from + 0.41;
  },
  concentrate: (d) => {
    // A copper still on the glass, its neck runs down to the nozzle.
    const y = 0.12 + d.bulk * 2;
    d.head.add(turned([[0.1, 0], [0.105, 0.03], [0.15, 0.08], [0.16, 0.14], [0.12, 0.21], [0.045, 0.26], [0.04, 0.31], [0, 0.32]], 22), { ...COPPER, rough: 0.25 }, { at: [-0.1, y, 0] });
    d.head.add(ring(0.152, 0.02, 28), ORANGE, { at: [-0.1, y + 0.1, 0] });
    d.head.around(4, cyl(0.034, 0.034, 0.03, 14), { ...ACID, glow: 2 }, { radius: 0, at: [0.152, y + 0.16, 0], rot: [0, 0, PI / 2 - 0.25] });
    d.head.add(limb([[-0.1, y + 0.3, 0], [0.02, y + 0.42, 0], [0.18, y + 0.24, 0], [0.21, 0.26, 0]], 0.036, 0.022, 9, 14), BRASS);
  },
  sticky: (d) => {
    // An open vat of thick acid runs over and drips from the nozzles.
    const GOO: Finish = { color: 0xc9cf1c, rough: 0.04, glow: 0.4 };
    const y = 0.12 + d.bulk * 2 + 0.04;
    const x = -0.1;
    d.head.add(turned([[0.07, 0], [0.13, 0.03], [0.2, 0.12], [0.205, 0.16], [0.18, 0.16], [0.17, 0.12], [0, 0.12]], 24), DARK, { at: [x, y, 0] });
    d.head.add(ring(0.196, 0.018, 30), ORANGE, { at: [x, y + 0.1, 0] });
    d.head.add(turned([[0.19, 0], [0.17, 0.03], [0.09, 0.055], [0, 0.06]], 22), GOO, { at: [x, y + 0.145, 0] });
    for (const [i, long] of [0.2, 0.12, 0.26, 0.15, 0.22, 0.1].entries()) {
      const a = i * 1.05 + 0.3;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      d.head.add(limb([[x + c * 0.17, y + 0.165, s * 0.17], [x + c * 0.225, y + 0.14, s * 0.225], [x + c * 0.222, y + 0.14 - long, s * 0.222]], 0.026, 0.02, 8, 9), GOO).add(ball(0.031, 10), GOO, { at: [x + c * 0.222, y + 0.14 - long, s * 0.222] });
    }
    for (const [by, z] of d.bores) for (const [k, drop] of [0.05, 0.12].entries()) d.barrel.add(turned([[0, -0.05], [0.03, -0.035], [0.034, 0], [0.012, 0.05], [0.006, 0.09 + drop]], 10), GOO, { at: [d.muzzle - 0.08 - k * 0.07, by - 0.11 - drop, z] });
  },

  "long-flak": (d) => {
    const more = 0.3;
    const from = d.muzzle;
    for (const [y, z] of d.bores) {
      d.barrel.add(cyl(0.023, 0.027, more, 9), ALLOY, { at: [from + more / 2 - 0.02, y, z], rot: AHEAD });
      d.barrel.add(turned([[0.024, -0.05], [0.042, -0.04], [0.05, 0.04], [0.03, 0.045]], 10), DARK, { at: [from + more, y, z], rot: AHEAD });
      d.barrel.add(cyl(0.03, 0.03, 0.008, 8), EMBER, { at: [from + more + 0.044, y, z], rot: AHEAD });
    }
    // A brace holds the barrels of each side together.
    const ys = d.bores.map(([y]) => y);
    const zs = d.bores.filter(([, z]) => z > 0).map(([, z]) => z);
    const [low, high, near, far] = [Math.min(...ys), Math.max(...ys), Math.min(...zs), Math.max(...zs)];
    for (const side of SIDES) for (const x of [0, 0.14]) d.barrel.add(box(0.045, high - low + 0.1, far - near + 0.1, 0.014), ORANGE, { at: [from + x, (low + high) / 2, (side * (near + far)) / 2] });
    d.muzzle += more + 0.04;
    d.recoil *= 1.15;
  },
  quad: (d) => {
    // A second pair of guns above the first.
    const rows = new Set(d.bores.map(([y]) => y)).size;
    const apart = 0.075 + rows * 0.022;
    const flat = 0.68;
    d.barrel.double(apart, flat, 1);
    d.bores = SIDES.flatMap((s) => d.bores.map(([y, z]): [number, number] => [y * flat + s * apart, z]));
    for (const z of SIDES) {
      d.barrel.add(box(0.07, apart * 2 + 0.17, 0.06, 0.016), ORANGE, { at: [-0.02, 0, z * (d.bulk - 0.12)] });
      d.barrel.add(box(0.05, apart * 2 + 0.05, 0.15, 0.014), ALLOY, { at: [d.muzzle * 0.62, 0, z * d.bulk] });
    }
    d.recoil *= 0.75;
  },
  fuse: (d) => {
    // A feeler between the guns finds the target, its rings narrow towards the front.
    const long = d.muzzle + 0.02;
    d.barrel.add(cyl(0.014, 0.022, long, 10), ALLOY, { at: [long / 2, 0.05, 0], rot: AHEAD });
    for (let i = 0; i < 4; i++) d.barrel.add(ring(0.15 - i * 0.03, 0.013, 24), i % 2 ? ORANGE : { ...ION, glow: 1.6 }, { at: [long * (0.42 + i * 0.17), 0.05, 0], rot: [0, 0, PI / 2] });
    for (let i = 0; i < 4; i++) for (const rot of [0, PI / 2]) d.barrel.add(box(0.01, (0.15 - i * 0.03) * 2, 0.012, 0.004), STEEL, { at: [long * (0.42 + i * 0.17), 0.05, 0], rot: [rot, 0, 0] });
    d.barrel.add(ball(0.034, 12), ION, { at: [long + 0.02, 0.05, 0] });
    d.barrel.add(box(0.12, 0.13, 0.12, 0.025), DARK, { at: [0.04, 0.05, 0] });
  },
  "heavy-flak": (d) => {
    // Large shells stand in a clip on every gun.
    const y = Math.max(...d.bores.map(([h]) => h)) + 0.09;
    for (const side of SIDES) {
      const z = side * d.bulk;
      d.barrel.add(box(0.31, 0.07, 0.13, 0.018), DARK, { at: [-0.03, y + 0.02, z] });
      for (const x of [-0.13, -0.03, 0.07]) {
        d.barrel.add(turned([[0, 0], [0.044, 0], [0.044, 0.15], [0.034, 0.17], [0.034, 0.2], [0.018, 0.26], [0, 0.275]], 14), BRASS, { at: [x, y + 0.03, z] });
        d.barrel.add(cyl(0.036, 0.036, 0.03, 14), EMBER, { at: [x, y + 0.215, z] });
      }
      d.barrel.add(box(0.33, 0.035, 0.115, 0.012), ORANGE, { at: [-0.03, y + 0.13, z] });
    }
  },

  "deep-cold": (d) => {
    // Pipes full of cold wind round the crystal, a dark point grows out of it.
    const top = d.bulk * 0.36;
    for (let i = 0; i < 4; i++) d.head.add(ring(0.27 - i * 0.022, 0.023, 34), i % 2 ? COPPER : { color: 0xe6f4fa, rough: 0.5 }, { at: [0, -0.13 + i * 0.085, 0] });
    d.head.around(3, box(0.045, 0.36, 0.06, 0.014), ORANGE, { radius: 0.262, at: [0, 0, 0], rot: [0, 0, 0.24] });
    d.head.add(turned([[0.02, 0], [0.095, 0.1], [0.06, 0.2], [0, 0.46]], 6), DEEP, { at: [0, top, 0] });
    d.head.around(3, turned([[0.01, 0], [0.045, 0.06], [0, 0.26]], 5), DEEP, { radius: 0.075, at: [0, top + 0.03, 0], rot: [0, 0, -0.55] });
  },
  brittle: (d) => {
    // It has burst: splinters hang in the air around it.
    const y = d.bulk * 0.2;
    const shard = turned([[0, -0.13], [0.036, -0.03], [0.028, 0.04], [0, 0.17]], 4);
    const pale: Finish = { color: 0xd2f3ff, rough: 0.04, glow: 0.32 };
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698 + 0.2;
      const r = 0.27 + (i % 3) * 0.045;
      d.head.add(shard, pale, { at: [Math.cos(a) * r, y + ((i * 5) % 7) * 0.05 - 0.08, Math.sin(a) * r], rot: [Math.sin(a) * 1.1, i, -Math.cos(a) * 1.1], scale: 0.85 + (i % 4) * 0.17 });
    }
    d.head.around(5, turned([[0, -0.02], [0.03, 0.03], [0, 0.2]], 4), pale, { radius: 0.05, at: [0, d.bulk * 0.44, 0], rot: [0, 0, -0.75] });
    d.base.add(ring(0.33, 0.014, 40), ORANGE, { at: [0, 0.13, 0] });
  },
  "wide-field": (d) => {
    // Four panels open outwards over the rim.
    const lean = -0.29;
    d.base.around(4, box(0.03, 0.46, 0.36, 0.014), DARK, { radius: 0.47, at: [0, 0.37, 0], rot: [0, 0, lean] });
    for (const y of [-0.13, -0.02, 0.09]) d.base.around(4, box(0.046, 0.05, 0.27, 0.006), { ...FROST, glow: 1.3 }, { radius: 0.47 - y * lean, at: [0, 0.37 + y, 0], rot: [0, 0, lean] });
    for (const z of SIDES) d.base.around(4, box(0.055, 0.5, 0.03, 0.01), ALLOY, { radius: 0.47, at: [0, 0.37, z * 0.18], rot: [0, 0, lean] });
    d.base.around(4, box(0.065, 0.045, 0.42, 0.014), ORANGE, { radius: 0.537, at: [0, 0.6, 0], rot: [0, 0, lean] });
  },
  lasting: (d) => {
    // Two tall tanks of coolant feed the basin.
    for (const x of SIDES) {
      const at = x * 0.42;
      d.base.add(turned([[0, 0], [0.09, 0], [0.105, 0.03], [0.105, 0.42], [0.08, 0.49], [0.03, 0.52], [0, 0.52]], 20), { color: 0xe2ebee, metal: 0.2, rough: 0.35 }, { at: [at, 0.04, 0] });
      for (const y of [0.14, 0.42]) d.base.add(cyl(0.111, 0.111, 0.035, 20), ORANGE, { at: [at, y, 0] });
      for (const z of SIDES) d.base.add(box(0.05, 0.17, 0.014, 0.006), { ...FROST, glow: 1.6 }, { at: [at, 0.28, z * 0.103] });
      d.base.add(cyl(0.03, 0.03, 0.05, 12), BRASS, { at: [at, 0.58, 0] });
      for (const z of SIDES) d.base.add(limb([[at, 0.59, 0], [at * 0.86, 0.62, z * 0.16], [at * 0.5, 0.34, z * 0.27], [at * 0.4, 0.1, z * 0.26]], 0.02, 0.02, 7, 12), COPPER);
    }
  },

  mount: (d, _level, _coat, kind) => {
    // Over the walls of a mortar only a taller one can be seen.
    const more = kind === "mortar" ? 0.27 : 0.16;
    const y = d.headY;
    const r = kind === "railgun" ? 0.12 : 0.24;
    d.base.add(cyl(r, r * 1.1, more, 20), DARK, { at: [0, y + more / 2, 0] });
    for (const up of [0.03, more - 0.02]) d.base.add(ring(r + 0.02, 0.024, 26), ORANGE, { at: [0, y + up, 0] });
    // Hydraulic rams from the foot up to the collar.
    d.base.around(3, limb([[0.34, 0.1, 0], [0.24, y * 0.6, 0], [r + 0.03, y + more - 0.04, 0]], 0.028, 0.028, 8, 6), STEEL, { radius: 0, start: PI / 2 });
    d.base.around(3, limb([[0.24, y * 0.6, 0], [r + 0.03, y + more - 0.04, 0]], 0.017, 0.017, 8, 4), ALLOY, { radius: 0.02, start: PI / 2 });
    d.headY += more;
  },
  frame: (d, _level, _coat, kind) => {
    // An open lattice around the tower, nothing solid.
    // Wide enough to stand outside of whatever grows over the tower; square around the walls of a mortar.
    const square = kind === "mortar";
    const foot = square ? 0.72 : 0.57;
    const top = square ? 0.63 : 0.43;
    const high = square ? 0.36 : Math.min(0.5, Math.max(0.32, d.headY - 0.03));
    const n = square ? 4 : 6;
    const turn = square ? PI / 4 : 0;
    const at = (k: number, t: number): [number, number, number] => {
      const r = foot + (top - foot) * t;
      return [Math.cos((k / n) * 2 * PI + turn) * r, 0.03 + (high - 0.03) * t, Math.sin((k / n) * 2 * PI + turn) * r];
    };
    for (let i = 0; i < n; i++) {
      d.base.add(limb([at(i, 0), at(i, 1)], 0.02, 0.016, 8, 2), ALLOY);
      if (square) d.base.add(limb([at(i, 1), at(i + 1, 1)], 0.02, 0.02, 8, 2), ALLOY);
      d.base.add(limb([at(i, 0.04), at(i + 1, 0.52)], 0.011, 0.011, 6, 2), ORANGE);
      d.base.add(limb([at(i + 1, 0.52), at(i, 0.97)], 0.011, 0.011, 6, 2), ORANGE);
      d.base.add(limb([at(i, 0.52), at(i + 1, 0.52)], 0.013, 0.013, 6, 2), ALLOY);
      d.base.add(cyl(0.045, 0.05, 0.03, 12), DARK, { at: at(i, 0) });
    }
    if (!square) d.base.add(ring(top + 0.005, 0.022, 28), ALLOY, { at: [0, high, 0] });
  },
  shield: (d, _level, _coat, kind) => {
    // Plates with a copper cage and ceramic posts keep stuns away.
    const r = FOOT[kind];
    const wide = kind === "mortar" ? 0.4 : 0.36;
    d.base.around(6, slab([[0, 0], [0.07, 0], [0.05, 0.22], [-0.03, 0.31], [-0.06, 0.31], [-0.02, 0.2]], wide, 0.018), ALLOY, { radius: r - 0.02, start: PI / 6 });
    d.base.around(6, box(0.012, 0.03, wide * 0.6, 0.005), ION, { radius: r + 0.035, at: [0, 0.2, 0], rot: [0, 0, 0.14], start: PI / 6 });
    for (const y of [0.09, 0.15]) d.base.add(ring(r + 0.055, 0.013, 36), COPPER, { at: [0, y, 0] });
    d.base.around(6, turned([[0.035, 0], [0.035, 0.24], [0.05, 0.26], [0.05, 0.28], [0.03, 0.3], [0.045, 0.33], [0.045, 0.35], [0, 0.38]], 12), CERAMIC, { radius: r + 0.01 });
  },
};

/** Puts a weapon part onto a tower that is being built. */
export const fit = (design: Design, kind: TowerKind, part: PartId, level: number, coat: Finish) => FITTINGS[part](design, level, coat, kind);
