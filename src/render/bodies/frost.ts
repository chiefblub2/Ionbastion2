import { FLESH } from "../palette";
import { type Finish, Parts, ball, limb } from "../surface";
import { type Spot, type Weights, hue, jointed, spike, walk } from "./kit";

/** Everything from the Frozen Reach wears ice over a dark hide, with a deep blue light inside. */
const HIDE: Finish = { color: 0x31446e, metal: 0, rough: 0.62, skin: "chitin" };
const DEEP: Finish = { ...FLESH, color: 0x1a2138, rough: 0.55 };
const ICE: Finish = { color: 0xa9cbe8, rough: 0.16, skin: "chitin", grain: 0.7 };
const PALE: Finish = { ...ICE, color: 0xd4e6f4, rough: 0.3 };
const blue = (glow = 1.8) => hue(0x3650ff, glow);
const EYE = hue(0xb4c4ff, 2.6);

/** Small and quick: a dark runner with a back full of splinters. */
function frostling() {
  const p = new Parts();
  for (const side of [-1, 1])
    [0.12, -0.13].forEach((x, i) => jointed(p, [[x, 0.17, side * 0.06], [x - 0.04, 0.24, side * 0.14], [x + 0.03, 0, side * 0.17]], 0.034, HIDE, walk(i, side, 0.6, 0.04, 0.15)));
  p.add(ball(0.1, 10), HIDE, { at: [0, 0.18, 0], scale: [1.8, 0.85, 0.9] });
  p.add(ball(0.075, 8), blue(1.3), { at: [-0.05, 0.225, 0], scale: [1.7, 0.7, 0.75] });
  p.add(ball(0.07, 9), HIDE, { at: [0.2, 0.2, 0], scale: [1.35, 0.8, 0.85] });
  ([[0.1, 0.1, 0.2], [0.02, 0.17, 0.26], [-0.07, 0.15, 0.3], [-0.15, 0.1, 0.33]] as const).forEach(([x, high, back], i) => {
    for (const side of i ? [-1, 1] : [0]) p.add(spike([x, 0.2, side * 0.035], [x - back * 0.5, 0.24 + high, side * (0.06 + i * 0.022)], 0.03, 4, i + side), i % 2 ? PALE : ICE);
  });
  for (const side of [-1, 1]) {
    p.add(ball(0.016, 5), EYE, { at: [0.26, 0.222, side * 0.036] });
    p.add(spike([0.17, 0.23, side * 0.045], [0.05, 0.37, side * 0.1], 0.02, 3, side), PALE);
  }
  return p.build();
}

/** A long hunter that rests its weight on its hind legs, ready to leap. */
function stalker() {
  const p = new Parts();
  for (const side of [-1, 1]) {
    jointed(p, [[0.24, 0.36, side * 0.09], [0.2, 0.26, side * 0.2], [0.34, 0, side * 0.22]], 0.05, HIDE, walk(0, side, 0.9, 0.06, 0.2), ICE);
    // Hind legs folded like springs.
    const hind = walk(1, side, 1, 0.08, 0.24);
    p.add(limb([[-0.22, 0.36, side * 0.1], [-0.12, 0.42, side * 0.22], [0.02, 0.26, side * 0.26]], 0.1, 0.055, 7, 6), HIDE, { limb: hind });
    p.add(limb([[0.02, 0.26, side * 0.26], [-0.16, 0.16, side * 0.28], [-0.27, 0.12, side * 0.27]], 0.055, 0.035, 6, 6), HIDE, { limb: hind });
    p.add(limb([[-0.27, 0.13, side * 0.27], [-0.18, 0.02, side * 0.28], [-0.05, 0, side * 0.28]], 0.036, 0.01, 5, 5), ICE, { limb: hind });
    p.add(spike([-0.1, 0.44, side * 0.24], [-0.32, 0.62, side * 0.33], 0.045, 5, side), ICE, { limb: hind });
  }
  p.add(ball(0.15, 14), HIDE, { at: [0.16, 0.37, 0], scale: [1.6, 0.85, 0.85], rot: [0, 0, 0.12] });
  p.add(ball(0.14, 14), HIDE, { at: [-0.18, 0.36, 0], scale: [1.5, 0.85, 0.95] });
  p.add(ball(0.1, 10), blue(1.2), { at: [0.02, 0.43, 0], scale: [3.1, 0.6, 0.62] });
  // A row of blades along the spine, highest over the shoulders.
  for (let i = 0; i < 7; i++) {
    const x = 0.3 - i * 0.105;
    const high = [0.13, 0.24, 0.29, 0.24, 0.2, 0.16, 0.1][i];
    p.add(spike([x, 0.44, 0], [x - 0.13, 0.46 + high, (i % 2 ? 1 : -1) * 0.02], 0.05, 4, i), i % 2 ? ICE : PALE);
  }
  const lash: Weights = (v) => [0, 0, 0.2 * Math.max(0, -0.35 - v.x), 0];
  p.add(limb([[-0.34, 0.36, 0], [-0.56, 0.3, 0], [-0.76, 0.36, 0], [-0.9, 0.5, 0]], 0.065, 0.02, 6, 9), HIDE, { limb: lash });
  for (const [dy, dz] of [[0.14, 0], [0.02, 0.09], [0.02, -0.09]]) p.add(spike([-0.88, 0.48, 0], [-1.02, 0.52 + dy, dz], 0.03, 4, dy + dz), PALE, { limb: lash });
  // A narrow skull under a plate of ice.
  p.add(limb([[0.32, 0.42, 0], [0.42, 0.46, 0], [0.5, 0.44, 0]], 0.085, 0.065, 7, 5), HIDE);
  p.add(ball(0.085, 12), HIDE, { at: [0.56, 0.42, 0], scale: [1.8, 0.7, 0.85], rot: [0, 0, -0.15] });
  p.add(spike([0.44, 0.49, 0], [0.74, 0.42, 0], 0.06, 5, 2), ICE);
  for (const side of [-1, 1]) {
    p.add(ball(0.019, 6), EYE, { at: [0.6, 0.455, side * 0.06] });
    p.add(limb([[0.54, 0.38, side * 0.05], [0.66, 0.34, side * 0.055], [0.73, 0.35, side * 0.015]], 0.022, 0.003, 5, 5), PALE, { limb: (v) => [0, 0, 0, side * 0.2 * Math.max(0, v.x - 0.54)] });
    p.add(spike([0.48, 0.48, side * 0.06], [0.3, 0.64, side * 0.15], 0.028, 4, side), PALE);
  }
  return p.build();
}

/** Something that died once already: it walks upright, and ice holds together what is left. */
function revenant() {
  const p = new Parts();
  for (const side of [-1, 1]) jointed(p, [[-0.02, 0.36, side * 0.07], [0.06, 0.2, side * 0.12], [0, 0, side * 0.13]], 0.055, HIDE, walk(0, side, 1, 0.03, 0.1), ICE);
  p.add(ball(0.1, 10), DEEP, { at: [-0.03, 0.38, 0], scale: [1, 0.75, 1.15] });
  // The light shows between the ribs.
  p.add(ball(0.105, 12), blue(1.7), { at: [0.02, 0.56, 0], scale: [0.85, 1.25, 1] });
  p.add(limb([[-0.06, 0.36, 0], [-0.12, 0.55, 0], [-0.02, 0.76, 0]], 0.055, 0.05, 6, 6), HIDE);
  for (let i = 0; i < 4; i++)
    for (const side of [-1, 1])
      p.add(limb([[-0.1, 0.48 + i * 0.075, side * 0.03], [0.02, 0.5 + i * 0.07, side * (0.13 + i * 0.012)], [0.13, 0.46 + i * 0.07, side * 0.045]], 0.022, 0.012, 5, 6), i % 2 ? PALE : HIDE);
  p.add(ball(0.13, 12), HIDE, { at: [-0.06, 0.78, 0], scale: [0.9, 0.55, 1.5] });
  for (const side of [-1, 1]) {
    const arm: Weights = (v) => [side > 0 ? 0 : Math.PI, 0.1 * Math.max(0, 0.7 - v.y), 0, 0];
    p.add(limb([[-0.04, 0.77, side * 0.17], [0.03, 0.58, side * 0.25], [0.16, 0.44, side * 0.2]], 0.05, 0.032, 6, 7), HIDE, { limb: arm });
    for (const k of [-1, 0, 1]) p.add(spike([0.15, 0.45, side * 0.2 + k * 0.02], [0.24 + k * 0.01, 0.28, side * 0.17 + k * 0.045], 0.016, 3, k), PALE, { limb: arm });
    p.add(spike([-0.08, 0.8, side * 0.14], [-0.2, side > 0 ? 1.08 : 0.96, side * 0.28], 0.055, 5, side), ICE);
    p.add(spike([-0.1, 0.78, side * 0.08], [-0.3, 0.98, side * 0.12], 0.045, 5, side + 3), PALE);
  }
  // One half of its skull is ice.
  p.add(ball(0.09, 12), HIDE, { at: [0.09, 0.86, 0], scale: [1.15, 1, 0.9] });
  p.add(spike([0.03, 0.88, 0.035], [0.04, 1.07, 0.07], 0.06, 5, 1), ICE);
  p.add(ball(0.055, 8), blue(2), { at: [0.14, 0.83, 0], scale: [0.8, 0.7, 0.8] });
  for (const side of [-1, 1]) p.add(ball(0.018, 6), EYE, { at: [0.18, 0.885, side * 0.04] });
  p.add(limb([[0.1, 0.79, 0], [0.17, 0.75, 0], [0.2, 0.78, 0]], 0.035, 0.018, 5, 4), HIDE);
  return p.build();
}

/** It carries a ring of splinters above its head; the cold around it slows towers. */
function rimecaller() {
  const p = new Parts();
  for (const side of [-1, 1])
    [0.15, 0, -0.16].forEach((x, i) => jointed(p, [[x, 0.2, side * 0.1], [x * 1.4, 0.32, side * 0.27], [x * 1.8, 0, side * 0.34]], 0.04, HIDE, walk(i, side, 0.75, 0.1, 0.3)));
  p.add(ball(0.18, 14), HIDE, { at: [0, 0.24, 0], scale: [1.25, 0.7, 1] });
  p.add(limb([[-0.02, 0.28, 0], [-0.05, 0.5, 0], [0.02, 0.7, 0]], 0.12, 0.07, 8, 7), HIDE);
  for (let i = 0; i < 6; i++) {
    const a = 0.52 + i * 1.047;
    p.add(spike([Math.cos(a) * 0.1, 0.26, Math.sin(a) * 0.1], [Math.cos(a) * 0.29 - 0.03, 0.46, Math.sin(a) * 0.29], 0.05, 5, i), i % 2 ? ICE : PALE);
  }
  // The orb between its raised arms.
  p.add(ball(0.095, 14), blue(2.2), { at: [0.03, 0.86, 0] });
  for (const side of [-1, 1]) {
    p.add(limb([[-0.02, 0.6, side * 0.07], [0.1, 0.62, side * 0.22], [0.1, 0.8, side * 0.2], [0.05, 0.93, side * 0.12]], 0.036, 0.008, 6, 9), HIDE);
    p.add(ball(0.016, 6), EYE, { at: [0.13, 0.44, side * 0.05] });
  }
  p.add(ball(0.09, 10), HIDE, { at: [0.08, 0.44, 0], scale: [1, 0.8, 1] });
  const hang: Weights = (v) => [v.x * 3 + v.z * 3, 0, 0.09, 0];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const long = i % 3 ? 0.1 : 0.17;
    p.add(spike([0.03 + c * 0.25, 0.9 - long * 0.7, s * 0.25], [0.03 + c * 0.29, 0.92 + long, s * 0.29], 0.034, 4, i), i % 2 ? PALE : ICE, { limb: hang });
  }
  return p.build();
}

/** A flyer whose wings are fans of ice. */
function frostwing() {
  const p = new Parts();
  const beat = (v: { z: number }): [number, number, number, number] => [0, 0, 0.4 * Math.max(0, Math.abs(v.z) - 0.06), 0];
  p.add(ball(0.11, 12), HIDE, { scale: [2.1, 0.72, 0.85] });
  p.add(ball(0.085, 10), blue(1.8), { at: [-0.02, -0.05, 0], scale: [1.9, 0.6, 0.7] });
  p.add(ball(0.075, 10), HIDE, { at: [0.26, 0.03, 0], scale: [1.35, 0.8, 0.85] });
  p.add(spike([0.28, 0.03, 0], [0.5, -0.03, 0], 0.035, 4, 1), PALE);
  for (const side of [-1, 1]) {
    p.add(limb([[0.12, 0.03, side * 0.06], [0.24, 0.06, side * 0.26], [0.1, 0.04, side * 0.5]], 0.032, 0.012, 6, 8), HIDE, { limb: beat });
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const from: Spot = [0.14 + 0.08 * Math.sin(t * 3), 0.035, side * (0.1 + t * 0.4)];
      const to: Spot = [from[0] - 0.42 + t * 0.12, 0.01, side * (0.16 + t * 0.62)];
      p.add(spike(from, to, 0.055 - t * 0.012, 4, i), i % 2 ? PALE : ICE, { limb: beat, scale: [1, 0.55, 1] });
    }
    p.add(ball(0.017, 6), EYE, { at: [0.32, 0.055, side * 0.04] });
    p.add(spike([-0.18, 0, side * 0.03], [-0.62, 0.02, side * 0.13], 0.036, 4, side), ICE);
  }
  p.add(spike([-0.16, 0.02, 0], [-0.52, 0.06, 0], 0.045, 4, 5), PALE);
  return p.build();
}

/** Slow and wide, with half a glacier on its back. */
function glacier() {
  const p = new Parts();
  for (const side of [-1, 1]) [0.27, -0.25].forEach((x, i) => {
    const w = walk(i, side, 0.8, 0.12, 0.3);
    p.add(limb([[x, 0.32, side * 0.16], [x * 1.12, 0.24, side * 0.33], [x * 1.16, 0, side * 0.35]], 0.12, 0.095, 8, 7), HIDE, { limb: w });
    for (const k of [-1, 0, 1]) p.add(spike([x * 1.16 + 0.05, 0.05, side * 0.35 + k * 0.05], [x * 1.16 + 0.15, 0, side * 0.36 + k * 0.07], 0.022, 3, k), PALE, { limb: w });
  });
  p.add(ball(0.32, 18), HIDE, { at: [-0.02, 0.3, 0], scale: [1.35, 0.62, 1.05] });
  p.add(ball(0.29, 16), blue(1.5), { at: [-0.03, 0.4, 0], scale: [1.3, 0.55, 1.02] });
  // Blocks like broken pack ice, the largest behind the shoulders.
  const blocks: [number, number, number, number][] = [
    [0.18, 0.16, 0.62, 0.15], [0.2, -0.14, 0.58, 0.15], [0.02, 0.02, 0.86, 0.2], [-0.05, 0.24, 0.66, 0.15], [-0.06, -0.24, 0.62, 0.16],
    [-0.2, 0.09, 0.74, 0.17], [-0.24, -0.12, 0.68, 0.16], [-0.36, 0.04, 0.52, 0.14], [0.34, 0.02, 0.5, 0.12],
  ];
  blocks.forEach(([x, z, top, w], i) => p.add(spike([x, 0.32, z], [x * 1.12 - 0.07, top, z * 1.25], w, 6, i * 1.7), i % 3 === 2 ? PALE : ICE));
  p.add(ball(0.13, 12), HIDE, { at: [0.45, 0.28, 0], scale: [1.25, 0.85, 1.05] });
  p.add(spike([0.36, 0.38, 0], [0.64, 0.3, 0], 0.1, 5, 4), ICE);
  for (const side of [-1, 1]) {
    p.add(ball(0.021, 6), EYE, { at: [0.57, 0.295, side * 0.075] });
    p.add(spike([0.5, 0.2, side * 0.08], [0.72, 0.26, side * 0.13], 0.032, 4, side), PALE);
  }
  return p.build();
}

/** The boss of the ice: a colossus on four legs, axes of ice for arms, a crown of spires on its shoulders. */
function warden() {
  const p = new Parts();
  for (const side of [-1, 1]) [0.42, -0.5].forEach((x, i) => {
    const w = walk(i, side, 1.1, 0.24, 0.62);
    p.add(limb([[x, 0.72, side * 0.28], [x * 1.1 + 0.06, 0.62, side * 0.62], [x * 1.15, 0.3, side * 0.7], [x * 1.18, 0, side * 0.7]], 0.26, 0.13, 10, 12), HIDE, { limb: w });
    p.add(spike([x * 1.1 + 0.02, 0.46, side * 0.72], [x * 1.1 - 0.06, 0.98, side * 0.86], 0.15, 5, i + side), ICE, { limb: w });
    p.add(spike([x * 1.16 + 0.1, 0.04, side * 0.76], [x * 1.12 + 0.12, 0.62, side * 0.84], 0.11, 5, i + 4), PALE, { limb: w });
    p.add(spike([x * 1.16 - 0.1, 0.06, side * 0.78], [x * 1.12 - 0.14, 0.5, side * 0.84], 0.09, 5, i + 7), ICE, { limb: w });
    for (const k of [-1, 0, 1]) p.add(spike([x * 1.18 + 0.06, 0.08, side * 0.7 + k * 0.09], [x * 1.18 + 0.28, 0, side * 0.72 + k * 0.13], 0.045, 4, k), PALE, { limb: w });
  });
  p.add(ball(0.46, 22), HIDE, { at: [-0.12, 0.72, 0], scale: [1.5, 0.78, 1.02] });
  p.add(ball(0.4, 20), HIDE, { at: [0.4, 0.95, 0], scale: [1, 0.95, 1.1] });
  // The light in its chest and along its back.
  p.add(ball(0.26, 18), blue(1.7), { at: [0.66, 0.86, 0], scale: [0.75, 1.15, 1] });
  p.add(ball(0.36, 18), blue(1.3), { at: [-0.12, 0.92, 0], scale: [1.6, 0.6, 0.85] });
  for (let i = 0; i < 4; i++)
    for (const side of [-1, 1]) p.add(limb([[0.42, 1.18 - i * 0.16, side * 0.3], [0.72, 1.12 - i * 0.16, side * 0.28], [0.88, 1 - i * 0.14, side * 0.04]], 0.05, 0.028, 6, 8), i % 2 ? PALE : ICE);
  const spires: [number, number, number, number][] = [
    [0.24, 0.3, 1.75, 0.15], [0.24, -0.3, 1.66, 0.15], [0.06, 0.02, 2, 0.19], [-0.16, 0.26, 1.6, 0.16], [-0.18, -0.24, 1.7, 0.16], [-0.42, 0.06, 1.5, 0.17],
    [-0.62, 0.2, 1.2, 0.13], [-0.62, -0.18, 1.25, 0.13], [-0.8, 0, 1.02, 0.12], [0.4, 0.5, 1.42, 0.12], [0.4, -0.5, 1.48, 0.12],
  ];
  spires.forEach(([x, z, top, w], i) => p.add(spike([x, 0.85, z * 0.85], [x * 1.1 - 0.2, top, z * 1.45], w, 6, i * 1.3), i % 3 === 1 ? PALE : ICE));
  for (const side of [-1, 1]) {
    // Arms with a blade as long as a man.
    const arm: Weights = (v) => [side > 0 ? 0.6 : 0.6 + Math.PI, 0.1 * Math.max(0, v.x - 0.5), 0.12 * Math.max(0, v.x - 0.5), 0];
    p.add(limb([[0.46, 1.12, side * 0.4], [0.62, 1.2, side * 0.72], [0.96, 0.95, side * 0.72]], 0.15, 0.09, 8, 9), HIDE, { limb: arm });
    p.add(ball(0.12, 10), ICE, { at: [0.64, 1.2, side * 0.74], limb: arm });
    p.add(spike([0.84, 1.08, side * 0.72], [1.42, 0.24, side * 0.5], 0.13, 4, side), PALE, { limb: arm, scale: [1, 1, 1] });
    p.add(spike([0.96, 0.98, side * 0.74], [1.12, 1.36, side * 0.86], 0.075, 4, side + 2), ICE, { limb: arm });
    // Antlers of ice, two eyes a side.
    p.add(spike([0.76, 1.36, side * 0.12], [0.72, 1.86, side * 0.44], 0.062, 5, side), PALE);
    p.add(spike([0.75, 1.52, side * 0.22], [1, 1.76, side * 0.5], 0.042, 4, side), ICE);
    p.add(ball(0.036, 8), EYE, { at: [0.99, 1.26, side * 0.09] });
    p.add(ball(0.024, 7), EYE, { at: [0.95, 1.32, side * 0.14] });
    p.add(spike([0.88, 1.1, side * 0.1], [1.1, 0.92, side * 0.1], 0.035, 4, side), PALE);
  }
  p.add(limb([[0.5, 1.15, 0], [0.68, 1.26, 0], [0.8, 1.24, 0]], 0.2, 0.15, 9, 6), HIDE);
  p.add(ball(0.17, 14), HIDE, { at: [0.84, 1.24, 0], scale: [1.15, 0.95, 0.95] });
  p.add(spike([0.72, 1.4, 0], [1.08, 1.2, 0], 0.13, 5, 3), ICE);
  p.add(ball(0.08, 10), blue(2.2), { at: [0.95, 1.12, 0], scale: [0.8, 0.6, 1] });
  p.add(limb([[-0.75, 0.7, 0], [-1.1, 0.55, 0], [-1.4, 0.3, 0]], 0.2, 0.03, 8, 8), HIDE);
  for (let i = 0; i < 4; i++) p.add(spike([-0.86 - i * 0.14, 0.74 - i * 0.1, 0], [-1.02 - i * 0.15, 0.98 - i * 0.15, 0], 0.07 - i * 0.01, 4, i), i % 2 ? ICE : PALE);
  return p.build();
}

export const FROST_BODIES = { frostling, stalker, revenant, rimecaller, frostwing, glacier, warden };
