/** The part of the screen the interface leaves free, in pixels from each edge. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const rad = Math.PI / 180;

/**
 * Where a camera must stand so that the whole board just fits into the free part of the screen, centred in it:
 * its distance, and how far below the middle of the board it looks. `pitch` in radians, `fov` in degrees.
 */
export function frame(board: { width: number; height: number }, width: number, height: number, free: Insets, pitch: number, fov: number) {
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch);
  /** Pixels per unit at distance 1. */
  const scale = height / 2 / Math.tan((fov * rad) / 2);
  const room = width - free.left - free.right;
  const middle = (free.top + height - free.bottom) / 2;
  /** Screen height of a row of the ground, and the size of a cell there. */
  const row = (z: number, distance: number, low: number) => {
    const size = scale / (distance - (z - low) * cos);
    return { y: height / 2 + (z - low) * sin * size, size };
  };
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
