import type { PartId, TowerKind } from "../../sim/types";
import type { Design } from "../models";
import { type Finish, type Parts, box } from "../surface";

/** The trim only the fourth level carries. */
export const GILT: Finish = { color: 0xe0b45a, metal: 0.95, rough: 0.28 };
export const CERAMIC: Finish = { color: 0xb9b2a4, rough: 0.25 };
export const HAZARD: Finish = { color: 0x1c1f22, metal: 0.15, rough: 0.6 };
/** Fitted parts are made of brighter metal than the towers, so they are found at a glance. */
export const ALLOY: Finish = { color: 0xb4bec4, metal: 0.9, rough: 0.3 };
export const TUNGSTEN: Finish = { color: 0x565d66, metal: 0.95, rough: 0.22 };
export const BRASS: Finish = { color: 0xd6a548, metal: 0.95, rough: 0.28 };

export const PI = Math.PI;
export const SIDES = [-1, 1];
/** Turns something standing so that it points forward. */
export const AHEAD: [number, number, number] = [0, 0, -PI / 2];

/** One bar of light per level on the front edge. */
export function rank(p: Parts, level: number, light: Finish, x: number, y: number) {
  for (let i = 0; i < level; i++) p.add(box(0.085, 0.03, 0.035, 0.008), light, { at: [(i - (level - 1) / 2) * 0.115, y, x] });
}

/** `foot`: the radius of the foot of the tower. */
export type Fitting = (design: Design, level: number, coat: Finish, kind: TowerKind, foot: number) => void;
/** How the tower of a builder looks. */
export interface Look {
  /** Every weapon has its own coat, so it is known by colour as well as by outline. */
  coat: Finish;
  /** The light it throws on the ground around it. */
  gleam: number;
  /** Half the width of its foot. */
  foot: number;
  design: (level: number, coat: Finish) => Design;
}
/** Everything a builder looks like: one file per builder in `towers/`. */
export interface Looks<T extends TowerKind, P extends PartId> {
  /** The tint of slowed aliens, linear. */
  slow: [number, number, number];
  towers: Record<T, Look>;
  fittings: Record<P, Fitting>;
}
