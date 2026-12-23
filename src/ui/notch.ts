/** The side of the camera cutout on a phone held sideways: turned counter-clockwise (90 degrees) it is on the left. */
export function notchSide(angle: number | undefined): "left" | "right" | undefined {
  const a = (((angle ?? 0) % 360) + 360) % 360;
  return a === 90 ? "left" : a === 270 ? "right" : undefined;
}
