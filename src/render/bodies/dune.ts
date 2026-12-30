import { FLESH } from "../palette";
import { type Finish, Parts, ball, limb, ring, turned } from "../surface";
import { type Weights, hue, jointed, spike, walk } from "./kit";

/** Everything from the dunes is polished bronze and dry leather with violet light in its joints. */
const BRONZE: Finish = { color: 0xb8863c, metal: 0.62, rough: 0.34, skin: "chitin" };
const DARK: Finish = { color: 0x5c4022, metal: 0.4, rough: 0.42, skin: "chitin" };
const HIDE: Finish = { ...FLESH, color: 0x6b4630, rough: 0.6 };
const HORN: Finish = { color: 0xe0c79a, rough: 0.45, skin: "chitin" };
const STONE: Finish = { color: 0xb08a5a, rough: 0.85, skin: "rock", grain: 1.6 };
const glow = (power = 1.7) => hue(0xb040ff, power);
const EYE = hue(0xe0a8ff, 2.5);

/** Long legs, a small body and a sting held high. */
function sandling() {
  const p = new Parts();
  for (const side of [-1, 1])
    [0.1, 0, -0.11].forEach((x, i) => jointed(p, [[x, 0.15, side * 0.05], [x * 1.4, 0.27, side * 0.16], [x * 2.1, 0, side * 0.24]], 0.024, DARK, walk(i, side, 0.6, 0.04, 0.2)));
  p.add(ball(0.09, 10), BRONZE, { at: [0.03, 0.16, 0], scale: [1.6, 0.75, 0.95] });
  p.add(ball(0.07, 8), glow(1.2), { at: [-0.08, 0.17, 0], scale: [1.2, 0.8, 0.9] });
  for (let i = 0; i < 3; i++) p.add(ball(0.09, 9), i % 2 ? DARK : BRONZE, { at: [0.09 - i * 0.075, 0.185, 0], scale: [0.5, 0.72, 1 - i * 0.08], rot: [0, 0, 0.3] });
  p.add(limb([[-0.13, 0.17, 0], [-0.27, 0.24, 0], [-0.26, 0.4, 0], [-0.13, 0.45, 0]], 0.036, 0.018, 6, 8), DARK);
  p.add(ball(0.034, 7), glow(2), { at: [-0.12, 0.455, 0] });
  p.add(spike([-0.1, 0.45, 0], [0.01, 0.38, 0], 0.018, 4, 1), HORN);
  for (const side of [-1, 1]) {
    p.add(ball(0.016, 5), EYE, { at: [0.17, 0.185, side * 0.035] });
    p.add(limb([[0.14, 0.13, side * 0.05], [0.24, 0.12, side * 0.1], [0.3, 0.11, side * 0.03]], 0.02, 0.003, 5, 5), HORN, { limb: (v) => [0, 0, 0, side * 0.2 * Math.max(0, v.x - 0.14)] });
  }
  return p.build();
}

/** A walking boulder: whatever hits it takes only a chip off. */
function scarab() {
  const p = new Parts();
  for (const side of [-1, 1])
    [0.2, 0, -0.2].forEach((x, i) => jointed(p, [[x, 0.18, side * 0.18], [x * 1.3, 0.25, side * 0.38], [x * 1.6, 0, side * 0.44]], 0.052, DARK, walk(i, side, 0.75, 0.2, 0.42), BRONZE));
  p.add(ball(0.3, 18), DARK, { at: [0, 0.2, 0], scale: [1.18, 0.5, 1.02] });
  p.add(ball(0.3, 16), glow(1.3), { at: [-0.02, 0.21, 0], scale: [1.05, 0.62, 0.72] });
  // Two halves of a stone dome with a seam of light, in ridges.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = 0.17 - i * 0.125;
      const wide = [0.24, 0.29, 0.28, 0.2][i];
      p.add(ball(1, 12), i % 2 ? STONE : { ...STONE, color: 0x93693e }, { at: [x, 0.25, side * 0.135], scale: [0.125, wide * 0.92, wide * 0.52], rot: [side * 0.24, 0, 0.1] });
    }
    p.add(ball(0.02, 6), EYE, { at: [0.41, 0.245, side * 0.07] });
    p.add(limb([[0.38, 0.17, side * 0.08], [0.52, 0.16, side * 0.13], [0.6, 0.17, side * 0.04]], 0.035, 0.005, 6, 6), HORN, { limb: (v) => [0, 0, 0, side * 0.18 * Math.max(0, v.x - 0.38)] });
  }
  p.add(ball(0.13, 12), BRONZE, { at: [0.33, 0.21, 0], scale: [1, 0.75, 1.15] });
  // A forked horn.
  p.add(limb([[0.36, 0.3, 0], [0.48, 0.42, 0], [0.58, 0.58, 0]], 0.05, 0.026, 7, 7), BRONZE);
  for (const side of [-1, 1]) p.add(spike([0.56, 0.55, 0], [0.66, 0.72, side * 0.12], 0.03, 4, side), HORN);
  return p.build();
}

/** Built to jump: hind legs higher than its back, wings folded over it. */
function locust() {
  const p = new Parts();
  const air: Weights = (v) => [0, 0, 0.26 * Math.max(0, Math.abs(v.z) - 0.07), 0];
  for (const side of [-1, 1]) {
    [0.2, 0.06].forEach((x, i) => jointed(p, [[x, 0.24, side * 0.07], [x + 0.04, 0.3, side * 0.18], [x + 0.1 - i * 0.04, 0, side * 0.22]], 0.026, DARK, walk(i, side, 0.7, 0.05, 0.18)));
    const hind = walk(2, side, 0.8, 0.08, 0.22);
    p.add(limb([[-0.06, 0.25, side * 0.09], [-0.22, 0.42, side * 0.19], [-0.36, 0.56, side * 0.2]], 0.075, 0.026, 7, 7), BRONZE, { limb: hind });
    p.add(ball(0.035, 7), glow(1.8), { at: [-0.36, 0.56, side * 0.2], limb: hind });
    p.add(limb([[-0.36, 0.56, side * 0.2], [-0.28, 0.28, side * 0.23], [-0.2, 0, side * 0.24]], 0.024, 0.01, 5, 6), DARK, { limb: hind });
    // Long wings, half open.
    for (let i = 0; i < 3; i++)
      p.add(
        limb([[0.1, 0.34, side * 0.05], [-0.18 - i * 0.03, 0.39 - i * 0.015, side * (0.1 + i * 0.07)], [-0.56 + i * 0.09, 0.34 - i * 0.02, side * (0.12 + i * 0.12)]], 0.06, 0.016, 5, 7),
        i ? { color: 0xc89a6a, rough: 0.35 } : BRONZE,
        { limb: air, scale: [1, 1, 1] }
      );
  }
  p.add(ball(0.11, 12), BRONZE, { at: [0.12, 0.27, 0], scale: [1.5, 0.95, 0.9] });
  for (let i = 0; i < 5; i++) p.add(ball(0.095 - i * 0.009, 9), i % 2 ? HIDE : DARK, { at: [-0.04 - i * 0.095, 0.25 - i * 0.012, 0], scale: [0.72, 0.95, 0.9] });
  p.add(ball(0.05, 8), glow(1.5), { at: [-0.02, 0.19, 0], scale: [3, 0.6, 0.8] });
  p.add(ball(0.085, 11), BRONZE, { at: [0.3, 0.29, 0], scale: [0.95, 1.25, 0.95], rot: [0, 0, 0.3] });
  for (const side of [-1, 1]) {
    p.add(ball(0.034, 8), EYE, { at: [0.32, 0.345, side * 0.066], scale: [0.8, 1.2, 0.7] });
    p.add(limb([[0.33, 0.38, side * 0.03], [0.46, 0.5, side * 0.09], [0.62, 0.5, side * 0.15]], 0.01, 0.003, 4, 7), DARK);
  }
  return p.build();
}

/** Funnels on its back blow sand into the air. */
function dustcaller() {
  const p = new Parts();
  for (const side of [-1, 1])
    [0.17, 0, -0.18].forEach((x, i) => jointed(p, [[x, 0.22, side * 0.12], [x * 1.4, 0.34, side * 0.3], [x * 1.9, 0, side * 0.36]], 0.042, DARK, walk(i, side, 0.75, 0.12, 0.32)));
  p.add(ball(0.21, 16), HIDE, { at: [0, 0.27, 0], scale: [1.3, 0.75, 1.05] });
  p.add(ball(0.2, 14), glow(1), { at: [-0.02, 0.32, 0], scale: [1.2, 0.65, 0.95] });
  const funnel: [number, number][] = [[0.055, 0], [0.05, 0.12], [0.085, 0.24], [0.13, 0.31], [0.11, 0.31], [0.06, 0.2], [0, 0.17]];
  ([[0, 0, 1.35, 0], [0.17, 0.1, 0.85, 1], [0.1, -0.16, 0.95, 2], [-0.17, 0.12, 1, 3], [-0.19, -0.1, 0.85, 4]] as const).forEach(([x, z, s, i]) => {
    const lean: [number, number, number] = [z * 1.7, 0, -x * 1.7];
    p.add(turned(funnel, 11), i % 2 ? BRONZE : DARK, { at: [x, 0.36, z], scale: s, rot: lean });
    p.add(ball(0.055, 8), glow(2), { at: [x * 1.45, 0.36 + 0.22 * s, z * 1.45], scale: s });
  });
  p.add(ball(0.11, 12), BRONZE, { at: [0.3, 0.27, 0], scale: [1.1, 0.85, 1.05] });
  for (const side of [-1, 1]) {
    p.add(ball(0.02, 6), EYE, { at: [0.395, 0.3, side * 0.05] });
    p.add(limb([[0.36, 0.22, side * 0.05], [0.46, 0.14, side * 0.08], [0.5, 0.05, side * 0.06]], 0.026, 0.006, 5, 6), HIDE);
  }
  return p.build();
}

/** A flat ray that glides on hot air, with a tail like a whip. */
function skimmer() {
  const p = new Parts();
  const beat = (v: { z: number }): [number, number, number, number] => [0, 0, 0.38 * Math.max(0, Math.abs(v.z) - 0.08), 0];
  p.add(ball(0.13, 14), BRONZE, { at: [0.04, 0.02, 0], scale: [2, 0.55, 0.95] });
  p.add(ball(0.1, 12), glow(1.6), { at: [0, -0.03, 0], scale: [1.9, 0.5, 0.8] });
  for (const side of [-1, 1]) {
    p.add(limb([[0.24, 0.02, side * 0.05], [0.2, 0.04, side * 0.3], [-0.08, 0.02, side * 0.62], [-0.22, 0, side * 0.68]], 0.036, 0.006, 6, 11), BRONZE, { limb: beat });
    for (let i = 0; i < 5; i++) {
      const t = i / 5;
      p.add(ball(1, 8), i % 2 ? HIDE : { ...HIDE, color: 0x9a6a44 }, { at: [0.05 - t * 0.12, 0.012, side * (0.13 + t * 0.44)], scale: [0.2 - t * 0.11, 0.012, 0.075], limb: beat });
      p.add(limb([[0.18 - t * 0.2, 0.025, side * (0.13 + t * 0.44)], [-0.12 - t * 0.12, 0.012, side * (0.17 + t * 0.46)]], 0.014, 0.004, 4, 4), DARK, { limb: beat });
    }
    p.add(ball(0.018, 6), EYE, { at: [0.27, 0.05, side * 0.06] });
    p.add(spike([0.26, 0.01, side * 0.07], [0.44, 0, side * 0.1], 0.026, 4, side), HORN);
  }
  p.add(limb([[-0.2, 0.01, 0], [-0.46, 0.03, 0], [-0.72, 0, 0], [-0.92, 0.05, 0]], 0.035, 0.006, 5, 10), DARK);
  p.add(spike([-0.88, 0.04, 0], [-1.04, 0.07, 0], 0.028, 4, 1), glow(1.6));
  return p.build();
}

/** Shovels for claws and a wedge for a head: it swims through sand. */
function delver() {
  const p = new Parts();
  for (const side of [-1, 1]) {
    [-0.08, -0.26].forEach((x, i) => jointed(p, [[x, 0.2, side * 0.14], [x - 0.02, 0.27, side * 0.3], [x - 0.08, 0, side * 0.36]], 0.05, DARK, walk(i + 1, side, 0.75, 0.16, 0.34)));
    const dig = walk(0, side, 1.1, 0.14, 0.34);
    p.add(limb([[0.18, 0.24, side * 0.14], [0.26, 0.34, side * 0.32], [0.42, 0.26, side * 0.36]], 0.08, 0.075, 7, 7), BRONZE, { limb: dig });
    for (const k of [-1, 0, 1]) p.add(spike([0.4, 0.24, side * 0.36 + k * 0.045], [0.68, 0.05, side * 0.34 + k * 0.1], 0.045, 4, k), HORN, { limb: dig });
  }
  p.add(ball(0.24, 16), HIDE, { at: [-0.04, 0.23, 0], scale: [1.45, 0.72, 0.95] });
  // Overlapping plates, each with a rim of light.
  for (let i = 0; i < 5; i++) {
    const x = 0.2 - i * 0.13;
    const r = [0.23, 0.26, 0.25, 0.21, 0.15][i];
    p.add(ball(r, 13), i % 2 ? DARK : BRONZE, { at: [x, 0.25, 0], scale: [0.52, 0.86, 1.02], rot: [0, 0, 0.4] });
    if (i < 4) p.add(ball(r * 0.97, 11), glow(1.3), { at: [x - 0.055, 0.245, 0], scale: [0.4, 0.82, 0.97], rot: [0, 0, 0.4] });
  }
  p.add(spike([0.22, 0.26, 0], [0.62, 0.17, 0], 0.17, 6, 2), BRONZE);
  for (const side of [-1, 1]) p.add(ball(0.02, 6), EYE, { at: [0.36, 0.33, side * 0.09] });
  p.add(limb([[-0.4, 0.22, 0], [-0.56, 0.2, 0], [-0.68, 0.1, 0]], 0.08, 0.01, 6, 6), DARK);
  return p.build();
}

/** The boss of the dunes: a worm as thick as a tower, its front half out of the ground, its maw a ring of teeth. */
function sandworm() {
  const p = new Parts();
  const heave: Weights = (v) => [v.x * 2.4, 0, 0.1 * Math.max(0, v.y), 0];
  // From the hump behind over a dip to the raised head: centre and thickness of every segment.
  const steps = 15;
  const way = (t: number): [number, number, number] => {
    const x = -1.25 + t * 2.05;
    const y = t < 0.4 ? 0.36 * Math.sin((t / 0.4) * Math.PI) - 0.12 : 1.18 * Math.sin(Math.min(1, (t - 0.4) / 0.55) * 1.57) - 0.12;
    return [x, y, 0.05 * Math.sin(t * 7)];
  };
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, y, z] = way(t);
    const [x1, y1] = way(Math.min(1, t + 0.04));
    const [x0, y0] = way(Math.max(0, t - 0.04));
    const tilt = Math.atan2(y1 - y0, x1 - x0);
    const r = 0.27 + 0.13 * t;
    p.add(ball(r, 18), i % 2 ? DARK : BRONZE, { at: [x, y, z], scale: [0.46, 1, 1.04], rot: [0, 0, tilt], limb: heave });
    p.add(ball(r * 0.95, 16), glow(1.25), { at: [x + Math.cos(tilt) * 0.075, y + Math.sin(tilt) * 0.075, z], scale: [0.3, 0.97, 1], rot: [0, 0, tilt], limb: heave });
    // Spines along the back, short feet along the flanks.
    if (i % 2 === 0)
      p.add(spike([x - Math.sin(tilt) * r * 0.9, y + Math.cos(tilt) * r * 0.9, z], [x - Math.sin(tilt) * r * 1.5 - 0.14, y + Math.cos(tilt) * r * 1.55, z], 0.075, 4, i), HORN, { limb: heave });
    for (const side of [-1, 1]) p.add(spike([x, y - 0.05, side * r * 0.95], [x - 0.12, y - 0.18, side * (r + 0.2)], 0.05, 4, i + side), i % 2 ? HORN : BRONZE, { limb: heave });
  }
  // The head: four jaws around a throat full of light.
  const [hx, hy] = [0.86, 1.02];
  p.add(ball(0.42, 20), BRONZE, { at: [hx, hy, 0], scale: [0.72, 1, 1.02], rot: [0, 0, -0.35] });
  p.add(ball(0.3, 18), glow(1.9), { at: [hx + 0.19, hy - 0.07, 0], scale: [0.55, 1, 1], rot: [0, 0, -0.35] });
  p.add(ring(0.33, 0.075, 24), HIDE, { at: [hx + 0.24, hy - 0.09, 0], rot: [0, 0, 1.22] });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (r: number, out: number): [number, number, number] => [hx + 0.26 + out + c * r * 0.34, hy - 0.09 + c * r * 0.94 - out * 0.36, s * r];
    p.add(spike(at(0.31, 0), at(0.15, 0.15), 0.036, 4, i), HORN);
  }
  for (let i = 0; i < 4; i++) {
    const a = 0.785 + i * 1.571;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const jaw: Weights = (v) => [0, 0, 0, s * 0.22 * Math.max(0, v.x - hx - 0.2)];
    p.add(
      limb([[hx + 0.05 + c * 0.12, hy + c * 0.36, s * 0.38], [hx + 0.42 + c * 0.1, hy - 0.12 + c * 0.44, s * 0.46], [hx + 0.72, hy - 0.26 + c * 0.2, s * 0.2]], 0.12, 0.012, 7, 9),
      i % 2 ? DARK : BRONZE,
      { limb: jaw }
    );
  }
  for (const side of [-1, 1]) for (const [dx, dy, dz, r] of [[0.12, 0.34, 0.2, 0.04], [0.2, 0.25, 0.3, 0.03], [0.03, 0.27, 0.33, 0.026]]) p.add(ball(r, 8), EYE, { at: [hx + dx, hy + dy, side * dz] });
  return p.build();
}

export const DUNE_BODIES = { sandling, scarab, locust, dustcaller, skimmer, delver, sandworm };
