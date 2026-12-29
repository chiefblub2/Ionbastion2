export type DamageType = "kinetic" | "thermal" | "shock" | "acid";
export type Layer = "ground" | "air";
export type Priority = "first" | "last" | "strong" | "close";
export type GunnerTower = "railgun" | "mortar" | "arc" | "acid" | "flak" | "cryo";
export type TrapperTower = "saw" | "minelayer" | "gate" | "vent" | "harpoon" | "gravity";
export type PilotTower = "fighter" | "bomber" | "shocker" | "sprayer" | "hunter" | "tractor";
export type EngineerTower = "pulse" | "pylon" | "relay" | "pump" | "array" | "stasis";
export type CommanderTower = "trooper" | "mech" | "baton" | "crawler" | "jet" | "shieldbot";
export type TowerKind = GunnerTower | TrapperTower | PilotTower | EngineerTower | CommanderTower;
export type AlienKind = "skitter" | "mite" | "gnawer" | "bulwark" | "drifter" | "broodsac" | "mender" | "burrower" | "matriarch"
  | "cinderling" | "slagback" | "emberwing" | "ashweaver" | "tyrant"
  | "ravager" | "shade" | "carrier" | "binder" | "hivemind"
  | "frostling" | "stalker" | "revenant" | "rimecaller" | "frostwing" | "glacier" | "warden"
  | "sandling" | "scarab" | "locust" | "dustcaller" | "skimmer" | "delver" | "sandworm"
  | "sparkmite" | "magmaw" | "larva" | "boneguard";

export interface Point {
  x: number;
  y: number;
}

/** Raised cells give a tower range, vents make it fire faster, nerve cells let it ignore resistances, its hits slow from ice cells, and kills bring more ore from ruins. */
export type CellKind = "build" | "raised" | "vent" | "nerve" | "ice" | "ruin" | "path" | "rock" | "deposit";
export type RaceId = "colony" | "ember" | "hive" | "frost" | "dune";
/** The landscape is that of the race living there; it changes the picture only. */
export type Biome = RaceId;
/** Who builds the towers; each builder has its own set. */
export type BuilderId = "gunner" | "trapper" | "pilot" | "engineer" | "commander";

export interface GameMap {
  id: string;
  name: string;
  /** The colony when absent. */
  biome?: Biome;
  width: number;
  height: number;
  /** Row by row, `y * width + x`. */
  cells: CellKind[];
  /** Cell centres from the nest to the core. */
  path: Point[];
  deposits: Point[];
}

/** How a tower hits. A new way to hit is a new member here plus a case in `combat.ts`. */
export type Attack =
  | { kind: "rail"; pierce: number }
  | { kind: "shell"; radius: number; speed: number; minRange: number }
  /** Jumps to `jumps` more aliens within `reach`, each hit `falloff` times the last. */
  | { kind: "chain"; jumps: number; reach: number; falloff: number }
  /** Covers aliens around the target in acid: damage over time, and their armor counts half. */
  | { kind: "spray"; radius: number; dps: number; duration: number }
  /** Bursts among flyers around the target. */
  | { kind: "burst"; radius: number }
  /** Slows everything in range to `factor` of its speed. */
  | { kind: "frost"; factor: number; duration: number; /** Extra damage slowed aliens take. */ expose: number }
  /** Throws a blade on the path that rolls `roll` cells towards the nest and cuts up to `count` aliens on its way. */
  | { kind: "saw"; count: number; roll: number }
  /** Lays mines on the path in range, at most `count` at a time. They stay until an alien steps on one. */
  | { kind: "mines"; count: number; radius: number }
  /** Stores up to `count` charges, one per interval, and shocks whoever walks through with one after the other. */
  | { kind: "gate"; count: number }
  /** Leaves a cloud of acid on the path for `duration` seconds. */
  | { kind: "cloud"; radius: number; dps: number; duration: number }
  /** Its net pulls the flyers around the target to the ground for `duration` seconds; everything can hit them there. */
  | { kind: "harpoon"; radius: number; duration: number }
  /** Drags everything in range back by `pull` cells and slows it. */
  | { kind: "pull"; pull: number; factor: number; duration: number; expose: number }
  /* Drones: up to `drones` of them fly `speed` cells per second and act once per interval when they are close. */
  /** Shoots at its target, at everything around it with a radius. */
  | { kind: "strafe"; drones: number; speed: number; radius: number }
  /** Flies along the path towards the nest and drops `count` bombs. */
  | { kind: "bombs"; drones: number; speed: number; count: number; radius: number }
  /** Stays on one alien. Every hit in a row adds `ramp` to the damage, up to `most`. */
  | { kind: "clamp"; drones: number; speed: number; ramp: number; most: number }
  /** Covers aliens in acid, one group after the other. */
  | { kind: "douse"; drones: number; speed: number; radius: number; dps: number; duration: number }
  /** Slows its target and everything around it. */
  | { kind: "tow"; drones: number; speed: number; radius: number; factor: number; duration: number; expose: number }
  /* The grid: towers close to each other are linked, see `links.ts`. */
  /** One target; every link makes it fire faster by the share `haste`. */
  | { kind: "pulse"; haste: number }
  /** Burns its target and whatever stands within `width` of the line to a linked pylon. */
  | { kind: "beam"; width: number }
  /** Runs through up to `jumps` linked towers and strikes an alien within `reach` of each. */
  | { kind: "relay"; jumps: number; reach: number }
  /** Sprays acid; hits of linked towers leave `share` of it. */
  | { kind: "pump"; radius: number; dps: number; duration: number; share: number }
  /** Bursts among flyers, at one more target per link. */
  | { kind: "volley"; radius: number }
  /** Slows everything in range, which grows by `grow` cells per link. */
  | { kind: "stasis"; factor: number; duration: number; expose: number; grow: number }
  /* Robots: up to `robots` of them stand on the path in range and hold `holds` aliens each. They have `hp`, see `reach` cells far and are rebuilt after `rebuild` seconds. See `troops.ts`. */
  /** Shoots one alien. */
  | (Squad & { kind: "rifle" })
  /** Fire on its target and everything around it. */
  | (Squad & { kind: "flame"; radius: number })
  /** Every `every`-th hit stuns for `time` seconds. */
  | (Squad & { kind: "baton"; every: number; time: number })
  /** Its hits leave acid. When it is destroyed it bursts: `burst` times its damage and the acid for everything around it. */
  | (Squad & { kind: "crawl"; radius: number; dps: number; duration: number; burst: number })
  /** Rockets among flyers. */
  | (Squad & { kind: "jet"; radius: number })
  /** Slows everything around it. */
  | (Squad & { kind: "guard"; radius: number; factor: number; duration: number; expose: number });
interface Squad {
  robots: number;
  hp: number;
  holds: number;
  reach: number;
  rebuild: number;
}

export interface TowerLevel {
  /** Price of this level (level 1: the build price). */
  cost: number;
  damage: number;
  range: number;
  /** Seconds between shots. */
  interval: number;
  attack: Attack;
  /** Links it can have, for towers of the grid; filled in by `towerStats`. */
  ports?: number;
}

export interface TowerDef {
  name: string;
  role: string;
  /** Absent for towers that only control. */
  type?: DamageType;
  targets: Layer[];
  /** What a new one aims at; the first alien when absent. */
  priority?: Priority;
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
  /** Taken off every direct hit, down to a quarter of it. Damage over time ignores it. */
  armor?: number;
  /** What it bursts into. */
  split?: { alien: AlienKind; count: number };
  /** Heals others within `radius` by a share of their full health every `interval` seconds. */
  heal?: { share: number; radius: number; interval: number };
  /** Of every `period` cells it walks the last `below` underground, out of reach. */
  burrow?: { period: number; below: number };
  /** Silences towers within `radius` for `time` seconds when it dies. */
  flare?: { radius: number; time: number };
  /** Hits a crust swallows whole before any of them hurts. Damage over time does not get through it either. */
  crust?: number;
  /** Cold does not slow it. */
  warm?: boolean;
  /** While it lives, others within `radius` take this share less damage. */
  shield?: { radius: number; share: number };
  /** Speed gained by the time its health is gone, as a share. */
  fury?: number;
  /** Share of all damage it shrugs off unless it is slowed or stunned. */
  veil?: number;
  /** While it lives, others within `radius` pass this share of what hits them on to each other. */
  link?: { radius: number; share: number };
  /** Loses its armor below this share of its health. */
  brittle?: number;
  /** Armor gained by the time its health is gone. */
  hardens?: number;
  /** The first time it dies it freezes for `time` seconds and comes back with this share of its health. */
  rises?: { share: number; time: number };
  /** Once below this share of its health it leaps `cells` forward. */
  leap?: { cells: number; below: number };
  /** Towers within `radius` suffer from it while it lives. */
  aura?: { what: Hardship; radius: number; share: number };
  /** The same for `time` seconds after its death. */
  remains?: { what: Hardship; radius: number; share: number; time: number };
  /** Share of its full health one hit can take at most. Damage over time adds up as usual. */
  cap?: number;
  /** Of every `period` cells it flies the last `above`. */
  glide?: { period: number; above: number };
  /** Speed factor until it loses health for the first time. */
  dash?: number;
  /** Boss phases, from full health down; the last one whose `below` share is reached counts. */
  phases?: BossPhase[];
}

export interface BossPhase {
  below: number;
  speed: number;
  armor: number;
  brood: { alien: AlienKind; count: number; every: number };
  /** Silences towers within `radius` for `time` seconds. */
  screech?: { radius: number; time: number; every: number };
  /** A crust that forms again `every` seconds. */
  crust?: { hits: number; every: number };
  /** Every so many seconds it resists the damage type that hurt it most since the last time. */
  adapt?: { every: number; share: number };
  /** Dives like a burrower while the phase lasts. */
  burrow?: { period: number; below: number };
  /** A heat wave silences towers for `time` seconds and burns drills. */
  heat?: { radius: number; time: number; every: number; burn: number };
  /** Towers within `radius` suffer from a storm for `time` seconds. */
  storm?: { what: Hardship; radius: number; share: number; time: number; every: number };
  /** Leaps `cells` forward every so many seconds. */
  leap?: { cells: number; every: number };
  /** Share of its full health one hit can take at most. */
  cap?: number;
}
/** What aliens do to towers besides stunning them: cold makes them fire slower, dust takes range from them. */
export type Hardship = "cold" | "dust";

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
  /* What a run brings along; all absent in a mission of its own. */
  /** Core points left at the start; the full core when absent. */
  coreLeft?: number;
  swarm?: Swarm;
  /** Whose towers can be built; the first builder when absent. */
  builder?: BuilderId;
  hybrids?: Partial<Record<TowerKind, Genome>>;
  /** Towers whose genome has reached level II. */
  potent?: TowerKind[];
  /** Second genomes, always at level I. */
  twins?: Partial<Record<TowerKind, Genome>>;
  /** Weapon parts fitted to every tower of a type, at most one per slot. */
  parts?: Partial<Record<TowerKind, PartId[]>>;
  mods?: Mods;
  /** Factor on all alien health. */
  toughness?: number;
  /** Another factor on the health of bosses. */
  bossHp?: number;
  /** Highest level of towers and drills; `LEVELS` when absent. */
  maxLevel?: number;
  /** Which of the waves (counted from 0) are special. Only the interface reads it. */
  specials?: { wave: number; kind: SpecialKind }[];
}
export type SpecialKind = "flying" | "armored" | "fast" | "burrowers";

export type MutationKind = "plating" | "heatscale" | "insulation" | "mucus" | "frenzy" | "regrowth" | "carapace" | "overbrood" | "coldblood" | "bloodlust";
/** Mutation levels the whole swarm carries. */
export type Swarm = Partial<Record<MutationKind, number>>;
export type Genome = "chitin" | "spore" | "synapse";

/** Where a weapon part goes; a tower's genome has a place of its own. */
export type Slot = "barrel" | "power" | "base";
export type GunnerPart =
  | "long-rail" | "twin-rail" | "slugs" | "darts"
  | "wide-bore" | "short-bore" | "heavy-shells" | "autoloader"
  | "wide-coil" | "focus-coil" | "bank" | "discharge"
  | "wide-nozzle" | "pressure" | "concentrate" | "sticky"
  | "long-flak" | "quad" | "fuse" | "heavy-flak"
  | "deep-cold" | "brittle" | "wide-field" | "lasting";
export type TrapperPart =
  | "wide-blade" | "fast-launcher" | "hard-teeth" | "ripper"
  | "racks" | "feeder" | "big-charge" | "frag"
  | "long-arms" | "cells" | "overload" | "charger"
  | "wide-grate" | "long-pipe" | "thick-acid" | "linger"
  | "long-cable" | "winch" | "barbs" | "net"
  | "strong-pull" | "wide-ring" | "crush" | "fast-cycle";
export type PilotPart =
  | "engines" | "antenna" | "hard-tips" | "guns"
  | "bay" | "swept" | "heavy-bombs" | "cluster"
  | "grip" | "relay-mast" | "surge" | "high-volt"
  | "tanks" | "jets" | "strong-mix" | "wide-spray"
  | "afterburner" | "radar" | "warheads" | "seekers"
  | "wide-beam" | "long-beam" | "strong-beam" | "marker";
export type EngineerPart =
  | "pulse-port" | "long-node" | "dense-pulse" | "sync"
  | "wide-lens" | "far-lens" | "hot-core" | "fast-burn"
  | "booster" | "long-arcs" | "capacitors" | "switch"
  | "thick-lines" | "splash-head" | "pure-acid" | "slow-acid"
  | "sky-radar" | "fast-pods" | "heavy-pods" | "wide-pods"
  | "stasis-port" | "long-stasis" | "deep-stasis" | "weak-spot";
export type CommanderPart =
  | "trooper-armor" | "assembly" | "ap-rounds" | "heavy-rifles"
  | "wide-flamer" | "mech-armor" | "hot-fuel" | "fuel-pump"
  | "quick-arms" | "guard-armor" | "high-charge" | "stun-cells"
  | "quick-hatch" | "long-tanks" | "strong-acid" | "big-burst"
  | "jet-armor" | "twin-racks" | "wide-rockets" | "heavy-rockets"
  | "thick-shield" | "wide-stance" | "cold-field" | "scanner";
export type PartId = GunnerPart | TrapperPart | PilotPart | EngineerPart | CommanderPart | "mount" | "frame" | "shield";

/** What parts change. Factors are 1 and additions 0 without them. */
export interface Fit {
  damage: number;
  /** Factor on the damage per second of acid. */
  dps: number;
  /** Factor on the shots per second. */
  rate: number;
  range: number;
  price: number;
  /** Factor on blast and splash radius. */
  radius: number;
  minRange: number;
  pierce: number;
  /** Share of an alien's armor that is ignored. */
  armor: number;
  jumps: number;
  /** Added to the share of damage a chain keeps with every jump. */
  keep: number;
  /** Factor on how long acid and slows last. */
  duration: number;
  /** Factor on how strong a slow is. */
  chill: number;
  /** Added to the extra damage slowed aliens take. */
  expose: number;
  /** Added to how many aliens a blade cuts, mines lie on the path, charges a gate holds or bombs a drone carries. */
  count: number;
  /** Factor on how fast drones fly. */
  speed: number;
  /** Factor on the damage a drone gains with every hit in a row. */
  ramp: number;
  /** Factor on what a tower gets from each link. */
  bond: number;
  /** Added to the links a tower can have. */
  port: number;
  /** Factor on the HP of robots. */
  hp: number;
  /** Factor on how fast lost robots are rebuilt. */
  rebuild: number;
  /** Factor on how long stuns of the tower last. */
  stun: number;
}

/** What a genome adds to a tower's hits. */
export type Graft = { name: string } & (
  | { kind: "crack"; share: number; time: number }
  | { kind: "spores"; share: number; radius: number; time: number }
  | { kind: "stun"; every: number; time: number }
);

export type RelicKind =
  | "tungsten" | "thermite" | "capacitor" | "catalyst" | "optics" | "prefab" | "bits" | "hull" | "supply" | "stockpile" | "salvage" | "bulkhead"
  | "overcharger" | "crew" | "ground" | "chain" | "bore" | "kindred" | "light" | "freeze" | "veterans"
  | "bypass" | "finisher" | "barrier" | "bounty";

/** The sum of a run's relics. */
export interface Mods {
  damage: Record<DamageType, number>;
  range: number;
  price: number;
  drillRate: number;
  drillHp: number;
  waveBonus: number;
  /** Extra ore at the start of a mission. */
  ore: number;
  /** Share of the price a sale returns. */
  sell: number;
  /* Rules of the strong relics, absent without them. */
  /** Every n-th shot fires twice. */
  twice?: number;
  /** Factor on what raised cells and vents give. */
  ground?: number;
  /** Killed aliens burst: share of their full health, radius. */
  burst?: { share: number; radius: number };
  /** Share of its rate at which a drill keeps digging in an empty ore deposit. */
  seep?: number;
  /** Hybrids ignore every resistance. */
  kindred?: boolean;
  /** Once a mission the core survives the last hit and every alien freezes for so many seconds. */
  light?: number;
  /** Extra damage to slowed aliens. */
  freeze?: number;
  /** New towers start at a level, for this share of the price of all levels up to it. */
  start?: { level: number; price: number };
  /** Raised cells work like nerve cells. */
  bypass?: boolean;
  /** Share of their health below which aliens die at once; bosses do not. */
  finish?: number;
  /** Aliens per mission that reach the core without harming it; bosses always do. */
  barrier?: number;
  /** Factor on the ore for kills. */
  bounty?: number;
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
  /** Seconds it stays silenced; absent when it is not. */
  stunned?: number;
  /** What a storm still does to it. */
  cold?: { share: number; left: number };
  dust?: { share: number; left: number };
  /** Synapse hybrids and the Overcharger: shots fired, and whether the last one paralyses. */
  shots?: number;
  charged?: boolean;
  /** Shock Gates: charges left and seconds until the next one; absent while it is full. */
  charge?: { left: number; next: number };
  /** Towers it is linked to; absent for those that never link. */
  links?: number[];
  /** Robots that were destroyed and wait to be rebuilt. */
  lost?: number;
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
  left: number;
  total: number;
  /** Deepest drill level that worked here; absent at the first. */
  depth?: number;
}

export interface Alien {
  id: number;
  kind: AlienKind;
  hp: number;
  maxHp: number;
  /** The wave it came with; its offspring belongs to the same one. */
  wave: number;
  /** Cells walked along the path. */
  distance: number;
  /** Speed factor of the last tick, for prediction and animation. */
  pace: number;
  /** Seconds until it acts again: bites, heals or lays brood. */
  act: number;
  /** Seconds until a boss screeches, sends a heat wave or grows its crust again. */
  screech?: number;
  heat?: number;
  regrow?: number;
  storm?: number;
  spring?: number;
  /** Frozen after its first death: seconds until it comes back. */
  ice?: number;
  risen?: true;
  /** Cells it still flies in a leap; `leapt` once it has used its only one. */
  leap?: number;
  leapt?: true;
  /** It was hurt, so its dash is over, also after it has healed. */
  winded?: true;
  /** A boss that adapts: what it resists now, seconds until it changes, and the damage it took since. */
  guard?: DamageType;
  adapt?: number;
  hurt?: Partial<Record<DamageType, number>>;
  /** The robot that holds it and seconds until it breaks through; `free`: how far it must come until the next one can hold it. */
  held?: { by: number; left: number };
  free?: number;
  /** Hits its crust still swallows. */
  crust?: number;
  slow?: { factor: number; left: number; expose?: number };
  acid?: { dps: number; left: number; source: number };
  /** Marks of hybrid towers. `stun` first holds for `left`, then protects for `rest`. */
  crack?: { share: number; left: number };
  spores?: { share: number; radius: number; left: number; source: number };
  stun?: { left: number; rest: number };
  /** A flyer on the ground: seconds left and in total. */
  down?: { left: number; time: number };
  /** Gravity: cells it is still dragged back, and how far it must have come until it can be dragged again. */
  drag?: { left: number; until: number };
}

/** What a tower has put on the path, `distance` cells from the nest. */
export type Trap = { id: number; tower: number; distance: number; /** Seconds until it lands. */ arm: number; /** Whether it stuns, see `Tower.charged`. */ charged?: boolean } & (
  | { kind: "blade"; /** Cells still to roll. */ roll: number; /** Aliens it can still cut, and those it has cut. */ count: number; cut: number[]; damage: number }
  | { kind: "mine" }
  | { kind: "cloud"; left: number; radius: number; dps: number }
);

/** A drone in the air. Those at home are not listed. */
export interface Drone {
  id: number;
  tower: number;
  /** Its place in the tower. */
  slot: number;
  x: number;
  y: number;
  /** Seconds until it acts again. */
  wait: number;
  target?: number;
  /** Hits in a row on the same target. */
  streak?: number;
  /** Bombers: bombs left, and how far along the path it is while it drops them. */
  run?: { left: number; at?: number };
}

/** A robot on the path, `distance` cells from the nest. */
export interface Robot {
  id: number;
  tower: number;
  /** Its place in the tower. */
  slot: number;
  /** Where it waits, and how far it may walk from there. */
  post: number;
  from: number;
  to: number;
  distance: number;
  /** Share of the way from its tower to the path still ahead; absent once it is there. */
  way?: number;
  /** Damage it took. */
  hurt: number;
  /** Seconds until it acts again. */
  wait: number;
  hits?: number;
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
  /** Whether it stuns, see `Tower.charged`. */
  charged?: boolean;
  /** Falls from a drone instead of flying in an arc. */
  bomb?: true;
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
  core: number;
  kills: number;
  mined: number;
  /** Ore the current or last wave brought so far, by its source. */
  income: { drills: number; kills: number };
  /** The first wave `income` counts: waves called early share it with the one before. */
  since: number;
  /** Damage dealt this mission by type; the swarm adapts to the highest. */
  dealt: Record<DamageType, number>;
  towers: Tower[];
  drills: Drill[];
  deposits: Deposit[];
  aliens: Alien[];
  shells: Shell[];
  traps: Trap[];
  drones: Drone[];
  robots: Robot[];
  spawns: Spawn[];
  nextId: number;
  /** Set once Last Light has saved the core. */
  spared?: true;
  /** Aliens the Core Shield has stopped. */
  stopped?: number;
}

/** What happened, for sound and effects. Drained by the view, never read by the simulation, not part of the hash. */
export type GameEvent =
  | { type: "rail"; tower: number; from: Point; to: Point; hits: number[] }
  | { type: "launch"; tower: number; to: Point }
  | { type: "blast"; at: Point; radius: number }
  | { type: "arc"; tower: number; hits: number[] }
  | { type: "spray"; tower: number; to: Point; radius: number; alien: number }
  | { type: "burst"; tower: number; to: Point; radius: number; alien: number }
  | { type: "spores"; at: Point; radius: number }
  | { type: "frost"; tower: number; radius: number }
  | { type: "saw" | "lay"; tower: number; to: Point }
  | { type: "cloud"; tower: number; to: Point; radius: number; time: number }
  | { type: "harpoon"; tower: number; to: Point; alien: number; radius: number }
  | { type: "pull"; tower: number; radius: number; aliens: number[] }
  | { type: "pulse"; tower: number; to: Point; alien: number }
  | { type: "beam"; tower: number; to: Point; alien: number; /** Linked pylons its beams reach. */ pylons: number[] }
  /** Lightning through the grid: from tower to tower, and from a tower to an alien. */
  | { type: "relay"; tower: number; legs: [from: number, to: number][]; hits: [tower: number, alien: number][] }
  | { type: "takeoff"; tower: number }
  /** What a drone does once per interval, from its place to its target. */
  | { type: "drone"; tower: number; drone: number; at: Point; to: Point; alien?: number; radius: number }
  | { type: "deploy"; tower: number; robot: number }
  /** What a robot does once per interval, from its place to its target. */
  | { type: "robot"; tower: number; robot: number; at: Point; to: Point; alien: number; radius: number }
  | { type: "wreck"; tower: number; robot: number; at: Point; /** Of its burst, 0 when it has none. */ radius: number }
  | { type: "cut"; at: Point; broken: boolean }
  | { type: "heal"; alien: number; targets: number[] }
  | { type: "brood"; at: Point; alien: number }
  | { type: "phase"; alien: number; phase: number }
  | { type: "adapt"; alien: number; at: Point; damage: DamageType }
  | { type: "shielded"; at: Point; left: number }
  | { type: "screech"; alien: number; at: Point; radius: number }
  | { type: "heat"; alien: number; at: Point; radius: number }
  | { type: "storm"; what: Hardship; at: Point; radius: number }
  | { type: "freeze"; alien: number; at: Point }
  | { type: "leap"; alien: number; at: Point }
  | { type: "crust"; alien: number; at: Point; left: number }
  | { type: "flare"; at: Point; radius: number }
  | { type: "pop"; at: Point; radius: number }
  | { type: "spared"; at: Point }
  | { type: "hit"; alien: number; at: Point; amount: number; damage: DamageType; /** What the swarm made of it: below 1 it resisted. */ factor: number }
  | { type: "death"; alien: number; kind: AlienKind; at: Point; damage: DamageType; bounty: number }
  | { type: "leak"; at: Point; amount: number }
  | { type: "mine"; drill: number; at: Point; amount: number }
  | { type: "exhausted"; at: Point }
  | { type: "bite"; alien: number; drill: number; from: Point; at: Point }
  | { type: "drill-lost"; at: Point }
  | { type: "build" | "upgrade" | "sell" | "repair"; at: Point }
  | { type: "wave"; wave: number }
  | { type: "early"; wave: number; bonus: number; early: number }
  | { type: "wave-clear"; wave: number; /** The first of the waves the ore came from. */ from: number; drills: number; kills: number; bonus: number }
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
  | "not-yours"
  | "occupied"
  | "no-deposit"
  | "exhausted"
  | "no-ore"
  | "missing"
  | "max-level"
  | "intact"
  | "wave-running";

export type Result = { ok: true; id?: number } | { ok: false; reason: Refusal };
