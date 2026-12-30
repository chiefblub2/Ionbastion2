import { PARTS } from "../content/parts";
import { TOWER_KINDS } from "../content/towers";
import { towersOf } from "../content/builders";
import { isOver } from "../run/record";
import { type Run, type Stop, actOf, partPrice, racesFor, splicePrice, stepOf, stopOf } from "../run/run";
import { type Game, sellValue } from "../sim/game";
import { genesOf } from "../sim/mutation";
import type { Command, DamageType, Drill, GameEvent, Genome, PartId, Point, Refusal, State, Tower, TowerKind } from "../sim/types";
import type { Context, EventName, Events, Moment, StopInfo, TowerSum } from "./events";

/** Turns what the game holds into the details of events. Reads only, and knows nothing of the page. */
export type Tracked = { [K in EventName]: [event: K, info: Events[K]] }[EventName];

const round = (n: number, places = 0) => Math.round(n * 10 ** places) / 10 ** places;
const rounded = (dealt: State["dealt"]) => Object.fromEntries(Object.entries(dealt).map(([t, n]) => [t, round(n)])) as Record<DamageType, number>;
const minus = (a: State["dealt"], b: State["dealt"]) => Object.fromEntries(Object.entries(a).map(([t, n]) => [t, n - b[t as DamageType]])) as Record<DamageType, number>;

export const momentOf = ({ state: s }: Game): Moment => ({ wave: s.wave, fighting: s.status === "wave", clock: round(s.tick / 30, 1), ore: s.ore, core: s.core });

function towerSums(towers: Tower[]): TowerSum[] {
  return TOWER_KINDS.flatMap((tower) => {
    const same = towers.filter((t) => t.kind === tower);
    const sum = (of: (t: Tower) => number) => same.reduce((n, t) => n + of(t), 0);
    return same.length ? [{ tower, count: same.length, level: Math.max(...same.map((t) => t.level)), damage: round(sum((t) => t.damageDealt)), kills: sum((t) => t.kills) }] : [];
  });
}

const stopInfo = (s: Stop): StopInfo => (s.kind === "camp" ? { stop: "camp" } : { stop: "mission", map: s.map.id, elite: s.elite, ...(s.wild && { wild: s.wild.kind }) });
const isBoss = (run: Run) => run.column === actOf(run).length - 1;

export function runContext(run: Run): NonNullable<Context["run"]> {
  const mutations: Partial<Record<TowerKind, string>> = {};
  for (const t of towersOf(run)) {
    const { genome, second, twin } = genesOf(run, t);
    if (genome) mutations[t] = `${genome}-${second ? 2 : 1}${twin ? `+${twin}` : ""}`;
  }
  const { seed, builder, races, act, column, phase, core, maxCore, relics, genomes, parts = {} } = run;
  return { seed, builder, races, act, column, phase, difficulty: run.difficulty ?? 0, daily: !!run.daily, core, maxCore, relics, genomes, mutations, parts };
}

/** Where a mission stands in its run; one opened by itself (`?mission=`) stands nowhere. */
const placeOf = (run?: Run) => {
  const stop = run && stopOf(run);
  return { act: run?.act ?? 0, column: run?.column ?? 0, elite: stop?.kind === "mission" && stop.elite, boss: !!stop && isBoss(run!) };
};
export const missionContext = ({ mission }: Game, run?: Run): NonNullable<Context["mission"]> => ({
  map: mission.map.id,
  ...placeOf(run),
  aliens: mission.swarm ?? {},
  kinds: [...new Set(mission.waves.flat().map((g) => g.alien))],
});
export const missionStart = ({ mission, state }: Game, run: Run | undefined, again: boolean): Tracked => [
  "mission.start",
  { map: mission.map.id, ...placeOf(run), waves: mission.waves.length, ore: state.ore, core: state.core, again },
];

/** What happened between two states of a run. */
export function runEvents(was: Run, is: Run): Tracked[] {
  const out: Tracked[] = [];
  const { act, column } = was;
  const left = is.genomes;
  if (was.phase === "race" && is.races.length > was.races.length) out.push(["race.choose", { race: is.races.at(-1)!, offered: racesFor(was), act }]);
  if (was.phase === "map" && is.lane !== undefined) {
    const offered = actOf(was)[column].map(stopInfo);
    out.push(["mission.choose", { ...offered[is.lane], act, column, offered }]);
  }
  for (const relic of is.relics) if (!was.relics.includes(relic)) out.push(["relic.choose", { relic, offered: was.offers, strong: was.phase === "act", act, column }]);
  for (const tower of towersOf(is)) {
    const bought = is.owned?.[tower]?.filter((p) => !was.owned?.[tower]?.includes(p)) ?? [];
    for (const part of bought) out.push(["part.buy", { tower, part, slot: PARTS[part].slot, price: partPrice(was, tower), left }]);
    const [before, after] = [was.parts?.[tower] ?? [], is.parts?.[tower] ?? []];
    // What makes room for a part is not a decision of its own.
    const added = after.filter((p) => !before.includes(p) && !bought.includes(p));
    const fit = (part: PartId, fitted: boolean): Tracked => ["part.fit", { tower, part, slot: PARTS[part].slot, fitted }];
    if (added.length) out.push(...added.map((p) => fit(p, true)));
    else if (!bought.length) out.push(...before.filter((p) => !after.includes(p)).map((p) => fit(p, false)));
    const genome = is.twins?.[tower] !== was.twins?.[tower]
      ? is.twins?.[tower]
      : is.hybrids[tower] !== was.hybrids[tower] || !!is.potent?.includes(tower) !== !!was.potent?.includes(tower)
      ? is.hybrids[tower]
      : undefined;
    const step = genome && stepOf(was, tower, genome);
    if (genome && step) out.push(["mutation.buy", { tower, genome, step, price: splicePrice(was, tower, genome)!, left }]);
  }
  if (was.phase === "camp") {
    const { core, maxCore } = is;
    const genome = (Object.keys(left) as Genome[]).find((g) => left[g] > was.genomes[g]);
    if (is.phase === "camp" && is.campUsed !== was.campUsed) out.push(["camp.use", genome ? { used: "genomes", genome, core, maxCore } : { used: "repair", core, maxCore }]);
    if (is.phase !== "camp" && !was.campUsed) out.push(["camp.use", { used: "nothing", core, maxCore }]);
  }
  if (isOver(is) && !isOver(was))
    out.push([
      "run.end",
      {
        won: is.phase === "won", builder: is.builder, races: is.races, act, column, missions: is.log.length - Number(is.phase === "lost"),
        difficulty: is.difficulty ?? 0, daily: !!is.daily, core: is.core, maxCore: is.maxCore, relics: is.relics, left,
      },
    ]);
  return out;
}

const unitOf = (s: State, id: number): Tower | Drill | undefined => s.towers.find((t) => t.id === id) ?? s.drills.find((d) => d.id === id);

/** What a command is about, noted before it is carried out. */
export interface Before {
  ore: number;
  unit?: Tower | Drill;
}
export function noteBefore({ state: s }: Game, c: Command): Before {
  const unit = "id" in c ? unitOf(s, c.id) : undefined;
  return { ore: s.ore, ...(unit && { unit: { ...unit } }) };
}

/** The event of a command that was carried out. Waves speak for themselves (`Battle`). */
export function commandEvent(game: Game, c: Command, { ore, unit }: Before): Tracked | undefined {
  const { state: s, mission } = game;
  const now = momentOf(game);
  const price = ore - s.ore;
  if (c.type === "build") return ["tower.build", { ...now, tower: c.tower, x: c.x, y: c.y, price, cell: mission.map.cells[c.y * mission.map.width + c.x] }];
  if (c.type === "drill") return ["drill.build", { ...now, x: c.x, y: c.y, price, deposit: s.deposits.find((d) => d.x === c.x && d.y === c.y)?.left ?? 0 }];
  if (c.type === "wave" || !unit) return;
  const { x, y, level } = unit;
  const about = { ...now, x, y };
  if (!("kind" in unit)) {
    if (c.type === "upgrade") return ["drill.upgrade", { ...about, level: level + 1, price }];
    if (c.type === "repair") return ["drill.repair", { ...about, level, price }];
    return c.type === "sell" ? ["drill.sell", { ...about, level, refund: sellValue(mission, unit) }] : undefined;
  }
  const { kind: tower } = unit;
  if (c.type === "upgrade") return ["tower.upgrade", { ...about, tower, level: level + 1, price }];
  if (c.type === "sell") return ["tower.sell", { ...about, tower, level, refund: sellValue(mission, unit), damage: round(unit.damageDealt), kills: unit.kills }];
  if (c.type === "priority" && c.priority !== unit.priority) return ["tower.priority", { ...about, tower, from: unit.priority, to: c.priority }];
}

/** What the player wanted and could not have. */
export function refusalEvent(game: Game, c: Command | { type: "build" | "drill"; tower?: TowerKind; x: number; y: number }, reason: Refusal): Tracked {
  const unit = "id" in c ? unitOf(game.state, c.id) : undefined;
  const at: Partial<Point> = "x" in c ? { x: c.x, y: c.y } : unit ? { x: unit.x, y: unit.y } : {};
  const name = "tower" in c && c.tower ? c.tower : unit && "kind" in unit ? unit.kind : unit ? "drill" : undefined;
  return ["build.refused", { ...momentOf(game), ...at, what: c.type === "build" ? name! : name ? `${c.type} ${name}` : c.type, reason }];
}

/** Follows one mission and sums up its waves. A mission rebuilt after a reload goes on where it was; its events were told before. */
export class Battle {
  private base: Pick<State, "kills" | "core" | "dealt" | "income">;
  private open: boolean;
  private partial: boolean;
  private over: boolean;
  private ended: number;

  constructor(private game: Game, private opened: number) {
    const { status } = game.state;
    this.open = this.partial = status === "wave";
    this.over = status === "won" || status === "lost";
    this.ended = opened;
    this.base = this.sums();
  }

  private sums() {
    const { kills, core, dealt, income } = this.game.state;
    return { kills, core, dealt: { ...dealt }, income: { ...income } };
  }

  private end(wave: number, result: Events["wave.end"]["result"], bonus: number, now: number): Tracked {
    const { base } = this;
    const s = this.sums();
    this.base = s;
    this.open = false;
    this.ended = now;
    const partial = this.partial;
    this.partial = false;
    return [
      "wave.end",
      {
        ...momentOf(this.game),
        wave,
        fighting: result === "early",
        result,
        kills: s.kills - base.kills,
        lost: base.core - s.core,
        dealt: rounded(minus(s.dealt, base.dealt)),
        income: { drills: s.income.drills - base.income.drills, kills: s.income.kills - base.income.kills, bonus },
        partial,
      },
    ];
  }

  /** Reads what happened since the last picture. `now` is in seconds of real time. */
  read(events: GameEvent[], now: number, auto = false): Tracked[] {
    const out: Tracked[] = [];
    const { state: s, mission } = this.game;
    let early = false;
    for (const e of events) {
      if (e.type === "early") {
        early = true;
        out.push(this.end(e.wave, "early", e.bonus, now), ["wave.early", { ...momentOf(this.game), wave: e.wave, bonus: e.early, alive: s.aliens.length }]);
      }
      if (e.type === "wave") {
        const special = mission.specials?.find((w) => w.wave === e.wave - 1)?.kind;
        out.push([
          "wave.start",
          {
            ...momentOf(this.game), wave: e.wave, fighting: true, ...(special && { special }), early, auto: auto && !early,
            waited: early ? 0 : round(now - this.ended, 1), towers: s.towers.length, drills: s.drills.length,
          },
        ]);
        // The income of a wave starts at zero, unless it joins the one before.
        if (!early) this.base = { ...this.base, income: { drills: 0, kills: 0 } };
        this.open = true;
      }
      if (e.type === "drill-lost") out.push(["drill.lost", { ...momentOf(this.game), x: e.at.x, y: e.at.y }]);
      if (e.type === "wave-clear" && this.open) out.push(this.end(e.wave, "cleared", e.bonus, now));
    }
    if (!this.over && (s.status === "won" || s.status === "lost")) {
      this.over = true;
      const won = s.status === "won";
      if (this.open) out.push(this.end(s.wave, won ? "cleared" : "lost", 0, now));
      out.push([
        "mission.end",
        {
          ...momentOf(this.game), won, map: mission.map.id, waves: mission.waves.length, seconds: round(now - this.opened), kills: s.kills,
          mined: round(s.mined), drills: s.drills.length, dealt: rounded(s.dealt), towers: towerSums(s.towers),
        },
      ]);
    }
    return out;
  }
}
