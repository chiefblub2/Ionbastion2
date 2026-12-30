import { byKeys } from "./keys";
import type { Field, Hint } from "./guide";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
type Side = "right" | "left" | "above" | "below";
type Size = Pick<Box, "width" | "height">;

/** Where the fields are that hints speak of; towers and the drill are buttons of their own. */
const FIELDS: Partial<Record<Field, string>> = {
  wave: 'footer [data-a="wave"]',
  tools: ".tools",
  forecast: ".wave",
  learning: ".learning",
  genomes: ".strip .genomes",
  racks: ".racks",
  genes: ".genes",
  values: ".details",
  go: ".outfit .go",
  slots: ".slots",
  close: '[data-a="close-shop"]',
  special: ".stop .special",
  match: ".stop .match",
  details: '[data-a="details"]',
  repair: ".camp > :first-child",
  gather: ".camp > :last-child",
};
const fieldOf = (at: Field) => FIELDS[at] ?? `[data-tool="${at}"]`;
/** Fields that are one of two choices side by side: a text beside them would hide the other one. */
const CHOICES: Partial<Record<Field, true>> = { repair: true, gather: true };
/** Room around the field that is lit, between it and its text, and up to the edge of the screen. */
const LIT = 5;
const GAP = 14;
const EDGE = 8;

/** Where a text stands so that it does not cover the field it is about: beside it when there is room, along the head of the page below it, along its foot above it. One of two choices has it above or below, so the other stays in sight. */
export function placeBy(field: Box, text: Size, view: Size, choice = false): { side: Side; left: number; top: number } {
  const right = field.left + field.width;
  const bottom = field.top + field.height;
  const room: Record<Side, number> = {
    right: view.width - EDGE - right - GAP - text.width,
    left: field.left - GAP - text.width - EDGE,
    above: field.top - GAP - text.height - EDGE,
    below: view.height - EDGE - bottom - GAP - text.height,
  };
  const order: Side[] = choice
    ? ["above", "below", "right", "left"]
    : bottom < 90
    ? ["below", "left", "right", "above"]
    : bottom > view.height - 40 && view.height > 540
    ? ["above", "left", "right", "below"]
    : ["right", "left", "above", "below"];
  const side = order.find((s) => room[s] >= 0) ?? order.reduce((a, b) => (room[b] > room[a] ? b : a));
  const within = (at: number, size: number, all: number) => Math.max(EDGE, Math.min(all - EDGE - size, at));
  const beside = side === "right" || side === "left";
  const left = side === "right" ? right + GAP : side === "left" ? field.left - GAP - text.width : field.left + (field.width - text.width) / 2;
  const top = side === "below" ? bottom + GAP : side === "above" ? field.top - GAP - text.height : field.top + (field.height - text.height) / 2;
  return { side, left: beside ? left : within(left, text.width, view.width), top: beside ? within(top, text.height, view.height) : top };
}

const isLast = ({ step, of }: Hint) => step === of;
/** The button of a hint that only explains. */
export const wayOn = (hint: Hint) => (isLast(hint) ? "Got it" : "Next");

/** Shows a hint: lights the field it is about, darkens the rest and puts the text next to it. It only points; everything can still be pressed. */
export class Tour {
  private root: HTMLElement;
  private hint?: Hint;
  private on?: Element | Box;
  /** What was placed last, so a hint that stays costs nothing. */
  private placed = "";

  /** `focus` in menus: the keyboard goes along with the hints. In a mission its keys play the game. */
  constructor(host: HTMLElement, private page: HTMLElement, actions: { next: (hint: Hint) => void; skip: (hint: Hint) => void }, private focus = false) {
    this.root = host.appendChild(Object.assign(document.createElement("div"), { className: "tour", hidden: true }));
    this.root.innerHTML = `<div class="lit"></div><div class="panel lesson"><i></i><div role="status"><b></b><p></p></div><div class="lesson-acts"><button data-a="tour-skip"></button><button class="go" data-a="tour-next"></button></div></div>`;
    this.root.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset.a;
      if (a === "tour-next") actions.next(this.hint!);
      if (a === "tour-skip") actions.skip(this.hint!);
    });
    addEventListener("resize", this.place);
    page.addEventListener("scroll", this.place, { passive: true });
  }

  dispose() {
    removeEventListener("resize", this.place);
    this.page.removeEventListener("scroll", this.place);
    this.root.remove();
  }

  private el = (q: string) => this.root.querySelector<HTMLElement>(q)!;

  /** The hint's field on the page, or `spot`, a place on the board. `beside`: the text stands next to it, otherwise somebody else shows it. `dark` for the rest of the screen. Says whether the text stands there. */
  show(hint?: Hint, { spot, beside = true, dark = "full" }: { spot?: Box; beside?: boolean; dark?: "full" | "half" | "none" } = {}) {
    const old = this.hint;
    const focused = this.focus && this.root.contains(document.activeElement);
    const field = hint?.at && this.page.querySelector<HTMLElement>(fieldOf(hint.at));
    this.on = field?.getClientRects().length ? field : spot;
    this.hint = hint;
    this.root.hidden = !hint || !this.on;
    if (!hint || !this.on) return false;
    this.root.className = `tour ${dark}`;
    this.el(".lesson").hidden = !beside;
    const last = isLast(hint);
    this.write("b", hint.of && hint.of > 1 ? `${hint.step}/${hint.of}` : "");
    this.write("p", hint.text);
    this.write('[data-a="tour-next"]', wayOn(hint)).hidden = !hint.next;
    this.write('[data-a="tour-skip"]', hint.topic === "first" ? "Skip hints" : last ? "Close" : "Skip").hidden = !!hint.next && last && hint.topic !== "first";
    // The genomes to choose from stand out among the three.
    if (hint.at === "genes") for (const gene of this.page.querySelectorAll(".gene.can")) gene.classList.add("hinted");
    if (hint.id !== old?.id && field) this.reveal(field);
    this.place();
    if (!this.focus || !byKeys() || (hint.id === old?.id && !focused)) return beside;
    const button = hint.next
      ? this.el('[data-a="tour-next"]')
      : hint.at === "genes"
      ? field?.querySelector<HTMLElement>(".gene.can")
      : field?.matches("button")
      ? field
      : field?.querySelector<HTMLElement>("button:not(:disabled)");
    button?.focus({ preventScroll: true });
    return beside;
  }

  private write(q: string, text: string) {
    const e = this.el(q);
    if (e.textContent !== text) e.textContent = text;
    return e;
  }

  /** On small screens the field may lie further down the page. */
  private reveal(field: HTMLElement) {
    const { top, bottom } = field.getBoundingClientRect();
    if (top < 0 || bottom > innerHeight) field.scrollIntoView({ block: "center" });
  }

  private place = () => {
    if (this.root.hidden || !this.on) return;
    const { left: x, top: y, width, height } = this.on instanceof Element ? this.on.getBoundingClientRect() : this.on;
    const field = { left: x, top: y, width, height };
    const text = this.el(".lesson");
    const size = { width: text.offsetWidth, height: text.offsetHeight };
    const key = JSON.stringify([field, size, innerWidth, innerHeight]);
    if (key === this.placed) return;
    this.placed = key;
    Object.assign(this.el(".lit").style, { left: `${x - LIT}px`, top: `${y - LIT}px`, width: `${width + 2 * LIT}px`, height: `${height + 2 * LIT}px` });
    if (text.hidden) return;
    const { side, left, top } = placeBy(field, size, { width: innerWidth, height: innerHeight }, !!this.hint?.at && CHOICES[this.hint.at]);
    text.dataset.side = side;
    Object.assign(text.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
    // The tip points at the middle of the field, as far as the text reaches.
    const across = side === "right" || side === "left";
    const along = across ? y + height / 2 - top : x + width / 2 - left;
    const reach = across ? size.height : size.width;
    text.style.setProperty("--tip", `${Math.round(Math.max(16, Math.min(reach - 16, along)))}px`);
  };
}
