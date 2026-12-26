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
  it("makes the board smaller only when a menu at the bottom would cover it", () => {
    const at = { distance: 27, low: 1 };
    expect(clearOf(board, 1280, 720, at, 0, pitch, fov)).toEqual(at);
    const { distance } = clearOf(board, 1280, 720, at, 200, pitch, fov);
    expect(distance).toBeGreaterThan(at.distance);
    expect(clearOf(board, 1280, 720, at, 260, pitch, fov).distance).toBeGreaterThan(distance);
  });
});
