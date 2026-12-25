import { expect, it } from "vitest";
import { Beats } from "./beats";

/** The beats of ten seconds at a number of pictures per second. */
const beatsAt = (rate: number, speed = 1) => {
  const beats = new Beats();
  const seen: number[] = [];
  for (let i = 0; i < (rate * 10) / speed; i++) {
    beats.advance(speed / rate);
    beats.each(0.4, 7, 1, (ago, beat) => {
      expect(ago).toBeGreaterThanOrEqual(-1e-9);
      expect(ago).toBeLessThan(speed / rate + 1 / 60);
      seen.push(beat);
    });
  }
  return seen;
};

it("effects come at the same beats however many pictures are drawn, at every game speed", () => {
  // The last beat may fall just behind the end.
  const until = (all: number[]) => all.filter((b) => b < 599);
  const normal = until(beatsAt(60));
  expect(normal.length).toBeGreaterThan(200);
  expect(normal.length).toBeLessThan(280);
  for (const [rate, speed] of [[30, 1], [50, 1], [17, 1], [60, 3], [30, 2]]) expect(until(beatsAt(rate, speed)), `${rate} pictures, speed ${speed}`).toEqual(normal);
});

it("nothing happens while the clock stands", () => {
  const beats = new Beats();
  beats.advance(0.5);
  beats.advance(0);
  beats.each(1, 1, 1, () => expect.unreachable());
});
