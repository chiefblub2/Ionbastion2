import type { Finish } from "./surface";

/** Human technology is cold steel with ion cyan and signal orange; everything xeno is violet flesh with magenta light. */
export const STEEL: Finish = { color: 0x7d8a93, metal: 0.85, rough: 0.42 };
export const DARK: Finish = { color: 0x2b3238, metal: 0.8, rough: 0.5 };
export const PAINT: Finish = { color: 0xc9cfca, metal: 0.15, rough: 0.5 };
export const ORANGE: Finish = { color: 0xe8772e, metal: 0.15, rough: 0.48 };
export const RUBBER: Finish = { color: 0x14181b, metal: 0, rough: 0.85 };
export const COPPER: Finish = { color: 0xc27a4a, metal: 0.95, rough: 0.32 };
export const CONCRETE: Finish = { color: 0x7c8481, metal: 0, rough: 0.9, skin: "concrete" };
export const ION: Finish = { color: 0x3fd8ff, rough: 0.3, glow: 2.6 };
export const EMBER: Finish = { color: 0xff7a26, rough: 0.4, glow: 2.6 };
export const VOLT: Finish = { color: 0xa488ff, rough: 0.3, glow: 2.4 };
export const ACID: Finish = { color: 0x9dff2e, rough: 0.25, glow: 1.5 };
export const FROST: Finish = { color: 0x9fe8ff, rough: 0.12, glow: 0.9 };
export const LAMP: Finish = { color: 0xffd9a0, rough: 0.4, glow: 1.8 };

export const ROCK: Finish = { color: 0x5a6266, metal: 0, rough: 0.92, skin: "rock" };
export const FLESH: Finish = { color: 0x5b2f56, metal: 0, rough: 0.45, skin: "flesh" };
export const SHELL: Finish = { color: 0x2c2346, metal: 0.25, rough: 0.34, skin: "chitin" };
export const BONE: Finish = { color: 0xcdbba6, metal: 0, rough: 0.5, skin: "chitin" };
export const BIO: Finish = { color: 0xff3fa8, rough: 0.4, glow: 2.4 };

export const FX = { kinetic: 0x7fe6ff, thermal: 0xff8a3a, shock: 0xb79bff, acid: 0xb6ff4a, ichor: 0xff4fb0, ore: 0x59f0c8, frost: 0xa8ecff, heal: 0x7dff8a, burst: 0xffd27a, xenite: 0xd07bff };
/** The light a tower throws on the ground around it. */
export const GLEAM = { railgun: 0x3fd8ff, mortar: 0xff7a26, arc: 0xa488ff, acid: 0x9dff2e, flak: 0xffb050, cryo: 0x7fdcff };
