import type { Biome } from "../sim/types";

type Pair = [dark: number, light: number];

/** Everything that makes a landscape: light, ground and air. The swarm's creep and the colony's machines look the same everywhere. */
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
  /** Plants per square, against the colony's jungle. */
  growth: number;
  /** What drifts over the board: its colour, how fast it rises, how often. */
  air: { color: number; rise: number; size: number; rate: number; ash: number };
}

export const BIOMES: Record<Biome, BiomeLook> = {
  colony: {
    haze: 0x17303a,
    fog: 0.0135,
    sun: { color: 0xffdcb0, power: 3.6 },
    rim: { color: 0x6fb4ff, power: 0.8 },
    sky: { above: 0x8fd0dc, below: 0x2a1a30, power: 0.55 },
    dome: { horizon: 0xf9bc90, zenith: 0x5491aa, glare: 0xffe7c4 },
    soil: [0x4e4745, 0x6c6359],
    slab: [0x6c7476, 0x898e8d],
    cover: [0x265349, 0x598665],
    rock: [0x555b61, 0x7c7f81],
    lava: 0,
    growth: 1,
    air: { color: 0x58ffd2, rise: 0.12, size: 0.035, rate: 0.12, ash: 0 },
  },
  ember: {
    haze: 0x24161a,
    fog: 0.017,
    sun: { color: 0xffe2cc, power: 3.4 },
    rim: { color: 0xff6a2c, power: 1.5 },
    sky: { above: 0x93a0b8, below: 0x4a1a10, power: 0.6 },
    dome: { horizon: 0xd9805c, zenith: 0x5b6478, glare: 0xffdcb8 },
    soil: [0x26272b, 0x42434a],
    slab: [0x4b5058, 0x6d737c],
    cover: [0x1d1d21, 0x3a3a40],
    rock: [0x2a2c33, 0x50535b],
    lava: 1,
    growth: 0.3,
    air: { color: 0xff8a3a, rise: 0.45, size: 0.03, rate: 0.4, ash: 0.25 },
  },
};

export const lookOf = (map: { biome?: Biome }) => BIOMES[map.biome ?? "colony"];
