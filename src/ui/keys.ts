let keys = false;
// Tests import the screens without a page.
globalThis.addEventListener?.("keydown", () => (keys = true), { capture: true, passive: true });
globalThis.addEventListener?.("pointerdown", () => (keys = false), { capture: true, passive: true });

/** Whether the player moves through the menus with the keyboard: the focus then has to be somewhere after every step. */
export const byKeys = () => keys;
