import { Vector3 } from "three";
import type { Biome } from "../sim/types";

/** Where the sun stands: low, so everything throws a long shadow. */
export const SUN = new Vector3(-10, 11.5, -7.5);

type Pair = [dark: number, light: number];

/** Everything that makes a landscape: light, ground, air and what the swarm's way turns into. The colony's machines look the same everywhere. */
export interface BiomeLook {
  haze: number;
  fog: number;
  sun: { color: number; power: number };
  rim: { color: number; power: number };
  sky: { above: number; below: number; power: number };
  /** Reflections: horizon, height and the bright spot of the sun. */
  dome: { horizon: number; zenith: number; glare: number };
  /** Ground colours: bare soil, floor plates, what grows or crusts over them, and rock faces. */
  soil: Pair;
  slab: Pair;
  cover: Pair;
  rock: Pair;
  /** Share of molten rock in the ground's cracks. */
  lava: number;
  /** The swarm's way: its ground, the light in its veins, and the share of broken crust instead of slime.
   * A crust that is not burnt: how rough it is, what colour the ground beside it takes, and the light where it gapes widest. */
  creep: { ground: Pair; vein: number; crust: number; shine: number; plates?: { rough: number; hem: number; core: number } };
  /** Snow or sand that lies over everything: how much, and how high the wind has rippled it. */
  drift?: { color: Pair; share: number; ripple: number };
  /** Standing water is frozen. */
  frozen?: true;
  /** Share of standing water, and of patches of light under the canopy. */
  wet: number;
  canopy: number;
  /** Mist: colour, thickness, height, and how much of it lies on the board. */
  mist: { color: number; thick: number; high: number; board: number };
  nest: { flesh: number; ridge: number; shell: number; glow: number };
  /** What aliens leave behind: glow, blood and haze. */
  ichor: { glow: number; blood: number; haze: number };
  /** Plants per square, against the colony's jungle. */
  growth: number;
  /** What drifts over the board: its colour, how fast it rises, how often; `ash` falls on it, dark unless `fall` says otherwise. */
  air: { color: number; rise: number; size: number; rate: number; ash: number; fall?: { color: number; size: number; wind: number } };
  /** Inside a living thing: the ground is flesh, plates of bone take the place of floor slabs, the way is a gullet. */
  hive?: true;
}

export const BIOMES: Record<Biome, BiomeLook> = {
  colony: {
    haze: 0x17303a,
    fog: 0.0135,
    sun: { color: 0xffd6a4, power: 4.3 },
    rim: { color: 0x6fb4ff, power: 1.6 },
    sky: { above: 0x8fd0dc, below: 0x2a1a30, power: 0.55 },
    dome: { horizon: 0xf9bc90, zenith: 0x5491aa, glare: 0xffe7c4 },
    soil: [0x4e4745, 0x6c6359],
    slab: [0x6c7476, 0x898e8d],
    cover: [0x25453a, 0x55714c],
    rock: [0x555b61, 0x7c7f81],
    lava: 0,
    creep: { ground: [0x351d40, 0x653461], vein: 0xff3da0, crust: 0, shine: 4 },
    wet: 1,
    canopy: 0.75,
    mist: { color: 0x2b4d57, thick: 0.95, high: 1.1, board: 0.3 },
    nest: { flesh: 0x5b2f56, ridge: 0x43254a, shell: 0x2c2346, glow: 0xff3fa8 },
    ichor: { glow: 0xff4fb0, blood: 0x3d0b33, haze: 0x5a1f4c },
    growth: 1,
    air: { color: 0x58ffd2, rise: 0.12, size: 0.035, rate: 0.12, ash: 0 },
  },
  ember: {
    haze: 0x24161a,
    fog: 0.017,
    sun: { color: 0xffdcc4, power: 4.6 },
    rim: { color: 0xff6a2c, power: 2.2 },
    sky: { above: 0x93a0b8, below: 0x4a1a10, power: 0.6 },
    dome: { horizon: 0xd9805c, zenith: 0x5b6478, glare: 0xffdcb8 },
    soil: [0x26272b, 0x42434a],
    slab: [0x4b5058, 0x6d737c],
    cover: [0x1d1d21, 0x3a3a40],
    rock: [0x2a2c33, 0x50535b],
    lava: 1,
    creep: { ground: [0x120e11, 0x2f2529], vein: 0xff2440, crust: 1, shine: 1.1 },
    wet: 0,
    canopy: 0.35,
    mist: { color: 0x2a1c1c, thick: 0.9, high: 1, board: 0.28 },
    nest: { flesh: 0x3a2322, ridge: 0x2c1c1d, shell: 0x19161a, glow: 0xff3a24 },
    ichor: { glow: 0xff6a24, blood: 0x1c0d0a, haze: 0x33211c },
    growth: 0.3,
    air: { color: 0xff8a3a, rise: 0.45, size: 0.03, rate: 0.4, ash: 0.25 },
  },
  hive: {
    haze: 0x1c1012,
    fog: 0.02,
    sun: { color: 0xffecd2, power: 4.4 },
    rim: { color: 0xff9a80, power: 1.5 },
    sky: { above: 0xd8b8a8, below: 0x3a1a1a, power: 0.6 },
    dome: { horizon: 0xb89a8c, zenith: 0x5e4644, glare: 0xfff0dc },
    soil: [0x392124, 0x5c3633],
    slab: [0x84807a, 0xb4aca0],
    cover: [0x3e1f23, 0x6d3a36],
    rock: [0x3f2527, 0x6c4540],
    lava: 0,
    creep: { ground: [0x1a0a10, 0x5c2430], vein: 0xffcf94, crust: 0, shine: 3.4 },
    wet: 0.45,
    canopy: 0.55,
    mist: { color: 0x33201f, thick: 0.9, high: 1.2, board: 0.22 },
    nest: { flesh: 0x55272a, ridge: 0xb8ab98, shell: 0x3e1d22, glow: 0xffd9b4 },
    ichor: { glow: 0xffc890, blood: 0x2a0606, haze: 0x4a1a18 },
    growth: 0.8,
    air: { color: 0xffe6c8, rise: 0.06, size: 0.03, rate: 0.14, ash: 0 },
    hive: true,
  },
  frost: {
    haze: 0x5b7590,
    fog: 0.019,
    sun: { color: 0xffe9d2, power: 3.7 },
    rim: { color: 0x7fa4ff, power: 1.6 },
    sky: { above: 0xa9c6e6, below: 0x33456a, power: 0.75 },
    dome: { horizon: 0xc9d8ea, zenith: 0x5f82b0, glare: 0xfff2e0 },
    soil: [0x3d4652, 0x5c6672],
    slab: [0x566a80, 0x748a9f],
    cover: [0x4f6272, 0x78909f],
    rock: [0x3f4a59, 0x667385],
    lava: 0,
    creep: { ground: [0x26405f, 0x6b93b8], vein: 0x2f4dff, crust: 1, shine: 1.7, plates: { rough: 0.24, hem: 0x2c3e57, core: 0x5a86ff } },
    drift: { color: [0x8398b2, 0xb7c6d6], share: 0.62, ripple: 0 },
    wet: 0.9,
    frozen: true,
    canopy: 0.3,
    mist: { color: 0x7890ab, thick: 0.8, high: 1, board: 0.16 },
    nest: { flesh: 0x2c3a5c, ridge: 0x8fb0cf, shell: 0x1c2744, glow: 0x3d58ff },
    ichor: { glow: 0x7f8cff, blood: 0x141d44, haze: 0x6d84a8 },
    growth: 0.45,
    air: { color: 0xdfeaff, rise: 0.05, size: 0.025, rate: 0.12, ash: 0.95, fall: { color: 0xe8f1fb, size: 0.036, wind: 0.75 } },
  },
  dune: {
    haze: 0x7a6349,
    fog: 0.018,
    sun: { color: 0xffe4c0, power: 4.2 },
    rim: { color: 0xd08aff, power: 1.3 },
    sky: { above: 0xe2c79a, below: 0x5a3a2c, power: 0.6 },
    dome: { horizon: 0xf0c48a, zenith: 0x8a7a86, glare: 0xffe8c0 },
    soil: [0x6a4f36, 0x8a6a48],
    slab: [0x7d6c56, 0x9c8a70],
    cover: [0x75603f, 0x94805c],
    rock: [0x7a5236, 0xa87a50],
    lava: 0,
    creep: { ground: [0x2c1c16, 0x5f4029], vein: 0xb040ff, crust: 1, shine: 1.5, plates: { rough: 0.8, hem: 0x3a2618, core: 0xe6a8ff } },
    drift: { color: [0x957652, 0xbc9d70], share: 0.6, ripple: 1 },
    wet: 0,
    canopy: 0.2,
    mist: { color: 0x9a7650, thick: 0.85, high: 1, board: 0.2 },
    nest: { flesh: 0x5a3a28, ridge: 0xb08a5a, shell: 0x3a2618, glow: 0xb040ff },
    ichor: { glow: 0xc070ff, blood: 0x24102c, haze: 0x8a6a4a },
    growth: 0.22,
    air: { color: 0xe8c890, rise: 0.05, size: 0.03, rate: 0.35, ash: 0.7, fall: { color: 0xc8a068, size: 0.05, wind: 2.6 } },
  },
};

export const lookOf = (map: { biome?: Biome }) => BIOMES[map.biome ?? "colony"];
