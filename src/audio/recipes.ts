import { BODY, type Chance, type Wave, bubbles, chance, drive, filter, finish, fm, glide, grains, growl, hit, make, mix, noise, ring, saw, shape, sine, swell } from "./synth";

/** Groups that are mixed together: `shot` steps aside when something `big` happens, `near` is the player's own work. */
export type Bus = "shot" | "body" | "big" | "near";

export interface Recipe {
  make: (r: Chance) => Wave;
  /** How many versions exist, against repetition. */
  versions: number;
  /** Loudness in decibels relative to the loudest effects. */
  level: number;
  bus: Bus;
  /** Shortest pause between two of its kind, in seconds. */
  gap: number;
  /** Highest frequencies that remain. */
  top?: number;
}

/* Layers shared by several sounds. */
const thump = (from: number, to: number, fall: number, dirt = 2) => drive(shape(sine(fall * 6, glide(from, to, fall * 0.35)), hit(fall, 0.002)), dirt);
const crack = (r: Chance, fall = 0.008, from = 1500) => shape(filter(noise(fall * 9, r), "high", from), hit(fall, 0.0004));
const air = (r: Chance, from: number, to: number, fall: number) => shape(filter(noise(fall * 6, r), "low", glide(from, to, fall * 0.6), 0.9), hit(fall));
const clank = (r: Chance, base: number, fall: number) => mix(fall * 6, [ring(fall * 6, base, BODY.steel, fall, r), 1], [crack(r, 0.003, 900), 0.5]);
const squelch = (r: Chance, from: number, to: number, fall: number) => {
  const wet = 18 + r() * 14;
  return shape(filter(noise(fall * 6, r), "band", (t) => glide(from, to, fall)(t) * (1 + 0.35 * Math.sin(t * wet * 6.3)), 4.5), hit(fall, 0.006));
};
const crunch = (r: Chance, low: number, high: number, fall: number) => drive(grains(fall * 7, (t) => 520 * Math.exp(-t / fall), low, high, 0.005, r), 2.5);
/** Brass-like, for signals. */
const horn = (r: Chance, freq: number, time: number, hold: number, open = 850) =>
  drive(
    shape(
      filter(
        mix(time, ...[0.994, 1, 1.007].map((d): [Wave, number] => [saw(time, freq * d, r()), 0.35]), [saw(time, freq / 2, r()), 0.3]),
        "low",
        (t) => 130 + open * swell(0.22, hold * 0.8, 0.4)(t),
        1.1,
      ),
      swell(0.1, hold, 0.35),
    ),
    2.4,
  );

/** A dying alien: shell breaks, the inside spills, the body falls. `s` is its size. */
const dying = (s: number) => (r: Chance) => {
  const v = 0.92 + r() * 0.16;
  const time = 0.35 + s * 0.45;
  return mix(
    time,
    [crunch(r, (520 / s) * v, 3200 / s, 0.035 + s * 0.03), 0.9],
    [squelch(r, 1500 / s, 240 / s, 0.06 + s * 0.05), 1.5, 0.012],
    [bubbles(time * 0.7, 3 + Math.round(s * 5), 180 / s, 620 / s, r), 0.35, 0.05],
    [thump((150 / s) * v, 44, 0.05 + s * 0.05), 0.75, 0.008],
    [shape(growl(time * 0.6, glide((640 / s) * v, 150 / s, 0.09), [700 / s, 1700 / s, 2600 / s], 58, r), hit(0.05 + s * 0.05, 0.008)), 0.5],
  );
};
const explosion = (r: Chance, s: number) =>
  mix(
    0.9 + s * 1.1,
    [crack(r, 0.016, 500), 1.3],
    [drive(air(r, 3400 / s, 110, 0.13 + 0.17 * s), 3.5), 1.1],
    [thump(120 / s, 31, 0.16 + 0.12 * s, 3), 0.95],
    [air(r, 210, 60, 0.35 * s), 1.4, 0.05],
    [grains(0.9, (t) => 75 * Math.exp(-t / 0.28), 260, 1900, 0.012, r), 0.3, 0.09],
  );

export const RECIPES = {
  // The player's own work comes first, so it is ready first.
  build: {
    versions: 3, level: -5, bus: "near", gap: 0.05,
    make: (r) =>
      mix(
        1.1,
        [shape(filter(noise(0.16, r), "band", 1700, 0.8), swell(0.03, 0.06, 0.02)), 0.35],
        [thump(135, 46, 0.1, 3), 0.9, 0.09],
        [crack(r, 0.007, 700), 1.1, 0.09],
        [clank(r, 205 * (0.95 + r() * 0.1), 0.14), 0.75, 0.09],
        [air(r, 1400, 180, 0.08), 0.6, 0.09],
        [clank(r, 590, 0.035), 0.4, 0.25]
      ),
  },
  upgrade: {
    versions: 2, level: -5, bus: "near", gap: 0.05,
    make: (r) =>
      mix(
        1.6,
        ...[0, 0.075, 0.15].map((at, i): [Wave, number, number] => [clank(r, 430 + i * 90, 0.025), 0.35, at]),
        [
          shape(
            filter(mix(0.5, [saw(0.5, (t) => 55 + t * 130), 0.5], [saw(0.5, (t) => 55.6 + t * 131), 0.5]), "low", (t) => 160 + t * t * 6500, 2),
            (t) => Math.min(1, t * 5) * (t < 0.42 ? 1 : Math.max(0, 1 - (t - 0.42) / 0.04))
          ),
          0.6,
        ],
        [thump(150, 50, 0.13, 3), 1, 0.42],
        [ring(1.1, 147, BODY.tube, 0.32, r), 0.6, 0.42],
        [clank(r, 294, 0.16), 0.5, 0.42],
      ),
  },
  sell: {
    versions: 2, level: -7, bus: "near", gap: 0.05,
    make: (r) =>
      mix(
        0.95,
        [clank(r, 520, 0.03), 0.6],
        [shape(filter(noise(0.35, r), "band", glide(2300, 700, 0.12), 0.8), swell(0.02, 0.1, 0.07)), 0.5, 0.03],
        [shape(filter(saw(0.4, glide(190, 48, 0.16)), "low", glide(1100, 200, 0.12)), swell(0.02, 0.12, 0.09)), 0.6, 0.04],
        [clank(r, 170, 0.12), 0.7, 0.33],
        [thump(100, 45, 0.07), 0.8, 0.33]
      ),
  },
  repair: {
    versions: 2, level: -8, bus: "near", gap: 0.1,
    make: (r) =>
      mix(
        0.9,
        ...[0, 0.2].map((at): [Wave, number, number] => [shape(filter(grains(0.16, 420, 1100, 4200, 0.003, r), "low", 5200), swell(0.01, 0.11, 0.02)), 0.8, at]),
        [clank(r, 260, 0.1), 0.8, 0.4],
        [thump(110, 52, 0.05), 0.6, 0.4]
      ),
  },
  wave: {
    versions: 1, level: -3, bus: "big", gap: 0.5,
    make: (r) => mix(3, [horn(r, 73.4, 2.9, 1.15), 0.8], [horn(r, 110, 2.7, 1), 0.4, 0.14], [thump(70, 34, 0.35, 2), 0.9], [air(r, 420, 90, 0.6), 0.4]),
  },
  leak: {
    versions: 1, level: -1, bus: "big", gap: 0.3,
    make: (r) =>
      mix(
        1.5,
        [thump(105, 33, 0.22, 3.5), 1.1],
        [drive(air(r, 900, 110, 0.12), 3), 0.6],
        ...[0.05, 0.36].map((at): [Wave, number, number] => [mix(0.4, [horn(r, 92.5, 0.4, 0.13, 1100), 0.6], [horn(r, 98, 0.4, 0.13, 1100), 0.6]), 0.75, at])
      ),
  },
  rail: {
    versions: 4, level: -10, bus: "shot", gap: 0.05, top: 7500,
    make: (r) => {
      const v = 0.94 + r() * 0.12;
      return mix(
        0.95,
        [crack(r, 0.007, 1400), 0.9],
        [drive(shape(fm(0.4, glide(1500 * v, 85, 0.022), 1.41, glide(5, 0.4, 0.05)), hit(0.055)), 2), 0.65],
        [thump(175 * v, 47, 0.085, 3), 1],
        [ring(0.9, 285 * v, BODY.steel, 0.13, r), 0.22],
        [air(r, 2300, 200, 0.12), 0.45],
      );
    },
  },
  launch: {
    versions: 3, level: -8, bus: "shot", gap: 0.07, top: 5000,
    make: (r) =>
      mix(
        0.9,
        [thump(150, 43, 0.12, 3.5), 0.9],
        [crack(r, 0.009, 600), 1.1],
        [ring(0.8, 88 * (0.95 + r() * 0.1), BODY.tube, 0.1, r), 0.55],
        [drive(air(r, 1100, 130, 0.09), 2.5), 0.7],
        [clank(r, 460, 0.03), 0.25, 0.012]
      ),
  },
  burst: {
    versions: 4, level: -11, bus: "shot", gap: 0.06, top: 7000,
    make: (r) =>
      mix(
        0.7,
        ...[0, 0.042 + r() * 0.012].flatMap((at): [Wave, number, number][] =>
          [[drive(air(r, 3200, 350, 0.028), 4), 0.8, at], [thump(210, 60, 0.045, 3), 0.75, at], [clank(r, 720 * (0.95 + r() * 0.1), 0.025), 0.2, at]]),
        [drive(air(r, 900, 160, 0.07), 2), 0.55, 0.12],
      ),
  },
  arc: {
    versions: 4, level: -13, bus: "shot", gap: 0.07, top: 5600,
    make: (r) => {
      // The arc strikes, breaks off and strikes again.
      let gate = 1;
      let left = 0;
      const flicker = make(0.5, () => {
        if (left-- <= 0) {
          gate = r() < 0.65 ? 0.5 + r() * 0.5 : 0.05;
          left = 90 + r() * 420;
        }
        return gate;
      });
      const buzz = filter(mix(0.5, [saw(0.5, 98 * (0.95 + r() * 0.1)), 0.6], [saw(0.5, 131), 0.4], [noise(0.5, r), 0.5]), "band", glide(2100, 700, 0.14), 1.1);
      for (let i = 0; i < buzz.length; i++) buzz[i] *= flicker[i];
      return mix(
        0.6,
        [crack(r, 0.004, 1600), 0.8],
        [drive(shape(buzz, hit(0.1, 0.002)), 3), 1],
        [grains(0.4, (t) => 700 * Math.exp(-t / 0.09), 900, 4200, 0.0025, r), 0.5],
        [thump(130, 55, 0.06, 2.5), 0.7]
      );
    },
  },
  spray: {
    versions: 3, level: -15, bus: "shot", gap: 0.09, top: 5200,
    make: (r) => {
      const slow = 9 + r() * 5;
      return mix(
        0.7,
        [shape(filter(noise(0.6, r), "band", (t) => 1150 + 380 * Math.sin(t * slow * 6.3), 0.9), swell(0.04, 0.17, 0.1)), 1],
        [shape(filter(noise(0.6, r), "low", 260, 1.5), swell(0.03, 0.2, 0.1)), 1.5],
        [bubbles(0.55, 13, 170, 760, r), 0.35],
      );
    },
  },
  frost: {
    versions: 3, level: -17, bus: "shot", gap: 0.3, top: 6000,
    make: (r) =>
      mix(
        1.2,
        [grains(0.8, (t) => 150 * Math.exp(-t / 0.2), 900, 3600, 0.012, r), 0.8],
        [ring(1.2, 620 * (0.95 + r() * 0.1), BODY.crystal, 0.16, r), 0.2],
        [shape(filter(noise(1, r), "band", glide(480, 1300, 0.4), 1.8), swell(0.12, 0.25, 0.2)), 0.7],
        [thump(95, 48, 0.09), 0.7]
      ),
  },
  // The Commander: heavy steps, short bursts, sheet metal.
  rifle: {
    versions: 5, level: -17, bus: "shot", gap: 0.05, top: 5000,
    make: (r) => {
      const v = 0.92 + r() * 0.16;
      return mix(
        0.42,
        ...[0, 0.07].flatMap((at): [Wave, number, number][] => [[thump(230 * v, 60, 0.035, 3), 0.9, at], [crack(r, 0.004, 1300), 0.6, at]]),
        [ring(0.35, 200 * v, BODY.tube, 0.05, r), 0.3]
      );
    },
  },
  flame: {
    versions: 4, level: -18, bus: "shot", gap: 0.18, top: 3400,
    make: (r) => {
      const v = 0.9 + r() * 0.2;
      return mix(
        0.8,
        [shape(filter(noise(0.75, r), "low", glide(1900 * v, 380, 0.22), 0.8), swell(0.05, 0.16, 0.24)), 1],
        [shape(filter(noise(0.75, r), "band", glide(260 * v, 120, 0.2), 1.4), swell(0.04, 0.2, 0.2)), 0.9],
        [grains(0.6, () => 70, 500, 1800, 0.005, r), 0.35]
      );
    },
  },
  baton: {
    versions: 4, level: -15, bus: "shot", gap: 0.07, top: 5000,
    make: (r) => {
      const v = 0.93 + r() * 0.14;
      return mix(
        0.5,
        [thump(170 * v, 48, 0.07, 2.8), 1],
        [crack(r, 0.005, 1500), 0.6],
        [drive(shape(fm(0.4, glide(180 * v, 80, 0.07), 1.41, glide(6, 1, 0.08)), hit(0.08)), 3), 0.7],
        [grains(0.4, (t) => 300 * Math.exp(-t / 0.09), 1200, 3400, 0.004, r), 0.35, 0.02]
      );
    },
  },
  chomp: {
    versions: 4, level: -19, bus: "shot", gap: 0.08, top: 4200,
    make: (r) => {
      const v = 0.9 + r() * 0.2;
      return mix(
        0.4,
        [thump(240 * v, 70, 0.03, 2.4), 0.8],
        [crack(r, 0.006, 1100), 0.5],
        [thump(200 * v, 60, 0.03, 2.4), 0.7, 0.06],
        [shape(filter(noise(0.35, r), "band", glide(900 * v, 420, 0.1), 2), hit(0.09)), 0.6, 0.05]
      );
    },
  },
  bulwark: {
    versions: 3, level: -21, bus: "body", gap: 0.25, top: 2600,
    make: (r) => {
      const v = 0.95 + r() * 0.1;
      return mix(0.9, [drive(shape(mix(0.85, [saw(0.85, 58 * v), 0.6], [saw(0.85, 87.4 * v), 0.4]), swell(0.08, 0.2, 0.28)), 1.8), 0.8], [thump(95, 42, 0.12), 0.7]);
    },
  },
  deploy: {
    versions: 3, level: -18, bus: "body", gap: 0.12, top: 3600,
    make: (r) => {
      const v = 0.94 + r() * 0.12;
      return mix(0.7, [air(r, 1500, 600, 0.12), 0.5], [thump(120 * v, 44, 0.09, 2.4), 1, 0.06], [ring(0.6, 150 * v, BODY.tube, 0.12, r), 0.4, 0.06], [thump(100 * v, 40, 0.08, 2.2), 0.8, 0.26]);
    },
  },
  wreck: {
    versions: 3, level: -13, bus: "body", gap: 0.1, top: 4200,
    make: (r) => {
      const v = 0.92 + r() * 0.16;
      return mix(
        1,
        [crack(r, 0.012, 1200), 0.7],
        [thump(130 * v, 36, 0.16, 3), 1],
        [shape(filter(noise(0.95, r), "low", glide(2200, 260, 0.2), 0.8), hit(0.22)), 0.7],
        [ring(0.8, 170 * v, BODY.tube, 0.16, r), 0.45, 0.03],
        [grains(0.8, (t) => 120 * Math.exp(-t / 0.25), 700, 2600, 0.008, r), 0.4, 0.08]
      );
    },
  },
  "acid-burst": {
    versions: 3, level: -14, bus: "body", gap: 0.1, top: 3800,
    make: (r) => {
      const v = 0.9 + r() * 0.2;
      return mix(
        1,
        [thump(150 * v, 40, 0.13, 2.6), 1],
        [crack(r, 0.01, 900), 0.5],
        [shape(filter(noise(0.95, r), "band", glide(1300 * v, 340, 0.24), 1.3), hit(0.26)), 0.8],
        [grains(0.9, (t) => 160 * Math.exp(-t / 0.3), 500, 1500, 0.012, r), 0.55, 0.06]
      );
    },
  },
  // The Grid Engineer: current and heat.
  pulse: {
    versions: 4, level: -15, bus: "shot", gap: 0.05, top: 5600,
    make: (r) => {
      const v = 0.93 + r() * 0.14;
      return mix(
        0.45,
        [crack(r, 0.003, 1700), 0.5],
        [drive(shape(fm(0.4, glide(420 * v, 120, 0.04), 2.01, glide(4, 0.4, 0.06)), hit(0.06)), 2.6), 0.8],
        [thump(190 * v, 50, 0.05, 2.6), 0.95],
        [ring(0.4, 310 * v, BODY.tube, 0.06, r), 0.25]
      );
    },
  },
  beam: {
    versions: 4, level: -20, bus: "shot", gap: 0.16, top: 3600,
    make: (r) => {
      const v = 0.95 + r() * 0.1;
      return mix(
        0.6,
        [drive(shape(mix(0.55, [saw(0.55, 74 * v), 0.6], [saw(0.55, 111.5 * v), 0.4]), swell(0.06, 0.2, 0.16)), 2.4), 0.8],
        [shape(filter(noise(0.55, r), "band", glide(1500, 700, 0.2), 1.2), swell(0.05, 0.2, 0.15)), 0.5],
        [grains(0.5, () => 60, 900, 3000, 0.003, r), 0.25]
      );
    },
  },
  relay: {
    versions: 4, level: -13, bus: "shot", gap: 0.09, top: 5400,
    make: (r) => {
      const v = 0.94 + r() * 0.12;
      return mix(
        0.75,
        [crack(r, 0.006, 1300), 0.7],
        [drive(shape(fm(0.5, glide(210 * v, 70, 0.09), 1.41, glide(7, 1.2, 0.12)), hit(0.12)), 3.4), 0.85],
        [thump(150, 40, 0.09, 2.6), 1],
        [grains(0.6, (t) => 420 * Math.exp(-t / 0.13), 1200, 3600, 0.004, r), 0.45, 0.04]
      );
    },
  },
  // The Drone Pilot: rotors and small weapons, heavy enough to belong to the rest.
  takeoff: {
    versions: 3, level: -19, bus: "body", gap: 0.12, top: 4200,
    make: (r) => {
      const v = 0.92 + r() * 0.16;
      return mix(
        0.9,
        [drive(shape(filter(mix(0.8, [saw(0.8, glide(62 * v, 148 * v, 0.2)), 0.6], [saw(0.8, glide(64 * v, 153 * v, 0.2)), 0.5]), "band", glide(420, 1300, 0.2), 1), swell(0.08, 0.15, 0.22)), 2), 0.8],
        [air(r, 700, 1800, 0.2), 0.35],
        [thump(110, 48, 0.05), 0.5]
      );
    },
  },
  strafe: {
    versions: 4, level: -17, bus: "shot", gap: 0.05, top: 5200,
    make: (r) => {
      const v = 0.93 + r() * 0.14;
      return mix(
        0.4,
        ...[0, 0.055, 0.11].flatMap((at): [Wave, number, number][] => [[thump(260 * v, 70, 0.025, 3), 0.7, at], [crack(r, 0.004, 1500), 0.5, at]]),
        [ring(0.3, 240 * v, BODY.tube, 0.04, r), 0.3]
      );
    },
  },
  drop: {
    versions: 3, level: -18, bus: "shot", gap: 0.08, top: 3800,
    make: (r) =>
      mix(0.5, [clank(r, 260 * (0.94 + r() * 0.12), 0.03), 0.6], [shape(filter(noise(0.4, r), "band", glide(1500, 500, 0.2), 2.4), swell(0.05, 0.1, 0.08)), 0.5], [thump(140, 60, 0.04), 0.6]),
  },
  clamp: {
    versions: 4, level: -15, bus: "shot", gap: 0.07, top: 5400,
    make: (r) => {
      const v = 0.94 + r() * 0.12;
      return mix(0.45, [crack(r, 0.004, 1500), 0.6], [drive(shape(fm(0.4, glide(330 * v, 110, 0.05), 1.51, glide(5, 0.8, 0.08)), hit(0.08)), 3), 0.8], [thump(170, 48, 0.05, 2.5), 0.9]);
    },
  },
  douse: {
    versions: 3, level: -17, bus: "shot", gap: 0.12, top: 4600,
    make: (r) => mix(0.7, [shape(filter(noise(0.7, r), "band", glide(1900, 620, 0.2), 0.9), swell(0.04, 0.16, 0.12)), 0.9], [bubbles(0.5, 7, 160, 620, r), 0.3, 0.08], [thump(120, 60, 0.03), 0.4]),
  },
  missile: {
    versions: 3, level: -12, bus: "shot", gap: 0.07, top: 5600,
    make: (r) => {
      const v = 0.94 + r() * 0.12;
      return mix(
        0.8,
        [shape(filter(noise(0.3, r), "band", glide(700, 2600, 0.09), 1.1), swell(0.05, 0.05, 0.05)), 0.6],
        [thump(190 * v, 46, 0.09, 3), 1, 0.07],
        [air(r, 1700, 260, 0.11), 0.6, 0.07],
        [grains(0.4, (t) => 500 * Math.exp(-t / 0.08), 600, 2600, 0.004, r), 0.4, 0.08]
      );
    },
  },
  tow: {
    versions: 2, level: -19, bus: "shot", gap: 0.4, top: 3400,
    make: (r) =>
      mix(
        1,
        [drive(shape(mix(0.9, [sine(0.9, glide(110, 82, 0.4)), 0.8], [sine(0.9, glide(166, 121, 0.4)), 0.4]), swell(0.12, 0.3, 0.22)), 2.2), 1],
        [shape(filter(noise(0.8, r), "band", glide(900, 380, 0.4), 2), swell(0.14, 0.2, 0.18)), 0.35]
      ),
  },
  // The Trapper: heavy machines, steel on steel.
  saw: {
    versions: 3, level: -11, bus: "shot", gap: 0.07, top: 6000,
    make: (r) => {
      const v = 0.94 + r() * 0.12;
      return mix(
        0.75,
        [clank(r, 240 * v, 0.05), 0.7],
        [
          drive(
            shape(filter(mix(0.6, [saw(0.6, glide(150 * v, 380 * v, 0.12)), 0.6], [saw(0.6, glide(152 * v, 391 * v, 0.12)), 0.5]), "band", glide(700, 1900, 0.1), 1.2), swell(0.02, 0.12, 0.12)),
            2
          ),
          0.6,
          0.02,
        ],
        [thump(150, 50, 0.06, 2.5), 0.8],
        [air(r, 1800, 300, 0.08), 0.35],
      );
    },
  },
  cut: {
    versions: 4, level: -16, bus: "body", gap: 0.06, top: 6000,
    make: (r) =>
      mix(
        0.45,
        [grains(0.3, (t) => 900 * Math.exp(-t / 0.06), 1200, 5200, 0.003, r), 0.8],
        [ring(0.4, 410 * (0.9 + r() * 0.2), BODY.steel, 0.04, r), 0.35],
        [squelch(r, 900, 260, 0.04), 0.8],
        [thump(130, 60, 0.03), 0.5]
      ),
  },
  lay: {
    versions: 3, level: -15, bus: "shot", gap: 0.09, top: 4800,
    make: (r) => mix(0.7, [thump(180, 62, 0.05, 2), 0.9], [air(r, 900, 220, 0.06), 0.5], [clank(r, 320 * (0.95 + r() * 0.1), 0.035), 0.6, 0.27], [thump(120, 58, 0.03), 0.6, 0.27]),
  },
  gate: {
    versions: 4, level: -14, bus: "shot", gap: 0.06, top: 5600,
    make: (r) => {
      const v = 0.93 + r() * 0.14;
      return mix(
        0.5,
        [crack(r, 0.005, 1300), 0.9],
        [drive(shape(fm(0.3, glide(520 * v, 90, 0.03), 2.02, glide(7, 0.6, 0.06)), hit(0.05)), 3), 0.7],
        [grains(0.25, (t) => 900 * Math.exp(-t / 0.05), 900, 3800, 0.002, r), 0.45],
        [thump(140, 52, 0.06, 3), 0.9],
      );
    },
  },
  vent: {
    versions: 3, level: -16, bus: "shot", gap: 0.12, top: 4600,
    make: (r) =>
      mix(
        1.1,
        [clank(r, 210, 0.04), 0.4],
        [shape(filter(noise(1, r), "band", glide(1500, 480, 0.25), 0.8), swell(0.05, 0.3, 0.18)), 1],
        [shape(filter(noise(1, r), "low", 240, 1.4), swell(0.05, 0.32, 0.18)), 1.5],
        [bubbles(0.8, 10, 120, 460, r), 0.3, 0.1]
      ),
  },
  harpoon: {
    versions: 3, level: -11, bus: "shot", gap: 0.07, top: 6000,
    make: (r) => {
      const v = 0.95 + r() * 0.1;
      return mix(
        0.9,
        [thump(230 * v, 58, 0.06, 3), 1],
        [ring(0.6, 118 * v, BODY.tube, 0.11, r), 0.6],
        [shape(filter(noise(0.4, r), "band", glide(2600, 900, 0.08), 1.3), hit(0.07, 0.004)), 0.6],
        ...[0.13, 0.17, 0.21, 0.25, 0.29].map((at, i): [Wave, number, number] => [clank(r, 520 - i * 30, 0.012), 0.22, at]),
      );
    },
  },
  pull: {
    versions: 2, level: -16, bus: "shot", gap: 0.35, top: 3600,
    make: (r) =>
      mix(
        1.3,
        [drive(shape(mix(1.2, [sine(1.2, glide(44, 88, 0.3)), 0.8], [sine(1.2, glide(66, 133, 0.3)), 0.4]), swell(0.28, 0.12, 0.2)), 2.2), 1],
        [shape(filter(noise(1, r), "band", glide(260, 1100, 0.3), 1.6), swell(0.3, 0.08, 0.12)), 0.5],
        [thump(92, 36, 0.14, 2), 0.8, 0.42],
      ),
  },
  blast: { versions: 4, level: -4, bus: "big", gap: 0.08, top: 6500, make: (r) => explosion(r, 0.85 + r() * 0.2) },
  spores: {
    versions: 3, level: -11, bus: "body", gap: 0.08, top: 4500,
    make: (r) => mix(0.8, [air(r, 1300, 170, 0.12), 0.9], [squelch(r, 900, 200, 0.08), 1.1], [thump(120, 45, 0.08), 0.7], [bubbles(0.5, 9, 130, 480, r), 0.45, 0.05]),
  },
  "death-small": { versions: 4, level: -13, bus: "body", gap: 0.05, make: dying(0.7) },
  "death-medium": { versions: 4, level: -9, bus: "body", gap: 0.05, make: dying(1.05) },
  "death-large": { versions: 3, level: -5, bus: "body", gap: 0.08, make: dying(1.7) },
  "death-boss": {
    versions: 1, level: 0, bus: "big", gap: 1,
    make: (r) =>
      mix(
        3.8,
        [shape(growl(2.4, glide(165, 38, 0.8), [340, 820, 1700], 27, r), swell(0.05, 1.1, 0.45)), 1.1],
        [dying(2.6)(r), 1.2, 0.5],
        [explosion(r, 1.6), 1, 1.35],
        [dying(2.2)(r), 1, 1.5],
        [bubbles(1.6, 26, 60, 330, r), 0.5, 1.8]
      ),
  },
  bite: {
    versions: 4, level: -12, bus: "body", gap: 0.11, top: 5500,
    make: (r) =>
      mix(
        0.45,
        ...[0, 0.075 + r() * 0.02].flatMap((at): [Wave, number, number][] => [[crunch(r, 500, 2400, 0.018), 0.8, at], [ring(0.3, 330 * (0.9 + r() * 0.2), BODY.steel, 0.035, r), 0.5, at]]),
        [thump(120, 60, 0.03), 0.5]
      ),
  },
  brood: {
    versions: 2, level: -8, bus: "body", gap: 0.3, top: 5000,
    make: (r) =>
      mix(
        1.1,
        ...[0, 0.13, 0.22, 0.37].map((at): [Wave, number, number] => [squelch(r, 700 + r() * 500, 160, 0.07), 1.2, at + r() * 0.03]),
        [bubbles(0.9, 16, 110, 420, r), 0.5],
        [thump(85, 40, 0.12), 0.8]
      ),
  },
  screech: {
    versions: 2, level: -3, bus: "big", gap: 0.5, top: 6500,
    make: (r) =>
      mix(
        1.9,
        [shape(growl(1.7, (t) => 240 + 330 * Math.sin(Math.min(1, t / 0.55) * 1.57) * Math.exp(-Math.max(0, t - 0.7) / 0.5), [760, 1650, 2700], 43, r), swell(0.05, 0.85, 0.22)), 1],
        [shape(growl(1.7, glide(120, 70, 0.6), [330, 900], 31, r), swell(0.04, 0.8, 0.25)), 0.8],
        [thump(90, 38, 0.2), 0.8],
      ),
  },
  phase: {
    versions: 1, level: -1, bus: "big", gap: 0.5, top: 5500,
    make: (r) =>
      mix(
        3,
        [shape(growl(2.6, (t) => 58 + 46 * Math.sin(Math.min(1, t / 1.5) * Math.PI), [290, 640, 1350], 21, r), swell(0.12, 1.4, 0.4)), 1.2],
        [explosion(r, 1.3), 0.7],
        [crunch(r, 240, 1500, 0.16), 0.6, 0.1]
      ),
  },
  "mine-ore": {
    versions: 4, level: -17, bus: "body", gap: 0.14, top: 6000,
    make: (r) =>
      mix(
        0.6,
        [ring(0.3, 260 * (0.9 + r() * 0.2), BODY.stone, 0.03, r), 1],
        [crunch(r, 700, 2600, 0.014), 0.5],
        [ring(0.6, 980 * (0.92 + r() * 0.16), BODY.crystal, 0.075, r), 0.3, 0.012],
        [thump(130, 65, 0.03), 0.5]
      ),
  },
  exhausted: {
    versions: 1, level: -9, bus: "body", gap: 0.3, top: 4500,
    make: (r) => mix(1.3, [grains(1.1, (t) => 85 * Math.exp(-t / 0.35), 170, 1100, 0.018, r), 0.8], [air(r, 500, 90, 0.25), 0.9], [ring(0.9, 105, BODY.steel, 0.16, r), 0.6]),
  },
  "drill-lost": {
    versions: 2, level: -2, bus: "big", gap: 0.2, top: 6000,
    make: (r) =>
      mix(
        2,
        [explosion(r, 0.75), 1],
        [clank(r, 148, 0.3), 0.8, 0.02],
        [shape(filter(fm(1, glide(240, 62, 0.4), 1.51, 2.5), "low", 1500), swell(0.05, 0.3, 0.2)), 0.4, 0.12],
        [clank(r, 330, 0.1), 0.4, 0.42],
        [clank(r, 240, 0.12), 0.35, 0.68]
      ),
  },
  "wave-clear": {
    versions: 1, level: -7, bus: "big", gap: 0.5, top: 5000,
    make: (r) =>
      mix(
        2.8, [thump(80, 37, 0.25), 0.9], [ring(2.6, 73.4, BODY.tube, 0.6, r), 0.7], [ring(2.6, 220, [1, 1.5, 2.01], 0.45, r), 0.3, 0.02],
        [horn(r, 146.8, 2.4, 0.6, 500), 0.3, 0.05], [air(r, 700, 120, 0.2), 0.5]
      ),
  },
  won: {
    versions: 1, level: -2, bus: "big", gap: 1, top: 6000,
    make: (r) =>
      mix(
        4.6,
        ...([[73.4, 0], [110, 0.38], [146.8, 0.76], [185, 0.78]] as const).map(([f, at]): [Wave, number, number] => [horn(r, f, 4.6 - at, 2.4 - at, 1100), 0.45, at]),
        [thump(80, 34, 0.35), 0.9],
        [thump(80, 34, 0.4), 1, 0.76],
        [clank(r, 146.8, 0.5), 0.35, 0.76]
      ),
  },
  lost: {
    versions: 1, level: -1, bus: "big", gap: 1, top: 5000,
    make: (r) =>
      mix(
        4.6,
        [explosion(r, 1.7), 1.1],
        [shape(filter(mix(3, [saw(3, glide(147, 28, 0.9)), 0.5], [saw(3, glide(148.5, 28.3, 0.9)), 0.5]), "low", glide(1300, 120, 0.7), 1.5), swell(0.05, 1.6, 0.5)), 0.8, 0.15],
        [horn(r, 55, 3.4, 1.7, 420), 0.7, 0.9],
        [horn(r, 65.4, 3.4, 1.7, 420), 0.35, 0.9]
      ),
  },
  // What a genome adds to the shots of a hybrid tower.
  chitin: { versions: 3, level: -18, bus: "shot", gap: 0.09, top: 5500, make: (r) => mix(0.3, [crunch(r, 600, 2300, 0.022), 1], [ring(0.3, 190, BODY.stone, 0.03, r), 0.6]) },
  spore: { versions: 3, level: -18, bus: "shot", gap: 0.09, top: 4500, make: (r) => mix(0.35, [squelch(r, 850, 210, 0.05), 1.2], [bubbles(0.3, 5, 180, 520, r), 0.6]) },
  synapse: {
    versions: 3, level: -19, bus: "shot", gap: 0.09, top: 5000,
    make: (r) => {
      const beat = 27 + r() * 12;
      return shape(fm(0.4, (t) => 330 + 120 * Math.sin(t * beat * 6.3), 0.5, glide(5, 1, 0.1)), hit(0.08, 0.012));
    },
  },
  // The Ember Rifts: burning, cracking, stone instead of flesh.
  "death-ember": {
    versions: 4, level: -12, bus: "body", gap: 0.05, top: 5500,
    make: (r) =>
      mix(0.8, [crunch(r, 420, 2100, 0.03), 0.9], [air(r, 1900, 160, 0.11), 0.9], [thump(140, 48, 0.07), 0.8], [grains(0.6, (t) => 160 * Math.exp(-t / 0.18), 500, 2600, 0.006, r), 0.45, 0.04]),
  },
  "death-slag": {
    versions: 3, level: -5, bus: "body", gap: 0.08, top: 5000,
    make: (r) =>
      mix(
        1.7,
        [thump(100, 34, 0.2, 3), 1.1],
        [crunch(r, 190, 1300, 0.14), 1],
        ...[0.09, 0.2, 0.34].map((at): [Wave, number, number] => [ring(0.4, 170 + r() * 90, BODY.stone, 0.06, r), 0.6, at + r() * 0.04]),
        [dying(1.5)(r), 0.6],
        [grains(1.2, (t) => 70 * Math.exp(-t / 0.4), 160, 1100, 0.016, r), 0.6, 0.1]
      ),
  },
  crust: {
    versions: 4, level: -16, bus: "body", gap: 0.09, top: 5000,
    make: (r) => mix(0.35, [ring(0.3, 240 * (0.88 + r() * 0.24), BODY.stone, 0.035, r), 1], [crunch(r, 500, 1900, 0.012), 0.6], [thump(120, 60, 0.03), 0.5]),
  },
  "crust-break": {
    versions: 3, level: -7, bus: "body", gap: 0.1, top: 5500,
    make: (r) =>
      mix(
        1.1,
        [crack(r, 0.012, 500), 1],
        [crunch(r, 260, 1800, 0.09), 1],
        [thump(115, 38, 0.13, 3), 1],
        [air(r, 1300, 120, 0.16), 0.7, 0.03],
        [grains(0.8, (t) => 90 * Math.exp(-t / 0.22), 240, 1500, 0.012, r), 0.5, 0.08]
      ),
  },
  flare: {
    versions: 3, level: -10, bus: "body", gap: 0.12, top: 5000,
    make: (r) =>
      mix(0.9, [drive(air(r, 1500, 150, 0.14), 2), 0.9], [thump(110, 42, 0.1), 0.8], [shape(filter(saw(0.7, glide(210, 44, 0.2)), "low", glide(1300, 160, 0.16)), swell(0.02, 0.24, 0.1)), 0.6, 0.03]),
  },
  pop: {
    versions: 4, level: -14, bus: "body", gap: 0.08, top: 4500,
    make: (r) => mix(0.5, [thump(150, 50, 0.07, 3), 1], [drive(air(r, 1500, 150, 0.06), 2.5), 0.8], [crack(r, 0.006, 600), 0.5]),
  },
  heat: {
    versions: 2, level: -2, bus: "big", gap: 0.5, top: 5500,
    make: (r) =>
      mix(
        2.4,
        [shape(filter(noise(2.2, r), "low", (t) => 180 + 1500 * Math.min(1, t / 0.35) * Math.exp(-Math.max(0, t - 0.35) / 0.35), 1.2), swell(0.3, 0.8, 0.35)), 1.3],
        [explosion(r, 1.2), 0.8, 0.3],
        [shape(growl(1.8, glide(95, 42, 0.7), [240, 610, 1300], 24, r), swell(0.1, 1, 0.3)), 0.8],
        [grains(1.6, (t) => 110 * Math.exp(-t / 0.5), 400, 2200, 0.008, r), 0.35, 0.4]
      ),
  },
  spared: {
    versions: 1, level: -1, bus: "big", gap: 1, top: 6000,
    make: (r) =>
      mix(3.4, [thump(80, 30, 0.4, 3), 1.1], [explosion(r, 1.1), 0.6], [horn(r, 73.4, 3.2, 1.3), 0.6, 0.06], [horn(r, 110, 3.1, 1.2), 0.5, 0.06], [ring(3, 293.7, BODY.crystal, 0.8, r), 0.3, 0.05]),
  },
  // The Hive: dry bone around wet flesh, nerves that hum.
  "death-bone": {
    versions: 4, level: -9, bus: "body", gap: 0.05, top: 5600,
    make: (r) =>
      mix(
        1.1, [crack(r, 0.014, 420), 0.8], [crunch(r, 300, 1700, 0.06), 1], [ring(0.3, 205 + r() * 60, BODY.stone, 0.04, r), 0.6, 0.02],
        [thump(110, 40, 0.1, 3), 0.9], [squelch(r, 900, 170, 0.13), 0.9, 0.05]
      ),
  },
  adapt: {
    versions: 2, level: -3, bus: "big", gap: 0.6, top: 5200,
    make: (r) =>
      mix(
        2.2,
        [shape(growl(1.8, (t) => 46 + 30 * Math.min(1, t / 0.9), [240, 520, 1100], 17, r), swell(0.25, 0.9, 0.35)), 1],
        [thump(74, 34, 0.24, 3), 0.9, 0.55],
        [ring(1.6, 146.8, BODY.crystal, 0.5, r), 0.35, 0.55],
        [squelch(r, 700, 130, 0.3), 0.6, 0.1]
      ),
  },
  barrier: {
    versions: 2, level: -5, bus: "big", gap: 0.15, top: 6000,
    make: (r) => mix(1.5, [thump(96, 38, 0.16, 3), 1], [crack(r, 0.01, 700), 0.6], [ring(1.3, 220, BODY.crystal, 0.35, r), 0.5], [air(r, 1500, 200, 0.14), 0.6, 0.02]),
  },
  // Ice breaks bright and brittle, a desert shell dry and dull.
  "death-ice": {
    versions: 4, level: -9, bus: "body", gap: 0.05, top: 6500,
    make: (r) =>
      mix(
        1.2,
        [crack(r, 0.012, 900), 0.9],
        [crunch(r, 420, 2600, 0.05), 0.8],
        ...[0.02, 0.07, 0.15, 0.26].map((at): [Wave, number, number] => [ring(0.5, 430 + r() * 520, BODY.crystal, 0.07, r), 0.28, at + r() * 0.03]),
        [thump(120, 42, 0.1, 3), 0.9],
        [squelch(r, 1000, 180, 0.1), 0.6, 0.03]
      ),
  },
  freeze: {
    versions: 3, level: -10, bus: "body", gap: 0.15, top: 6500,
    make: (r) =>
      mix(
        1.3,
        [grains(0.7, (t) => 60 + 260 * Math.min(1, t / 0.4), 700, 3200, 0.008, r), 0.9],
        [ring(1.1, 340 * (0.94 + r() * 0.12), BODY.crystal, 0.22, r), 0.35, 0.3],
        [thump(105, 40, 0.12, 3), 0.9, 0.32],
        [shape(filter(noise(0.7, r), "band", glide(1500, 420, 0.4), 1.6), swell(0.2, 0.2, 0.15)), 0.7]
      ),
  },
  leap: {
    versions: 3, level: -12, bus: "body", gap: 0.12, top: 5200,
    make: (r) =>
      mix(
        0.9,
        [shape(filter(noise(0.6, r), "band", glide(320, 1150, 0.2), 1.3), swell(0.08, 0.14, 0.14)), 1],
        [shape(growl(0.5, glide(210, 330, 0.12), [620, 1400], 40, r), hit(0.12, 0.02)), 0.7],
        [thump(125, 45, 0.08, 3), 0.9, 0.42]
      ),
  },
  blizzard: {
    versions: 2, level: -8, bus: "body", gap: 0.35, top: 6000,
    make: (r) =>
      mix(
        2.1,
        [shape(filter(noise(1.9, r), "band", (t) => 620 + 380 * Math.sin(t * 5.2), 2.2), swell(0.18, 0.9, 0.35)), 1.1],
        [grains(1.4, (t) => 160 * Math.exp(-t / 0.5), 900, 3400, 0.01, r), 0.6],
        [thump(84, 36, 0.2), 0.9],
        [ring(1.4, 262, BODY.crystal, 0.3, r), 0.22, 0.05]
      ),
  },
  sandstorm: {
    versions: 2, level: -8, bus: "body", gap: 0.35, top: 4200,
    make: (r) =>
      mix(
        2.1,
        [shape(filter(noise(1.9, r), "band", (t) => 380 + 200 * Math.sin(t * 4.1), 1.4), swell(0.22, 0.9, 0.38)), 1.2],
        [grains(1.7, (t) => 320 * swell(0.3, 0.7, 0.35)(t), 500, 1900, 0.006, r), 0.9],
        [thump(72, 32, 0.22), 0.9]
      ),
  },
  "death-shell": {
    versions: 4, level: -9, bus: "body", gap: 0.05, top: 4800,
    make: (r) =>
      mix(
        1.1,
        [crack(r, 0.01, 520), 0.8],
        [crunch(r, 240, 1500, 0.055), 1],
        [ring(0.25, 260 + r() * 80, BODY.stone, 0.03, r), 0.6, 0.01],
        [grains(0.8, (t) => 260 * Math.exp(-t / 0.2), 350, 1500, 0.006, r), 0.7, 0.06],
        [thump(112, 40, 0.1, 3), 0.9],
        [squelch(r, 850, 170, 0.1), 0.6, 0.03]
      ),
  },
} satisfies Record<string, Recipe>;

export type SoundId = keyof typeof RECIPES;
export const SOUND_IDS = Object.keys(RECIPES) as SoundId[];

/** One finished version of a sound. The same id and version always give the same samples. */
export function render(id: SoundId, version = 0): Wave {
  const recipe: Recipe = RECIPES[id];
  return finish(recipe.make(chance(SOUND_IDS.indexOf(id) * 97 + version * 7919 + 13)), recipe.top);
}
