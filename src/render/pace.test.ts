import { describe, expect, it } from "vitest";
import { IDLE_RATE, PLAY_RATE, Pace } from "./pace";

/** Frames drawn per second on a display with the given refresh rate. */
const drawn = (display: number, rate: number) => {
  const pace = new Pace();
  let n = 0;
  for (let i = 0; i < display * 10; i++) n += Number(pace.due(1000 + (i * 1000) / display + (i % 3) * 0.4, rate));
  return n / 10;
};

describe("Pace", () => {
  it.each([120, 144, 240])("a %i Hz display draws only the wanted frames", (display) => {
    expect(drawn(display, PLAY_RATE)).toBeCloseTo(PLAY_RATE, 0);
    expect(drawn(display, IDLE_RATE)).toBeCloseTo(IDLE_RATE, 0);
  });
  it("never skips on a display that is not faster", () => {
    expect(drawn(60, PLAY_RATE)).toBeCloseTo(60, 0);
    expect(drawn(50, PLAY_RATE)).toBeCloseTo(50, 0);
  });
});
