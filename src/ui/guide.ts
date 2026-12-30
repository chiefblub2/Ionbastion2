import { ALIENS } from "../content/aliens";
import { BUILDERS, towersOf } from "../content/builders";
import { GENOMES, GENOME_KINDS } from "../content/genomes";
import { modsOf } from "../content/relics";
import { TOWERS } from "../content/towers";
import { type Run, actOf, canRepair, canSplice, forecast, stepOf } from "../run/run";
import { wavesOf } from "../run/waves";
import { buildPrice, towerStats } from "../sim/stats";
import { type Game, canCallEarly, earlyBonus, topLevel } from "../sim/game";
import { boostsFor } from "../sim/ground";
import { drillPrice } from "../sim/mining";
import { waveOf } from "../sim/mutation";
import { dist } from "../sim/path";
import type { AlienKind, BuilderId, CellKind, Point, TowerKind } from "../sim/types";
import { bossTraits, groundText, roman } from "./facts";
import { matchHtml, verdictOf } from "./swarm";
import { type Bench, affordable, canSpend, untouched } from "./workshop";

/** What is explained once on a device. `first` are the hints of the first mission, which go on until it is won. */
export type Topic = "first" | "shop" | "map" | "camp" | "twin" | "resist" | "early" | `cells-${CellKind}` | `boss-${AlienKind}` | `builder-${BuilderId}`;

/** A field of the interface a hint speaks of; `ui/tour.ts` knows where it is. */
export type Field = TowerKind | "drill" | "wave" | "tools" | "forecast" | "learning" | "genomes" | "racks" | "genes" | "values" | "go" | "slots" | "close" | "special" | "match" | "details" | "repair" | "gather";

export interface Hint {
  /** Names it for the data layer, whatever the text says. */
  id: string;
  topic: Topic;
  text: string;
  /** Which of all steps it is, where there are several. */
  step?: number;
  of?: number;
  at?: Field;
  /** Cells of the board it speaks of, instead of a field. */
  cells?: Point[];
  /** It only explains: the player reads it and goes on. Without it the step is done by doing it. */
  next?: boolean;
}

/** What the player has done or holds in this mission, as far as the state does not tell. */
export interface Seen {
  /** A tower was looked at. */
  selected: boolean;
  tool?: string;
  /** The steps the player has read. */
  read: string[];
  /** What was explained before the first wave: only one thing in every mission. */
  opened?: Topic;
}

/** The nearest to the middle, where neither panels nor hints are. */
const central = <T>({ mission: { map } }: Pick<Game, "mission">, list: T[], at: (t: T) => Point) => {
  const off = (t: T) => dist(at(t), { x: map.width / 2, y: map.height / 2 });
  return list.reduce<T | undefined>((a, b) => (a && off(a) <= off(b) ? a : b), undefined);
};

/** A good cell for a first tower: the one with the most path in its range, away from the edges of the board. */
export function spotFor(game: Game, kind: TowerKind): Point | undefined {
  const { map } = game.mission;
  const { range } = towerStats(game.mission, { kind, level: 1 });
  let best: Point | undefined;
  let most = 0;
  map.cells.forEach((_, i) => {
    const p = { x: i % map.width, y: Math.floor(i / map.width) };
    if (p.y < map.height * 0.25 || p.y > map.height * 0.7 || game.blocked(p.x, p.y)) return;
    const covers = map.path.filter((q) => dist(p, q) <= range).length;
    if (covers > most) [best, most] = [p, covers];
  });
  return best;
}

/** Towers that should stand before the first hint about upgrades: with fewer, aliens get through whatever their level. */
const FEW = 3;
/** The last wave the hints of the first mission prepare for. */
const GUIDED_WAVES = 5;

/** What to build next: a tower against flying aliens when they come and hardly any can hit them, otherwise the damage type there is least of. */
export function wantedOf({ state: s, mission }: Game): { kind: TowerKind; air: boolean } {
  const kinds = towersOf(mission);
  const hits = (layer: "ground" | "air") => (k: TowerKind) => !!TOWERS[k].type && TOWERS[k].targets.includes(layer);
  const air = !!mission.waves[s.wave]?.some((g) => ALIENS[g.alien].layer === "air") && s.towers.filter((t) => hits("air")(t.kind)).length < 2;
  const count = (k: TowerKind) => s.towers.filter((t) => t.kind === k).length;
  return { kind: kinds.filter(hits(air ? "air" : "ground")).reduce((a, b) => (count(b) < count(a) ? b : a)), air };
}

/** The next thing a first-time player should do. One thought at a time. Whoever only does what stands here gets through the waves it speaks of (`guide.test.ts`). */
export function guideOf(game: Game, seen: Seen, touch = false): Hint | undefined {
  const { state: s, mission } = game;
  if (s.status === "won" || s.status === "lost" || s.wave > GUIDED_WAVES) return;
  const tap = touch ? "Tap" : "Click";
  const hint = (id: string, text: string, on: Pick<Hint, "at" | "cells" | "next"> = {}): Hint => ({ id, topic: "first", text, ...on });
  const ready = s.status === "ready";
  const canPay = (kind: TowerKind) => s.ore >= buildPrice(mission, kind);
  const { kind, air } = wantedOf(game);
  const { name } = TOWERS[kind];

  const held = towersOf(mission).find((k) => k === seen.tool);
  const spot = held && ready && canPay(held) && spotFor(game, held);
  if (spot) {
    const how = touch ? "Tap the marked cell, then tap it again to build." : "Click the marked cell to build.";
    return hint("place", `${how} From there the ${TOWERS[held].name} reaches a lot of the path. Any other free cell works too.`, { cells: [spot] });
  }
  if (!s.towers.length) return canPay(kind) ? hint("build", `Build your first tower. ${tap} the ${name}.`, { at: kind }) : undefined;

  if (!s.drills.length && s.ore >= drillPrice(s) && (ready || s.wave > 1)) {
    if (seen.tool === "drill") {
      const free = s.deposits.filter((d) => !game.drillBlocked(d.x, d.y));
      const rich = central(game, free.filter((d) => d.left === Math.max(...free.map((o) => o.left))), (d) => d);
      return hint(
        "deposit",
        touch ? "Tap a glowing crystal. Tap it again to build." : "Place it on a glowing crystal. Crystals near the path hold the most ore.",
        rich && { cells: [{ x: rich.x, y: rich.y }] }
      );
    }
    return hint("drill", `You need ore to build towers. ${tap} the Drill and place it on a green crystal to mine more.`, { at: "drill" });
  }
  if (!ready) {
    if (s.wave === 1) return hint("kills", "Every kill gives ore. You can build at any time, even during a wave.");
    return s.wave === 2 && s.drills.length ? hint("mining", "Your drill is mining ore. You can spend it right away.") : undefined;
  }

  const build = () => {
    if (!canPay(kind)) return;
    if (air) return hint("air", `The next wave has flying aliens. ${tap} the ${name}: it can hit them.`, { at: kind });
    if (!s.wave) return hint("second", `One tower can't stop the whole wave. ${tap} the ${name} and build it too.`, { at: kind });
    return hint("more", `You have ${s.ore} ore. ${tap} the ${name} and build it before the next wave.`, { at: kind });
  };
  if (s.towers.length < FEW || air) {
    const more = build();
    if (more) return more;
  }
  if (!s.wave) return hint("start", "Towers attack automatically. Start the wave.", { at: "wave" });
  if (s.wave > 1 && s.kills && !seen.read.includes("adapt")) return hint("adapt", "Aliens become resistant to the damage type you use most. Use different towers.", { at: "learning", next: true });
  const weak = s.towers.find((t) => t.level < topLevel(mission) && s.ore >= towerStats(mission, { kind: t.kind, level: t.level + 1 }).cost);
  if (!seen.selected && weak) return hint("upgrade", `${tap} a tower to upgrade it or change its target.`, { cells: [{ x: weak.x, y: weak.y }] });
  return build() ?? (s.wave <= 2 ? hint("next", "Drills only work during waves. Start the next wave.", { at: "wave" }) : undefined);
}

/** What is special about a builder. */
function builderHint({ mission }: Game): Hint | undefined {
  const { builder = "gunner" } = mission;
  const { hint } = BUILDERS[builder];
  return hint ? { id: `builder-${builder}`, topic: `builder-${builder}`, text: hint, at: "tools", next: true } : undefined;
}

/** From this factor down a resistance is worth a hint. */
const FELT = 0.9;
/** The first time aliens resist a tower: which one is weaker now, and which to build instead. */
function resistHint({ mission }: Game, { read }: Seen): Hint | undefined {
  const towers = towersOf(mission).filter((k) => TOWERS[k].type).map((kind) => ({ kind, factor: verdictOf(mission, kind)?.factor ?? 1 }));
  const weak = towers.reduce((a, b) => (b.factor < a.factor ? b : a));
  if (weak.factor > FELT) return;
  // A tower that only hits flying aliens cannot take its place.
  const good = towers.filter((t) => t.factor >= 1 && TOWERS[t.kind].targets.includes("ground")).reduce<typeof weak | undefined>((a, b) => (a && a.factor >= b.factor ? a : b), undefined);
  const of = good ? 2 : 1;
  const share = (factor: number) => `${Math.round(Math.abs(factor - 1) * 100)}%`;
  if (!good || !read.includes("resist-weak"))
    return {
      id: "resist-weak",
      topic: "resist",
      step: 1,
      of,
      at: weak.kind,
      next: true,
      text: `Aliens now resist ${TOWERS[weak.kind].type} damage. Your ${TOWERS[weak.kind].name} deals ${share(weak.factor)} less damage in this mission.`,
    };
  const { name } = TOWERS[good.kind];
  return {
    id: "resist-good",
    topic: "resist",
    step: 2,
    of,
    at: good.kind,
    next: true,
    text: `${good.factor > 1 ? `The ${name} deals ${share(good.factor)} more damage.` : `The ${name} still deals full damage.`} Build different towers, because aliens adapt to the damage type you use most.`,
  };
}

/** The first map with cells of a kind that improve towers. */
function cellsHint(game: Game, _: Seen, knows: (topic: Topic) => boolean): Hint | undefined {
  const { mission } = game;
  const fresh = (["raised", "vent", "ice", "ruin", "nerve"] as const).filter((cell) => !knows(`cells-${cell}`) && mission.map.cells.includes(cell));
  if (!fresh.length) return;
  for (const kind of towersOf(mission)) {
    const spot = central(game, boostsFor(game, kind).filter((b) => fresh.some((cell) => cell === b.cell)), (b) => b.at[0]);
    if (spot)
      return {
        id: `cells-${spot.cell}`,
        topic: `cells-${spot.cell}`,
        cells: spot.at,
        next: true,
        text: `${groundText({ cell: spot.cell, helps: true }, mission.mods)}. Select a tower to see all cells that improve it.`,
      };
  }
}

/** Before the wave with a boss the player has not met yet. */
function bossHint({ state: s, mission }: Game): Hint | undefined {
  if (s.status !== "ready" || !mission.waves[s.wave]) return;
  const kind = waveOf(mission, s.wave).find((g) => ALIENS[g.alien].phases)?.alien;
  if (!kind) return;
  // A genome can make a tower strong against aliens that resist its damage, so the tower is named and not the damage.
  const best = towersOf(mission)
    .filter((k) => TOWERS[k].targets.includes("ground"))
    .map((k) => ({ name: TOWERS[k].name, factor: verdictOf(mission, k)?.factor ?? 1 }))
    .reduce((a, b) => (b.factor > a.factor ? b : a));
  return {
    id: `boss-${kind}`,
    topic: `boss-${kind}`,
    at: "forecast",
    next: true,
    text: `The boss comes with the next wave. ${ALIENS[kind].name}: ${bossTraits(ALIENS[kind]).join(", ")}.${best.factor > 1 ? ` Your ${best.name} deals the most extra damage.` : ""} Spend your ore before you start.`,
  };
}

/** The first time the next wave could be called while hardly anything is left of the last one. */
function earlyHint({ state: s, mission }: Game): Hint | undefined {
  if (!canCallEarly(mission, s) || s.aliens.length * 4 > waveOf(mission, s.wave - 1).reduce((sum, g) => sum + g.count, 0)) return;
  return { id: "early", topic: "early", at: "wave", next: true, text: `Only a few aliens are left. You can start the next wave now and get ${earlyBonus(s.wave)} extra ore.` };
}

/** What to tell during a mission; `guided` in the first one of all. */
export function hintOf(game: Game, seen: Seen, knows: (topic: Topic) => boolean, { guided = false, touch = false } = {}): Hint | undefined {
  const { state: s } = game;
  if (s.status === "won" || s.status === "lost") return;
  const pick = (from: ((game: Game, seen: Seen, knows: (topic: Topic) => boolean) => Hint | undefined)[], may: (h: Hint) => boolean = () => true) => {
    for (const make of from) {
      const hint = make(game, seen, knows);
      if (hint && !knows(hint.topic) && may(hint)) return hint;
    }
  };
  // Before anything is built there is time to read, but not for more than one thing.
  if (s.status === "ready" && !s.wave && !s.towers.length && !s.drills.length && !seen.tool) {
    const hint = pick(guided ? [builderHint] : [builderHint, resistHint, cellsHint], (h) => !seen.opened || seen.opened === h.topic);
    if (hint) return hint;
  }
  if (guided) return knows("first") ? undefined : guideOf(game, seen, touch);
  return pick([bossHint, earlyHint]);
}

/** The first choice between two missions: the special wave, the damage of the towers, the details. */
export function mapGuideOf(run: Run, read: string[]): Hint | undefined {
  // Between the acts there is no act to read from.
  if (run.phase !== "map") return;
  const stops = actOf(run)[run.column].flatMap((stop, lane) => (stop.kind === "mission" ? [{ stop, lane }] : []));
  if (stops.length < 2) return;
  const match = stops.some(({ stop }) => matchHtml({ builder: run.builder, swarm: forecast(run, stop), hybrids: run.hybrids, mods: modsOf(run.relics) }, () => ""));
  const steps: Pick<Hint, "id" | "at" | "text">[] = [
    ...(stops.some(({ stop, lane }) => wavesOf(run, stop.stage, lane).specials.length)
      ? [{ id: "map-special", at: "special" as const, text: "Choose one of two missions. This one has a special wave: make sure you have towers against it." }]
      : []),
    ...(match ? [{ id: "map-match", at: "match" as const, text: "This is how much more or less damage your towers deal here. Pick the mission where the towers you like are strong." }] : []),
    { id: "map-details", at: "details", text: "Details shows the aliens and mutations of both missions. Start the one you prefer." },
  ];
  const step = steps.findIndex((h) => !read.includes(h.id));
  return step < 0 ? undefined : { ...steps[step], topic: "map", step: step + 1, of: steps.length, next: true };
}

/** Below this share of its HP the core should be repaired first. */
const WORN = 0.6;
/** The first camp: which of the two to take. With Field Crew there is nothing to choose. */
export function campGuideOf(run: Run): Hint | undefined {
  if (run.phase !== "camp" || run.campUsed || run.relics.includes("crew")) return;
  const hp = `${run.core} of ${run.maxCore} HP`;
  return canRepair(run) && run.core < run.maxCore * WORN
    ? { id: "camp-repair", topic: "camp", at: "repair", text: `You can do one thing here. Your core has only ${hp}, so repair it. The run ends when it is destroyed.` }
    : { id: "camp-genomes", topic: "camp", at: "gather", text: `You can do one thing here. Your core has ${hp}, so take genomes and upgrade your towers with them.` };
}

/** The first visit to the workshop in which a tower can get a second genome. */
export function twinGuideOf(run: Run, { tower }: Bench, touch = false): Hint | undefined {
  const can = (t: TowerKind) => GENOME_KINDS.some((g) => stepOf(run, t, g) === "add" && canSplice(run, t, g));
  if (!towersOf(run).some(can)) return;
  const act = `New from Act ${roman(3)} on`;
  return can(tower)
    ? { id: "twin-add", topic: "twin", at: "genes", text: `${act}: a tower can have two genomes. The ${TOWERS[tower].name} keeps its first one and gets both effects.` }
    : { id: "twin-tower", topic: "twin", at: "racks", text: `${act}: a tower can have two genomes. ${touch ? "Tap" : "Click"} a mutated tower to add a second one.` };
}

const SHOP_STEPS = 7;

/** The tour through the first visit to the workshop, field by field. Nothing once the player goes on alone after the first purchase. */
export function shopGuideOf(run: Run, { tower, pick, looked, auto, read = [] }: Bench, touch = false): Hint | undefined {
  const count = GENOME_KINDS.reduce((sum, g) => sum + run.genomes[g], 0);
  const tap = touch ? "Tap" : "Click";
  const name = TOWERS[tower].name;
  const mine = GENOME_KINDS.filter((g) => run.genomes[g]).map((g) => GENOMES[g].name).join(" or ");
  const hint = (step: number, at: Field, id: string, text: string, next = false): Hint => ({ id: `shop-${id}`, topic: "shop", step, of: SHOP_STEPS, at, text, ...(next && { next }) });
  if (untouched(run)) {
    if (!canSpend(run)) return read.includes("shop-empty") ? undefined : { ...hint(1, "genomes", "empty", "Genomes pay for upgrades here. You get them for every mission you win.", true), of: 1 };
    if (!looked && !read.includes("shop-genomes")) return hint(1, "genomes", "genomes", "These are your genomes. You win them in missions and spend them here to upgrade your towers.", true);
    if (!looked) return hint(2, "racks", "tower", `${tap} a tower you build often. An upgrade counts for all towers of its type.`);
    if (!pick) return hint(3, "genes", "genome", `Each genome gives the ${name} a different effect. ${tap} ${mine} to try it. Trying is free.`);
    if (!affordable(run, { tower, pick })) return hint(3, "genes", "price", `You don't have enough genomes for this one. ${tap} ${mine} instead.`);
    if (!read.includes("shop-values")) return hint(4, "values", "values", `This is how the ${name} changes. Green is what you gain.`, true);
    return hint(5, "go", "buy", `Press ${pick in GENOMES ? "Mutate" : "Install"} to buy it. Every ${name} has it for the rest of the run.`);
  }
  if (looked) return;
  if (!read.includes("shop-parts")) return hint(6, "slots", "parts", "Weapon parts are smaller upgrades. Every tower has three slots for them, and they cost genomes too.", true);
  const rest = canSpend(run) ? `You have ${count} genome${count > 1 ? "s" : ""} left. Spend ${count > 1 ? "them" : "it"} here or save ${count > 1 ? "them" : "it"} for later. ` : "Upgrade complete. ";
  return hint(7, "close", "done", `${rest}Press ${auto ? "Continue to choose your next mission" : "Back when you are done"}. You can come back from the map.`);
}
