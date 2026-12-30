import { describe, expect, it } from "vitest";
import { framing } from "./framing";

const SIZE = 100;
const block = (x: number, y: number, w: number, h: number) =>
  Array.from({ length: SIZE * SIZE }, (_, i) => Number(i % SIZE >= x && i % SIZE < x + w && Math.floor(i / SIZE) >= y && Math.floor(i / SIZE) < y + h));

describe("framing", () => {
  it("shows a small and a large block of the same shape equally large", () => {
    const small = framing(block(10, 20, 20, 16), SIZE);
    const large = framing(block(30, 30, 50, 40), SIZE);
    expect(20 / small.side).toBeCloseTo(50 / large.side);
  });
  it("centres the subject and never cuts it off", () => {
    for (const [x, y, w, h] of [[5, 5, 80, 8], [60, 10, 6, 85], [20, 40, 50, 50]]) {
      const cut = framing(block(x, y, w, h), SIZE);
      expect(cut.side).toBeGreaterThan(Math.max(w, h));
      expect(cut.x + cut.side / 2).toBeCloseTo(x + w / 2);
      expect(cut.y + cut.side / 2).toBeCloseTo(y + h / 2);
    }
  });
  it("lets a mast fill more of the height than a block", () => {
    expect(60 / framing(block(45, 20, 10, 60), SIZE).side).toBeGreaterThan(60 / framing(block(20, 20, 60, 60), SIZE).side);
  });
  it("keeps the whole picture when there is nothing in it", () => {
    expect(framing(block(0, 0, 0, 0), SIZE)).toEqual({ x: 0, y: 0, side: SIZE });
  });
});
