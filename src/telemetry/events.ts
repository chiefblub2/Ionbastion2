import type { BuilderId, RaceId, SpecialKind } from "../sim/types";
import type { Refusal, AlienKind, CellKind, DamageType, Genome, MutationKind, PartId, Priority, RelicKind, Slot, TowerKind } from "../sim/types";
import type { QualityLevel } from "../render/quality";
import type { Step } from "../run/run";
import type { Campaign } from "./campaign";
import type { PageInfo } from "./page";

/** Grows whenever an event or a detail changes its meaning, so old and new recordings can be told apart. */
export const SCHEMA = 2;

export type Input = "mouse" | "touch" | "key";
export type ScreenName = "title" | "new" | "daily" | "history" | "keys" | "race" | "map" | "reward" | "camp" | "workshop" | "result" | "mission";

/** What every event during a mission says: the wave started last, whether it is under way, seconds of game time, ore and core HP. */
export interface Moment {
  wave: number;
  fighting: boolean;
  clock: number;
  ore: number;
  core: number;
}
interface At {
  x: number;
  y: number;
}
/** How the towers of one kind stand. */
export interface TowerSum {
  tower: TowerKind;
  count: number;
  /** Highest level among them. */
  level: number;
  damage: number;
  kills: number;
}
interface Paid {
  /** Genomes the player has left. */
  left: Record<Genome, number>;
  price: number;
}
/** A stop the player could choose. */
export interface StopInfo {
  stop: "camp" | "mission";
  map?: string;
  elite?: boolean;
  /** The mutation that grows there. */
  wild?: MutationKind;
}

/** Every event of the game with its details (`eventInfo`). `docs/data-layer.md` explains them; `events.test.ts` compares the two. */
export interface Events {
  /* Where players stop */
  "session.start": {
    schema: number;
    version: string;
    returning: boolean;
    runs: number;
    reload: boolean;
    installed: boolean;
    width: number;
    height: number;
    pixelRatio: number;
    touch: boolean;
    calm: boolean;
    quality: QualityLevel;
    /** From the link the player came with. */ campaign?: Campaign
  };
  "session.pause": { screen: ScreenName; seconds: number };
  "session.resume": { screen: ScreenName; seconds: number };
  "screen.view": { screen: ScreenName; from?: ScreenName; /** Spent on the screen before. */ seconds: number };
  "run.resume": { act: number; column: number; missions: number; phase: string };
  "run.abandon": { act: number; column: number; missions: number; phase: string; core: number };

  /* Balance: runs and missions */
  "run.start": { seed: number; builder: BuilderId; difficulty: number; daily: boolean; first: boolean };
  "run.end": {
    won: boolean;
    builder: BuilderId;
    races: RaceId[];
    act: number;
    column: number;
    missions: number;
    difficulty: number;
    daily: boolean;
    core: number;
    maxCore: number;
    relics: RelicKind[];
    left: Record<Genome, number>
  };
  /** A builder is looked at on the page for a new run; `run.start` says who plays. */
  "builder.view": { builder: BuilderId; offered: BuilderId[]; daily: boolean };
  "race.choose": { race: RaceId; offered: RaceId[]; act: number };
  "mission.choose": StopInfo & { act: number; column: number; offered: StopInfo[] };
  "mission.start": {
    map: string;
    act: number;
    column: number;
    elite: boolean;
    boss: boolean;
    waves: number;
    ore: number;
    core: number;
    /** The game was updated while the mission was open, so it starts over. */ again: boolean
  };
  "mission.end": Moment & {
    won: boolean;
    map: string;
    waves: number;
    /** Real seconds since the mission was opened on this page, pauses included. */
    seconds: number;
    kills: number;
    mined: number;
    drills: number;
    dealt: Record<DamageType, number>;
    /** Towers that still stand; sold ones say in `tower.sell` what they did. */
    towers: TowerSum[];
  };
  "wave.start": Moment & { special?: SpecialKind; early: boolean; auto: boolean; /** Real seconds since the last wave ended. */ waited: number; towers: number; drills: number };
  "wave.end": Moment & {
    result: "cleared" | "early" | "lost";
    kills: number;
    /** Core HP lost, by nothing else than leaks. */
    lost: number;
    dealt: Record<DamageType, number>;
    income: { drills: number; kills: number; bonus: number };
    /** The page was loaded during this wave: only what happened since then is counted. */
    partial: boolean;
  };
  "wave.early": Moment & { bonus: number; /** Aliens of the last wave still alive. */ alive: number };

  /* Balance: towers */
  "tower.build": Moment & At & { tower: TowerKind; price: number; cell: CellKind };
  "tower.upgrade": Moment & At & { tower: TowerKind; level: number; price: number };
  "tower.sell": Moment & At & { tower: TowerKind; level: number; refund: number; damage: number; kills: number };
  "tower.priority": Moment & At & { tower: TowerKind; from: Priority; to: Priority };
  "drill.build": Moment & At & { price: number; deposit: number };
  "drill.upgrade": Moment & At & { level: number; price: number };
  "drill.repair": Moment & At & { level: number; price: number };
  "drill.sell": Moment & At & { level: number; refund: number };
  "drill.lost": Moment & At;

  /* Balance: choices between missions */
  "relic.choose": { relic: RelicKind; offered: RelicKind[]; strong: boolean; act: number; column: number };
  "part.buy": Paid & { tower: TowerKind; part: PartId; slot: Slot };
  "part.fit": { tower: TowerKind; part: PartId; slot: Slot; fitted: boolean };
  "mutation.buy": Paid & { tower: TowerKind; genome: Genome; step: Step };
  "camp.use": { used: "repair" | "genomes" | "nothing"; genome?: Genome; core: number; maxCore: number };

  /* Handling */
  "build.refused": Moment & Partial<At> & { what: string; reason: Refusal };
  "hint.show": { hint: string; /** Only during a mission. */ wave?: number };
  "hint.skip": { hint: string };
  "hint.reset": Record<string, never>;
  "ui.click": { button: string; screen: ScreenName };
  "game.pause": Moment & { paused: boolean };
  "game.speed": Moment & { speed: number };
  "workshop.open": { screen: ScreenName; auto: boolean; genomes: Record<Genome, number> };
  "workshop.preview": { tower: TowerKind; option: PartId | Genome; affordable: boolean };
  "workshop.close": { seconds: number; previews: number; bought: number };

  /* Technology */
  "app.ready": { ms: number; quality: QualityLevel };
  /** Pictures while a wave was running. */
  "performance.summary": {
    quality: QualityLevel;
    frames: number;
    average: number;
    /** 95 of 100 pictures took at most this many milliseconds. */ p95: number;
    worst: number;
    aliens: number;
    towers: number
  };
  "quality.change": { from: QualityLevel; to: QualityLevel };
  "app.error": {
    message: string;
    at?: string;
    /** Only for failures the game knows by name. */
    errorCode?: "WEBGL_UNAVAILABLE";
    stage?: "graphics_init";
    /** The game cannot start or go on. */
    fatal?: boolean;
  };
}
export type EventName = keyof Events;

/** Events nobody pressed anything for: they do not say `input`. */
export const BY_ITSELF: ReadonlySet<EventName> = new Set<EventName>([
  "session.start", "session.pause", "session.resume", "screen.view", "run.end", "mission.start", "mission.end", "wave.end", "drill.lost", "hint.show",
  "workshop.close", "app.ready", "app.error", "performance.summary",
]);

/** Events about the page or its menus. While a menu outside the run is open they belong to no run. */
export const GENERAL: ReadonlySet<EventName> = new Set<EventName>([
  "session.start", "session.pause", "session.resume", "screen.view", "ui.click", "builder.view", "hint.show", "hint.skip", "hint.reset", "app.ready",
  "app.error",
]);
export const OUTSIDE: ReadonlySet<ScreenName> = new Set<ScreenName>(["title", "new", "daily", "history", "keys"]);

/** Events that only happen in a mission, and those that only happen in a run. */
export const inMission = (event: EventName) => /^(mission\.(start|end)$|(wave|tower|drill|build|game)\.)/.test(event);
export const inRun = (event: EventName) => inMission(event) || /^(run|race|mission|relic|part|mutation|camp|workshop)\./.test(event);

/** What is lost last when more happens than tools can hear of: how pages, runs and missions began and ended. */
const OUTCOMES: ReadonlySet<EventName> = new Set<EventName>(["session.start", "run.start", "run.end", "run.abandon", "mission.start", "mission.end", "app.ready", "app.error"]);
/** What is lost first: handling, hints and measurements. */
const MINOR = /^(ui|hint|screen|builder|game|performance|build)\.|^workshop\.preview$/;
export const weightOf = (event: EventName) => (OUTCOMES.has(event) ? 2 : MINOR.test(event) ? 0 : 1);

/** The state that goes with the events; tools read it with `adobeDataLayer.getState()`. */
export interface Context {
  app: { version: string; screen: ScreenName; quality: QualityLevel };
  /** The page that loaded the game; the same until it is loaded again. Absent on an unknown address. */
  page?: PageInfo;
  /** Absent before the first run, and while a mission is tested outside of one. */
  run?: {
    seed: number;
    builder: BuilderId;
    /** Of every act so far. */
    races: RaceId[];
    act: number;
    column: number;
    phase: string;
    difficulty: number;
    daily: boolean;
    core: number;
    maxCore: number;
    relics: RelicKind[];
    genomes: Record<Genome, number>;
    /** By tower, such as `chitin-2` or `chitin-1+spore`. */
    mutations: Partial<Record<TowerKind, string>>;
    parts: Partial<Record<TowerKind, PartId[]>>;
  };
  /** Absent outside a mission. */
  mission?: {
    map: string;
    act: number;
    column: number;
    elite: boolean;
    boss: boolean;
    /** Mutations of the aliens and their level. */ aliens: Partial<Record<MutationKind, number>>;
    kinds: AlienKind[]
  };
}
