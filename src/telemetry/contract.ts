import { BUILDER_IDS } from "../content/builders";
import { GENOME_KINDS } from "../content/genomes";
import { MUTATION_KINDS } from "../content/mutations";
import { PART_IDS } from "../content/parts";
import { PLACES, RACE_IDS } from "../content/races";
import { RELICS } from "../content/relics";
import { TOWER_KINDS } from "../content/towers";
import type { Campaign } from "./campaign";
import { BY_ITSELF, type EventName, type Events, SCHEMA, type StopInfo, type TowerSum } from "./events";
import type { Entry, Meta } from "./layer";

/** What every event has to look like, checked while testing (`telemetry.test.ts`, `scripts/playtest.ts`). The game itself never loads this. */
type Check = (v: unknown) => boolean;
interface Maybe {
  maybe: Check;
}
/** Every detail of the type needs its check, and one that may be missing says so: `tsc` compares the two. */
type Shape<T> = { [K in keyof T]-?: undefined extends T[K] ? Maybe : Check };

const num: Check = Number.isFinite;
const count: Check = (v) => Number.isInteger(v) && (v as number) >= 0;
const flag: Check = (v) => typeof v === "boolean";
const text: Check = (v) => typeof v === "string" && v.length > 0;
const one = (all: readonly unknown[]): Check => (v) => all.includes(v);
const list = (of: Check): Check => (v) => Array.isArray(v) && v.every(of);
const maybe = (check: Check): Maybe => ({ maybe: check });
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function faults(v: unknown, shape: Record<string, Check | Maybe>): string[] {
  if (!isObject(v)) return ["is no object"];
  const wrong = Object.entries(shape).flatMap(([key, check]) => {
    if (v[key] === undefined) return typeof check === "function" ? [`${key} is missing`] : [];
    return (typeof check === "function" ? check : check.maybe)(v[key]) ? [] : [`${key} is ${JSON.stringify(v[key])}`];
  });
  return [...wrong, ...Object.keys(v).filter((key) => !(key in shape)).map((key) => `${key} is unknown`)];
}
const object = <T>(shape: Shape<T>): Check => (v) => !faults(v, shape as Record<string, Check | Maybe>).length;
const each = (keys: readonly string[], of: Check): Check => (v) => isObject(v) && keys.every((k) => of(v[k])) && Object.keys(v).length === keys.length;

const quality = one(["low", "medium", "high"]);
const screen = one(["title", "new", "daily", "history", "race", "map", "reward", "camp", "workshop", "result", "mission"]);
const phase = one(["race", "map", "mission", "reward", "camp", "act", "won", "lost"]);
const [tower, genome, part, relic, race, builder, map] = [TOWER_KINDS, GENOME_KINDS, PART_IDS, Object.keys(RELICS), RACE_IDS, BUILDER_IDS, Object.keys(PLACES)].map(one);
const genomes = each(GENOME_KINDS, count);
const dealt = each(["kinetic", "thermal", "shock", "acid"], num);
const priority = one(["first", "last", "strong", "close"]);
const slot = one(["barrel", "power", "base"]);

const moment = { wave: count, fighting: flag, clock: num, ore: num, core: num };
const at = { ...moment, x: count, y: count };
const paid = { left: genomes, price: count };
const stop = { stop: one(["camp", "mission"]), map: maybe(map), elite: maybe(flag), wild: maybe(one(MUTATION_KINDS)) };
const standing = { act: count, column: count, missions: count, phase };

const CONTRACT: { [K in EventName]: Shape<Events[K]> } = {
  "session.start": {
    schema: one([SCHEMA]), version: text, returning: flag, runs: count, reload: flag, installed: flag, width: count, height: count, pixelRatio: num, touch: flag, calm: flag, quality,
    campaign: maybe(object<Campaign>({ source: maybe(text), medium: maybe(text), name: maybe(text), id: maybe(text), content: maybe(text), term: maybe(text), utmQuery: text })),
  },
  "session.pause": { screen, seconds: num },
  "session.resume": { screen, seconds: num },
  "screen.view": { screen, from: maybe(screen), seconds: num },
  "run.resume": standing,
  "run.abandon": { ...standing, core: num },
  "run.start": { seed: count, builder, difficulty: count, daily: flag, first: flag },
  "run.end": { won: flag, builder, races: list(race), act: count, column: count, missions: count, difficulty: count, daily: flag, core: num, maxCore: num, relics: list(relic), left: genomes },
  "builder.view": { builder, offered: list(builder), daily: flag },
  "race.choose": { race, offered: list(race), act: count },
  "mission.choose": { ...stop, act: count, column: count, offered: list(object<StopInfo>(stop)) },
  "mission.start": { map, act: count, column: count, elite: flag, boss: flag, waves: count, ore: num, core: num, again: flag },
  "mission.end": { ...moment, won: flag, map, waves: count, seconds: num, kills: count, mined: num, drills: count, dealt, towers: list(object<TowerSum>({ tower, count, level: count, damage: num, kills: count })) },
  "wave.start": { ...moment, special: maybe(one(["flying", "armored", "fast", "burrowers"])), early: flag, auto: flag, waited: num, towers: count, drills: count },
  "wave.end": { ...moment, result: one(["cleared", "early", "lost"]), kills: count, lost: num, dealt, income: object<Events["wave.end"]["income"]>({ drills: num, kills: num, bonus: num }), partial: flag },
  "wave.early": { ...moment, bonus: num, alive: count },
  "tower.build": { ...at, tower, price: num, cell: one(["build", "raised", "vent", "nerve", "ice", "ruin", "path"]) },
  "tower.upgrade": { ...at, tower, level: count, price: num },
  "tower.sell": { ...at, tower, level: count, refund: num, damage: num, kills: count },
  "tower.priority": { ...at, tower, from: priority, to: priority },
  "drill.build": { ...at, price: num, deposit: num },
  "drill.upgrade": { ...at, level: count, price: num },
  "drill.repair": { ...at, level: count, price: num },
  "drill.sell": { ...at, level: count, refund: num },
  "drill.lost": at,
  "relic.choose": { relic, offered: list(relic), strong: flag, act: count, column: count },
  "part.buy": { ...paid, tower, part, slot },
  "part.fit": { tower, part, slot, fitted: flag },
  "mutation.buy": { ...paid, tower, genome, step: one(["mutate", "replace", "upgrade", "add", "swap"]) },
  "camp.use": { used: one(["repair", "genomes", "nothing"]), genome: maybe(genome), core: num, maxCore: num },
  "build.refused": { ...moment, x: maybe(num), y: maybe(num), what: text, reason: text },
  "hint.show": { hint: text, wave: maybe(count) },
  "hint.skip": { hint: text },
  "hint.reset": {},
  "ui.click": { button: text, screen },
  "game.pause": { ...moment, paused: flag },
  "game.speed": { ...moment, speed: one([1, 2, 3]) },
  "workshop.open": { screen, auto: flag, genomes },
  "workshop.preview": { tower, option: one([...PART_IDS, ...GENOME_KINDS]), affordable: flag },
  "workshop.close": { seconds: num, previews: count, bought: count },
  "app.ready": { ms: count, quality },
  "performance.summary": { quality, frames: count, average: num, p95: num, worst: num, aliens: count, towers: count },
  "quality.change": { from: quality, to: quality },
  "app.error": { message: text, at: maybe(text) },
};
const META: Shape<Meta> = { time: count, schemaVersion: one([SCHEMA]), sessionId: text, sequence: count, eventId: text, runId: maybe(text), missionInstanceId: maybe(text), test: maybe(one([true])), input: maybe(one(["mouse", "touch", "key"])) };

export const EVENTS = Object.keys(CONTRACT) as EventName[];
export const detailsOf = (event: EventName) => Object.keys(CONTRACT[event]);
export const isMoment = (detail: string) => detail in moment;

/** Events that only happen in a mission, and those that only happen in a run. */
const inMission = (event: EventName) => /^(mission\.(start|end)$|(wave|tower|drill|build|game)\.)/.test(event);
const inRun = (event: EventName) => inMission(event) || /^(run|race|mission|relic|part|mutation|camp|workshop)\./.test(event);

/** What is wrong with an event; nothing when all is well. A `recorded` one has lost the words of an error. */
export function check({ event, eventInfo }: Entry, recorded = false): string[] {
  if (!(event in CONTRACT)) return [`${event} is unknown`];
  const shape = { ...META, ...CONTRACT[event], ...(recorded && event === "app.error" && { message: maybe(text) }) } as Record<string, Check | Maybe>;
  const { sessionId, sequence, eventId, runId, missionInstanceId, test, input } = eventInfo;
  const wrong = faults(eventInfo, shape);
  if (eventId !== `${sessionId}.${sequence}` || sequence < 1) wrong.push(`eventId is ${eventId}`);
  if (inRun(event) && !runId && !test) wrong.push("runId is missing");
  if (inMission(event) && !missionInstanceId) wrong.push("missionInstanceId is missing");
  if (input && BY_ITSELF.has(event)) wrong.push("input is not the player's");
  return wrong.map((w) => `${event}: ${w}`);
}
