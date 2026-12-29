import type { BoardCamera } from "./render/camera";
import type { Action, Keymap } from "./ui/keymap";

/** These go on for as long as their key is held. */
const REPEATS = new Set<Action>(["cellUp", "cellDown", "cellLeft", "cellRight"]);

/** The keys of a mission: some do something once, others move the camera for as long as they are held. */
export class Keyboard {
  /** What the keys do that are down, by their place: with Shift the same key sends another letter when it is let go. */
  private held = new Map<string, Action>();

  /** `press` gets what a key does, once per press; `escape` is the one key that never changes. */
  constructor(keymap: Keymap, on: () => boolean, press: (action: Action | "escape", e: KeyboardEvent) => void) {
    addEventListener("keydown", (e) => {
      if (!on() || e.ctrlKey || e.metaKey || e.altKey) return;
      const action = e.key === "Escape" ? "escape" : keymap.of(e);
      if (!action) return;
      // A button that has the focus is pressed with Enter, whatever Enter does on the board.
      if (e.key === "Enter" && (e.target as Element).closest?.("button")) return;
      // The page itself would scroll, search or press the button that has the focus.
      e.preventDefault();
      if (action !== "escape") this.held.set(e.code, action);
      if (!e.repeat || REPEATS.has(action as Action)) press(action, e);
    });
    addEventListener("keyup", (e) => this.held.delete(e.code));
    addEventListener("blur", () => this.held.clear());
  }

  get busy() {
    return this.held.size > 0;
  }

  steer(camera: BoardCamera, dt: number) {
    const down = new Set(this.held.values());
    const axis = (minus: Action, plus: Action) => Number(down.has(plus)) - Number(down.has(minus));
    const [across, along, turn, zoom] = [axis("left", "right"), axis("up", "down"), axis("turnLeft", "turnRight"), axis("zoomIn", "zoomOut")];
    if (across || along) camera.pan(across * dt * 12, along * dt * 12);
    if (turn) camera.turn(turn * dt * 1.6);
    if (zoom) camera.zoom(Math.exp(zoom * dt * 1.5));
  }
}
