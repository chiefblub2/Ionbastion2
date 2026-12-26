/** The part of the screen the interface leaves free, in pixels from each edge. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const rad = Math.PI / 180;

/** Screen height of a row of the ground, and the size of a cell there. */
function rowAt(height: number, z: number, distance: number, low: number, pitch: number, fov: number) {
  // Pixels per unit at distance 1.
  const scale = height / 2 / Math.tan((fov * rad) / 2);
  const size = scale / (distance - (z - low) * Math.cos(pitch));
  return { y: height / 2 + (z - low) * Math.sin(pitch) * size, size };
}

/**
 * Where a camera must stand so that the whole board just fits into the free part of the screen, centred in it:
 * its distance, and how far below the middle of the board it looks. `pitch` in radians, `fov` in degrees.
 */
export function frame(board: { width: number; height: number }, width: number, height: number, free: Insets, pitch: number, fov: number) {
  const room = width - free.left - free.right;
  const middle = (free.top + height - free.bottom) / 2;
  const row = (z: number, distance: number, low: number) => rowAt(height, z, distance, low, pitch, fov);
  const at = (distance: number) => {
    // Looking further down moves the board up; search the point where it is centred.
    let [a, b] = [-board.height, board.height];
    for (let i = 0; i < 30; i++) {
      const low = (a + b) / 2;
      if (row(-board.height / 2, distance, low).y + row(board.height / 2, distance, low).y > middle * 2) a = low;
      else b = low;
    }
    const low = (a + b) / 2;
    const front = row(board.height / 2, distance, low);
    const back = row(-board.height / 2, distance, low);
    return { low, fits: front.size * board.width <= room && back.y >= free.top && front.y <= height - free.bottom };
  };
  let [near, far] = [board.height * 1.5, 160];
  for (let i = 0; i < 30; i++) {
    const distance = (near + far) / 2;
    if (at(distance).fits) far = distance;
    else near = distance;
  }
  return { distance: far, low: at(far).low };
}

/** What the interface covers of the whole width of the screen, in pixels from its upper and lower edge. */
export type Covered = Pick<Insets, "top" | "bottom">;

/** The same camera while the board lies between what is covered; otherwise one that moves the board into the free part, and shows it smaller only when there is not enough room. */
export function clearOf(board: { width: number; height: number }, width: number, height: number, { distance, low }: { distance: number; low: number }, covered: Covered, pitch: number, fov: number) {
  const edge = (side: number) => rowAt(height, (side * board.height) / 2, distance, low, pitch, fov).y;
  const [back, front] = [edge(-1), edge(1)];
  const end = height - covered.bottom;
  if (back >= covered.top && front <= end) return { distance, low };
  const top = Math.max(covered.top, Math.min(back, end - (front - back)));
  return frame(board, width, height, { left: 0, right: 0, top, bottom: height - Math.min(end, top + front - back) }, pitch, fov);
}
