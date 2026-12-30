import { BONE, FLESH } from "../palette";
import { type Finish, Parts, ball, limb, slab } from "../surface";
import { hue, jointed, spike, walk } from "./kit";

/** The ember's swarm and its drill eater, the hive's swarm and its armored walker. */
const CHAR: Finish = { color: 0x2b1f1d, rough: 0.8, skin: "chitin" };
const SLAG: Finish = { color: 0x5a443b, rough: 0.82, skin: "chitin" };
const hot = (glow = 1.6) => hue(0xff5a1c, glow);
const SPARK = hue(0xffc24a, 2.6);
const PALE: Finish = { color: 0xb8a593, rough: 0.46, skin: "chitin" };
const RAW: Finish = { ...FLESH, color: 0x9a4450 };

/** Few faces, because they come by the dozen: a live coal on legs. */
function sparkmite() {
  const p = new Parts();
  for (const side of [-1, 1])
    for (const x of [0.06, -0.05])
      p.add(limb([[x, 0.08, side * 0.03], [x * 1.5, 0.12, side * 0.1], [x * 2, 0, side * 0.13]], 0.013, 0.003, 3, 3), CHAR, { limb: walk(x > 0 ? 0 : 1, side, 0.35, 0.02, 0.1) });
  p.add(ball(0.06, 8), CHAR, { at: [0.05, 0.09, 0], scale: [1.3, 0.8, 0.9] });
  p.add(ball(0.065, 8), hot(2), { at: [-0.06, 0.11, 0], scale: [1.1, 1, 0.95] });
  for (const a of [-0.5, 0.3]) p.add(spike([-0.05, 0.14, a * 0.05], [-0.13, 0.24, a * 0.1], 0.02, 3, a), CHAR);
  for (const side of [-1, 1]) p.add(ball(0.013, 5), SPARK, { at: [0.12, 0.1, side * 0.022] });
  return p.build();
}

/** All mouth: it chews through drills with jaws of glowing slag. */
function magmaw() {
  const p = new Parts();
  for (const side of [-1, 1])
    [0.08, -0.12, -0.3].forEach((x, i) => jointed(p, [[x, 0.22, side * 0.13], [x * 1.15, 0.32, side * 0.32], [x * 1.4 - 0.02, 0, side * 0.38]], 0.055, CHAR, walk(i, side, 0.8, 0.14, 0.34), SLAG));
  p.add(ball(0.25, 16), CHAR, { at: [-0.12, 0.26, 0], scale: [1.3, 0.8, 1] });
  p.add(ball(0.23, 14), hot(1.2), { at: [-0.12, 0.31, 0], scale: [1.25, 0.8, 0.95] });
  for (let i = 0; i < 4; i++) p.add(ball(0.25 - i * 0.02, 11), i % 2 ? SLAG : CHAR, { at: [0.02 - i * 0.12, 0.32 - i * 0.012, 0], scale: [0.3, 0.85, 1], rot: [0, 0, 0.3] });
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) p.add(spike([-0.02 - i * 0.11, 0.47 - i * 0.02, side * 0.09], [-0.1 - i * 0.12, 0.6 - i * 0.03, side * 0.17], 0.035, 4, i), SLAG);
  // The furnace of a throat between two jaws as long as its body.
  p.add(ball(0.2, 14), SLAG, { at: [0.2, 0.32, 0], scale: [1, 0.85, 1.1] });
  p.add(ball(0.15, 12), hot(2.2), { at: [0.3, 0.27, 0], scale: [0.8, 0.8, 1.05] });
  for (const side of [-1, 1]) {
    p.add(
      limb([[0.2, 0.26, side * 0.2], [0.44, 0.24, side * 0.27], [0.62, 0.22, side * 0.15], [0.66, 0.2, side * 0.03]], 0.075, 0.014, 7, 9),
      SLAG,
      { limb: (v) => [0, 0, 0, side * 0.3 * Math.max(0, v.x - 0.2)] }
    );
    for (const x of [0.42, 0.52, 0.6])
      p.add(
        spike([x, 0.24, side * (0.24 - (x - 0.42) * 0.7)], [x + 0.03, 0.25, side * (0.13 - (x - 0.42) * 0.5)], 0.02, 3, x),
        hot(2),
        { limb: (v) => [0, 0, 0, side * 0.3 * Math.max(0, v.x - 0.2)] }
      );
    p.add(ball(0.022, 6), SPARK, { at: [0.33, 0.45, side * 0.1] });
  }
  return p.build();
}

/** A soft grub that comes in dozens. */
function larva() {
  const p = new Parts();
  for (let i = 0; i < 4; i++)
    p.add(
      ball(0.066 - i * 0.008, 8),
      i === 1 ? hue(0xffc890, 0.8) : { ...PALE, color: 0xd8c0aa },
      { at: [0.06 - i * 0.066, 0.075 + (i % 2) * 0.012, 0], scale: [0.85, 0.95, 1.05], limb: () => [i * 1.6, 0.02, 0.05, 0] }
    );
  for (const side of [-1, 1]) {
    for (const x of [0.05, -0.04])
      p.add(limb([[x, 0.06, side * 0.04], [x + 0.01, 0.05, side * 0.09], [x + 0.02, 0, side * 0.11]], 0.012, 0.004, 3, 3), RAW, { limb: walk(x > 0 ? 0 : 1, side, 0.3, 0.02, 0.09) });
    p.add(limb([[0.1, 0.06, side * 0.02], [0.16, 0.055, side * 0.045], [0.19, 0.05, side * 0.01]], 0.013, 0.002, 4, 4), BONE);
    p.add(ball(0.012, 5), hue(0xff5a4a, 2.4), { at: [0.105, 0.1, side * 0.028] });
  }
  return p.build();
}

/** A wall of ribs on four legs; the more it loses, the closer they shut. */
function boneguard() {
  const p = new Parts();
  for (const side of [-1, 1])
    [0.24, -0.24].forEach((x, i) => jointed(p, [[x, 0.32, side * 0.16], [x * 1.2, 0.42, side * 0.36], [x * 1.35, 0, side * 0.42]], 0.085, RAW, walk(i, side, 0.8, 0.18, 0.38), PALE));
  p.add(ball(0.28, 16), RAW, { at: [-0.02, 0.32, 0], scale: [1.4, 0.8, 0.95] });
  p.add(ball(0.2, 12), hue(0xffc890, 0.9), { at: [-0.02, 0.38, 0], scale: [1.8, 0.75, 1] });
  // Broad ribs from the spine down both flanks.
  for (let i = 0; i < 6; i++) {
    const x = 0.32 - i * 0.135;
    const wide = 0.33 - Math.abs(i - 2) * 0.03;
    for (const side of [-1, 1])
      p.add(
        limb([[x, 0.63 - Math.abs(i - 2) * 0.03, side * 0.03], [x - 0.02, 0.55, side * wide * 0.8], [x + 0.01, 0.32, side * wide * 1.08], [x + 0.05, 0.15, side * wide * 0.8]], 0.066, 0.02, 6, 9),
        i % 2 ? PALE : BONE
      );
    p.add(spike([x, 0.6 - Math.abs(i - 2) * 0.03, 0], [x - 0.09, 0.78 - Math.abs(i - 2) * 0.045, 0], 0.045, 4, i), BONE);
  }
  // A shield of a brow above small eyes.
  p.add(ball(0.13, 12), RAW, { at: [0.42, 0.33, 0], scale: [1.1, 0.85, 1.05] });
  p.add(slab([[-0.12, -0.02], [0.06, -0.14], [0.13, -0.1], [0.05, 0.08], [-0.1, 0.12]], 0.36, 0.03), PALE, { at: [0.5, 0.42, 0] });
  for (const side of [-1, 1]) {
    p.add(ball(0.02, 6), hue(0xff5a4a, 2.6), { at: [0.55, 0.3, side * 0.07] });
    p.add(spike([0.5, 0.48, side * 0.15], [0.68, 0.62, side * 0.24], 0.04, 4, side), BONE);
    p.add(limb([[0.48, 0.24, side * 0.07], [0.6, 0.19, side * 0.09], [0.65, 0.2, side * 0.02]], 0.028, 0.004, 5, 6), BONE, { limb: (v) => [0, 0, 0, side * 0.2 * Math.max(0, v.x - 0.48)] });
  }
  return p.build();
}

export const EXTRA_BODIES = { sparkmite, magmaw, larva, boneguard };
