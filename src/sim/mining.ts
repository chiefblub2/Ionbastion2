import { DRILL, DRILL_SURCHARGE, HAUL, REPAIR_COST, XENITE_RATE } from "../content/economy";
import type { Game } from "./game";
import type { Drill, State } from "./types";

export const depositAt = (s: State, x: number, y: number) => s.deposits.find((d) => d.x === x && d.y === y);
export const drillPrice = (s: State) => Math.round(DRILL[0].cost * (1 + DRILL_SURCHARGE * s.drills.length));
export const drillMaxHp = (d: Drill) => DRILL[d.level - 1].hp;
export const repairPrice = (d: Drill) => Math.ceil((drillMaxHp(d) - d.hp) * REPAIR_COST);

/** Drills work only while a wave runs, so waiting never pays. */
export function mine(game: Game, dt: number) {
  const s = game.state;
  for (const drill of s.drills) {
    const deposit = depositAt(s, drill.x, drill.y)!;
    if (!deposit.left) continue;
    const haul = HAUL[deposit.kind];
    const rate = DRILL[drill.level - 1].rate * (deposit.kind === "xenite" ? XENITE_RATE : 1);
    drill.progress += (rate * dt) / haul;
    if (drill.progress < 1) continue;
    drill.progress -= 1;
    const amount = Math.min(haul, deposit.left);
    deposit.left -= amount;
    s[deposit.kind] += amount;
    if (deposit.kind === "ore") s.mined += amount;
    const at = { x: drill.x, y: drill.y };
    game.emit({ type: "mine", drill: drill.id, at, kind: deposit.kind, amount });
    if (!deposit.left) game.emit({ type: "exhausted", at });
  }
}
