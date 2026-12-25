import { byKeys } from "./keys";
import type { ShopHint } from "./guide";

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
type Side = "right" | "left" | "above" | "below";
type Size = Pick<Box, "width" | "height">;

/** What each hint speaks of. */
const FIELDS: Record<ShopHint["at"], string> = {
  genomes: ".strip .genomes",
  racks: ".racks",
  genes: ".genes",
  values: ".details",
  go: ".outfit .go",
  slots: ".slots",
  close: '[data-a="close-shop"]',
};
/** Room around the field that is lit, between it and its text, and up to the edge of the screen. */
const LIT = 5;
const GAP = 14;
const EDGE = 8;

/** Where a text stands so that it does not cover the field it is about: beside it when there is room, along the head of the page below it. */
export function placeBy(field: Box, text: Size, view: Size): { side: Side; left: number; top: number } {
  const right = field.left + field.width;
  const bottom = field.top + field.height;
  const room: Record<Side, number> = {
    right: view.width - EDGE - right - GAP - text.width,
    left: field.left - GAP - text.width - EDGE,
    above: field.top - GAP - text.height - EDGE,
    below: view.height - EDGE - bottom - GAP - text.height,
  };
  const order: Side[] = bottom < 90 ? ["below", "left", "right", "above"] : ["right", "left", "above", "below"];
  const side = order.find((s) => room[s] >= 0) ?? order.reduce((a, b) => (room[b] > room[a] ? b : a));
  const within = (at: number, size: number, all: number) => Math.max(EDGE, Math.min(all - EDGE - size, at));
  const beside = side === "right" || side === "left";
  const left = side === "right" ? right + GAP : side === "left" ? field.left - GAP - text.width : field.left + (field.width - text.width) / 2;
  const top = side === "below" ? bottom + GAP : side === "above" ? field.top - GAP - text.height : field.top + (field.height - text.height) / 2;
  return { side, left: beside ? left : within(left, text.width, view.width), top: beside ? within(top, text.height, view.height) : top };
}

/** Leads through the workshop: lights the field a hint is about, darkens the rest and puts the text next to it. It only points; everything can still be pressed. */
export class Tour {
  private root: HTMLElement;
  private hint?: ShopHint;

  constructor(host: HTMLElement, private page: HTMLElement, next: (id: string) => void, skip: () => void) {
    this.root = host.appendChild(Object.assign(document.createElement("div"), { className: "tour", hidden: true }));
    this.root.innerHTML = `<div class="lit"></div><div class="panel lesson"><i></i><div role="status"><b></b><p></p></div><div class="lesson-acts"><button data-a="tour-skip">Skip</button><button class="go" data-a="tour-next">Next</button></div></div>`;
    this.root.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset.a;
      if (a === "tour-next") next(this.hint!.id);
      if (a === "tour-skip") skip();
    });
    addEventListener("resize", () => this.place());
  }

  private el = (q: string) => this.root.querySelector<HTMLElement>(q)!;
  private get field() {
    return this.hint && this.page.querySelector<HTMLElement>(FIELDS[this.hint.at]);
  }

  show(hint?: ShopHint) {
    const old = this.hint;
    const focused = this.root.contains(document.activeElement);
    this.hint = hint;
    this.root.hidden = !hint;
    if (!hint) return;
    this.el("b").textContent = hint.step ? `${hint.step}/${hint.of}` : "";
    if (this.el("p").textContent !== hint.text) this.el("p").textContent = hint.text;
    this.el('[data-a="tour-next"]').hidden = !hint.next;
    this.el('[data-a="tour-skip"]').textContent = hint.step === hint.of ? "Close" : "Skip";
    // The genomes to choose from stand out among the three.
    if (hint.at === "genes") for (const gene of this.page.querySelectorAll(".gene.can")) gene.classList.add("hinted");
    this.place();
    if (!byKeys() || (hint.id === old?.id && !focused)) return;
    const field = this.field;
    const button = hint.next ? this.el('[data-a="tour-next"]') : hint.at === "genes" ? field?.querySelector<HTMLElement>(".gene.can") : field?.matches("button") ? field : field?.querySelector<HTMLElement>("button");
    button?.focus({ preventScroll: true });
  }

  private place() {
    const field = this.field?.getBoundingClientRect();
    if (!field) return;
    const view = { width: innerWidth, height: innerHeight };
    const text = this.el(".lesson");
    const { side, left, top } = placeBy(field, { width: text.offsetWidth, height: text.offsetHeight }, view);
    text.dataset.side = side;
    Object.assign(text.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
    // The tip points at the middle of the field, as far as the text reaches.
    const along = side === "right" || side === "left" ? field.top + field.height / 2 - top : field.left + field.width / 2 - left;
    const reach = side === "right" || side === "left" ? text.offsetHeight : text.offsetWidth;
    text.style.setProperty("--tip", `${Math.round(Math.max(16, Math.min(reach - 16, along)))}px`);
    Object.assign(this.el(".lit").style, { left: `${field.left - LIT}px`, top: `${field.top - LIT}px`, width: `${field.width + 2 * LIT}px`, height: `${field.height + 2 * LIT}px` });
  }
}
