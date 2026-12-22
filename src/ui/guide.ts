import type { State } from "../sim/types";

/** The next thing a first-time player should do, from the state alone. */
export function guideOf(s: State, seen: { selected: boolean }, touch = false): string | undefined {
  if (s.status === "won" || s.status === "lost" || s.wave > 3) return;
  if (!s.towers.length) return touch ? "Tap the Railgun, then a cell beside the path. Tap the cell again to build." : "Pick the Railgun below and place it beside the path. Bends cover the most ground.";
  if (!s.drills.length) return "Pick the Drill and set it on a green crystal. It mines ore while a wave runs.";
  if (s.status === "ready" && s.wave === 0) return "Ready? Start the wave.";
  if (s.status === "wave" && s.wave === 1) return "Spend ore at any time, also during a wave.";
  if (!seen.selected && s.wave >= 1) return `${touch ? "Tap" : "Click"} a tower to upgrade it or change its target.`;
  if (s.wave === 2 && s.status === "ready") return "The swarm adapts to the damage type that hurts it most. Mix your towers.";
}
