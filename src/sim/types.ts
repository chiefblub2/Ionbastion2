export type DamageType = "kinetic" | "thermal" | "shock" | "acid";
export type Layer = "ground" | "air";
export type Priority = "first" | "last" | "strong" | "close";
export type OreKind = "ore" | "xenite";
export type TowerKind = "railgun" | "mortar";
export type AlienKind = "skitter" | "gnawer";

export interface Point {
  x: number;
  y: number;
}

export type CellKind = "build" | "raised" | "path" | "rock" | "deposit";

export interface GameMap {
  id: string;
  name: string;
  width: number;
  height: number;
  /** Row by row, `y * width + x`. */
  cells: CellKind[];
  /** Cell centres from the nest to the core. */
  path: Point[];
  deposits: { x: number; y: number; kind: OreKind }[];
}

/** How a tower hits. A new way to hit is a new member here plus a case in `combat.ts`. */
export type Attack =
  | { kind: "rail"; pierce: number }
  | { kind: "shell"; radius: number; speed: number; minRange: number };

export interface TowerLevel {
  /** Price of this level (level 1: the build price). */
  cost: number;
  damage: number;
  range: number;
  /** Seconds between shots. */
  interval: number;
  attack: Attack;
}

export interface TowerDef {
  name: string;
  role: string;
  type: DamageType;
  targets: Layer[];
  levels: TowerLevel[];
}

export interface AlienDef {
  name: string;
  hp: number;
  /** Cells per second. */
  speed: number;
  layer: Layer;
  /** Core damage when it gets through. */
  leak: number;
  /** Ore for the kill. */
  bounty: number;
  /** Body radius in cells, for hits and rendering. */
  size: number;
  /** Bites drills within `reach` while walking on, slowed to `slow` of its speed. */
  bite?: { damage: number; interval: number; reach: number; slow: number };
}

export interface SpawnGroup {
  alien: AlienKind;
  count: number;
  interval: number;
  delay: number;
}

export interface Mission {
  id: string;
  name: string;
  map: GameMap;
  ore: number;
  core: number;
  waves: SpawnGroup[][];
  /** HP factor added per wave after the first. */
  hpGrowth: number;
}

export interface Tower {
  id: number;
  kind: TowerKind;
  x: number;
  y: number;
  level: number;
  /** Seconds until the next shot. */
  cooldown: number;
  spent: number;
  priority: Priority;
  /** Last aim point, for rendering only. */
  aim?: Point;
  damageDealt: number;
  kills: number;
}

export interface Drill {
  id: number;
  x: number;
  y: number;
  level: number;
  hp: number;
  spent: number;
  /** Fraction of the next haul already dug. */
  progress: number;
}

export interface Deposit {
  x: number;
  y: number;
  kind: OreKind;
  left: number;
  total: number;
}

export interface Alien {
  id: number;
  kind: AlienKind;
  hp: number;
  maxHp: number;
  /** Cells walked along the path. */
  distance: number;
  /** Speed factor of the last tick, for prediction and animation. */
  pace: number;
  biteCooldown: number;
}

export interface Shell {
  id: number;
  tower: number;
  from: Point;
  to: Point;
  /** Seconds in flight and in total. */
  time: number;
  flight: number;
  damage: number;
  type: DamageType;
  radius: number;
}

export interface Spawn {
  alien: AlienKind;
  at: number;
}

export type Status = "ready" | "wave" | "won" | "lost";

export interface State {
  status: Status;
  tick: number;
  /** Waves started. */
  wave: number;
  waveTime: number;
  ore: number;
  xenite: number;
  core: number;
  kills: number;
  mined: number;
  towers: Tower[];
  drills: Drill[];
  deposits: Deposit[];
  aliens: Alien[];
  shells: Shell[];
  spawns: Spawn[];
  nextId: number;
}

/** What happened, for sound and effects. Drained by the view, never read by the simulation, not part of the hash. */
export type GameEvent =
  | { type: "rail"; tower: number; from: Point; to: Point; hits: number[] }
  | { type: "launch"; tower: number; to: Point }
  | { type: "blast"; at: Point; radius: number }
  | { type: "hit"; alien: number; at: Point; amount: number; damage: DamageType }
  | { type: "death"; alien: number; kind: AlienKind; at: Point; damage: DamageType; bounty: number }
  | { type: "leak"; at: Point; amount: number }
  | { type: "mine"; drill: number; at: Point; kind: OreKind; amount: number }
  | { type: "exhausted"; at: Point }
  | { type: "bite"; alien: number; drill: number; from: Point; at: Point }
  | { type: "drill-lost"; at: Point }
  | { type: "build" | "upgrade" | "sell" | "repair"; at: Point }
  | { type: "wave"; wave: number }
  | { type: "wave-clear"; wave: number }
  | { type: "end"; won: boolean };

export type Command =
  | { type: "build"; tower: TowerKind; x: number; y: number }
  | { type: "drill"; x: number; y: number }
  | { type: "upgrade"; id: number }
  | { type: "sell"; id: number }
  | { type: "repair"; id: number }
  | { type: "priority"; id: number; priority: Priority }
  | { type: "wave" };

export type Refusal =
  | "over"
  | "off-board"
  | "blocked"
  | "occupied"
  | "no-deposit"
  | "exhausted"
  | "no-ore"
  | "missing"
  | "max-level"
  | "intact"
  | "wave-running";

export type Result = { ok: true; id?: number } | { ok: false; reason: Refusal };
