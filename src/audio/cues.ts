import type { Game } from "../sim/game";
import type { AlienKind, GameEvent, Point, TowerKind } from "../sim/types";
import type { SoundId } from "./recipes";

/** One sound to play: where it is on the board, and how fast it runs (heavier things run slower). */
export interface Cue {
  id: SoundId;
  at?: Point;
  speed?: number;
}

const BODY: Record<AlienKind, SoundId> = {
  mite: "death-small", skitter: "death-small", drifter: "death-small",
  gnawer: "death-medium", mender: "death-medium", burrower: "death-medium",
  broodsac: "death-large", bulwark: "death-large", matriarch: "death-boss",
  cinderling: "death-ember", emberwing: "death-ember", ashweaver: "death-medium", slagback: "death-slag", tyrant: "death-boss",
  ravager: "death-bone", shade: "death-bone", carrier: "death-large", binder: "death-bone", hivemind: "death-boss",
  sparkmite: "death-small", magmaw: "death-slag", larva: "death-small", boneguard: "death-bone",
  frostling: "death-ice", stalker: "death-ice", revenant: "death-ice", rimecaller: "death-ice", frostwing: "death-ice", glacier: "death-ice", warden: "death-boss",
  sandling: "death-shell", scarab: "death-shell", locust: "death-shell", dustcaller: "death-shell", skimmer: "death-shell", delver: "death-shell", sandworm: "death-boss",
};
const SHOT: Record<TowerKind, SoundId> = {
  railgun: "rail", mortar: "launch", arc: "arc", acid: "spray", flak: "burst", cryo: "frost",
  saw: "saw", minelayer: "lay", gate: "gate", vent: "vent", harpoon: "harpoon", gravity: "pull",
  fighter: "strafe", bomber: "drop", shocker: "clamp", sprayer: "douse", hunter: "missile", tractor: "tow",
  pulse: "pulse", pylon: "beam", relay: "relay", pump: "spray", array: "burst", stasis: "frost",
  trooper: "rifle", mech: "flame", baton: "baton", crawler: "chomp", jet: "missile", shieldbot: "bulwark",
};

/** A shot: deeper with every level, and with a trace of tissue when the tower is a hybrid. */
function shot(game: Game, id: number): Cue[] {
  const tower = game.state.towers.find((t) => t.id === id);
  if (!tower) return [];
  const speed = 1.06 - tower.level * 0.06;
  const genome = game.mission.hybrids?.[tower.kind];
  return [{ id: SHOT[tower.kind], at: tower, speed }, ...(genome ? [{ id: genome, at: tower }] : [])];
}

type Of<T extends GameEvent["type"]> = GameEvent & { type: T };
/** Every event is listed: an empty list means silent on purpose. */
const CUES: { [T in GameEvent["type"]]: (e: Of<T>, game: Game) => Cue[] } = {
  rail: (e, g) => shot(g, e.tower),
  launch: (e, g) => shot(g, e.tower),
  arc: (e, g) => shot(g, e.tower),
  spray: (e, g) => shot(g, e.tower),
  burst: (e, g) => shot(g, e.tower),
  frost: (e, g) => shot(g, e.tower),
  saw: (e, g) => shot(g, e.tower),
  lay: (e, g) => shot(g, e.tower),
  cloud: (e, g) => shot(g, e.tower),
  harpoon: (e, g) => shot(g, e.tower),
  pull: (e, g) => shot(g, e.tower),
  pulse: (e, g) => shot(g, e.tower),
  beam: (e, g) => shot(g, e.tower),
  relay: (e, g) => shot(g, e.tower),
  // What drones do sounds where they are, not where their tower stands.
  drone: (e, g) => shot(g, e.tower).map((c) => ({ ...c, at: e.at })),
  takeoff: (e, g) => [{ id: "takeoff", at: g.state.towers.find((t) => t.id === e.tower) }],
  robot: (e, g) => shot(g, e.tower).map((c) => ({ ...c, at: e.at })),
  deploy: (e, g) => [{ id: "deploy", at: g.state.towers.find((t) => t.id === e.tower) }],
  wreck: (e) => [{ id: e.radius ? "acid-burst" : "wreck", at: e.at }],
  cut: (e) => [{ id: "cut", at: e.at }],
  blast: (e) => [{ id: "blast", at: e.at, speed: Math.min(1.15, Math.max(0.8, 1.35 - e.radius * 0.25)) }],
  spores: (e) => [{ id: "spores", at: e.at }],
  death: (e) =>
    [{
      id: BODY[e.kind],
      at: e.at,
      speed: ({
        mite: 1.25, sparkmite: 1.3, larva: 1.3, frostling: 1.2, frostwing: 1.1, glacier: 0.75, sandling: 1.25, skimmer: 1.15, delver: 0.8, warden: 0.9,
        sandworm: 0.8, shade: 1.15, tyrant: 0.85, hivemind: 0.78,
      } as Partial<Record<AlienKind, number>>)[e.kind]
        ?? 1,
    }],
  brood: (e) => [{ id: "brood", at: e.at }],
  phase: () => [{ id: "phase" }],
  adapt: (e) => [{ id: "adapt", at: e.at }],
  shielded: (e) => [{ id: "barrier", at: e.at }],
  screech: (e) => [{ id: "screech", at: e.at }],
  storm: (e) => [{ id: e.what === "cold" ? "blizzard" : "sandstorm", at: e.at, speed: e.radius > 3 ? 0.9 : 1.2 }],
  freeze: (e) => [{ id: "freeze", at: e.at }],
  leap: (e) => [{ id: "leap", at: e.at }],
  heat: (e) => [{ id: "heat", at: e.at }],
  flare: (e) => [{ id: "flare", at: e.at }],
  pop: (e) => [{ id: "pop", at: e.at }],
  crust: (e) => [{ id: e.left ? "crust" : "crust-break", at: e.at }],
  spared: () => [{ id: "spared" }],
  bite: (e) => [{ id: "bite", at: e.at }],
  mine: (e) => [{ id: "mine-ore", at: e.at }],
  exhausted: (e) => [{ id: "exhausted", at: e.at }],
  "drill-lost": (e) => [{ id: "drill-lost", at: e.at }],
  leak: (e) => [{ id: "leak", at: e.at }],
  build: (e) => [{ id: "build", at: e.at }],
  upgrade: (e) => [{ id: "upgrade", at: e.at }],
  sell: (e) => [{ id: "sell", at: e.at }],
  repair: (e) => [{ id: "repair", at: e.at }],
  wave: () => [{ id: "wave" }],
  "wave-clear": () => [{ id: "wave-clear" }],
  end: (e) => [{ id: e.won ? "won" : "lost" }],
  // Would only cover the shots that cause them.
  hit: () => [],
  // The horn of the next wave sounds at the same moment.
  early: () => [],
  heal: () => [],
};

export const cuesOf = (event: GameEvent, game: Game) => (CUES[event.type] as (e: GameEvent, g: Game) => Cue[])(event, game);
