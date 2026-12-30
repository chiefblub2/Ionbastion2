import { BUILDER_IDS } from "../content/builders";
import { GENOME_KINDS } from "../content/genomes";
import { MUTATION_KINDS } from "../content/mutations";
import { PART_IDS } from "../content/parts";
import { PLACES, RACE_IDS } from "../content/races";
import { RELICS } from "../content/relics";
import { TOWER_KINDS } from "../content/towers";
import type { Campaign } from "./campaign";
import { type Fault, envelopeFaults } from "./diagnostics";
import { BY_ITSELF, type EventName, type Events, SCHEMA, type StopInfo, type TowerSum } from "./events";
import type { Entry, Meta } from "./layer";

/**
 * What every event has to look like: checked by the tests, by `scripts/playtest.ts`, and on the page in development and with `?telemetry`. Players never load this.
 * A check gives the paths at which something is wrong, never what stands there.
 */
type Check = (v: unknown, path: string) => Fault[];
interface Maybe {
  maybe: Check;
}
/** Every detail of the type needs its check, and one that may be missing says so: `tsc` compares the two. */
type Shape<T> = { [K in keyof T]-?: undefined extends T[K] ? Maybe : Check };

const is = (sound: (v: unknown) => boolean): Check => (v, path) => (sound(v) ? [] : [{ path, problem: "invalid" }]);
const num = is(Number.isFinite);
const count = is((v) => Number.isInteger(v) && (v as number) >= 0);
const flag = is((v) => typeof v === "boolean");
const text = is((v) => typeof v === "string" && v.length > 0);
/** Also an empty one: what stands in a link is nobody's to judge. */
const words = is((v) => typeof v === "string");
const one = (all: readonly unknown[]) => is((v) => all.includes(v));
const list = (of: Check): Check => (v, path) => (Array.isArray(v) ? v.flatMap((item, i) => of(item, `${path}[${i}]`)) : [{ path, problem: "invalid" }]);
const maybe = (check: Check): Maybe => ({ maybe: check });
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function faults(v: unknown, shape: Record<string, Check | Maybe>, path: string): Fault[] {
  if (!isObject(v)) return [{ path, problem: "invalid" }];
  const wrong = Object.entries(shape).flatMap(([key, check]): Fault[] => {
    const at = `${path}.${key}`;
    if (v[key] === undefined) return typeof check === "function" ? [{ path: at, problem: "missing" }] : [];
    return (typeof check === "function" ? check : check.maybe)(v[key], at);
  });
  return [...wrong, ...Object.keys(v).filter((key) => !(key in shape)).map((key): Fault => ({ path: `${path}.${key}`, problem: "unknown" }))];
}
const object = <T>(shape: Shape<T>): Check => (v, path) => faults(v, shape as Record<string, Check | Maybe>, path);
const each = (keys: readonly string[], of: Check): Check => (v, path) => faults(v, Object.fromEntries(keys.map((k) => [k, of])), path);

const quality = one(["low", "medium", "high"]);
const screen = one(["title", "new", "daily", "history", "keys", "race", "map", "reward", "camp", "workshop", "result", "mission"]);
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
    campaign: maybe(object<Campaign>({ source: maybe(words), medium: maybe(words), name: maybe(words), id: maybe(words), content: maybe(words), term: maybe(words), utmQuery: words })),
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
  "mission.end": {
    ...moment,
    won: flag,
    map,
    waves: count,
    seconds: num,
    kills: count,
    mined: num,
    drills: count,
    dealt,
    towers: list(object<TowerSum>({ tower, count, level: count, damage: num, kills: count })),
  },
  "wave.start": { ...moment, special: maybe(one(["flying", "armored", "fast", "burrowers"])), early: flag, auto: flag, waited: num, towers: count, drills: count },
  "wave.end": {
    ...moment,
    result: one(["cleared", "early", "lost"]),
    kills: count,
    lost: num,
    dealt,
    income: object<Events["wave.end"]["income"]>({ drills: num, kills: num, bonus: num }),
    partial: flag,
  },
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
  "app.error": { message: text, at: maybe(text), errorCode: maybe(one(["WEBGL_UNAVAILABLE"])), stage: maybe(one(["graphics_init"])), fatal: maybe(flag) },
};
const META: Shape<Meta> = {
  time: count, schemaVersion: one([SCHEMA]), sessionId: text, sequence: count, eventId: text, runId: maybe(text), missionInstanceId: maybe(text),
  test: maybe(one([true])), input: maybe(one(["mouse", "touch", "key"])),
};

export const EVENTS = Object.keys(CONTRACT) as EventName[];
export const detailsOf = (event: EventName) => Object.keys(CONTRACT[event]);
export const isMoment = (detail: string) => detail in moment;

/** What is wrong with an event; nothing when all is well. A `recorded` one has lost the words of an error. */
export function check(entry: Entry, recorded = false): Fault[] {
  const { event, eventInfo } = entry;
  if (!(event in CONTRACT)) return [{ path: "event", problem: "unknown" }];
  const shape = { ...META, ...CONTRACT[event], ...(recorded && event === "app.error" && { message: maybe(text) }) } as Record<string, Check | Maybe>;
  const wrong = [...envelopeFaults(entry), ...faults(eventInfo, shape, "eventInfo")];
  if (eventInfo?.input && BY_ITSELF.has(event)) wrong.push({ path: "eventInfo.input", problem: "unknown" });
  // Both look at the IDs.
  return wrong.filter((f, i) => wrong.findIndex((g) => g.path === f.path) === i);
}
