import type { Fit, Genome, Graft, PartId, Slot, TowerDef, TowerKind } from "../sim/types";

export interface PartDef {
  name: string;
  slot: Slot;
  /** Fits every tower when absent. */
  tower?: TowerKind;
  fit: Partial<Fit>;
}

/** Everything a builder brings: one file in `builders/`. */
export interface Kit<T extends TowerKind = TowerKind, P extends PartId = PartId> {
  name: string;
  /** How it plays, in one sentence. */
  text: string;
  /** What somebody has to know who plays it for the first time; absent where the first mission says everything. */
  hint?: string;
  /** Its towers in the order of the build menu; the first one is cheap and hits what the first waves bring. */
  towers: Record<T, TowerDef>;
  /** What each genome does in each tower. Slow single shots get strong values, towers that hit crowds weaker ones. */
  grafts: Record<T, Record<Genome, Graft>>;
  /** Four parts for each tower: two for the first slot, two for power. */
  parts: Record<P, PartDef>;
  /** What the first slot of a tower is called; "Barrel" when absent. */
  front: Partial<Record<T, string>>;
}

export const crack = (name: string, share: number, time = 3): Graft => ({ kind: "crack", name, share, time });
export const spores = (name: string, share: number, radius = 1.1, time = 4): Graft => ({ kind: "spores", name, share, radius, time });
export const stun = (name: string, every: number, time: number): Graft => ({ kind: "stun", name, every, time });
