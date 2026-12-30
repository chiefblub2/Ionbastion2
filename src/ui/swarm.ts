import { MUTATIONS } from "../content/mutations";
import { towersOf } from "../content/builders";
import { TOWERS } from "../content/towers";
import { towerFactor } from "../sim/mutation";
import { DAMAGE_TYPES } from "../run/run";
import type { BuilderId, Mission, Point, State, TowerKind } from "../sim/types";
import { mutationName, signed } from "./facts";

/** What decides how well a tower does against a swarm. */
/** A mission, or a run on the way to one; a run has to name its builder, or every list would silently show the Gunner's towers. */
export type Front = Mission | (Pick<Mission, "swarm" | "hybrids" | "mods"> & { builder: BuilderId; map?: undefined });

export interface Verdict {
  factor: number;
  /** "−30%", for the smallest places. */
  short: string;
  /** The same with its reason. */
  text: string;
}

/** What the swarm makes of a tower's damage, on its cell when it stands; nothing when it takes it like any other. */
export function verdictOf(front: Front, kind: TowerKind, at?: Point): Verdict | undefined {
  const { type } = TOWERS[kind];
  const factor = towerFactor(front, { kind, ...(at && { x: at.x, y: at.y }) });
  if (!type || Math.abs(factor - 1) < 0.005) return;
  const swarm = Object.entries(front.swarm ?? {}) as [keyof typeof MUTATIONS, number][];
  const why = swarm.filter(([k]) => MUTATIONS[k][factor < 1 ? "resists" : "weakTo"] === type).map(([k, level]) => mutationName(k, level));
  return { factor, short: signed(factor - 1), text: `${signed(factor - 1)} damage: aliens ${factor < 1 ? "resist" : "are weak to"} ${type} damage (${why.join(", ")})` };
}

/** Which towers the swarm makes weaker and which stronger, as pictures with their factor. */
export function towersHtml(front: Front, icon: (kind: TowerKind) => string) {
  const all = towersOf(front).flatMap((kind) => {
    const verdict = verdictOf(front, kind);
    return verdict ? [{ kind, ...verdict }] : [];
  });
  const side = (label: string, side: typeof all) =>
    side.length
      ? `<span class="side ${side[0].factor < 1 ? "bad" : "good"}"><i>${label}</i>${side.map((t) => `<span title="${TOWERS[t.kind].name}. ${t.text}"><img src="${icon(t.kind)}" alt="${TOWERS[t.kind].name}"><b>${t.short}</b></span>`).join("")}</span>`
      : "";
  const html = side("Weaker", all.filter((t) => t.factor < 1)) + side("Stronger", all.filter((t) => t.factor > 1));
  return html && `<div class="sides">${html}</div>`;
}

/** Every tower that deals damage with its factor, always in the same order, so two missions can be compared at a glance; nothing when all are at 100%. */
export function matchHtml(front: Front, icon: (kind: TowerKind) => string) {
  const kinds = towersOf(front).filter((kind) => TOWERS[kind].type);
  const verdicts = kinds.map((kind) => verdictOf(front, kind));
  if (!verdicts.some(Boolean)) return "";
  return `<ul class="match">${kinds
    .map((kind, i) => {
      const v = verdicts[i];
      return `<li class="${!v ? "even" : v.factor < 1 ? "bad" : "good"}" title="${TOWERS[kind].name}. ${v?.text ?? "Normal damage"}"><img src="${icon(kind)}" alt="${TOWERS[kind].name}"><b>${v?.short ?? "±0%"}</b></li>`;
    })
    .join("")}</ul>`;
}

/** What the bar shows in words, in the same order: nobody has to tell the colours apart. */
export const damageShares = (shares: State["dealt"]) => `<ul class="shares">${DAMAGE_TYPES.filter((t) => shares[t]).map((t) => `<li class="dmg ${t}">${t} ${shares[t]}%</li>`).join("")}</ul>`;

/** Shares of the damage types as one bar in their colours. */
export const damageBar = (dealt: State["dealt"]) => `<div class="dealt">${DAMAGE_TYPES.map((t) => `<i class="dmg ${t}" style="flex-grow:${sharesOf(dealt)[t]}"></i>`).join("")}</div>`;

export function sharesOf(dealt: State["dealt"]) {
  const all = DAMAGE_TYPES.reduce((sum, t) => sum + dealt[t], 0) || 1;
  return Object.fromEntries(DAMAGE_TYPES.map((t) => [t, Math.round((dealt[t] / all) * 100)])) as State["dealt"];
}
