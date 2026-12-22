import type { BufferGeometry, Material } from "three";

const kept = new WeakSet<object>();

/** Marks what outlives a view, so that `Stage.dispose` leaves it on the GPU. */
export function shared<T extends BufferGeometry | Material>(part: T) {
  kept.add(part);
  return part;
}
export const isShared = (part: object) => kept.has(part);
