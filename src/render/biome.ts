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
  /** The swarm's way: its ground, the light in its veins, and the share of broken crust instead of slime. */
  creep: { ground: Pair; vein: number; crust: number; shine: number };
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
  /** What drifts over the board: its colour, how fast it rises, how often. */
  air: { color: number; rise: number; size: number; rate: number; ash: number };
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
};

export const lookOf = (map: { biome?: Biome }) => BIOMES[map.biome ?? "colony"];
