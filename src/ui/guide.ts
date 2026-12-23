import { mostDealt } from "../run/run";
import type { State } from "../sim/types";

export interface Hint {
  text: string;
  /** The button it speaks of. */
  at?: "railgun" | "drill" | "wave";
}

/** What the player has done or holds, as far as the state does not tell. */
export interface Seen {
  /** A tower was looked at. */
  selected: boolean;
  tool?: string;
}

/** The next thing a first-time player should do, from the state alone. One thought at a time. */
export function guideOf(s: State, seen: Seen, touch = false): Hint | undefined {
  if (s.status === "won" || s.status === "lost" || s.wave > 4) return;
  const tap = touch ? "Tap" : "Click";
  if (!s.towers.length) return { at: "railgun", text: touch ? "Tap the Railgun, then a cell beside the path. Tap the cell again to build." : "Pick the Railgun below and place it beside the path. Bends cover the most ground." };
  if (s.wave === 0) return { at: "wave", text: "The Railgun fires by itself. Start the wave." };
  if (!s.drills.length) {
    if (s.wave === 1 && s.status === "wave") return { text: "Every kill pays ore. You can build at any time, also during a wave." };
    if (seen.tool === "drill") return { text: touch ? "Tap a glowing crystal. Tap it again to build." : "Set it on a glowing crystal. The richest ones lie beside the path." };
    return { at: "drill", text: `Ore pays for all towers. ${tap} the Drill, then a green crystal: it earns more in every wave.` };
  }
  if (s.wave <= 2) return s.status === "ready" ? { at: "wave", text: "Drills dig only while a wave runs. Start the next one." } : { text: "Your drill is digging. The ore is yours to spend right away." };
  if (!seen.selected) return { text: `${tap} a tower to upgrade it or change its target.` };
  if (s.kills) return { text: `The swarm learns: next mission it will resist ${mostDealt(s.dealt)} damage, which hurts it most. Mix your towers.` };
}
