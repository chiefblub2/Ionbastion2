import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { clearOf, frame } from "./frame";

const board = { width: 20, height: 13 };
const pitch = 1.12;
const fov = 28;

/** The board as a real camera shows it, in pixels. */
function seen(width: number, height: number, free: { left: number; right: number; top: number; bottom: number }) {
  const { distance, low } = frame(board, width, height, free, pitch, fov);
  const camera = new PerspectiveCamera(fov, width / height, 0.5, 200);
  camera.position.set(0, Math.sin(pitch) * distance, low + Math.cos(pitch) * distance);
  camera.lookAt(0, 0, low);
  camera.setViewOffset(width, height, (free.right - free.left) / 2, 0, width, height);
  camera.updateMatrixWorld();
  const [back, front] = [-1, 1].map((s) => [-1, 1].map((t) => {
    const v = new Vector3((t * board.width) / 2, 0, (s * board.height) / 2).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  }));
  return { left: front[0].x, right: front[1].x, top: back[0].y, bottom: front[0].y };
}

describe("frame", () => {
  it("fills the width between the columns and stays centred", () => {
    const { left, right, top, bottom } = seen(874, 378, { left: 162, right: 180, top: 6, bottom: 27 });
    expect(left).toBeCloseTo(162, 0);
    expect(right).toBeCloseTo(874 - 180, 0);
    expect(top).toBeGreaterThan(6);
    expect(top - 6).toBeCloseTo(378 - 27 - bottom, 0);
  });
  it("fills the height when the screen is wide", () => {
    const { left, top, bottom } = seen(1200, 340, { left: 100, right: 150, top: 6, bottom: 6 });
    expect(top).toBeCloseTo(6, 0);
    expect(bottom).toBeCloseTo(334, 0);
    expect(left).toBeGreaterThan(100);
  });
  it("moves the board between the panels, and makes it smaller only when it does not fit", () => {
    const at = { distance: 27, low: 1 };
    const clear = (top: number, bottom: number) => clearOf(board, 1280, 720, at, { top, bottom }, pitch, fov);
    expect(clear(0, 0)).toEqual(at);
    // Room at the other side is used before the board gets smaller.
    for (const [top, bottom] of [[0, 130], [130, 0]]) expect(clear(top, bottom).distance).toBeLessThan(clear(130, 130).distance);
    expect(clear(0, 130).low).toBeGreaterThan(clear(130, 0).low);
    const { distance } = clear(120, 160);
    expect(distance).toBeGreaterThan(at.distance * 1.05);
    expect(clear(140, 200).distance).toBeGreaterThan(distance);
  });
});
