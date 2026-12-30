import { PARTS, PLAIN } from "../content/parts";
import type { Attack, Fit, Mission, PartId, TowerKind } from "./types";

/** Values that add up; all others are factors. */
const ADDED: ReadonlySet<keyof Fit> = new Set(["range", "pierce", "armor", "jumps", "keep", "expose", "count", "port"]);

/** Everything these parts change together. */
export function sumOf(parts: PartId[]): Fit {
  const all = { ...PLAIN };
  for (const id of parts) {
    for (const [key, value] of Object.entries(PARTS[id].fit) as [keyof Fit, number][]) all[key] = ADDED.has(key) ? all[key] + value : all[key] * value;
  }
  return all;
}

const sums = new WeakMap<PartId[], Fit>();
/** What the parts of a tower type change in this mission. */
export function fitOf({ parts }: Pick<Mission, "parts">, kind: TowerKind): Fit {
  const own = parts?.[kind];
  if (!own?.length) return PLAIN;
  let sum = sums.get(own);
  if (!sum) sums.set(own, (sum = sumOf(own)));
  return sum;
}

const squad = (a: Extract<Attack, { robots: number }>, fit: Fit) => ({ hp: a.hp * fit.hp, holds: a.holds + fit.count, rebuild: a.rebuild / fit.rebuild });

/** An attack with a tower's parts and the factor of its relics. */
export function fitted(a: Attack, fit: Fit, power: number): Attack {
  switch (a.kind) {
    case "rail":
      return { ...a, pierce: a.pierce + fit.pierce };
    case "shell":
      return { ...a, radius: a.radius * fit.radius, minRange: a.minRange * fit.minRange };
    case "chain":
      return { ...a, jumps: a.jumps + fit.jumps, falloff: Math.min(1, a.falloff + fit.keep) };
    case "spray":
      return { ...a, radius: a.radius * fit.radius, dps: a.dps * power * fit.dps, duration: a.duration * fit.duration };
    case "burst":
      return { ...a, radius: a.radius * fit.radius };
    case "frost":
      return { ...a, factor: fit.chill === 1 ? a.factor : 1 - (1 - a.factor) * fit.chill, duration: a.duration * fit.duration, expose: a.expose + fit.expose };
    case "saw":
    case "gate":
      return { ...a, count: a.count + fit.count };
    case "mines":
      return { ...a, count: a.count + fit.count, radius: a.radius * fit.radius };
    case "cloud":
      return { ...a, radius: a.radius * fit.radius, dps: a.dps * power * fit.dps, duration: a.duration * fit.duration };
    case "harpoon":
      return { ...a, radius: a.radius * fit.radius, duration: a.duration * fit.duration };
    case "pull":
      return { ...a, pull: a.pull * fit.chill, expose: a.expose + fit.expose };
    case "strafe":
      return { ...a, speed: a.speed * fit.speed, radius: a.radius * fit.radius };
    case "bombs":
      return { ...a, speed: a.speed * fit.speed, radius: a.radius * fit.radius, count: a.count + fit.count };
    case "clamp":
      return { ...a, speed: a.speed * fit.speed, ramp: a.ramp * fit.ramp, most: a.most * fit.ramp };
    case "douse":
      return { ...a, speed: a.speed * fit.speed, radius: a.radius * fit.radius, dps: a.dps * power * fit.dps, duration: a.duration * fit.duration };
    case "tow":
      return {
        ...a,
        speed: a.speed * fit.speed,
        radius: a.radius * fit.radius,
        factor: fit.chill === 1 ? a.factor : 1 - (1 - a.factor) * fit.chill,
        duration: a.duration * fit.duration,
        expose: a.expose + fit.expose,
      };
    case "pulse":
      return { ...a, haste: a.haste * fit.bond };
    case "beam":
      return { ...a, width: a.width * fit.radius };
    case "relay":
      return { ...a, jumps: a.jumps + fit.jumps, reach: a.reach * fit.radius };
    case "pump":
      return { ...a, radius: a.radius * fit.radius, dps: a.dps * power * fit.dps, duration: a.duration * fit.duration, share: a.share * fit.bond };
    case "volley":
      return { ...a, radius: a.radius * fit.radius };
    case "stasis":
      return { ...a, factor: fit.chill === 1 ? a.factor : 1 - (1 - a.factor) * fit.chill, duration: a.duration * fit.duration, expose: a.expose + fit.expose, grow: a.grow * fit.bond };
    case "rifle":
      return { ...a, ...squad(a, fit) };
    case "flame":
    case "jet":
      return { ...a, ...squad(a, fit), radius: a.radius * fit.radius };
    case "baton":
      return { ...a, ...squad(a, fit), time: a.time * fit.duration };
    case "crawl":
      return { ...a, ...squad(a, fit), radius: a.radius * fit.radius, dps: a.dps * power * fit.dps, duration: a.duration * fit.duration };
    case "guard":
      return {
        ...a,
        ...squad(a, fit),
        radius: a.radius * fit.radius,
        factor: fit.chill === 1 ? a.factor : 1 - (1 - a.factor) * fit.chill,
        duration: a.duration * fit.duration,
        expose: a.expose + fit.expose,
      };
  }
}
