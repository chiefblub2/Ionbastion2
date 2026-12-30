import { modelIcons } from "./render/icons";
import { QUALITY, type QualityLevel, loadQuality, saveQuality } from "./render/quality";
import { Showcase } from "./render/showcase";
import { BoardView } from "./render/view";
import { losing, readFlag, writeFlag } from "./run/storage";
import type { Game } from "./sim/game";
import { genesOf, towerFactor } from "./sim/mutation";
import type { GameEvent, Point } from "./sim/types";
import type { Telemetry } from "./telemetry/telemetry";
import { CALM } from "./ui/device";
import { UNSAVED, adaptText, earlyText, incomeText } from "./ui/facts";
import { Hud, type HudActions, type HudRun, type Tool, toolsOf } from "./ui/hud";
import type { Keymap } from "./ui/keymap";
import type { ScreenActions } from "./ui/screens";

/** What the buttons over the board do that this class does by itself. */
type Own = "whole" | "slim" | "grown" | "quality";

export interface CockpitActions extends Omit<HudActions, Own> {
  game: () => Game;
  /** What the run says about the mission. */
  about: () => HudRun;
  /** The view is a new one and knows nothing yet of what the player holds or has selected. */
  shown: () => void;
}

/** Milliseconds between two words that a shot was resisted: often enough to be seen, never a rain of words. */
const RESISTED_EVERY = 2000;

/** What the player sees of a mission: the board with the interface over it, or the tower of the workshop in its place. */
export class Cockpit {
  readonly board = Object.assign(document.createElement("div"), { className: "board" });
  /** Both are there from the first `show` on, and new after each one. */
  view!: BoardView;
  hud!: Hud;
  level: QualityLevel = loadQuality();
  /** Stands in for the board while the workshop is open. */
  showcase: Showcase | undefined;
  /** What stands in it. */
  private exhibited = "";
  /** Whether the player has made the build menu small. */
  private slim = readFlag("slim") === "on";
  /** Whether the player knows that nothing can be saved here. */
  private warned = false;
  private said = 0;

  constructor(private app: HTMLElement, private keymap: Keymap, private telemetry: Pick<Telemetry, "performance" | "tell">, private on: CockpitActions) {}

  /** Builds view and interface for the mission on the board. */
  show() {
    const { app, board, keymap, on } = this;
    const game = on.game();
    const hidden = this.hud?.hidden ?? false;
    this.view?.dispose();
    this.hud?.dispose();
    this.view = new BoardView(board, game, QUALITY[this.level]);
    const look = (t: Tool): Parameters<typeof modelIcons>[0][number] => (t === "drill" ? [t] : [t, genesOf(game.mission, t)]);
    const icon = (tool: Tool) => modelIcons(toolsOf(game.mission).map(look))(...look(tool));
    this.hud = new Hud(app, game, keymap, { ...on, whole: () => this.view.camera.reset(), slim: this.toggleSlim, grown: this.fit, quality: this.nextQuality }, icon, on.about());
    this.hud.slim(this.slim);
    this.hud.hide(hidden);
    this.fit();
    on.shown();
  }

  /** Gives the board the room the interface leaves. */
  fit = () => {
    this.view.resize(this.hud.insets(), this.hud.covered());
    this.showcase?.resize();
  };

  /** The interface comes up or goes away with the board. */
  hide(hidden: boolean) {
    this.hud.hide(hidden);
    this.fit();
  }

  toggleSlim = () => {
    this.slim = !this.slim;
    writeFlag("slim", this.slim ? "on" : "off");
    this.hud.slim(this.slim);
    this.fit();
  };

  private nextQuality = () => {
    const from = this.level;
    this.telemetry.performance();
    this.level = from === "high" ? "low" : from === "low" ? "medium" : "high";
    this.telemetry.tell("quality.change", { from, to: this.level });
    saveQuality(this.level);
    this.show();
  };

  /** Shows a tower in the workshop; without one the board comes back. */
  exhibit: ScreenActions["exhibit"] = (what) => {
    if (!what) {
      this.showcase?.dispose();
      this.showcase = undefined;
      return;
    }
    this.showcase ??= new Showcase(this.board, QUALITY[this.level], () => this.app.querySelector(".turntable")?.getBoundingClientRect(), CALM.matches);
    // The same tower again, just paid for, keeps standing as it is.
    const next = JSON.stringify([what.kind, what.level, what.genes]);
    if (next !== this.exhibited || !this.showcase.filled) this.showcase.show(what);
    this.exhibited = next;
  };

  /** Says once that nothing can be saved here. */
  warn() {
    if (this.warned || !losing() || this.hud.hidden) return;
    this.warned = true;
    this.hud.toast(UNSAVED, true, 6000);
  }

  /** What the interface says about events. */
  announce(events: GameEvent[]) {
    const { hud, view } = this;
    const { mission, state } = this.on.game();
    for (const e of events) {
      if (e.type === "mine") hud.float(view.project(e.at, 0.9), `+${e.amount}`, "ore");
      if (e.type === "hit" && e.factor < 1) this.resisted(e.at);
      if (e.type === "spray" && towerFactor(mission, state.towers.find((t) => t.id === e.tower)!) < 1) this.resisted(e.to);
      if (e.type === "adapt") hud.toast(adaptText(e.damage), true, 3000);
      if (e.type === "shielded") hud.toast(`Core Shield: ${e.left} left`, false, 2600);
      if (e.type === "early") hud.toast(earlyText(e), false, 3600);
      if (e.type === "wave-clear") hud.toast(incomeText(e), false, 3600);
      if (e.type === "drill-lost") hud.toast("Drill destroyed", true);
    }
  }

  private resisted(at: Point) {
    if (performance.now() - this.said < RESISTED_EVERY) return;
    this.said = performance.now();
    this.hud.float(this.view.project(at, 0.8), "Resisted", "resisted");
  }
}
