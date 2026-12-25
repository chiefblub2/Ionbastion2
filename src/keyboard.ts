import type { BoardCamera } from "./render/camera";

const RIGHT = [["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]];
const DOWN = [["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]];
const TURN = [["KeyQ"], ["KeyE"]];

/** The keys of a mission: some do something once, others move the camera for as long as they are held. */
export class Keyboard {
  private held = new Set<string>();

  /** `press` gets every key once, in small letters: with Caps Lock on the same keys send capitals. */
  constructor(on: () => boolean, press: (key: string, e: KeyboardEvent) => void) {
    addEventListener("keydown", (e) => {
      if (!on() || e.ctrlKey || e.metaKey || e.altKey) return;
      this.held.add(e.code);
      if (!e.repeat) press(e.key.toLowerCase(), e);
    });
    addEventListener("keyup", (e) => this.held.delete(e.code));
    addEventListener("blur", () => this.held.clear());
  }

  get busy() {
    return this.held.size > 0;
  }

  steer(camera: BoardCamera, dt: number) {
    const axis = ([minus, plus]: string[][]) => Number(plus.some((k) => this.held.has(k))) - Number(minus.some((k) => this.held.has(k)));
    const [right, down, turn] = [axis(RIGHT), axis(DOWN), axis(TURN)];
    if (right || down) camera.pan(right * dt * 12, down * dt * 12);
    if (turn) camera.turn(turn * dt * 1.6);
  }
}
