import type { GameMap, Point } from "./sim/types";

/** What fingers on the board mean. `hold` starts a move at a screen point, `drag` goes on from there. */
export type Gesture = { kind: "tap" | "hold"; x: number; y: number } | { kind: "drag"; x: number; y: number; scale: number };

/** A finger that travels further than this (pixels) no longer taps. */
const SLOP = 10;

/** Tells taps, one-finger moves and two-finger zooms apart. A gesture that moved or had two fingers never ends in a tap. */
export class Touches {
  private fingers = new Map<number, Point>();
  private start = { x: 0, y: 0, spread: 1 };
  private moving = false;

  down(id: number, x: number, y: number): Gesture | undefined {
    if (!this.fingers.size) this.moving = false;
    this.fingers.set(id, { x, y });
    if (this.fingers.size > 1) this.moving = true;
    return this.hold();
  }

  move(id: number, x: number, y: number): Gesture | undefined {
    if (!this.fingers.has(id)) return;
    this.fingers.set(id, { x, y });
    const at = this.middle();
    if (!this.moving && Math.hypot(at.x - this.start.x, at.y - this.start.y) <= SLOP) return;
    this.moving = true;
    return { kind: "drag", x: at.x, y: at.y, scale: this.start.spread / at.spread };
  }

  up(id: number): Gesture | undefined {
    const at = this.fingers.get(id);
    if (!at) return;
    this.fingers.delete(id);
    if (this.fingers.size) return this.hold();
    return this.moving ? undefined : { kind: "tap", ...at };
  }

  /** The system took the finger away, for example for its own gesture. */
  cancel(id: number) {
    this.moving = true;
    this.fingers.delete(id);
    return this.fingers.size ? this.hold() : undefined;
  }

  private hold(): Gesture {
    this.start = this.middle();
    return { kind: "hold", x: this.start.x, y: this.start.y };
  }

  private middle() {
    const [a, b = a] = this.fingers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: a === b ? 1 : Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
}

/** The cell a finger meant: the one under it, or the nearest fitting one within `reach` cells. */
export function snap(map: GameMap, at: Point, fits: (p: Point) => boolean, reach = 0.85): Point {
  const under = { x: Math.round(at.x), y: Math.round(at.y) };
  let best = under;
  let far = fits(under) ? -1 : reach;
  for (let y = under.y - 2; y <= under.y + 2; y++)
    for (let x = under.x - 2; x <= under.x + 2; x++) {
      const d = Math.hypot(x - at.x, y - at.y);
      if (d >= far || x < 0 || y < 0 || x >= map.width || y >= map.height || !fits({ x, y })) continue;
      best = { x, y };
      far = d;
    }
  return best;
}
