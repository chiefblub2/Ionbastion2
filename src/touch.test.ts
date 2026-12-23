import { PLACES } from "./content/races";
import { describe, expect, it } from "vitest";
import { Touches, snap } from "./touch";

const LANDFALL = PLACES.landfall.map;

describe("touches", () => {
  it("taps when a finger lifts where it landed", () => {
    const t = new Touches();
    t.down(1, 100, 100);
    expect(t.move(1, 104, 103)).toBeUndefined();
    expect(t.up(1)).toMatchObject({ kind: "tap" });
  });

  it("never taps after a move or a second finger", () => {
    const t = new Touches();
    t.down(1, 100, 100);
    expect(t.move(1, 140, 100)).toMatchObject({ kind: "drag", scale: 1 });
    expect(t.up(1)).toBeUndefined();
    t.down(1, 100, 100);
    t.down(2, 200, 100);
    expect(t.up(2)).toMatchObject({ kind: "hold" });
    expect(t.up(1)).toBeUndefined();
    t.down(3, 50, 50);
    expect(t.up(3)).toMatchObject({ kind: "tap" });
  });

  it("zooms by the spread of two fingers around their middle", () => {
    const t = new Touches();
    t.down(1, 100, 100);
    t.down(2, 200, 100);
    expect(t.move(2, 300, 100)).toEqual({ kind: "drag", x: 200, y: 100, scale: 0.5 });
  });

  it("does not tap when the system takes the finger", () => {
    const t = new Touches();
    t.down(1, 100, 100);
    t.down(2, 100, 200);
    t.cancel(2);
    expect(t.up(1)).toBeUndefined();
  });
});

describe("snap", () => {
  const free = (p: { x: number; y: number }) => LANDFALL.cells[p.y * LANDFALL.width + p.x] === "build";
  it("takes the cell under the finger when it fits", () => expect(snap(LANDFALL, { x: 3.4, y: 0.4 }, free)).toEqual({ x: 3, y: 0 }));
  it("takes a near neighbour of a blocked cell, but not from its middle", () => {
    const { x, y } = LANDFALL.path[3];
    expect(snap(LANDFALL, { x, y: y - 0.4 }, free)).toEqual({ x, y: y - 1 });
    expect(snap(LANDFALL, { x, y }, free)).toEqual({ x, y });
  });
  it("stays on the board", () => {
    const at = snap(LANDFALL, { x: 0.1, y: 0.1 }, () => false, 3);
    expect(at).toEqual({ x: 0, y: 0 });
  });
});
