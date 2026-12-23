/** How much of a picture its subject may cover: the longest side, and the square root of its area. */
const LONGEST = 0.95;
const WEIGHT = 0.62;

/**
 * The square to cut out of a trial picture so that every subject looks equally large: a thin mast may use the
 * whole height, a broad block has to stay smaller. `alpha` holds `size` rows of `size` values from 0 to 1, top row first.
 */
export function framing(alpha: ArrayLike<number>, size: number) {
  let [left, right, top, bottom, area] = [size, 0, size, 0, 0];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = alpha[y * size + x];
      if (a < 0.1) continue;
      area += a;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  if (!area) return { x: 0, y: 0, side: size };
  const side = Math.max(Math.max(right - left, bottom - top) / LONGEST, Math.sqrt(area) / WEIGHT);
  return { x: (left + right - side) / 2, y: (top + bottom - side) / 2, side };
}
