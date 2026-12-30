import { towersOf } from "../content/builders";
import { TOWERS } from "../content/towers";
import { DRILL, EARLY_BONUS, LEVELS, WAVE_BONUS } from "../content/economy";
import { BASE_MODS } from "../content/relics";
import { buildPrice, towerStats } from "./stats";
import { moveAliens } from "./move";
import { settle, spawn } from "./aliens";
import { moveShells, tickAcid } from "./combat";
import { attack } from "./fire";
import { relink } from "./links";
import { patrol, rally } from "./troops";
import { moveTraps } from "./traps";
import { fnv, stable } from "./hash";
import { waveOf } from "./mutation";
import { deepen, depositAt, depositHolds, drillMaxHp, drillPrice, mine, repairPrice } from "./mining";
import type { Command, Drill, GameEvent, Mission, Refusal, Result, SpawnGroup, State, Tower } from "./types";

export const STEP = 1 / 30;

const no = (reason: Refusal): Result => ({ ok: false, reason });

export const waveBonus = ({ mods = BASE_MODS }: Mission, wave: number) => WAVE_BONUS.base + WAVE_BONUS.perWave * wave + mods.waveBonus;
export const earlyBonus = (wave: number) => EARLY_BONUS.base + EARLY_BONUS.perWave * wave;
/** Whether the next wave may come while the last one is still alive: only once all of it is on the board. */
export const canCallEarly = ({ waves }: Mission, s: State) => s.status === "wave" && !s.spawns.length && s.wave < waves.length;
export const topLevel = (mission: Mission) => mission.maxLevel ?? LEVELS;
/** What a sale returns; a damaged drill is worth less by the share of HP it lost. */
export const sellValue = (mission: Mission, unit: Tower | Drill) => Math.floor(unit.spent * (mission.mods ?? BASE_MODS).sell * ("hp" in unit ? Math.max(0, unit.hp) / drillMaxHp(mission, unit) : 1));

function initialState(mission: Mission): State {
  return {
    status: "ready",
    tick: 0,
    wave: 0,
    waveTime: 0,
    ore: mission.ore,
    core: mission.coreLeft ?? mission.core,
    kills: 0,
    mined: 0,
    income: { drills: 0, kills: 0 },
    since: 1,
    dealt: { kinetic: 0, thermal: 0, shock: 0, acid: 0 },
    towers: [],
    drills: [],
    deposits: mission.map.deposits.map((d) => {
      const total = depositHolds(mission, d, 1);
      return { ...d, left: total, total };
    }),
    aliens: [],
    shells: [],
    traps: [],
    drones: [],
    robots: [],
    spawns: [],
    nextId: 1,
  };
}

const schedule = (groups: SpawnGroup[]) =>
  groups
    .flatMap((g, order) => Array.from({ length: g.count }, (_, i) => ({ alien: g.alien, at: g.delay + i * g.interval, order })))
    .sort((a, b) => a.at - b.at || a.order - b.order)
    .map(({ alien, at }) => ({ alien, at }));

export class Game {
  readonly state: State;
  events: GameEvent[] = [];

  constructor(readonly mission: Mission) {
    this.state = initialState(mission);
  }

  emit(event: GameEvent) {
    this.events.push(event);
  }

  drain() {
    const events = this.events;
    this.events = [];
    return events;
  }

  hash() {
    return fnv(stable(this.state));
  }

  /** Why a tower cannot stand on a cell, or `undefined` when it can. */
  blocked(x: number, y: number): Refusal | undefined {
    const { map } = this.mission;
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return "off-board";
    const cell = map.cells[y * map.width + x];
    if (cell === "path" || cell === "rock" || cell === "deposit") return "blocked";
    if (this.state.towers.some((t) => t.x === x && t.y === y)) return "occupied";
  }

  /** Why a drill cannot stand on a cell, or `undefined` when it can. */
  drillBlocked(x: number, y: number): Refusal | undefined {
    const deposit = depositAt(this.state, x, y);
    if (!deposit) return "no-deposit";
    if (!deposit.left) return "exhausted";
    if (this.state.drills.some((d) => d.x === x && d.y === y)) return "occupied";
  }

  private pay(cost: number) {
    if (this.state.ore < cost) return false;
    this.state.ore -= cost;
    return true;
  }

  command(c: Command): Result {
    const s = this.state;
    if (s.status === "won" || s.status === "lost") return no("over");
    switch (c.type) {
      case "wave": {
        if (s.status === "wave") {
          if (!canCallEarly(this.mission, s)) return no("wave-running");
          // The wave under way counts as done: its bonus comes now, its survivors join the next one.
          const [bonus, early] = [waveBonus(this.mission, s.wave), earlyBonus(s.wave)];
          s.ore += bonus + early;
          this.emit({ type: "early", wave: s.wave, bonus, early });
        } else {
          s.income = { drills: 0, kills: 0 };
          s.since = s.wave + 1;
        }
        s.spawns = schedule(waveOf(this.mission, s.wave));
        s.wave++;
        s.waveTime = 0;
        s.status = "wave";
        this.emit({ type: "wave", wave: s.wave });
        return { ok: true };
      }
      case "build": {
        const reason = this.blocked(c.x, c.y);
        if (reason) return no(reason);
        if (!towersOf(this.mission).includes(c.tower)) return no("not-yours");
        const cost = buildPrice(this.mission, c.tower);
        if (!this.pay(cost)) return no("no-ore");
        const id = s.nextId++;
        const level = this.mission.mods?.start?.level ?? 1;
        const { attack: sort, interval } = towerStats(this.mission, { kind: c.tower, level, x: c.x, y: c.y });
        // During a wave a tower has to load first. Ready at once, one sold and built again would fire as fast as the player can press.
        const loading = s.status === "wave";
        s.towers.push({
          id,
          kind: c.tower,
          x: c.x,
          y: c.y,
          level,
          cooldown: loading ? interval : 0,
          spent: cost,
          priority: TOWERS[c.tower].priority ?? "first",
          damageDealt: 0,
          kills: 0,
          aim: undefined,
          stunned: undefined,
          cold: undefined,
          dust: undefined,
          shots: undefined,
          charged: undefined,
          charge: loading && sort.kind === "gate" ? { left: 0, next: interval } : undefined,
          links: undefined,
          lost: undefined,
        });
        relink(this);
        this.emit({ type: "build", at: { x: c.x, y: c.y } });
        return { ok: true, id };
      }
      case "drill": {
        const reason = this.drillBlocked(c.x, c.y);
        if (reason) return no(reason);
        const cost = drillPrice(s);
        if (!this.pay(cost)) return no("no-ore");
        const id = s.nextId++;
        s.drills.push({ id, x: c.x, y: c.y, level: 1, hp: 0, spent: cost, progress: 0 });
        const drill = s.drills.at(-1)!;
        drill.hp = drillMaxHp(this.mission, drill);
        this.emit({ type: "build", at: { x: c.x, y: c.y } });
        return { ok: true, id };
      }
      case "upgrade": {
        const tower = s.towers.find((t) => t.id === c.id);
        const drill = s.drills.find((d) => d.id === c.id);
        const unit = tower ?? drill;
        if (!unit) return no("missing");
        if (unit.level >= topLevel(this.mission)) return no("max-level");
        const cost = tower ? towerStats(this.mission, { ...tower, level: tower.level + 1 }).cost : DRILL[unit.level].cost;
        if (!this.pay(cost)) return no("no-ore");
        if (drill) drill.hp += drillMaxHp(this.mission, { ...drill, level: drill.level + 1 }) - drillMaxHp(this.mission, drill);
        unit.level++;
        if (drill) deepen(this.mission, depositAt(s, drill.x, drill.y)!, drill.level);
        if (tower) for (const r of s.robots) if (r.tower === tower.id) patrol(this, r, tower);
        unit.spent += cost;
        this.emit({ type: "upgrade", at: { x: unit.x, y: unit.y } });
        return { ok: true };
      }
      case "sell": {
        const unit = [...s.towers, ...s.drills].find((u) => u.id === c.id);
        if (!unit) return no("missing");
        s.ore += sellValue(this.mission, unit);
        s.towers = s.towers.filter((t) => t !== unit);
        s.drills = s.drills.filter((d) => d !== unit);
        s.traps = s.traps.filter((t) => t.tower !== unit.id);
        s.drones = s.drones.filter((d) => d.tower !== unit.id);
        s.robots = s.robots.filter((r) => r.tower !== unit.id);
        relink(this);
        this.emit({ type: "sell", at: { x: unit.x, y: unit.y } });
        return { ok: true };
      }
      case "repair": {
        const drill = s.drills.find((d) => d.id === c.id);
        if (!drill) return no("missing");
        if (drill.hp >= drillMaxHp(this.mission, drill)) return no("intact");
        if (!this.pay(repairPrice(this.mission, drill))) return no("no-ore");
        drill.hp = drillMaxHp(this.mission, drill);
        this.emit({ type: "repair", at: { x: drill.x, y: drill.y } });
        return { ok: true };
      }
      case "priority": {
        const tower = s.towers.find((t) => t.id === c.id);
        if (!tower) return no("missing");
        tower.priority = c.priority;
        return { ok: true };
      }
    }
  }

  /** One fixed step. The clock stands still between waves. */
  tick() {
    const s = this.state;
    if (s.status !== "wave") return;
    s.tick++;
    s.waveTime += STEP;
    while (s.spawns.length && s.spawns[0].at <= s.waveTime) {
      spawn(this, s.spawns.shift()!.alien);
    }
    moveAliens(this, STEP);
    settle(this);
    tickAcid(this, STEP);
    moveShells(this, STEP);
    moveTraps(this, STEP);
    attack(this, STEP);
    mine(this, STEP);
    s.aliens = s.aliens.filter((a) => a.hp > 0);
    if (s.core <= 0) return this.end(false);
    if (s.spawns.length || s.aliens.length) return;
    s.shells = [];
    s.drones = [];
    // Mines stay for the next wave, gates load up again.
    s.traps = s.traps.filter((t) => t.kind === "mine");
    for (const t of s.towers) {
      t.stunned = undefined;
      t.cold = undefined;
      t.dust = undefined;
      t.charge = undefined;
    }
    rally(this);
    const bonus = waveBonus(this.mission, s.wave);
    s.ore += bonus;
    this.emit({ type: "wave-clear", wave: s.wave, from: s.since, ...s.income, bonus });
    if (s.wave >= this.mission.waves.length) this.end(true);
    else s.status = "ready";
  }

  private end(won: boolean) {
    this.state.status = won ? "won" : "lost";
    this.emit({ type: "end", won });
  }
}
