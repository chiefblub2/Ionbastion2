import { Mesh, MeshLambertMaterial, Plane, Raycaster, Vector2, Vector3 } from "three";
import { ALIENS } from "../content/aliens";
import { towerStats } from "../sim/combat";
import { STEP, type Game } from "../sim/game";
import { drillMaxHp } from "../sim/mining";
import type { Alien, AlienKind, Drill, GameEvent, GameMap, Point, Tower, TowerKind } from "../sim/types";
import { type Pose, Swarm } from "./aliens";
import { BoardCamera } from "./camera";
import { Effects } from "./fx";
import { type Model, createModel } from "./models";
import { hash01 } from "./noise";
import { Bars, RangeView } from "./overlay";
import { FX } from "./palette";
import type { Quality } from "./quality";
import { createCore, createDeposits, createNest, createScenery } from "./scenery";
import { PATH_DEPTH, cellAt, cellHeight, smoothAt, worldX, worldZ } from "./space";
import { Stage } from "./stage";
import { TIME } from "./surface";
import { type Terrain, createTerrain } from "./terrain";

interface Unit {
  model: Model;
  key: string;
  yaw: number;
  kick: number;
  /** The alien last shot at; the turret follows it between shots. */
  follow?: number;
}

const DEATH_TIME = 0.85;
const turnTo = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Shows one mission. Reads the state every frame and events once; all memory here is for drawing only. */
export class BoardView {
  readonly stage: Stage;
  readonly camera: BoardCamera;
  private map: GameMap;
  private terrain: Terrain;
  private swarm: Swarm;
  private fx: Effects;
  private bars = new Bars();
  private range: RangeView;
  private nest: ReturnType<typeof createNest>;
  private core: ReturnType<typeof createCore>;
  private deposits: ReturnType<typeof createDeposits>;
  private units = new Map<number, Unit>();
  private poses = new Map<number, Pose & { kind: AlienKind }>();
  private flashes = new Map<number, number>();
  private bites = new Map<number, number>();
  private dying: { kind: AlienKind; pose: Pose; age: number }[] = [];
  private ghost: { key: string; model: Model } | undefined;
  private ghostMaterial = new MeshLambertMaterial({ color: 0x59d9ff, emissive: 0x0b4a60, transparent: true, opacity: 0.72 });
  private time = 0;
  private wall = 0;

  constructor(private host: HTMLElement, private game: Game, quality: Quality) {
    this.map = game.mission.map;
    this.camera = new BoardCamera(this.map);
    this.stage = new Stage(host, this.camera.camera, quality, this.map.width / 2 + 3);
    this.terrain = createTerrain(this.map);
    this.nest = createNest(this.map);
    this.core = createCore(this.map);
    this.deposits = createDeposits(this.map);
    this.swarm = new Swarm(Object.keys(ALIENS) as AlienKind[]);
    this.fx = new Effects(quality.flashLights);
    this.range = new RangeView(this.map);
    this.stage.scene.add(
      this.terrain.group,
      createScenery(this.map, this.terrain.pathDistance, quality.flora),
      this.nest.group,
      this.core.group,
      ...this.deposits.map((d) => d.group),
      this.swarm.group,
      this.fx.group,
      this.bars.mesh,
      this.range.group,
    );
    this.resize();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    this.camera.resize(w, h);
    this.stage.resize(w, h);
  }

  dispose() {
    this.stage.dispose();
  }

  private toWorld = (p: Point, y = 0) => new Vector3(worldX(this.map, p.x), y, worldZ(this.map, p.y));

  /** The board cell under a screen point, if any. */
  pick(clientX: number, clientY: number): Point | undefined {
    const r = this.host.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera.camera);
    const hit = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    if (!hit) return;
    const c = cellAt(this.map, hit.x, hit.z);
    return c.x >= 0 && c.y >= 0 && c.x < this.map.width && c.y < this.map.height ? c : undefined;
  }

  /** Screen position of a cell, in CSS pixels of the host. */
  project(p: Point, height = 0) {
    const v = this.toWorld(p, height).project(this.camera.camera);
    return { x: ((v.x + 1) / 2) * this.host.clientWidth, y: ((1 - v.y) / 2) * this.host.clientHeight };
  }

  /** What the player is about to place, or nothing. */
  preview(kind: TowerKind | "drill" | undefined, at?: Point, ok = true) {
    this.terrain.setBuild(!!kind);
    if (!kind || !at) {
      if (this.ghost) this.stage.scene.remove(this.ghost.model.root);
      this.ghost = undefined;
      this.range.hide();
      return;
    }
    if (this.ghost?.key !== kind) {
      if (this.ghost) this.stage.scene.remove(this.ghost.model.root);
      const model = createModel(kind, 1);
      model.root.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.material = this.ghostMaterial;
        o.castShadow = o.receiveShadow = false;
      });
      this.ghost = { key: kind, model };
      this.stage.scene.add(model.root);
    }
    this.ghostMaterial.color.set(ok ? 0x59d9ff : 0xff3b47);
    this.ghost.model.root.position.copy(this.toWorld(at, cellHeight(this.map, at.x, at.y)));
    this.range.show(at, kind === "drill" ? 0 : towerStats(this.map, { kind, level: 1, ...at }).range, ok);
  }

  select(unit: Tower | Drill | undefined) {
    if (!unit) this.range.hide();
    else this.range.show(unit, "kind" in unit ? towerStats(this.map, unit).range : 0);
  }

  private unit(id: number, kind: TowerKind | "drill", level: number, at: Point) {
    const key = `${kind}-${level}`;
    let u = this.units.get(id);
    if (u?.key === key) return u;
    const model = createModel(kind, level);
    model.root.position.copy(this.toWorld(at, cellHeight(this.map, at.x, at.y)));
    if (u) this.stage.scene.remove(u.model.root);
    u = { model, key, yaw: u?.yaw ?? -Math.PI / 2 + (hash01(id) - 0.5), kick: 0, follow: u?.follow };
    this.units.set(id, u);
    this.stage.scene.add(model.root);
    return u;
  }

  private muzzle(id: number) {
    const u = this.units.get(id);
    if (!u) return;
    u.model.root.updateMatrixWorld(true);
    return u.model.barrel.localToWorld(new Vector3(u.model.muzzle, 0, 0));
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
          const target = this.poses.get(e.hits.at(-1)!);
          const to = target ? new Vector3(target.x, low + 0.22, target.z) : this.toWorld(e.to, low + 0.22);
          const root = u.model.root.position;
          u.yaw = turnTo(u.yaw, -Math.atan2(to.z - root.z, to.x - root.x));
          u.model.head.rotation.y = u.yaw;
          u.follow = e.hits[0];
          this.fx.rail(this.muzzle(e.tower)!, to, FX.kinetic);
          u.kick = 1;
          break;
        }
        case "launch": {
          const u = this.units.get(e.tower);
          const tower = towers.find((t) => t.id === e.tower);
          if (!u || !tower) break;
          u.yaw = this.aim(u, tower, e.to);
          u.model.head.rotation.y = u.yaw;
          this.fx.launch(this.muzzle(e.tower)!);
          u.kick = 1;
          break;
        }
        case "blast":
          this.fx.blast(this.toWorld(e.at, low + 0.04), e.radius);
          this.camera.kick(0.35);
          break;
        case "hit":
          this.flashes.set(e.alien, 1);
          break;
        case "death": {
          const pose = this.poses.get(e.alien);
          if (!pose) break;
          this.dying.push({ kind: e.kind, pose: { ...pose, flash: 0.5, bite: 0 }, age: 0 });
          this.fx.death(new Vector3(pose.x, low + 0.18, pose.z), ALIENS[e.kind].size);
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

  private pose(alien: Alien, alpha: number, dt: number): Pose & { kind: AlienKind } {
    const def = ALIENS[alien.kind];
    const d = alien.distance - def.speed * alien.pace * STEP * (1 - alpha);
    const p = smoothAt(this.map, d);
    const a = smoothAt(this.map, d - 0.12);
    const b = smoothAt(this.map, d + 0.12);
    const heading = Math.atan2(b.y - a.y, b.x - a.x);
    // Everyone keeps a lane, so a crowd fills the path instead of a line.
    const lane = (hash01(alien.id, 3) - 0.5) * (0.62 - def.size * 0.7);
    const flash = Math.max(0, (this.flashes.get(alien.id) ?? 0) - dt * 7);
    const bite = Math.max(0, (this.bites.get(alien.id) ?? 0) - dt * 0.9);
    this.flashes.set(alien.id, flash);
    this.bites.set(alien.id, bite);
    // Out of the nest they rise from below.
    const rise = Math.min(1, Math.max(0, d / 0.7));
    return {
      kind: alien.kind,
      x: worldX(this.map, p.x) - Math.sin(heading) * lane,
      y: -PATH_DEPTH - (1 - rise) * 0.45,
      z: worldZ(this.map, p.y) + Math.cos(heading) * lane,
      heading: -heading,
      scale: 0.92 + hash01(alien.id, 4) * 0.2,
      stride: d * (alien.kind === "skitter" ? 15 : 10) + alien.id,
      strength: 1,
      bite,
      death: 0,
      flash,
    };
  }

  /** `alpha`: how far the clock is between two ticks; `dt`: game seconds since the last frame (0 while paused). */
  render(alpha: number, dt: number, real: number) {
    const s = this.game.state;
    this.time += dt;
    this.wall += real;
    TIME.value = this.wall;

    this.swarm.begin();
    this.bars.begin();
    this.poses.clear();
    for (const alien of s.aliens) {
      const pose = this.pose(alien, alpha, dt);
      this.poses.set(alien.id, pose);
      this.swarm.put(alien.kind, pose);
      if (alien.hp < alien.maxHp) this.bars.put(pose.x, ALIENS[alien.kind].size * 1.5 + 0.12, pose.z, 0.24 + ALIENS[alien.kind].size * 0.75, alien.hp / alien.maxHp);
    }
    for (const id of this.flashes.keys()) if (!this.poses.has(id)) this.flashes.delete(id);
    for (const id of this.bites.keys()) if (!this.poses.has(id)) this.bites.delete(id);
    this.dying = this.dying.filter((d) => {
      d.age += dt;
      const death = d.age / DEATH_TIME;
      if (death >= 1) return false;
      this.swarm.put(d.kind, { ...d.pose, death, strength: 1 - death, flash: Math.max(0, 0.5 - d.age * 4) });
      return true;
    });
    this.swarm.end();

    const alive = new Set<number>();
    for (const t of s.towers) {
      alive.add(t.id);
      const u = this.unit(t.id, t.kind, t.level, t);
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
    for (const d of s.drills) {
      alive.add(d.id);
      const u = this.unit(d.id, "drill", d.level, d);
      const deposit = s.deposits.find((o) => o.x === d.x && o.y === d.y)!;
      const busy = s.status === "wave" && deposit.left > 0;
      if (busy && dt) {
        u.kick += dt;
        u.model.barrel.rotation.y -= dt * 9;
        u.model.barrel.position.y = Math.sin(u.kick * 2.2) * 0.05;
        u.model.head.position.x = Math.sin(u.kick * 60) * 0.004;
        if (hash01(s.tick, d.id) < dt * 14) this.fx.dig(this.toWorld(d, 0.12), FX[deposit.kind]);
      }
      const max = drillMaxHp(d);
      if (d.hp < max) this.bars.put(worldX(this.map, d.x), 1.15, worldZ(this.map, d.y), 0.62, d.hp / max, true);
    }
    for (const [id, u] of this.units) {
      if (alive.has(id)) continue;
      this.stage.scene.remove(u.model.root);
      this.units.delete(id);
    }
    this.bars.end();
    s.deposits.forEach((d, i) => this.deposits[i].setLeft(d.left / d.total));

    if (dt) {
      for (const shell of s.shells) {
        const t = Math.min(1, (shell.time + alpha * STEP) / shell.flight);
        const from = this.toWorld(shell.from, 0.75);
        const to = this.toWorld(shell.to, -PATH_DEPTH);
        const p = from.lerp(to, t);
        p.y += Math.sin(t * Math.PI) * (0.9 + shell.flight * 0.8);
        this.fx.trail(p);
      }
    }
    if (hash01(Math.floor(this.wall * 60), 5) < 0.12) {
      this.fx.spore(new Vector3((hash01(Math.floor(this.wall * 60), 6) - 0.5) * this.map.width, 0.1, (hash01(Math.floor(this.wall * 60), 7) - 0.5) * this.map.height));
    }
    this.nest.update(this.wall);
    this.core.update(this.wall, real);
    this.fx.update(dt || (s.status === "wave" ? 0 : real));
    this.camera.update(real, this.wall);
    this.stage.render(real);
  }
}
