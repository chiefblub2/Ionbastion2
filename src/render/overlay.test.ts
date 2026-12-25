import { expect, it } from "vitest";
import { ALIENS } from "../content/aliens";
import { FLIGHT } from "./aliens";
import { barHeight } from "./overlay";
import { PATH_DEPTH } from "./space";

const ground = -PATH_DEPTH;

it("the health bar of a leaping alien rises and falls with it", () => {
  const at = (y: number, leaps: boolean) => barHeight(ALIENS.stalker, { y, low: 0 }, leaps);
  expect(at(ground + 0.5, true) - at(ground, false)).toBeCloseTo(0.5);
  expect(at(ground, true)).toBeCloseTo(at(ground, false));
});

it("the health bar of an alien that takes off never jumps", () => {
  const glider = Object.values(ALIENS).find((a) => a.glide)!;
  let last = barHeight(glider, { y: ground, low: 0 }, false);
  for (let y = ground; y <= FLIGHT; y += 0.02) {
    const now = barHeight(glider, { y, low: 0 }, false);
    expect(now).toBeGreaterThan(y);
    expect(now - last).toBeLessThan(0.021);
    last = now;
  }
});
