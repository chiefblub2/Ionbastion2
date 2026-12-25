import { type Group, Vector3 } from "three";
import { GENOMES } from "../content/genomes";
import { TOWERS } from "../content/towers";
import { callersOf, hardshipOf } from "../sim/aliens";
import { drillMaxHp } from "../sim/mining";
import { genesOf } from "../sim/mutation";
import { dist } from "../sim/path";
import type { GameMap, Mission, Point, TowerKind } from "../sim/types";
import type { Board } from "./board";
import type { Crowd } from "./crowd";
import { LOOKS, type Model, createModel } from "./models";
import { hash01 } from "./noise";
import { CellView } from "./overlay";
import { FX } from "./palette";
import { isCommander } from "./robots";
import { cellHeight, toWorld, turnTo, worldX, worldZ } from "./space";

export interface Unit {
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

/** The model of a tower with the genome it has in this mission. */
export const modelIn = (mission: Mission, kind: TowerKind | "drill", level: number) => (kind === "drill" ? createModel(kind, level) : createModel(kind, level, genesOf(mission, kind)));

/** Everything the player has built: towers that turn to what they shoot, and drills that run. */
export class Units {
  private map: GameMap;
  readonly cells: CellView;
  private units = new Map<number, Unit>();

  constructor(private board: Board, private crowd: Crowd, private scene: { add(o: Group): void; remove(o: Group): void }) {
    this.map = board.game.mission.map;
    this.cells = new CellView(this.map);
  }

  get(id: number) {
    return this.units.get(id);
  }

  private unit(id: number, kind: TowerKind | "drill", level: number, at: Point) {
    const key = `${kind}-${level}`;
    let u = this.units.get(id);
    if (u?.key === key) return u;
    const model = modelIn(this.board.game.mission, kind, level);
    model.root.position.copy(toWorld(this.map, at, cellHeight(this.map, at.x, at.y)));
    if (u) this.scene.remove(u.model.root);
    // Its drones are drawn on their own.
    if (model.docks) model.barrel.visible = false;
    u = { model, key, yaw: u?.yaw ?? this.facing(id, kind, at), kick: kind === "drill" ? (u?.kick ?? hash01(id) * 9) : 0, pace: u?.pace ?? 0, follow: u?.follow };
    this.units.set(id, u);
    this.scene.add(model.root);
    return u;
  }

  /** Where a new tower looks: what guards one place turns to the path, the others stand as they were put. */
  private facing(id: number, kind: TowerKind | "drill", at: Point) {
    if (kind === "drill" || !(["gate", "cloud", "mines"].includes(TOWERS[kind].levels[0].attack.kind) || isCommander(kind))) return -Math.PI / 2 + (hash01(id) - 0.5);
    const near = this.map.path.reduce((a, b) => (dist(b, at) < dist(a, at) ? b : a));
    return -Math.atan2(near.y - at.y, near.x - at.x);
  }

  /** Where the shots of a tower leave it. */
  muzzle(id: number) {
    const u = this.units.get(id);
    if (!u) return;
    u.model.root.updateMatrixWorld(true);
    return u.model.barrel.localToWorld(new Vector3(u.model.muzzle, 0, 0));
  }

  /** Turns the head of a tower at once to what it hits, and lets it follow the alien. */
  turn(id: number, to: Point, alien?: number) {
    const u = this.units.get(id);
    const tower = this.board.game.state.towers.find((t) => t.id === id);
    if (!u || !tower) return;
    u.yaw = turnTo(u.yaw, -Math.atan2(to.y - tower.y, to.x - tower.x));
    u.model.head.rotation.y = u.yaw;
    if (alien !== undefined) u.follow = alien;
    return u;
  }

  /** `flow`: seconds for drills, which run down after the last alien, but stand still in a pause. */
  render(dt: number, real: number, flow: number) {
    const { beats, fx, bars, game } = this.board;
    const s = game.state;
    const alive = new Set<number>();
    const callers = callersOf(game);
    this.cells.begin();
    for (const t of s.towers) {
      alive.add(t.id);
      const { genome } = genesOf(game.mission, t.kind);
      this.cells.put(t, LOOKS[t.kind].gleam, genome && GENOMES[genome].color);
      const u = this.unit(t.id, t.kind, t.level, t);
      if (t.stunned) beats.each(0.2, t.id, 0, () => fx.spark(u.model.root.position.clone().setY(u.model.root.position.y + 0.6)));
      beats.each(0.22, t.id, 5, () => {
        const worst = hardshipOf(game, t, callers);
        for (const what of ["cold", "dust"] as const) if (worst[what]) fx.hampered(u.model.root.position, what);
      });
      // Coils and crystals have no aim; the crystal idles round.
      if (TOWERS[t.kind].levels[0].attack.kind === "frost" || TOWERS[t.kind].levels[0].attack.kind === "pull" || t.kind === "stasis") u.yaw += dt * (t.stunned ? 0 : 0.9) + real * 0.15;
      const target = u.follow === undefined ? undefined : this.crowd.at(u.follow);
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
    for (const d of s.drills) {
      alive.add(d.id);
      const u = this.unit(d.id, "drill", d.level, d);
      const deposit = s.deposits.find((o) => o.x === d.x && o.y === d.y)!;
      const busy = s.status === "wave" && (deposit.left > 0 || !!game.mission.mods?.seep);
      u.pace += (Number(busy) - u.pace) * (1 - Math.exp(-flow * 3));
      u.kick += flow * u.pace;
      for (const g of u.model.gears ?? []) g.move(g.piece, u.kick, u.pace, deposit.left / deposit.total);
      if (busy) beats.each(14 / 60, d.id, 0, (_, beat) => {
        // Splinters come from under the teeth, all around.
        const at = toWorld(this.map, d, 0.12);
        const a = hash01(d.id, beat) * Math.PI * 2;
        fx.dig(at.set(at.x + Math.cos(a) * 0.36, at.y, at.z + Math.sin(a) * 0.36), FX.ore);
      });
      const max = drillMaxHp(game.mission, d);
      if (d.hp < max) bars.put(worldX(this.map, d.x), 0.98, worldZ(this.map, d.y), 0.62, d.hp / max, "drill");
    }
    for (const [id, u] of this.units) {
      if (alive.has(id)) continue;
      this.scene.remove(u.model.root);
      this.units.delete(id);
    }
  }

  /** The lamps of the towers, for one picture. */
  shine() {
    const { fx, game } = this.board;
    for (const t of game.state.towers) if (!t.stunned) fx.lamp(this.units.get(t.id)!.model.root.position, LOOKS[t.kind].gleam, 0.16 + t.level * 0.05, 0.85 + t.level * 0.08);
  }
}
