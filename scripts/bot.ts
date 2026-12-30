import { ALIENS } from "../src/content/aliens";
import { towersOf } from "../src/content/builders";
import { TOWERS } from "../src/content/towers";
import { RAISED_RANGE } from "../src/content/economy";
import { linking, towerStats } from "../src/sim/stats";
import { Game, STEP, topLevel } from "../src/sim/game";
import { damageFactor, pierceOf } from "../src/sim/mutation";
import { drillPrice } from "../src/sim/mining";
import { linksOf } from "../src/sim/links";
import { coverage, dist, pathDistance, pathLength } from "../src/sim/path";
import type { BuilderId, Genome, Mission, Status, TowerKind } from "../src/sim/types";
import { GENOME_KINDS } from "../src/content/genomes";
import { SLOTS, partsFor } from "../src/content/parts";
import { type Run, buyPart, canSplice, gather, leaveCamp, repair, splice, stepOf } from "../src/run/run";

export interface Plan {
  /** Drills wanted before the given wave (index 0: before the first). */
  drills: number[];
  /** Level wanted for ore drills before the given wave; no upgrades when absent. The last waves would not pay them back. */
  rigs?: number[];
  /** Towers built in rotation, or `"smart"`: whatever the next two waves call for. */
  towers: TowerKind[] | "smart";
  /** Towers a smart plan leaves out, to see what they are worth. */
  without?: TowerKind[];
}

/** What a tower is for; every builder has one of each. */
export type Role = "lead" | "blast" | "shock" | "acid" | "air" | "slow";
export const roleOf = (k: TowerKind): Role => {
  const { type, targets } = TOWERS[k];
  if (!type) return "slow";
  return targets.includes("ground") ? ({ kinetic: "lead", thermal: "blast", shock: "shock", acid: "acid" } as const)[type] : "air";
};

/** The tower a builder has for a role. */
export const towerFor = (builder: BuilderId, role: Role) => towersOf({ builder }).find((k) => roleOf(k) === role)!;

/** How much of the spending each tower deserves against the next two waves. */
function demand(mission: Mission, wave: number): Record<TowerKind, number> {
  let all = 0;
  let air = 0;
  let armored = 0;
  let crowd = 0;
  let veiled = 0;
  for (const g of [...(mission.waves[wave] ?? []), ...(mission.waves[wave + 1] ?? [])]) {
    const def = ALIENS[g.alien];
    const hp = g.count * def.hp;
    all += hp;
    if (def.layer === "air") air += hp;
    if (def.armor || def.phases) armored += hp;
    if (def.hp < 60 || def.split) crowd += hp;
    if (def.veil) veiled += hp;
  }
  const ground = 1 - air / all;
  // A hybrid is worth more, a resisted damage type less.
  const factor = (k: TowerKind) => damageFactor(mission.swarm, TOWERS[k].type ?? "kinetic", pierceOf(mission, { kind: k })) ** 2 * (mission.hybrids?.[k] ? 1.3 : 1);
  const want: Record<Role, number> = {
    lead: 1, shock: 0.4 + crowd / all, air: (air / all) * 2, acid: ground * 0.5 + (armored / all) * 1.5, blast: ground * (0.5 + crowd / all / 2),
    slow: 0.35 + veiled / all,
  };
  // A builder whose first tower cannot hit flyers needs more against them.
  if (!TOWERS[towerFor(mission.builder ?? "gunner", "lead")].targets.includes("air")) {
    want.lead *= ground;
    want.air *= 0.7;
  }
  return Object.fromEntries(towersOf(mission).map((k) => [k, want[roleOf(k)] * factor(k)])) as Record<TowerKind, number>;
}

/** Ten minutes of game time. The longest waves take less than three, so a wave that is still running then never ends: a mistake in the rules. */
const MOST_TICKS = 600 / STEP;

/** Plays a mission between waves only: drills first up to the plan, then the best free cell or the cheapest upgrade. */
export function play(mission: Mission, plan: Plan) {
  const game = new Game(mission);
  const { map } = mission;
  const cover = (kind: TowerKind, x: number, y: number) => {
    const range = TOWERS[kind].levels[0].range + (map.cells[y * map.width + x] === "raised" ? RAISED_RANGE : 0);
    // On a nerve cell nothing is resisted.
    const at = { kind, x, y };
    const type = TOWERS[kind].type ?? "kinetic";
    const gain = map.cells[y * map.width + x] === "nerve" ? damageFactor(mission.swarm, type, pierceOf(mission, at)) / damageFactor(mission.swarm, type, pierceOf(mission, { kind })) : 1;
    return coverage(map, { x, y }, range).reduce((sum, [a, b]) => sum + b - a, 0) * gain;
  };
  const cells = map.cells.map((_, i) => ({ x: i % map.width, y: Math.floor(i / map.width) }));
  const best = Object.fromEntries(
    towersOf(mission).map((kind) => [
      kind,
      cells.filter((c) => !game.blocked(c.x, c.y)).map((c) => ({ ...c, v: cover(kind, c.x, c.y) })).sort((a, b) => b.v - a.v || a.x - b.x || a.y - b.y),
    ]),
  );
  // The richest first, which are those beside the path.
  const spots = [...map.deposits].sort((a, b) => pathDistance(map, a) - pathDistance(map, b));
  const slow = towersOf(mission).find((k) => roleOf(k) === "slow")!;
  /** The free cell where a slowing tower reaches most of what the other towers shoot at. */
  const beside = () => {
    const { towers } = game.state;
    const fire = towers.filter((t) => t.kind !== slow).map((t) => ({ worth: t.spent, spans: coverage(map, t, towerStats(mission, t).range) }));
    const cold = towers.filter((t) => t.kind === slow).flatMap((t) => coverage(map, t, towerStats(mission, t).range));
    const length = pathLength(map);
    const worth = Array.from({ length: Math.ceil(length * 2) }, (_, i) => {
      const inside = ([a, b]: readonly number[]) => a <= i / 2 && i / 2 <= b;
      return fire.reduce((sum, f) => sum + (f.spans.some(inside) ? f.worth : 0), 0) * (cold.some(inside) ? 0.2 : 1);
    });
    const value = (c: { x: number; y: number }) =>
      coverage(map, c, TOWERS[slow].levels[0].range + 0.3).reduce((sum, [a, b]) => sum + worth.slice(Math.ceil(a * 2), Math.floor(b * 2) + 1).reduce((x, y) => x + y, 0), 0);
    return best[slow].filter((c) => !game.blocked(c.x, c.y)).map((c) => ({ c, v: value(c) })).sort((a, b) => b.v - a.v)[0]?.c;
  };
  /** For towers that link: a cell that covers much and brings links, for pylons one across the path from another. */
  const inGrid = (kind: TowerKind) => {
    const slows = kind === slow ? beside() : undefined;
    const options = best[kind].filter((c) => c.v > 0 && !game.blocked(c.x, c.y));
    const value = (c: { x: number; y: number; v: number }) => {
      const links = linksOf(mission, [...game.state.towers, { id: 1e9, kind, x: c.x, y: c.y }]).get(1e9)!.map((id) => game.state.towers.find((t) => t.id === id)!);
      const beams = links.filter((t) => t.kind === kind && kind === "pylon" && map.path.some((p) => dist(p, { x: (t.x + c.x) / 2, y: (t.y + c.y) / 2 }) < 0.8)).length;
      return (c.v + (slows && dist(c, slows) < 1.5 ? 1 : 0)) * (1 + 0.12 * links.length + 0.3 * beams);
    };
    return options.map((c) => ({ c, v: value(c) })).sort((a, b) => b.v - a.v)[0]?.c;
  };
  const lives: number[] = [];
  while (game.state.status === "ready") {
    const s = game.state;
    for (const d of s.drills) game.command({ type: "repair", id: d.id });
    const wanted = plan.drills[Math.min(s.wave, plan.drills.length - 1)];
    for (const c of spots) {
      if (s.drills.length >= wanted || s.ore < drillPrice(s)) break;
      game.command({ type: "drill", x: c.x, y: c.y });
    }
    const level = plan.rigs?.[Math.min(s.wave, plan.rigs.length - 1)] ?? 1;
    if (s.wave < mission.waves.length - 2) {
      for (const d of s.drills) while (d.level < Math.min(level, topLevel(mission)) && game.command({ type: "upgrade", id: d.id }).ok);
    }
    for (let done = false; !done; ) {
      done = true;
      let kind: TowerKind | undefined;
      let spare = s.towers;
      if (plan.towers === "smart") {
        const want = demand(mission, s.wave);
        for (const k of plan.without ?? []) want[k] = 0;
        const spent = (k: TowerKind) => s.towers.filter((t) => t.kind === k).reduce((sum, t) => sum + t.spent, 0);
        kind = towersOf(mission).filter((k) => want[k] > 0).sort((a, b) => (spent(a) + 40) / want[a] - (spent(b) + 40) / want[b])[0];
        // Flyers in the next wave and nothing that reaches them: that comes first.
        const guard = towerFor(mission.builder ?? "gunner", "air");
        if (want[guard] && !s.towers.some((t) => t.kind === guard) && !TOWERS[towerFor(mission.builder ?? "gunner", "lead")].targets.includes("air") && mission.waves[s.wave].some((g) => ALIENS[g.alien].layer === "air")) kind = guard;
        spare = s.towers.filter((t) => t.kind === kind);
      } else kind = plan.towers[s.towers.length % plan.towers.length];
      if (!kind) break;
      const upgrade = spare
        .filter((t) => t.level < topLevel(mission))
        .sort((a, b) => TOWERS[a.kind].levels[a.level].cost - TOWERS[b.kind].levels[b.level].cost)[0];
      if (upgrade && s.towers.length >= 3 + s.wave && game.command({ type: "upgrade", id: upgrade.id }).ok) done = false;
      else {
        const cell = linking(kind) ? inGrid(kind) : kind === slow ? beside() : best[kind].find((c) => !game.blocked(c.x, c.y));
        if (cell && game.command({ type: "build", tower: kind, x: cell.x, y: cell.y }).ok) done = false;
      }
    }
    game.command({ type: "wave" });
    const { tick: start, wave } = game.state;
    while ((game.state.status as Status) === "wave") {
      game.tick();
      if (game.state.tick - start < MOST_TICKS) continue;
      const left = [...new Set(game.state.aliens.map((a) => a.kind))].map((k) => `${game.state.aliens.filter((a) => a.kind === k).length} ${k}`);
      throw new Error(`Wave ${wave} of ${mission.id} does not end (${mission.builder ?? "gunner"}): ${left.join(", ")} still there after ${MOST_TICKS * STEP} s`);
    }
    // Nobody looks at them here, and thousands of them cost time.
    game.drain();
    lives.push(game.state.core);
  }
  return { game, lives };
}

/** What the bot does in the workshop: mutates the towers it spent most on, fits them with parts, then raises them to level II and adds second genomes. */
export function workshop(run: Run, main: TowerKind[]): Run {
  const outfit = (tower: TowerKind) => {
    for (const slot of SLOTS) {
      const parts = partsFor(tower, slot);
      if (!run.parts?.[tower]?.some((p) => parts.includes(p))) run = buyPart(run, tower, parts[(run.seed + run.column) % parts.length]);
    }
  };
  for (const tower of main) {
    const genome = GENOME_KINDS.filter((g) => canSplice(run, tower, g)).sort((a, b) => run.genomes[b] - run.genomes[a])[0];
    if (genome && !run.hybrids[tower]) run = splice(run, tower, genome);
  }
  for (const tower of main.slice(0, 2)) outfit(tower);
  for (const tower of main) run = splice(run, tower, run.hybrids[tower] as Genome);
  if (run.act > 2) for (const tower of main) {
    const genome = GENOME_KINDS.filter((g) => stepOf(run, tower, g) === "add" && canSplice(run, tower, g)).sort((a, b) => run.genomes[b] - run.genomes[a])[0];
    if (genome) run = splice(run, tower, genome);
  }
  for (const tower of main) outfit(tower);
  return run;
}

/** What the bot does in a camp: repairs when the core is weak, otherwise takes the genomes it has least of. */
export function camp(run: Run, main: TowerKind[], lab = true): Run {
  if (run.core < run.maxCore * 0.5 || run.relics.includes("crew") || !lab) run = repair(run);
  if (lab) run = workshop(gather(run, GENOME_KINDS.reduce((a, b) => (run.genomes[b] < run.genomes[a] ? b : a))), main);
  return leaveCamp(run);
}
