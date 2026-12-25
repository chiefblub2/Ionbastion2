import { Vector3 } from "three";
import { ALIENS } from "../content/aliens";
import type { GameEvent, Point } from "../sim/types";
import { FLIGHT } from "./aliens";
import type { Board } from "./board";
import type { BoardCamera } from "./camera";
import type { Crowd } from "./crowd";
import { isPilot } from "./drones";
import type { Helpers } from "./helpers";
import { FX } from "./palette";
import { isCommander } from "./robots";
import type { createCore } from "./scenery";
import { PATH_DEPTH, cellHeight, toWorld, turnTo } from "./space";
import type { Units } from "./units";

/** Whom an event can move. */
export interface Players extends Board {
  readonly camera: BoardCamera;
  readonly crowd: Crowd;
  readonly units: Units;
  readonly helpers: Helpers;
  readonly core: ReturnType<typeof createCore>;
}

/** Height of the way. */
const LOW = -PATH_DEPTH;
type Of<T extends GameEvent["type"]> = GameEvent & { type: T };
type Show<T extends GameEvent["type"]> = (e: Of<T>, p: Players) => void;

const at = (p: Players, point: Point, y = 0) => toWorld(p.game.mission.map, point, y);
const towerOf = (p: Players, id: number) => p.game.state.towers.find((t) => t.id === id);
/** Where a shot lands: in the alien, or where it was when it is gone. */
const target = (p: Players, alien: number, to: Point, y = 0) => p.crowd.body(alien) ?? at(p, to, y);
const silent = () => {};

/** Something heavy leaves a tower that turns, but follows nobody. */
const toss: Show<"saw" | "lay" | "launch"> = (e, p) => {
  const u = p.units.turn(e.tower, e.to);
  if (!u) return;
  const from = p.units.muzzle(e.tower)!;
  if (e.type === "launch") p.fx.launch(from);
  else p.fx.throwOff(from);
  u.kick = 1;
};
const work: Show<"build" | "upgrade" | "repair"> = (e, p) => p.fx.build(at(p, e.at, cellHeight(p.game.mission.map, e.at.x, e.at.y) + 0.05));
/** The air of rotors and jets around a tower. */
const wash: Show<"takeoff" | "deploy"> = (e, p) => {
  const u = p.units.get(e.tower);
  if (u) p.fx.wash(u.model.root.position);
};

/** What every event looks like. All are listed: `silent` means that nothing is to be seen on purpose. */
const SHOWS: { [T in GameEvent["type"]]: Show<T> } = {
  rail: (e, p) => {
    const u = p.units.get(e.tower);
    if (!u) return;
    const to = target(p, e.hits.at(-1)!, e.to, LOW + 0.22);
    const root = u.model.root.position;
    u.yaw = turnTo(u.yaw, -Math.atan2(to.z - root.z, to.x - root.x));
    u.model.head.rotation.y = u.yaw;
    u.follow = e.hits[0];
    p.fx.rail(p.units.muzzle(e.tower)!, to, FX.kinetic);
    u.kick = 1;
  },
  saw: toss,
  lay: toss,
  launch: toss,
  arc: (e, p) => {
    const from = p.units.muzzle(e.tower);
    if (!from) return;
    const points = e.hits.flatMap((id) => p.crowd.body(id) ?? []);
    if (points.length) p.fx.arc([from, ...points], FX.shock);
  },
  spray: (e, p) => {
    const u = p.units.turn(e.tower, e.to, e.alien);
    if (!u) return;
    u.kick = 1;
    p.fx.spray(p.units.muzzle(e.tower)!, target(p, e.alien, e.to).setY(LOW + 0.05), e.radius, FX.acid);
  },
  burst: (e, p) => {
    const u = p.units.turn(e.tower, e.to, e.alien);
    if (!u) return;
    u.kick = 1;
    p.fx.flak(p.units.muzzle(e.tower)!, target(p, e.alien, e.to), e.radius, FX.burst);
  },
  pulse: (e, p) => {
    const u = p.units.turn(e.tower, e.to, e.alien);
    if (!u) return;
    u.kick = 1;
    p.fx.pulse(p.units.muzzle(e.tower)!, target(p, e.alien, e.to, LOW + 0.25), FX.kinetic);
  },
  beam: (e, p) => {
    p.units.turn(e.tower, e.to, e.alien);
    const from = p.units.muzzle(e.tower);
    if (!from) return;
    p.fx.burnTo(from, target(p, e.alien, e.to, LOW + 0.2), FX.thermal);
    for (const id of e.pylons) {
      const end = p.units.muzzle(id);
      // Each of the two draws its half.
      if (end) p.fx.beam(from, from.clone().lerp(end, 0.5), 0xff7a2a, 0.3, 0.55, 1);
    }
  },
  relay: (e, p) => {
    for (const [a, b] of e.legs) {
      const [from, to] = [p.units.muzzle(a), p.units.muzzle(b)];
      if (from && to) p.fx.arc([from, to], FX.shock);
    }
    for (const [id, alien] of e.hits) {
      const [from, to] = [p.units.muzzle(id), p.crowd.body(alien)];
      if (from && to) p.fx.arc([from, to], FX.shock);
    }
  },
  drone: (e, p) => {
    const kind = towerOf(p, e.tower)?.kind;
    if (!kind || !isPilot(kind)) return;
    const from = p.helpers.drone(e.drone) ?? at(p, e.at, 1);
    const to = (e.alien !== undefined && p.crowd.body(e.alien)) || at(p, e.to, LOW + 0.2);
    if (kind === "fighter") p.fx.strafe(from, to, FX.kinetic);
    else if (kind === "hunter") p.fx.flak(from, to, e.radius, FX.burst);
    else if (kind === "shocker") p.fx.arc([from, to], FX.shock);
    else if (kind === "sprayer") p.fx.spray(from, to.setY(LOW + 0.05), e.radius, FX.acid);
    else if (kind === "tractor") p.fx.tow(from, to.setY(Math.max(LOW + 0.1, to.y - 0.3)), e.radius);
  },
  takeoff: wash,
  deploy: wash,
  robot: (e, p) => {
    const kind = towerOf(p, e.tower)?.kind;
    if (!kind || !isCommander(kind)) return;
    const from = p.helpers.attack(e.robot, e.alien) ?? at(p, e.at, 0.4);
    const to = target(p, e.alien, e.to, LOW + 0.2);
    if (kind === "trooper") p.fx.strafe(from, to, FX.kinetic);
    else if (kind === "mech") p.fx.flame(from, to, e.radius);
    else if (kind === "baton") p.fx.arc([from, to], FX.shock);
    else if (kind === "crawler") p.fx.chomp(to, FX.acid);
    else if (kind === "jet") p.fx.flak(from, to, e.radius, FX.burst);
    else p.fx.frost(at(p, e.at, LOW + 0.1), e.radius, FX.frost);
  },
  wreck: (e, p) => {
    p.helpers.lose(e.robot);
    p.fx.wreck(at(p, e.at, (towerOf(p, e.tower)?.kind === "jet" ? FLIGHT : LOW) + 0.2));
    if (e.radius) p.fx.splash(at(p, e.at, LOW + 0.1), e.radius, FX.acid);
  },
  cut: (e, p) => p.fx.cut(at(p, e.at, LOW + 0.25), e.broken),
  cloud: (e, p) => {
    const from = p.units.muzzle(e.tower);
    if (from) p.fx.puffOut(from, at(p, e.to, LOW + 0.1), e.radius, FX.acid);
  },
  harpoon: (e, p) => {
    const u = p.units.turn(e.tower, e.to, e.alien);
    if (!u) return;
    u.kick = 1;
    p.fx.harpoon(p.units.muzzle(e.tower)!, target(p, e.alien, e.to, 1), e.radius);
  },
  pull: (e, p) => {
    const tower = towerOf(p, e.tower);
    if (!tower) return;
    p.fx.pull(at(p, tower, 0.1), e.radius, FX.pull);
    for (const id of e.aliens) {
      const body = p.crowd.body(id);
      if (body) p.fx.mark(body, FX.pull);
    }
  },
  spores: (e, p) => p.fx.spores(at(p, e.at, 0.1), e.radius),
  frost: (e, p) => {
    const tower = towerOf(p, e.tower);
    if (tower) p.fx.frost(at(p, tower, 0.08), e.radius, FX.frost);
  },
  heal: (e, p) => {
    const from = p.crowd.body(e.alien);
    if (!from) return;
    for (const id of e.targets) {
      const to = p.crowd.body(id);
      if (to) p.fx.heal(from.clone().setY(0.45), to, FX.heal);
    }
  },
  heat: (e, p) => {
    p.fx.heat(at(p, e.at, 0.15), e.radius);
    p.camera.kick(1.1);
  },
  flare: (e, p) => p.fx.flare(at(p, e.at, 0.1), e.radius),
  pop: (e, p) => p.fx.pop(at(p, e.at, 0.15), e.radius),
  storm: (e, p) => {
    p.fx.storm(at(p, e.at, 0.1), e.radius, e.what);
    if (e.radius > 3) p.camera.kick(0.9);
  },
  freeze: (e, p) => {
    p.crowd.freeze(e.alien);
    p.fx.ice(target(p, e.alien, e.at, 0.2), 0.3);
  },
  leap: (e, p) => p.fx.leap(at(p, e.at, 0.05 + LOW)),
  crust: (e, p) => {
    const body = p.crowd.body(e.alien);
    if (body) p.fx.crust(body, !e.left);
  },
  spared: (e, p) => {
    p.core.hit();
    p.fx.spared(at(p, e.at, 0.4));
    p.camera.kick(1.4);
  },
  screech: (e, p) => {
    p.fx.screech(at(p, e.at, 0.3), e.radius);
    p.camera.kick(1);
  },
  adapt: (e, p) => {
    const body = p.crowd.body(e.alien);
    if (body) p.fx.adapt(body, FX[e.damage]);
  },
  shielded: (e, p) => p.fx.shielded(at(p, e.at, 0.35)),
  phase: (e, p) => {
    const body = p.crowd.body(e.alien);
    if (body) p.fx.screech(body, 1.6);
    p.camera.kick(1);
  },
  blast: (e, p) => {
    p.fx.blast(at(p, e.at, LOW + 0.04), e.radius);
    p.camera.kick(0.35);
  },
  hit: (e, p) => {
    // What the swarm resists glances off: a dull chip instead of a bright flash.
    p.crowd.flash(e.alien, e.factor < 1 ? 0.25 : 1);
    const body = e.factor < 1 && p.crowd.body(e.alien);
    if (body) p.fx.resist(body);
  },
  death: (e, p) => {
    const pose = p.crowd.die(e.alien);
    if (!pose) return;
    p.fx.death(new Vector3(pose.x, pose.y + 0.3, pose.z), ALIENS[e.kind].size);
    if (!ALIENS[e.kind].phases) return;
    p.fx.blast(new Vector3(pose.x, 0.4, pose.z), 2.4);
    p.camera.kick(1.6);
  },
  leak: (e, p) => {
    p.core.hit();
    p.camera.kick(1);
    p.fx.blast(at(p, e.at, 0.3), 0.7);
  },
  bite: (e, p) => {
    p.crowd.bite(e.alien);
    p.fx.bite(at(p, e.at, 0.35));
  },
  "drill-lost": (e, p) => {
    p.fx.blast(at(p, e.at, 0.05), 1);
    p.camera.kick(0.7);
  },
  build: work,
  upgrade: work,
  repair: work,
  sell: silent,
  mine: silent,
  exhausted: silent,
  // The young are to be seen themselves.
  brood: silent,
  wave: silent,
  early: silent,
  "wave-clear": silent,
  end: silent,
};

export const show = (event: GameEvent, players: Players) => (SHOWS[event.type] as (e: GameEvent, p: Players) => void)(event, players);
