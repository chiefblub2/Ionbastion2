import { Game } from "../sim/game";
import type { Command, Mission } from "../sim/types";

/** A mission under way as its commands and the tick each was given at: enough to rebuild it exactly. */
export interface Journal {
  mission: string;
  /** Tells this attempt from any other (`docs/data-layer.md`); absent in journals of older versions. */
  attempt?: string;
  entries: [tick: number, command: Command][];
  tick: number;
  hash: number;
}

export const newJournal = (mission: Mission, attempt?: string): Journal => ({ mission: mission.id, attempt, entries: [], tick: 0, hash: 0 });

/** Rebuilds the mission, or gives `undefined` when the outcome differs (the game's rules changed since) or something breaks on the way, so nobody is stuck in it. */
export function replay(mission: Mission, journal: Journal): Game | undefined {
  try {
    return rebuild(mission, journal);
  } catch {
    return undefined;
  }
}

function rebuild(mission: Mission, journal: Journal): Game | undefined {
  if (journal.mission !== mission.id) return;
  const game = new Game(mission);
  const until = (tick: number) => {
    while (game.state.tick < tick && game.state.status === "wave") game.tick();
    return game.state.tick === tick;
  };
  for (const [tick, command] of journal.entries) if (!until(tick) || !game.command(command).ok) return;
  if (!until(journal.tick) || game.hash() !== journal.hash) return;
  game.drain();
  return game;
}
