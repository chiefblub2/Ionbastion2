import { depositSize, DRILL, DRILL_SURCHARGE, HAUL, REPAIR_COST, XENITE_RATE } from "../content/economy";
import { BASE_MODS } from "../content/relics";
import type { Game } from "./game";
import { pathDistance } from "./path";
import type { Deposit, Drill, Mission, State } from "./types";

export const depositAt = (s: State, x: number, y: number) => s.deposits.find((d) => d.x === x && d.y === y);
export const drillPrice = (s: State) => Math.round(DRILL[0].cost * (1 + DRILL_SURCHARGE * s.drills.length));
export const drillMaxHp = ({ mods = BASE_MODS }: Mission, d: Drill) => DRILL[d.level - 1].hp * mods.drillHp;
export const drillRate = ({ mods = BASE_MODS }: Mission, level: number) => DRILL[level - 1].rate * mods.drillRate;
export const repairPrice = (m: Mission, d: Drill) => Math.ceil((drillMaxHp(m, d) - d.hp) * REPAIR_COST);

/** What a deposit holds for a drill of a level. What makes drills faster also makes deposits last. */
export const depositHolds = ({ map, mods = BASE_MODS }: Mission, d: Pick<Deposit, "x" | "y" | "kind">, level: number) =>
  Math.round(depositSize(d.kind, pathDistance(map, d)) * DRILL[level - 1].depth * mods.drillRate);

/** What a level would open that no drill has reached here before. */
export const opens = (m: Mission, d: Deposit, level: number) => Math.max(0, depositHolds(m, d, level) - depositHolds(m, d, d.depth ?? 1));

/** A better drill reaches deeper: the deposit grows once per level, whoever comes there later. */
export function deepen(m: Mission, d: Deposit, level: number) {
  const more = opens(m, d, level);
  if (!more) return;
  d.left += more;
  d.total += more;
  d.depth = level;
}

/** Drills work only while a wave runs, so waiting never pays. */
export function mine(game: Game, dt: number) {
  const s = game.state;
  for (const drill of s.drills) {
    const deposit = depositAt(s, drill.x, drill.y)!;
    const { seep = 0 } = game.mission.mods ?? {};
    const empty = !deposit.left;
    if (empty && !(seep && deposit.kind === "ore")) continue;
    const haul = HAUL[deposit.kind];
    const rate = drillRate(game.mission, drill.level) * (deposit.kind === "xenite" ? XENITE_RATE : 1) * (empty ? seep : 1);
    drill.progress += (rate * dt) / haul;
    if (drill.progress < 1) continue;
    drill.progress -= 1;
    const amount = empty ? haul : Math.min(haul, deposit.left);
    if (!empty) deposit.left -= amount;
    s[deposit.kind] += amount;
    if (deposit.kind === "ore") s.mined += amount;
    const at = { x: drill.x, y: drill.y };
    game.emit({ type: "mine", drill: drill.id, at, kind: deposit.kind, amount });
    if (!deposit.left && !empty) game.emit({ type: "exhausted", at });
  }
}
