import { Mesh, MeshLambertMaterial, Vector2, Vector3 } from "three";
import { ALIENS } from "../content/aliens";
import { GENOMES } from "../content/genomes";
import { TOWERS } from "../content/towers";
import { burrowOf, hardshipOf, callersOf, isBelow, phaseOf, veilOn } from "../sim/aliens";
import { kindsIn } from "../content/race";
import { dist, pointAt } from "../sim/path";
import { towerStats } from "../sim/combat";
import { boostsFor, groundOf } from "../sim/ground";
import { STEP, type Game } from "../sim/game";
import { linking, linksOf } from "../sim/links";
import { type Squad, placeOf } from "../sim/troops";
import { ROLL_SPEED as BLADE_SPEED, THROW } from "../sim/traps";
import { drillMaxHp } from "../sim/mining";
import { genesOf } from "../sim/mutation";
import type { Alien, AlienKind, Drill, GameEvent, GameMap, Point, Tower, TowerKind } from "../sim/types";
import { FLIGHT, type Pose, STRIDE, Swarm } from "./aliens";
import { Beats } from "./beats";
import { type BiomeLook, lookOf } from "./biome";
import { BoardCamera } from "./camera";
import type { Insets } from "./frame";
import { Effects } from "./fx";
import { LOOKS, type Model, SLOW, createModel } from "./models";
import { hash01 } from "./noise";
import { Bars, CellView, RangeView, SpotView, barHeight } from "./overlay";
import { FX } from "./palette";
import type { Quality } from "./quality";
import { createCore, createDeposits, createNest, createScenery } from "./scenery";
import { PATH_DEPTH, cellHeight, smoothAt, worldX, worldZ } from "./space";
import { Stage } from "./stage";
import { TIME, WORLD } from "./surface";
import { type Terrain, createTerrain } from "./terrain";
import { RobotView, isCommander } from "./robots";
import { DroneView, isPilot } from "./drones";
import { LINK_EDGE, LINK_HEIGHT } from "./towers/engineer";
import { LinkView } from "./links";
import { IceView } from "./ice";
import { TrapView } from "./traps";

interface Unit {
  model: Model;
  key: string;
  yaw: number;
  /** How far the barrel is pushed back after a shot; for a drill the seconds it has worked. */
  kick: number;
  /** How fast a drill runs, 0 to 1: it needs a moment to start and to stop. */
  pace: number;
  /** The alien last shot at; the turret follows it between shots. */
  follow?: number;
}

const DEATH_TIME = 0.85;
/** Drones and robots are larger once they have left their tower. */
const OUTSIDE = 1.1;
const turnTo = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** 0 to 1 with a soft start and end. */
const ease = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** Shows one mission. Reads the state every frame and events once; all memory here is for drawing only. */
export class BoardView {
  readonly stage: Stage;
  readonly camera: BoardCamera;
  private map: GameMap;
  private look: BiomeLook;
  private terrain: Terrain;
  private swarm: Swarm;
  private fx: Effects;
  private traps = new TrapView();
  private bars = new Bars();
  private range: RangeView;
  private spots: SpotView;
  private cells: CellView;
  private nest: ReturnType<typeof createNest>;
  private core: ReturnType<typeof createCore>;
  private deposits: ReturnType<typeof createDeposits>;
  private units = new Map<number, Unit>();
  /** `low`: how far a flyer has been pulled down, 1 on the ground. */
  private poses = new Map<number, Pose & { kind: AlienKind; low: number }>();
  private flashes = new Map<number, number>();
  private bites = new Map<number, number>();
  private dying: { kind: AlienKind; pose: Pose; age: number }[] = [];
  private ghost: { key: string; model: Model } | undefined;
  private ghostMaterial = new MeshLambertMaterial({ color: 0x59d9ff, emissive: 0x0b4a60, transparent: true, opacity: 0.72 });
  private vents: Point[];
  private ice = new IceView();
  private drones = new DroneView();
  private robots = new RobotView();
  /** Whom each robot fought last. */
  private foes = new Map<number, number>();
  private links = new LinkView();
  /** Who stands frozen, to show how it breaks out. */
  private frozen = new Set<number>();
  private time = 0;
  /** Beats of the fight, which stop with it, and of the air, which never stop. */
  private beats = new Beats();
  private airs = new Beats();
  /** The last time held aliens hit back. */
  private round = 0;
  private wall = 0;

  constructor(private host: HTMLElement, private game: Game, quality: Quality) {
    this.map = game.mission.map;
    this.look = lookOf(this.map);
    this.vents = this.map.cells.flatMap((c, i) => (c === "vent" ? [{ x: i % this.map.width, y: Math.floor(i / this.map.width) }] : []));
    this.camera = new BoardCamera(this.map);
    this.stage = new Stage(host, this.camera.camera, quality, this.map.width / 2 + 3, this.look);
    this.terrain = createTerrain(this.map, this.stage.renderer, quality);
    this.nest = createNest(this.map);
    this.core = createCore(this.map);
    this.deposits = createDeposits(this.map);
    this.swarm = new Swarm(kindsIn(game.mission.waves), game.mission.swarm);
    this.fx = new Effects(this.look);
    this.range = new RangeView(this.map);
    this.spots = new SpotView(this.map);
    this.cells = new CellView(this.map);
    this.stage.scene.add(
      this.terrain.group,
      createScenery(this.map, this.terrain.pathDistance, quality.flora),
      this.nest.group,
      this.core.group,
      ...this.deposits.map((d) => d.group),
      this.swarm.group,
      this.fx.group,
      this.traps.group,
      this.drones.group,
      this.robots.group,
      this.links.group,
      this.ice.mesh,
      this.bars.mesh,
      this.range.group,
      this.spots.mesh,
      this.cells.mesh,
    );
    WORLD.uSlow.value.setRGB(...SLOW[game.mission.builder ?? "gunner"]);
    this.resize();
  }

  resize(insets?: Insets) {
    const { clientWidth: w, clientHeight: h } = this.host;
    this.camera.resize(w, h, insets);
    this.stage.resize(w, h);
  }

  dispose() {
    this.ghostMaterial.dispose();
    this.fx.dispose();
    this.traps.dispose();
    this.drones.dispose();
    this.robots.dispose();
    this.links.dispose();
    this.ice.dispose();
    this.stage.dispose();
  }

  private toWorld = (p: Point, y = 0) => new Vector3(worldX(this.map, p.x), y, worldZ(this.map, p.y));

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

  /** What the player is about to place, or nothing. */
  preview(kind: TowerKind | "drill" | undefined, at?: Point, ok = true) {
    this.terrain.setBuild(!!kind);
    this.spots.show(!kind ? [] : kind === "drill" ? this.game.state.deposits.filter((d) => !this.game.drillBlocked(d.x, d.y)) : boostsFor(this.game, kind).flatMap((b) => b.at));
    this.plan = kind && kind !== "drill" && at && ok ? { kind, at } : undefined;
    if (!kind || !at) {
      if (this.ghost) this.stage.scene.remove(this.ghost.model.root);
      this.ghost = undefined;
      this.range.hide();
      return;
    }
    if (this.ghost?.key !== kind) {
      if (this.ghost) this.stage.scene.remove(this.ghost.model.root);
      const model = this.model(kind, 1);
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
    if (!unit) this.range.hide();
    else this.range.show(unit, "kind" in unit ? towerStats(this.game.mission, unit).range : 0);
  }

  /** The model of a tower with the genome it has in this mission. */
  private model(kind: TowerKind | "drill", level: number) {
    return kind === "drill" ? createModel(kind, level) : createModel(kind, level, genesOf(this.game.mission, kind));
  }

  private unit(id: number, kind: TowerKind | "drill", level: number, at: Point) {
    const key = `${kind}-${level}`;
    let u = this.units.get(id);
    if (u?.key === key) return u;
    const model = this.model(kind, level);
    model.root.position.copy(this.toWorld(at, cellHeight(this.map, at.x, at.y)));
    if (u) this.stage.scene.remove(u.model.root);
    // Its drones are drawn on their own.
    if (model.docks) model.barrel.visible = false;
    u = { model, key, yaw: u?.yaw ?? this.facing(id, kind, at), kick: kind === "drill" ? (u?.kick ?? hash01(id) * 9) : 0, pace: u?.pace ?? 0, follow: u?.follow };
    this.units.set(id, u);
    this.stage.scene.add(model.root);
    return u;
  }

  /** Where a new tower looks: what guards one place turns to the path, the others stand as they were put. */
  private facing(id: number, kind: TowerKind | "drill", at: Point) {
    if (kind === "drill" || !(["gate", "cloud", "mines"].includes(TOWERS[kind].levels[0].attack.kind) || isCommander(kind))) return -Math.PI / 2 + (hash01(id) - 0.5);
    const near = this.map.path.reduce((a, b) => (dist(b, at) < dist(a, at) ? b : a));
    return -Math.atan2(near.y - at.y, near.x - at.x);
  }

  private muzzle(id: number) {
    const u = this.units.get(id);
    if (!u) return;
    u.model.root.updateMatrixWorld(true);
    return u.model.barrel.localToWorld(new Vector3(u.model.muzzle, 0, 0));
  }

  /** Turns the head of a tower at once to what it hits, and lets it follow. */
  private turnTower(id: number, to: Point, alien: number) {
    const u = this.units.get(id);
    const tower = this.game.state.towers.find((t) => t.id === id);
    if (!u || !tower) return;
    u.yaw = this.aim(u, tower, to);
    u.model.head.rotation.y = u.yaw;
    u.follow = alien;
    return u;
  }

  private aim(u: Unit, at: Point, to: Point) {
    return turnTo(u.yaw, -Math.atan2(to.y - at.y, to.x - at.x));
  }

  consume(events: GameEvent[]) {
    const { towers } = this.game.state;
    const low = -PATH_DEPTH;
    for (const e of events) {
      switch (e.type) {
        case "rail": {
          const u = this.units.get(e.tower);
          if (!u) break;
          const to = this.body(e.hits.at(-1)!) ?? this.toWorld(e.to, low + 0.22);
          const root = u.model.root.position;
          u.yaw = turnTo(u.yaw, -Math.atan2(to.z - root.z, to.x - root.x));
          u.model.head.rotation.y = u.yaw;
          u.follow = e.hits[0];
          this.fx.rail(this.muzzle(e.tower)!, to, FX.kinetic);
          u.kick = 1;
          break;
        }
        case "saw":
        case "lay":
        case "launch": {
          const u = this.units.get(e.tower);
          const tower = towers.find((t) => t.id === e.tower);
          if (!u || !tower) break;
          u.yaw = this.aim(u, tower, e.to);
          u.model.head.rotation.y = u.yaw;
          if (e.type === "launch") this.fx.launch(this.muzzle(e.tower)!);
          else this.fx.throwOff(this.muzzle(e.tower)!);
          u.kick = 1;
          break;
        }
        case "arc": {
          const from = this.muzzle(e.tower);
          if (!from) break;
          const points = e.hits.flatMap((id) => this.body(id) ?? []);
          if (points.length) this.fx.arc([from, ...points], FX.shock);
          break;
        }
        case "spray":
        case "burst": {
          const u = this.turnTower(e.tower, e.to, e.alien);
          if (!u) break;
          u.kick = 1;
          const to = this.body(e.alien) ?? this.toWorld(e.to);
          if (e.type === "spray") this.fx.spray(this.muzzle(e.tower)!, to.setY(low + 0.05), e.radius, FX.acid);
          else this.fx.flak(this.muzzle(e.tower)!, to, e.radius, FX.burst);
          break;
        }
        case "pulse": {
          const u = this.turnTower(e.tower, e.to, e.alien);
          const from = this.muzzle(e.tower);
          if (!u || !from) break;
          u.kick = 1;
          this.fx.pulse(from, this.body(e.alien) ?? this.toWorld(e.to, low + 0.25), FX.kinetic);
          break;
        }
        case "beam": {
          this.turnTower(e.tower, e.to, e.alien);
          const from = this.muzzle(e.tower);
          if (!from) break;
          this.fx.burnTo(from, this.body(e.alien) ?? this.toWorld(e.to, low + 0.2), FX.thermal);
          for (const id of e.pylons) {
            const end = this.muzzle(id);
            // Each of the two draws its half.
            if (end) this.fx.beam(from, from.clone().lerp(end, 0.5), 0xff7a2a, 0.3, 0.55, 1);
          }
          break;
        }
        case "relay": {
          for (const [a, b] of e.legs) {
            const [from, to] = [this.muzzle(a), this.muzzle(b)];
            if (from && to) this.fx.arc([from, to], FX.shock);
          }
          for (const [id, alien] of e.hits) {
            const [from, to] = [this.muzzle(id), this.body(alien)];
            if (from && to) this.fx.arc([from, to], FX.shock);
          }
          break;
        }
        case "drone": {
          const tower = towers.find((t) => t.id === e.tower);
          if (!tower || !isPilot(tower.kind)) break;
          const from = this.drones.at(this.droneKey(e.drone)) ?? this.toWorld(e.at, 1);
          const to = (e.alien !== undefined && this.body(e.alien)) || this.toWorld(e.to, low + 0.2);
          if (tower.kind === "fighter") this.fx.strafe(from, to, FX.kinetic);
          else if (tower.kind === "hunter") this.fx.flak(from, to, e.radius, FX.burst);
          else if (tower.kind === "shocker") this.fx.arc([from, to], FX.shock);
          else if (tower.kind === "sprayer") this.fx.spray(from, to.setY(low + 0.05), e.radius, FX.acid);
          else if (tower.kind === "tractor") this.fx.tow(from, to.setY(Math.max(low + 0.1, to.y - 0.3)), e.radius);
          break;
        }
        case "takeoff": {
          const u = this.units.get(e.tower);
          if (u) this.fx.wash(u.model.root.position);
          break;
        }
        case "robot": {
          const tower = towers.find((t) => t.id === e.tower);
          if (!tower || !isCommander(tower.kind)) break;
          this.foes.set(e.robot, e.alien);
          const key = this.robotKey(e.robot);
          const from = this.robots.at(key) ?? this.toWorld(e.at, 0.4);
          const to = this.body(e.alien) ?? this.toWorld(e.to, low + 0.2);
          this.robots.kick(key);
          if (tower.kind === "trooper") this.fx.strafe(from, to, FX.kinetic);
          else if (tower.kind === "mech") this.fx.flame(from, to, e.radius);
          else if (tower.kind === "baton") this.fx.arc([from, to], FX.shock);
          else if (tower.kind === "crawler") this.fx.chomp(to, FX.acid);
          else if (tower.kind === "jet") this.fx.flak(from, to, e.radius, FX.burst);
          else this.fx.frost(this.toWorld(e.at, low + 0.1), e.radius, FX.frost);
          break;
        }
        case "deploy": {
          const u = this.units.get(e.tower);
          if (u) this.fx.wash(u.model.root.position);
          break;
        }
        case "wreck":
          this.foes.delete(e.robot);
          this.fx.wreck(this.toWorld(e.at, (towers.find((t) => t.id === e.tower)?.kind === "jet" ? FLIGHT : low) + 0.2));
          if (e.radius) this.fx.splash(this.toWorld(e.at, low + 0.1), e.radius, FX.acid);
          break;
        case "cut":
          this.fx.cut(this.toWorld(e.at, low + 0.25), e.broken);
          break;
        case "cloud": {
          const from = this.muzzle(e.tower);
          if (from) this.fx.puffOut(from, this.toWorld(e.to, low + 0.1), e.radius, FX.acid);
          break;
        }
        case "harpoon": {
          const u = this.units.get(e.tower);
          const tower = towers.find((t) => t.id === e.tower);
          if (!u || !tower) break;
          u.yaw = this.aim(u, tower, e.to);
          u.model.head.rotation.y = u.yaw;
          u.follow = e.alien;
          u.kick = 1;
          this.fx.harpoon(this.muzzle(e.tower)!, this.body(e.alien) ?? this.toWorld(e.to, 1), e.radius);
          break;
        }
        case "pull": {
          const tower = towers.find((t) => t.id === e.tower);
          if (!tower) break;
          this.fx.pull(this.toWorld(tower, 0.1), e.radius, FX.pull);
          for (const id of e.aliens) {
            const at = this.body(id);
            if (at) this.fx.mark(at, FX.pull);
          }
          break;
        }
        case "spores":
          this.fx.spores(this.toWorld(e.at, 0.1), e.radius);
          break;
        case "frost": {
          const tower = towers.find((t) => t.id === e.tower);
          if (tower) this.fx.frost(this.toWorld(tower, 0.08), e.radius, FX.frost);
          break;
        }
        case "heal": {
          const from = this.body(e.alien);
          if (from) for (const id of e.targets) {
            const to = this.body(id);
            if (to) this.fx.heal(from.clone().setY(0.45), to, FX.heal);
          }
          break;
        }
        case "heat":
          this.fx.heat(this.toWorld(e.at, 0.15), e.radius);
          this.camera.kick(1.1);
          break;
        case "flare":
          this.fx.flare(this.toWorld(e.at, 0.1), e.radius);
          break;
        case "pop":
          this.fx.pop(this.toWorld(e.at, 0.15), e.radius);
          break;
        case "storm":
          this.fx.storm(this.toWorld(e.at, 0.1), e.radius, e.what);
          if (e.radius > 3) this.camera.kick(0.9);
          break;
        case "freeze": {
          const at = this.body(e.alien) ?? this.toWorld(e.at, 0.2);
          this.frozen.add(e.alien);
          this.fx.ice(at, 0.3);
          break;
        }
        case "leap":
          this.fx.leap(this.toWorld(e.at, 0.05 - PATH_DEPTH));
          break;
        case "crust": {
          const at = this.body(e.alien);
          if (at) this.fx.crust(at, !e.left);
          break;
        }
        case "spared":
          this.core.hit();
          this.fx.spared(this.toWorld(e.at, 0.4));
          this.camera.kick(1.4);
          break;
        case "screech":
          this.fx.screech(this.toWorld(e.at, 0.3), e.radius);
          this.camera.kick(1);
          break;
        case "adapt": {
          const at = this.body(e.alien);
          if (at) this.fx.adapt(at, FX[e.damage]);
          break;
        }
        case "shielded":
          this.fx.shielded(this.toWorld(e.at, 0.35));
          break;
        case "phase": {
          const at = this.body(e.alien);
          if (at) this.fx.screech(at, 1.6);
          this.camera.kick(1);
          break;
        }
        case "blast":
          this.fx.blast(this.toWorld(e.at, low + 0.04), e.radius);
          this.camera.kick(0.35);
          break;
        case "hit":
          // What the swarm resists glances off: a dull chip instead of a bright flash.
          this.flashes.set(e.alien, e.factor < 1 ? 0.25 : 1);
          if (e.factor < 1) {
            const at = this.body(e.alien);
            if (at) this.fx.resist(at);
          }
          break;
        case "death": {
          const pose = this.poses.get(e.alien);
          if (!pose) break;
          this.dying.push({ kind: e.kind, pose: { ...pose, flash: 0.5, bite: 0 }, age: 0 });
          this.fx.death(new Vector3(pose.x, pose.y + 0.3, pose.z), ALIENS[e.kind].size);
          if (ALIENS[e.kind].phases) {
            this.fx.blast(new Vector3(pose.x, 0.4, pose.z), 2.4);
            this.camera.kick(1.6);
          }
          break;
        }
        case "leak":
          this.core.hit();
          this.camera.kick(1);
          this.fx.blast(this.toWorld(e.at, 0.3), 0.7);
          break;
        case "bite":
          this.bites.set(e.alien, 1);
          this.fx.bite(this.toWorld(e.at, 0.35));
          break;
        case "drill-lost":
          this.fx.blast(this.toWorld(e.at, 0.05), 1);
          this.camera.kick(0.7);
          break;
        case "build":
        case "upgrade":
        case "repair":
          this.fx.build(this.toWorld(e.at, cellHeight(this.map, e.at.x, e.at.y) + 0.05));
          break;
      }
    }
  }

  /** Middle of a drawn alien, where shots land. */
  private body(id: number) {
    const p = this.poses.get(id);
    return p && new Vector3(p.x, p.y + (p.y > 0.5 ? 0 : ALIENS[p.kind].size * 0.75), p.z);
  }

  /** Threads from a Binder to whoever shares damage with it. Needs the positions of all of them. */
  private tether(binder: Alien, dt: number) {
    const s = this.game.state;
    const from = this.body(binder.id);
    if (!from) return;
    from.y += 0.4;
    const at = pointAt(this.map, binder.distance);
    for (const a of s.aliens) {
      // A new thread just before the last one fades.
      const beat = this.time / 0.28 + hash01(a.id, binder.id);
      if (Math.floor(beat) === Math.floor(beat - dt / 0.28) || ALIENS[a.kind].link || ALIENS[a.kind].phases || dist(at, pointAt(this.map, a.distance)) > ALIENS[binder.kind].link!.radius) continue;
      const to = this.body(a.id);
      if (to) this.fx.thread(from, to);
    }
  }

  /** How much the way turns ahead. */
  private lean(d: number, heading: number) {
    const [a, b] = [smoothAt(this.map, d + 0.4), smoothAt(this.map, d + 0.64)];
    return turnTo(heading, Math.atan2(b.y - a.y, b.x - a.x)) - heading;
  }

  private pose(alien: Alien, alpha: number, dt: number): Pose & { kind: AlienKind; low: number } {
    const def = ALIENS[alien.kind];
    const d = alien.distance - def.speed * alien.pace * STEP * (1 - alpha);
    const p = smoothAt(this.map, d);
    const a = smoothAt(this.map, d - 0.12);
    const b = smoothAt(this.map, d + 0.12);
    const heading = Math.atan2(b.y - a.y, b.x - a.x);
    // Everyone keeps a lane, so a crowd fills the path instead of a line.
    const lane = (hash01(alien.id, 3) - 0.5) * Math.max(0, 0.66 - def.size * 0.7);
    const { glide } = def;
    // Some take off for part of the way: up and down over half a cell.
    const along = glide ? d % glide.period : 0;
    const flight = def.layer === "air" ? 1 : glide ? ease(Math.min((along - glide.period + glide.above) / 0.6 + 0.5, (glide.period - along) / 0.6 + 0.5)) : 0;
    const air = flight > 0.5;
    // A leap is an arc over the way.
    const far = alien.leap && (def.leap?.cells ?? phaseOf(alien)?.leap?.cells ?? alien.leap);
    const jump = far ? Math.sin((1 - alien.leap! / far) * Math.PI) : 0;
    // A flyer in a net drops fast and rises slowly.
    const low = alien.down ? Math.min(1, (alien.down.time - alien.down.left) / 0.22, alien.down.left / 0.45) : 0;
    const height = FLIGHT * (1 - low) + (0.12 - PATH_DEPTH) * low;
    // A burrower sinks and comes up over half a cell.
    const burrow = burrowOf(alien);
    const { period, below } = burrow ?? { period: 1, below: 0 };
    const phase = d % period;
    const sunk = burrow ? Math.min(1, Math.max(0, Math.min((phase - (period - below)) / 0.5 + 0.5, 1)) + Math.max(0, 1 - phase / 0.5) * Number(d > period)) : 0;
    const flash = Math.max(0, (this.flashes.get(alien.id) ?? 0) - dt * 7);
    const bite = Math.max(0, (this.bites.get(alien.id) ?? 0) - dt * 0.9);
    this.flashes.set(alien.id, flash);
    this.bites.set(alien.id, bite);
    // Out of the nest they rise from below.
    const rise = Math.min(1, Math.max(0, d / 0.7));
    const stride = (air ? this.time : d) * STRIDE[alien.kind] + alien.id;
    // Heavy bodies roll from foot to foot and shake the dust out of the ground.
    const heavy = air ? 0 : Math.max(0, def.size - 0.3);
    if (heavy && !sunk && dt && Math.floor(stride / Math.PI) !== Math.floor((stride - def.speed * alien.pace * dt * STRIDE[alien.kind]) / Math.PI)) {
      const side = Math.cos(stride) > 0 ? 1 : -1;
      this.fx.step(new Vector3(worldX(this.map, p.x) - Math.sin(heading) * (lane + side * def.size * 0.8), 0.04 - PATH_DEPTH, worldZ(this.map, p.y) + Math.cos(heading) * (lane + side * def.size * 0.8)), def.size);
    }
    return {
      kind: alien.kind,
      x: worldX(this.map, p.x) - Math.sin(heading) * lane,
      low,
      y:
        (height * (0.25 + 0.75 * rise) + Math.sin(this.time * 2.2 + alien.id) * 0.06 * (1 - low)) * flight +
        (-PATH_DEPTH - (1 - rise) * 0.45 - sunk * (def.phases ? 1.9 : 0.62) + jump * (0.55 + def.size * 0.5)) * (1 - flight),
      z: worldZ(this.map, p.y) + Math.cos(heading) * lane,
      heading: -heading,
      scale: 0.92 + hash01(alien.id, 4) * 0.2,
      stride,
      // Flyers lean into their curves.
      roll: air ? Math.max(-0.5, Math.min(0.5, turnTo(0, this.lean(d, heading)) * 1.3)) : Math.sin(stride) * Math.min(0.09, 0.02 + heavy * 0.13),
      pitch: air ? 0 : jump ? Math.cos((1 - alien.leap! / far!) * Math.PI) * 0.4 : Math.sin(stride * 2 + 0.6) * Math.min(0.045, 0.015 + heavy * 0.05),
      strength: 1,
      bite,
      death: 0,
      flash,
      frost: alien.slow ? (def.phases ? 0.35 : 1) : 0,
      acid: alien.acid ? 1 : 0,
    };
  }

  /** What lies on the path: thrown there in an arc, then rolling, waiting or burning. */
  private drawTraps(alpha: number, dt: number) {
    const s = this.game.state;
    this.traps.begin();
    for (const trap of s.traps) {
      if (trap.kind === "cloud") {
        const at = this.toWorld(pointAt(this.map, trap.distance), -PATH_DEPTH + 0.08);
        this.fx.lamp(at, FX.acid, 0.35 * Math.min(1, trap.left), trap.radius * 1.5);
        this.beats.each(0.75, trap.id, 0, () => this.fx.fume(at, trap.radius));
        continue;
      }
      const blade = trap.kind === "blade";
      // Between two ticks a blade is a little behind.
      const d = trap.distance + (blade && trap.arm <= 0 ? BLADE_SPEED * STEP * (1 - alpha) : 0);
      const p = smoothAt(this.map, d);
      const at = new Vector3(worldX(this.map, p.x), -PATH_DEPTH + (blade ? 0.24 : 0.01), worldZ(this.map, p.y));
      const a = smoothAt(this.map, d - 0.12);
      const b = smoothAt(this.map, d + 0.12);
      if (trap.arm > 0) {
        const from = this.units.get(trap.tower)?.model.root.position;
        const t = 1 - Math.max(0, trap.arm - alpha * STEP) / THROW;
        if (from) at.lerpVectors(from.clone().setY(from.y + 0.6), at, t);
        at.y += Math.sin(t * Math.PI) * 0.45;
      } else if (blade && dt) {
        const foot = at.clone().setY(-PATH_DEPTH + 0.03);
        this.fx.glow(foot);
        this.beats.each(0.5, trap.id, 1, () => this.fx.grind(foot));
      }
      this.traps.put(trap.kind, at, -Math.atan2(b.y - a.y, b.x - a.x), blade ? this.time * 22 : 0);
    }
    this.traps.end();
  }

  /** What a new tower would be linked to. */
  private plan?: { kind: TowerKind; at: Point };
  private drawLinks() {
    const { towers } = this.game.state;
    const plan = this.plan && linking(this.plan.kind) ? { id: -1, kind: this.plan.kind, ...this.plan.at } : undefined;
    this.links.begin();
    if (!plan && !towers.some((t) => t.links?.length)) return this.links.end();
    const all = plan ? [...towers, plan] : towers;
    const links = plan ? linksOf(this.game.mission, all) : new Map(towers.map((t) => [t.id, t.links ?? []]));
    const mast = (t: { x: number; y: number }, height: number) => this.toWorld(t, cellHeight(this.map, t.x, t.y) + height);
    for (const a of all) for (const id of links.get(a.id) ?? []) {
      const b = all.find((t) => t.id === id)!;
      if (a.id > b.id) continue;
      const fresh = a.id < 0;
      this.links.put(mast(a, LINK_HEIGHT), mast(b, LINK_HEIGHT), fresh ? 0xffffff : 0x38e8bc, fresh ? 0.032 : 0.024, LINK_EDGE);
      // Between two pylons burns a beam, all the time.
      if (a.kind === "pylon" && b.kind === "pylon") this.links.put(mast(a, 0.72), mast(b, 0.72), 0xff6a1c, 0.035, 0.1);
    }
    this.links.end();
  }

  private robotKey(id: number) {
    const r = this.game.state.robots.find((o) => o.id === id);
    return r ? `${r.tower}-${r.slot}` : "";
  }

  /** Robots on the path, and those that still wait in their tower. */
  private drawRobots(real: number, moving: boolean) {
    const s = this.game.state;
    this.robots.begin();
    for (const t of s.towers) {
      if (!isCommander(t.kind)) continue;
      const u = this.units.get(t.id)!;
      const { docks = [], head, root } = u.model;
      const scale = root.scale.x * OUTSIDE;
      const parked = root.scale.x * head.scale.x;
      const air = TOWERS[t.kind].targets[0] === "air";
      const max = s.robots.some((r) => r.hurt) ? (towerStats(this.game.mission, t).attack as Squad).hp : 1;
      root.updateMatrixWorld(true);
      docks.forEach((dock, slot) => {
        const key = `${t.id}-${slot}`;
        const r = s.robots.find((o) => o.tower === t.id && o.slot === slot);
        if (!r) {
          // One that was destroyed leaves its place empty until it is rebuilt.
          if (!t.lost) this.robots.put({ kind: t.kind as never, key, to: head.localToWorld(new Vector3(...dock)), yaw: u.yaw, scale: parked }, real);
          return;
        }
        const way = r.way ?? 0;
        const to = this.toWorld(placeOf(this.game, r, t), (air ? 0.95 : -PATH_DEPTH) * (1 - way) + (cellHeight(this.map, t.x, t.y) + (air ? docks[slot][1] : 0.1)) * way);
        if (air) to.y += Math.sin(this.time * 2.4 + r.id) * 0.05;
        const foe = this.poses.get(this.foes.get(r.id) ?? -1);
        const front = pointAt(this.map, Math.max(0, r.distance - 0.4));
        const look = foe ?? this.toWorld(front);
        this.robots.put({ kind: t.kind as never, key, to, yaw: -Math.atan2(look.z - to.z, look.x - to.x), scale: scale * 1.14 }, real);
        if (r.hurt) this.bars.put(to.x, to.y + (t.kind === "crawler" ? 0.55 : 0.9) * scale, to.z, 0.42, 1 - r.hurt / max, "drill");
        if (air) this.beats.each(0.5, r.id, 0, () => this.fx.falling(new Vector3(to.x, to.y - 0.02, to.z)));
      });
    }
    this.robots.end();
    const round = Math.floor(s.tick / 14);
    if (!moving || round === this.round) return;
    this.round = round;
    // Aliens that are held hit back.
    for (const a of s.aliens) {
      if (!a.held || a.stun?.left || hash01(round, a.id) > 0.55) continue;
      this.bites.set(a.id, 1);
      const r = this.robots.at(this.robotKey(a.held.by));
      if (r) this.fx.struck(r);
    }
  }

  private droneKey(id: number) {
    const d = this.game.state.drones.find((o) => o.id === id);
    return d ? `${d.tower}-${d.slot}` : "";
  }

  /** Every drone a tower has: over its target when it is out, on its place in the tower otherwise. `real` moves those that fly home after a wave. */
  private drawDrones(real: number, moving: boolean) {
    const s = this.game.state;
    this.drones.begin();
    for (const t of s.towers) {
      if (!isPilot(t.kind)) continue;
      const u = this.units.get(t.id)!;
      const { docks = [], head, root } = u.model;
      const scale = root.scale.x * OUTSIDE;
      const parked = root.scale.x * head.scale.x;
      root.updateMatrixWorld(true);
      docks.forEach((dock, slot) => {
        const key = `${t.id}-${slot}`;
        const out = s.drones.find((d) => d.tower === t.id && d.slot === slot);
        if (!out || s.status !== "wave") {
          this.drones.put({ kind: t.kind as never, key, to: head.localToWorld(new Vector3(...dock)), yaw: u.yaw, scale: parked }, real);
          return;
        }
        const target = out.target === undefined ? undefined : this.poses.get(out.target);
        const to = this.toWorld(out, (target && target.y > 0.5 ? target.y + 0.45 : 1.05) + Math.sin(this.time * 2.6 + out.id) * 0.05);
        // They circle what they fight; bombers keep to their line.
        if (!out.run && target) {
          const a = this.time * 1.5 + slot * 2.1 + t.id;
          const r = t.kind === "shocker" ? 0.12 : 0.42;
          to.x += Math.cos(a) * r;
          to.z += Math.sin(a) * r;
        }
        this.drones.put({ kind: t.kind as never, key, to, scale }, moving ? real : 0);
        if (!moving) return;
        const at = this.drones.at(key)!;
        this.fx.lamp(at, LOOKS[t.kind].gleam, 0.3, 0.8);
        if (t.kind === "tractor" && target) this.beats.each(0.5, out.id, 0, () => this.fx.towing(at, new Vector3(target.x, Math.max(target.y, 0), target.z)));
      });
    }
    this.drones.end();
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

    this.swarm.begin();
    this.ice.begin();
    this.bars.begin();
    this.poses.clear();
    for (const alien of s.aliens) {
      const pose = this.pose(alien, alpha, dt);
      this.poses.set(alien.id, pose);
      // Unheld, a Shade is only half there.
      this.swarm.put(alien.kind, veilOn(alien) ? { ...pose, death: -0.3 } : pose);
      if (alien.crack || alien.stun) this.beats.each(0.12, alien.id, 0, () => this.fx.mark(this.body(alien.id)!, alien.stun && alien.stun.left > 0 ? 0xc58bff : 0xffb35a));
      const def = ALIENS[alien.kind];
      const foot = (height: number) => new Vector3(pose.x, -PATH_DEPTH + height, pose.z);
      const { guard } = alien;
      if (guard) this.beats.each(0.6, alien.id, 7, () => this.fx.guard(foot(0.1), FX[guard]));
      const hidden = isBelow(alien);
      if (hidden) this.beats.each(0.35, alien.id, 1, () => this.fx.dirt(foot(0.05)));
      const crust = alien.crust && alien.crust / (def.crust ?? phaseOf(alien)?.crust?.hits ?? alien.crust);
      if ((crust || alien.hp < alien.maxHp) && !hidden && !def.phases) this.bars.put(pose.x, barHeight(def, pose, !!alien.leap), pose.z, 0.24 + def.size * 0.75, crust || alien.hp / alien.maxHp, crust ? "crust" : "alien");
      const { shield, aura } = def;
      if (shield) this.beats.each(0.3, alien.id, 2, () => this.fx.veil(foot(0.1), shield.radius));
      if (aura && !alien.ice && !hidden) this.beats.each(0.55, alien.id, 3, () => this.fx.gust(foot(0.1), aura.radius, aura.what));
      if (alien.ice) this.ice.put(pose, def.size);
      else if (this.frozen.delete(alien.id)) this.fx.ice(new Vector3(pose.x, pose.y + def.size, pose.z), def.size);
      if (def.phases && def.warm) this.beats.each(0.4, alien.id, 5, () => this.fx.furnace(new Vector3(pose.x, pose.y + 1.4, pose.z)));
    }
    if (dt) for (const alien of s.aliens) if (ALIENS[alien.kind].link) this.tether(alien, dt);
    for (const id of this.flashes.keys()) if (!this.poses.has(id)) this.flashes.delete(id);
    for (const id of this.bites.keys()) if (!this.poses.has(id)) this.bites.delete(id);
    // The last death ends the wave and stops its clock, so bodies go on in real time then, like the effects.
    this.dying = this.dying.filter((d) => {
      d.age += after;
      const death = d.age / DEATH_TIME;
      if (death >= 1) return false;
      this.swarm.put(d.kind, { ...d.pose, death, strength: 1 - death, flash: Math.max(0, 0.5 - d.age * 4) });
      return true;
    });
    this.swarm.end();
    this.ice.end();

    const alive = new Set<number>();
    const callers = callersOf(this.game);
    this.cells.begin();
    for (const t of s.towers) {
      alive.add(t.id);
      const { genome } = genesOf(this.game.mission, t.kind);
      this.cells.put(t, LOOKS[t.kind].gleam, genome && GENOMES[genome].color);
      const u = this.unit(t.id, t.kind, t.level, t);
      if (t.stunned) this.beats.each(0.2, t.id, 0, () => this.fx.spark(u.model.root.position.clone().setY(u.model.root.position.y + 0.6)));
      this.beats.each(0.22, t.id, 5, () => {
        const worst = hardshipOf(this.game, t, callers);
        for (const what of ["cold", "dust"] as const) if (worst[what]) this.fx.hampered(u.model.root.position, what);
      });
      // Coils and crystals have no aim; the crystal idles round.
      if (TOWERS[t.kind].levels[0].attack.kind === "frost" || TOWERS[t.kind].levels[0].attack.kind === "pull" || t.kind === "stasis") u.yaw += dt * (t.stunned ? 0 : 0.9) + real * 0.15;
      const target = u.follow === undefined ? undefined : this.poses.get(u.follow);
      if (target) {
        const root = u.model.root.position;
        const goal = turnTo(u.yaw, -Math.atan2(target.z - root.z, target.x - root.x));
        u.yaw += (goal - u.yaw) * (1 - Math.exp(-dt * 12));
      }
      u.kick = Math.max(0, u.kick - dt * 4);
      u.model.head.rotation.y = u.yaw;
      const { barrel, recoil, pitch } = u.model;
      barrel.userData.x ??= barrel.position.x;
      barrel.userData.y ??= barrel.position.y;
      const back = recoil * u.kick * u.kick;
      barrel.position.x = barrel.userData.x - Math.cos(pitch) * back;
      barrel.position.y = barrel.userData.y - Math.sin(pitch) * back;
    }
    this.cells.end();
    // Drills run down after the last alien, but stand still in a pause.
    const flow = dt || (s.status === "wave" ? 0 : real);
    for (const d of s.drills) {
      alive.add(d.id);
      const u = this.unit(d.id, "drill", d.level, d);
      const deposit = s.deposits.find((o) => o.x === d.x && o.y === d.y)!;
      const busy = s.status === "wave" && (deposit.left > 0 || !!this.game.mission.mods?.seep);
      u.pace += (Number(busy) - u.pace) * (1 - Math.exp(-flow * 3));
      u.kick += flow * u.pace;
      for (const g of u.model.gears ?? []) g.move(g.piece, u.kick, u.pace, deposit.left / deposit.total);
      if (busy) this.beats.each(14 / 60, d.id, 0, (_, beat) => {
        // Splinters come from under the teeth, all around.
        const at = this.toWorld(d, 0.12);
        const a = hash01(d.id, beat) * Math.PI * 2;
        this.fx.dig(at.set(at.x + Math.cos(a) * 0.36, at.y, at.z + Math.sin(a) * 0.36), FX.ore);
      });
      const max = drillMaxHp(this.game.mission, d);
      if (d.hp < max) this.bars.put(worldX(this.map, d.x), 0.98, worldZ(this.map, d.y), 0.62, d.hp / max, "drill");
    }
    for (const [id, u] of this.units) {
      if (alive.has(id)) continue;
      this.stage.scene.remove(u.model.root);
      this.units.delete(id);
    }
    this.drawRobots(flow, dt > 0);
    this.bars.end();
    s.deposits.forEach((d, i) => this.deposits[i].setLeft(d.left / d.total));

    if (dt) {
      for (const shell of s.shells) {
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
    this.drawTraps(alpha, dt);
    this.drawLinks();
    this.drawDrones(dt || (s.status === "wave" ? 0 : real), dt > 0);
    const over = (beat: number, height: number, a: number, b: number) => new Vector3((hash01(beat, a) - 0.5) * (this.map.width + 6), height, (hash01(beat, b) - 0.5) * (this.map.height + 4));
    const { air } = this.look;
    this.airs.each(air.rate, 5, 0, (_, beat) => this.fx.drift(over(beat, 0.1, 6, 7), air));
    this.airs.each(air.ash, 8, 0, (_, beat) => this.fx.ash(over(beat, 4.5, 9, 10), air.fall));
    if (this.vents.length) this.airs.each(0.3, 11, 0, (_, beat) => this.fx.steam(this.toWorld(this.vents[Math.floor(hash01(beat, 12) * this.vents.length)], 0.12)));
    this.core.update(this.wall, real);
    for (const { at, color, power, radius } of [this.nest.light(this.wall), this.core.light(this.wall)]) this.fx.lamp(at, color, power, radius);
    for (const t of s.towers) if (!t.stunned) this.fx.lamp(this.units.get(t.id)!.model.root.position, LOOKS[t.kind].gleam, 0.16 + t.level * 0.05, 0.85 + t.level * 0.08);
    this.fx.update(after);
    this.fx.paint(this.stage.renderer);
    this.camera.update(real, this.wall);
    this.stage.render(real, dt > 0 || !!this.dying.length);
  }
}
