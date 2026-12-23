import { TOWERS } from "../content/towers";
import type { State, TowerKind } from "../sim/types";

export interface Hint {
  /** Names it for the data layer, whatever the text says. */
  id: string;
  text: string;
  /** The button it speaks of. */
  at?: TowerKind | "drill" | "wave";
}

/** What the player has done or holds, as far as the state does not tell. */
export interface Seen {
  /** A tower was looked at. */
  selected: boolean;
  tool?: string;
}

/** The next thing a first-time player should do, from the state alone. One thought at a time. `first` is the tower to begin with. */
export function guideOf(s: State, seen: Seen, touch = false, first: TowerKind = "railgun"): Hint | undefined {
  if (s.status === "won" || s.status === "lost" || s.wave > 4) return;
  const { name } = TOWERS[first];
  const tap = touch ? "Tap" : "Click";
  if (!s.towers.length) return { id: "build", at: first, text: touch ? `Tap the ${name}, then a cell next to the path. Tap the cell again to build.` : `Select the ${name} and place it next to the path. Corners cover the most path.` };
  if (s.wave === 0) return { id: "start", at: "wave", text: `The ${name} attacks automatically. Start the wave.` };
  if (!s.drills.length) {
    if (s.wave === 1 && s.status === "wave") return { id: "kills", text: "Every kill gives ore. You can build at any time, even during a wave." };
    if (seen.tool === "drill") return { id: "deposit", text: touch ? "Tap a glowing crystal. Tap it again to build." : "Place it on a glowing crystal. Crystals near the path hold the most ore." };
    return { id: "drill", at: "drill", text: `You need ore to build towers. ${tap} the Drill and place it on a green crystal to mine more.` };
  }
  if (s.wave <= 2) return s.status === "ready" ? { id: "next", at: "wave", text: "Drills only work during waves. Start the next wave." } : { id: "mining", text: "Your drill is mining ore. You can spend it right away." };
  if (!seen.selected) return { id: "upgrade", text: `${tap} a tower to upgrade it or change its target.` };
  if (s.kills) return { id: "adapt", text: "Aliens become resistant to the damage type you use most. Use different towers." };
}
