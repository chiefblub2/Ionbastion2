import type { BoardView } from "./render/view";
import { drillPrice, drillRate } from "./sim/mining";
import { boostsFor, groundOf } from "./sim/ground";
import type { Game } from "./sim/game";
import { dist } from "./sim/path";
import type { Command, Drill, Point, Refusal, Result, Tower, TowerKind } from "./sim/types";
import { cellHeight } from "./render/space";
import { snap } from "./touch";
import { cellShort, groundText } from "./ui/facts";
import type { Label, Tool } from "./ui/hud";

const same = (a?: Point, b?: Point) => a?.x === b?.x && a?.y === b?.y;

export interface HandActions {
  game: () => Game;
  view: () => BoardView;
  /** Whether a finger was the last pointer. */
  touching: () => boolean;
  command: (c: Command) => Result;
  /** A finger chose a cell where this cannot stand. */
  refused: (c: Command, why: Refusal) => void;
}

/** What the player holds, points at and has selected, and what the board shows of it. */
export class Hand {
  tool: Tool | undefined;
  private id: number | undefined;
  private hover: Point | undefined;
  /** Where the mouse was last. */
  private mouse: Point | undefined;
  /** Whether the player goes from cell to cell with the keyboard. */
  private keys = false;

  constructor(private on: HandActions) {}

  /** The tower or drill that is selected, while it stands. */
  get selected(): Tower | Drill | undefined {
    return this.units.find((u) => u.id === this.id);
  }
  private get units(): (Tower | Drill)[] {
    const { towers, drills } = this.on.game().state;
    return [...towers, ...drills];
  }
  private unitAt = (p: Point) => this.units.find((u) => same(u, p));
  private refusal(tool: Tool, p: Point) {
    return tool === "drill" ? this.on.game().drillBlocked(p.x, p.y) : this.on.game().blocked(p.x, p.y);
  }

  /** Shows on the board what is held or selected. */
  refresh() {
    const view = this.on.view();
    const { tool, hover } = this;
    view.mark(this.keys ? hover : undefined);
    if (tool) return view.preview(tool, hover, !!hover && !this.refusal(tool, hover));
    view.preview(undefined);
    view.select(this.selected);
  }

  /** Forgets everything, for a new mission. */
  empty() {
    this.tool = this.id = this.hover = this.mouse = undefined;
    this.keys = false;
  }

  pick(next: Tool | undefined) {
    this.tool = next;
    if (this.on.touching() && !this.keys) this.hover = this.mouse = undefined;
    this.id = undefined;
    this.refresh();
  }

  private build(tool: Tool, at: Point): Command {
    return tool === "drill" ? { type: "drill", ...at } : { type: "build", tower: tool, ...at };
  }

  private place(tool: Tool, at: Point, again = false) {
    const result = this.on.command(this.build(tool, at));
    if (result.ok && !again) this.pick(undefined);
  }
  /** Builds where the first tap has shown it. */
  confirm() {
    if (this.tool && this.hover) this.place(this.tool, this.hover);
  }

  point(at: Point | undefined) {
    // Browsers also tell of a mouse that lies still.
    if (same(at, this.mouse)) return;
    const had = this.keys;
    this.keys = false;
    this.hover = this.mouse = at;
    if (this.tool || had) this.refresh();
  }

  /** The keyboard goes one cell on. It begins where the mouse was, at what is selected, or at `start`. */
  step(right: number, down: number, start?: Point) {
    const { width, height } = this.on.game().mission.map;
    const from = this.hover ?? this.selected;
    const by = this.on.view().camera.along(right, down);
    const clamp = (v: number, most: number) => Math.max(0, Math.min(most - 1, v));
    this.hover = from
      ? { x: clamp(from.x + by.x, width), y: clamp(from.y + by.y, height) }
      : { ...(start ?? { x: Math.floor(width / 2), y: Math.floor(height / 2) }) };
    this.keys = true;
    this.refresh();
  }
  /** Whether the keyboard holds something over a cell. */
  get aims() {
    return this.keys && !!this.tool;
  }
  /** What a click does, on the cell the keyboard is on. */
  enter(again: boolean) {
    if (this.keys) this.click(this.hover, again);
  }

  click(at: Point | undefined, again: boolean) {
    if (this.tool && at) return this.place(this.tool, at, again);
    this.id = at && this.unitAt(at)?.id;
    this.refresh();
  }

  /** Fingers cover what they touch: the first tap shows the tower on the cell, the second or the check mark builds it. */
  tap(at: Point | undefined) {
    const { map } = this.on.game().mission;
    const { tool } = this;
    this.keys = false;
    this.mouse = undefined;
    if (!tool) {
      this.id = at && this.unitAt(snap(map, at, (p) => !!this.unitAt(p)))?.id;
      return this.refresh();
    }
    if (!at) return;
    const cell = snap(map, at, (p) => !this.refusal(tool, p), tool === "drill" ? 1.5 : undefined);
    const why = this.refusal(tool, cell);
    if (why) this.on.refused(this.build(tool, cell), why);
    else if (same(cell, this.hover)) return this.place(tool, cell);
    this.hover = cell;
    this.refresh();
  }

  /** Where the check mark goes that builds what a tap has shown. */
  spot() {
    const { tool, hover } = this;
    return tool && hover && this.on.touching() && !this.refusal(tool, hover) ? this.on.view().project(hover) : undefined;
  }

  /** What the board says about its cells while something is held. */
  labels(): Label[] {
    return this.tool === "drill" ? this.depositLabels() : this.tool ? this.groundLabels(this.tool) : [];
  }

  /** Every free deposit says what it holds, and the chosen one how soon the drill has paid for itself. */
  private depositLabels(): Label[] {
    const game = this.on.game();
    const price = drillPrice(game.state);
    const seconds = Math.round(price / drillRate(game.mission, 1));
    const free = game.state.deposits.filter((d) => !game.drillBlocked(d.x, d.y));
    return free.map((d) => {
      const near = same(d, this.hover);
      // Away from the edges of the board, where the panels are; of two close together in a row, one says it on the other side.
      const flips = (o: Point): boolean => {
        const next = [1, 2].map((off) => free.find((n) => n.y === o.y && n.x === o.x - off)).find(Boolean);
        return !!next && !flips(next);
      };
      const below = d.y < game.mission.map.height / 2 !== flips(d);
      const gain = d.left > price ? `pays off after ${seconds} s` : "less than the drill costs";
      return { at: this.on.view().project({ x: d.x, y: d.y + (below ? 0.6 : 0) }, below ? 0 : 0.75), near, below, text: near ? `${d.left} ore · ${gain}` : `${d.left} ore` };
    });
  }

  /** The cells that would make a tower better say how, and the one below the pointer says it in full. */
  private groundLabels(kind: TowerKind): Label[] {
    const { hover } = this;
    const game = this.on.game();
    const { map, mods } = game.mission;
    const label = (p: Point, text: string, rest: Pick<Label, "near" | "boost">): Label => {
      const below = p.y < map.height / 2;
      return { at: this.on.view().project({ x: p.x, y: p.y + (below ? 0.6 : 0) }, cellHeight(map, p.x, p.y) + (below ? 0 : 0.5)), text, below, ...rest };
    };
    const under = hover && !this.refusal(kind, hover) ? groundOf(game.mission, { kind, ...hover }) : undefined;
    const labels = boostsFor(game, kind).filter(({ at }) => !(under && at.some((p) => same(p, hover)))).map(({ cell, at }) => {
      // One for all neighbours, at the cell in their middle.
      const off = (p: Point) => at.reduce((sum, o) => sum + dist(p, o), 0);
      return label(at.reduce((a, b) => (off(b) < off(a) ? b : a)), cellShort(cell, mods), { near: false, boost: "yes" });
    });
    return under ? [...labels, label(hover!, groundText(under, mods), { near: true, boost: under.helps ? "yes" : "no" })] : labels;
  }
}
