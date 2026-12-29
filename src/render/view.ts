import { Mesh, MeshLambertMaterial, Vector2, Vector3 } from "three";
import { towerStats } from "../sim/stats";
import { rangeNow } from "../sim/aliens";
import { STEP, type Game } from "../sim/game";
import { boostsFor, groundOf } from "../sim/ground";
import type { Drill, GameEvent, GameMap, Point, Tower, TowerKind } from "../sim/types";
import { Beats } from "./beats";
import { type BiomeLook, lookOf } from "./biome";
import { BoardCamera } from "./camera";
import { Crowd } from "./crowd";
import type { Covered, Insets } from "./frame";
import { Effects } from "./fx";
import { Helpers } from "./helpers";
import { type Model, SLOW } from "./models";
import { hash01 } from "./noise";
import { CellView, Bars, RangeView, SpotView } from "./overlay";
import type { Quality } from "./quality";
import { createCore, createDeposits, createNest, createScenery } from "./scenery";
import { type Players, show } from "./shows";
import { PATH_DEPTH, cellHeight, toWorld, worldX, worldZ } from "./space";
import { Stage } from "./stage";
import { TIME, WORLD } from "./surface";
import { type Terrain, createTerrain } from "./terrain";
import { Units, modelIn } from "./units";

/** Shows one mission. Reads the state every frame and events once; all memory here is for drawing only. */
export class BoardView implements Players {
  readonly stage: Stage;
  readonly camera: BoardCamera;
  private map: GameMap;
  private look: BiomeLook;
  private terrain: Terrain;
  readonly fx: Effects;
  readonly bars = new Bars();
  readonly crowd: Crowd;
  readonly units: Units;
  readonly helpers: Helpers;
  private range: RangeView;
  private spots: SpotView;
  /** The cell the keyboard is on. */
  private cursor: CellView;
  private nest: ReturnType<typeof createNest>;
  readonly core: ReturnType<typeof createCore>;
  private deposits: ReturnType<typeof createDeposits>;
  private ghost: { key: string; model: Model } | undefined;
  private ghostMaterial = new MeshLambertMaterial({ color: 0x59d9ff, emissive: 0x0b4a60, transparent: true, opacity: 0.72 });
  private vents: Point[];
  private selected: Tower | Drill | undefined;
  time = 0;
  readonly beats = new Beats();
  /** Beats of the air, which never stop. */
  private airs = new Beats();
  private wall = 0;

  constructor(private host: HTMLElement, readonly game: Game, quality: Quality) {
    this.map = game.mission.map;
    this.look = lookOf(this.map);
    this.vents = this.map.cells.flatMap((c, i) => (c === "vent" ? [{ x: i % this.map.width, y: Math.floor(i / this.map.width) }] : []));
    this.camera = new BoardCamera(this.map);
    this.stage = new Stage(host, this.camera.camera, quality, this.map.width / 2 + 3, this.look);
    this.terrain = createTerrain(this.map, this.stage.renderer, quality);
    this.nest = createNest(this.map);
    this.core = createCore(this.map);
    this.deposits = createDeposits(this.map);
    this.fx = new Effects(this.look);
    this.range = new RangeView(this.map);
    this.spots = new SpotView(this.map);
    this.cursor = new CellView(this.map);
    this.crowd = new Crowd(this, quality.coarse);
    this.units = new Units(this, this.crowd, this.stage.scene);
    this.helpers = new Helpers(this, this.crowd, this.units);
    this.stage.scene.add(
      this.terrain.group,
      createScenery(this.map, this.terrain.pathDistance, quality.flora, quality.coarse),
      this.nest.group,
      this.core.group,
      ...this.deposits.map((d) => d.group),
      this.crowd.swarm.group,
      this.fx.group,
      this.helpers.traps.group,
      this.helpers.drones.group,
      this.helpers.robots.group,
      this.helpers.links.group,
      this.crowd.ice.group,
      this.bars.mesh,
      this.range.group,
      this.spots.mesh,
      this.units.cells.mesh,
      this.cursor.mesh,
    );
    WORLD.uSlow.value.setRGB(...SLOW[game.mission.builder ?? "gunner"]);
    this.resize();
  }

  resize(insets?: Insets, covered?: Covered) {
    const { clientWidth: w, clientHeight: h } = this.host;
    this.camera.resize(w, h, insets, covered);
    this.stage.resize(w, h);
  }

  dispose() {
    this.ghostMaterial.dispose();
    this.fx.dispose();
    this.helpers.dispose();
    this.crowd.dispose();
    this.stage.dispose();
  }

  private toWorld = (p: Point, y = 0) => toWorld(this.map, p, y);

  private onScreen(clientX: number, clientY: number) {
    const r = this.host.getBoundingClientRect();
    return new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  }

  /** The place on the board under a screen point, in cells with their fraction. */
  spot(clientX: number, clientY: number): Point | undefined {
    const hit = this.camera.ground(this.onScreen(clientX, clientY));
    if (!hit) return;
    const at = { x: hit.x - worldX(this.map, 0), y: hit.z - worldZ(this.map, 0) };
    return at.x >= -0.5 && at.y >= -0.5 && at.x < this.map.width - 0.5 && at.y < this.map.height - 0.5 ? at : undefined;
  }

  /** The board cell under a screen point, if any. */
  pick(clientX: number, clientY: number): Point | undefined {
    const at = this.spot(clientX, clientY);
    // `+ 0` turns the -0 of rounding into 0.
    return at && { x: Math.round(at.x) + 0, y: Math.round(at.y) + 0 };
  }

  /** Takes hold of the ground for `drag`. */
  grab(clientX: number, clientY: number) {
    const ground = this.camera.ground(this.onScreen(clientX, clientY));
    return ground && { ground, zoom: this.camera.zoomed };
  }

  drag(held: NonNullable<ReturnType<BoardView["grab"]>>, clientX: number, clientY: number, scale: number) {
    this.camera.drag(held.ground, this.onScreen(clientX, clientY), held.zoom * scale);
  }

  /** Screen position of a cell, in CSS pixels of the host. */
  project(p: Point, height = 0) {
    const v = this.toWorld(p, height).project(this.camera.camera);
    return { x: ((v.x + 1) / 2) * this.host.clientWidth, y: ((1 - v.y) / 2) * this.host.clientHeight };
  }

  /** The place of some cells on the screen. */
  box(cells: Point[]) {
    const edge = [-0.5, 0.5];
    const corners = cells.flatMap(({ x, y }) => edge.flatMap((dx) => edge.map((dy) => this.project({ x: x + dx, y: y + dy }, cellHeight(this.map, x, y)))));
    const [xs, ys] = [corners.map((p) => p.x), corners.map((p) => p.y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
  }

  /** Frames the cell the keyboard is on, and brings it into view when only a part of the board is seen. */
  mark(at: Point | undefined) {
    this.cursor.begin();
    if (at) this.cursor.put(at, 0xffffff, "#ffffff");
    this.cursor.end();
    if (!at || !this.camera.moved) return;
    const { x, y } = this.project(at);
    const [w, h] = [this.host.clientWidth, this.host.clientHeight];
    const { x: worldX, z } = this.toWorld(at);
    if (x < w * 0.2 || x > w * 0.8 || y < h * 0.25 || y > h * 0.7) this.camera.aim(worldX, z);
  }

  /** What the player is about to place, or nothing. */
  preview(kind: TowerKind | "drill" | undefined, at?: Point, ok = true) {
    this.selected = undefined;
    this.terrain.setBuild(!!kind);
    this.spots.show(!kind ? [] : kind === "drill" ? this.game.state.deposits.filter((d) => !this.game.drillBlocked(d.x, d.y)) : boostsFor(this.game, kind).flatMap((b) => b.at));
    this.helpers.plan = kind && kind !== "drill" && at && ok ? { kind, at } : undefined;
    if (!kind || !at) {
      if (this.ghost) this.stage.scene.remove(this.ghost.model.root);
      this.ghost = undefined;
      this.range.hide();
      return;
    }
    if (this.ghost?.key !== kind) {
      if (this.ghost) this.stage.scene.remove(this.ghost.model.root);
      const model = modelIn(this.game.mission, kind, 1);
      model.root.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.material = this.ghostMaterial;
        o.castShadow = o.receiveShadow = false;
      });
      this.ghost = { key: kind, model };
      this.stage.scene.add(model.root);
    }
    const better = ok && kind !== "drill" && groundOf(this.game.mission, { kind, ...at })?.helps;
    this.ghostMaterial.color.set(!ok ? 0xff3b47 : better ? 0x5affc4 : 0x59d9ff);
    this.ghost.model.root.position.copy(this.toWorld(at, cellHeight(this.map, at.x, at.y)));
    this.range.show(at, kind === "drill" ? 0 : towerStats(this.game.mission, { kind, level: 1, ...at }).range, ok);
  }

  select(unit: Tower | Drill | undefined) {
    this.selected = unit;
    if (unit) this.ring();
    else this.range.hide();
  }
  /** The ring of what is selected: dust makes it smaller for as long as it lasts. */
  private ring() {
    const unit = this.selected;
    if (unit) this.range.show(unit, "kind" in unit ? rangeNow(this.game, unit) : 0);
  }

  consume(events: GameEvent[]) {
    for (const e of events) show(e, this);
  }

  /** `alpha`: how far the clock is between two ticks; `dt`: game seconds since the last frame (0 while paused). */
  render(alpha: number, dt: number, real: number) {
    const s = this.game.state;
    const after = dt || (s.status === "wave" ? 0 : real);
    this.time += dt;
    this.wall += real;
    this.beats.advance(dt);
    this.airs.advance(real);
    TIME.value = this.wall;

    this.ring();
    this.bars.begin();
    this.crowd.render(alpha, dt, after);
    this.units.render(dt, real, after);
    this.helpers.drawRobots(after, dt > 0);
    this.bars.end();
    s.deposits.forEach((d, i) => this.deposits[i].setLeft(d.left / d.total));

    if (dt) this.drawShells(alpha);
    this.helpers.drawTraps(alpha, dt);
    this.helpers.drawLinks();
    this.helpers.drawDrones(after, dt > 0);
    this.drawAir();
    this.core.update(this.wall, real);
    for (const { at, color, power, radius } of [this.nest.light(this.wall), this.core.light(this.wall)]) this.fx.lamp(at, color, power, radius);
    this.units.shine();
    this.fx.update(after);
    this.fx.paint(this.stage.renderer);
    this.camera.update(real, this.wall);
    this.stage.render(real, dt > 0 || !!this.crowd.dying.length);
  }

  private drawShells(alpha: number) {
    for (const shell of this.game.state.shells) {
      /** Where it was a moment ago. */
      const place = (ago: number) => {
        const t = Math.min(1, Math.max(0, shell.time + alpha * STEP - ago) / shell.flight);
        const to = this.toWorld(shell.to, -PATH_DEPTH);
        if (shell.bomb) return this.toWorld(shell.from, 1).lerp(to, t * t);
        const p = this.toWorld(shell.from, 0.75).lerp(to, t);
        p.y += Math.sin(t * Math.PI) * (0.9 + shell.flight * 0.8);
        return p;
      };
      this.beats.each(1, 0, 0, (ago) => (shell.bomb ? this.fx.falling(place(ago)) : this.fx.trail(place(ago))));
      if (!shell.bomb) this.fx.shine(place(0));
    }
  }

  /** What drifts, falls and steams by itself, also in a pause. */
  private drawAir() {
    const over = (beat: number, height: number, a: number, b: number) => new Vector3((hash01(beat, a) - 0.5) * (this.map.width + 6), height, (hash01(beat, b) - 0.5) * (this.map.height + 4));
    const { air } = this.look;
    this.airs.each(air.rate, 5, 0, (_, beat) => this.fx.drift(over(beat, 0.1, 6, 7), air));
    this.airs.each(air.ash, 8, 0, (_, beat) => this.fx.ash(over(beat, 4.5, 9, 10), air.fall));
    if (this.vents.length) this.airs.each(0.3, 11, 0, (_, beat) => this.fx.steam(this.toWorld(this.vents[Math.floor(hash01(beat, 12) * this.vents.length)], 0.12)));
  }
}
