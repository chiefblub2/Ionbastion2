import { notchSide } from "./notch";

/** A phone held sideways: the interface moves into two columns beside the board. `phone.css` uses the same queries. */
export const COMPACT = matchMedia("(orientation: landscape) and (max-height: 540px)");
/** A phone held upright: menus work, missions wait. */
export const UPRIGHT = matchMedia("(orientation: portrait) and (max-width: 600px)");

/** The player asked the device for less motion: nothing shakes or turns by itself then. */
export const CALM = matchMedia("(prefers-reduced-motion: reduce)");

const root = document.documentElement;
const mark = (touch: boolean) => root.classList.toggle("touch", touch);
mark(matchMedia("(pointer: coarse)").matches);
// Devices with both follow whatever was used last.
addEventListener("pointerdown", (e) => mark(e.pointerType !== "mouse"), { capture: true, passive: true });

/**
 * iPhones report the room for the camera cutout on both sides, though it is only on one: `data-notch` names that
 * side, and `phone.css` keeps a slim edge on the other. `changed` runs when the phone was turned.
 */
export function watchNotch(changed: () => void) {
  const sync = () => {
    // Deprecated, but the one iPhones always answer correctly.
    const side = notchSide((window as Window & { orientation?: number }).orientation ?? screen.orientation?.angle);
    if (side === root.dataset.notch) return;
    if (side) root.dataset.notch = side;
    else delete root.dataset.notch;
    changed();
  };
  screen.orientation?.addEventListener("change", sync);
  addEventListener("orientationchange", sync);
  sync();
}

/** Whether the player uses fingers: texts say "tap" and keys are not mentioned. */
export const touching = () => root.classList.contains("touch");

/** Fingers cannot hover: a tap on anything with an explanation shows it in a bubble. */
export function explainOnTap(app: HTMLElement) {
  const bubble = app.appendChild(Object.assign(document.createElement("div"), { className: "tip panel", hidden: true }));
  app.addEventListener("click", (e) => {
    const on = (e.target as HTMLElement).closest<HTMLElement>("[title]");
    const text = on?.title;
    // On phones held sideways a tap on the wave opens its window, which says the same and more.
    if (!touching() || !text || (COMPACT.matches && on.closest(".wave")) || on.closest("button") || bubble.textContent === text && !bubble.hidden) return void (bubble.hidden = true);
    bubble.textContent = text;
    bubble.hidden = false;
    const at = on.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = bubble;
    bubble.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, at.left + at.width / 2 - w / 2))}px`;
    bubble.style.top = `${at.bottom + h + 14 < innerHeight ? at.bottom + 6 : Math.max(8, at.top - h - 6)}px`;
  });
}
