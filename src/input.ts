import type { BoardView } from "./render/view";
import type { Point } from "./sim/types";
import { Touches, type Gesture } from "./touch";

export interface BoardActions {
  view: () => BoardView;
  /** The mouse moved over a cell, or off the board. */
  hover: (at: Point | undefined) => void;
  /** A click on a cell; `again` keeps the tool for the next one. */
  click: (at: Point | undefined, again: boolean) => void;
  /** A finger tapped; the point keeps its fraction of a cell. */
  tap: (at: Point | undefined) => void;
  cancel: () => void;
}

/** Mouse and fingers on the board. */
export function bindBoard(board: HTMLElement, actions: BoardActions) {
  let drag: { x: number; y: number; button: number; moved: boolean } | undefined;
  const touches = new Touches();
  let held: ReturnType<BoardView["grab"]>;
  const act = (g: Gesture | undefined) => {
    if (!g) return;
    if (g.kind === "hold") held = actions.view().grab(g.x, g.y);
    else if (g.kind === "drag") held && actions.view().drag(held, g.x, g.y, g.scale);
    else actions.tap(actions.view().spot(g.x, g.y));
  };
  const finger = (e: PointerEvent) => e.pointerType !== "mouse";

  board.addEventListener("pointerdown", (e) => {
    board.setPointerCapture(e.pointerId);
    if (finger(e)) return act(touches.down(e.pointerId, e.clientX, e.clientY));
    drag = { x: e.clientX, y: e.clientY, button: e.button, moved: false };
  });
  board.addEventListener("pointermove", (e) => {
    if (finger(e)) return act(touches.move(e.pointerId, e.clientX, e.clientY));
    const { camera } = actions.view();
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (drag.moved || Math.abs(dx) + Math.abs(dy) > 6) {
        if (drag.button === 2) camera.turn(-dx * 0.005);
        else camera.pan(-dx * 0.022, -dy * 0.028);
        Object.assign(drag, { x: e.clientX, y: e.clientY, moved: true });
      }
    }
    actions.hover(actions.view().pick(e.clientX, e.clientY));
  });
  board.addEventListener("pointerup", (e) => {
    if (finger(e)) return act(touches.up(e.pointerId));
    const click = drag && !drag.moved;
    drag = undefined;
    if (!click) return;
    if (e.button === 2) return actions.cancel();
    if (!e.button) actions.click(actions.view().pick(e.clientX, e.clientY), e.shiftKey);
  });
  board.addEventListener("pointercancel", (e) => {
    if (finger(e)) act(touches.cancel(e.pointerId));
    drag = undefined;
  });
  board.addEventListener("contextmenu", (e) => e.preventDefault());
  board.addEventListener("wheel", (e) => {
    e.preventDefault();
    actions.view().camera.zoom(Math.exp(e.deltaY * 0.001));
  }, { passive: false });
}
