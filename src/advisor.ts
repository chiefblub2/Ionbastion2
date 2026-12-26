import type { Game } from "./sim/game";
import type { Tower, Drill } from "./sim/types";
import { knows, learn } from "./run/storage";
import type { Telemetry } from "./telemetry/telemetry";
import { touching } from "./ui/device";
import { type Hint, type Seen, hintOf } from "./ui/guide";
import type { Tool } from "./ui/hud";

/** Seconds after which a hint counts as read, though nobody pressed its button. */
const READING = 3;

/** Says what is to be explained in a mission, and remembers what the player has read. */
export class Advisor {
  /** What is explained now. */
  hint: Hint | undefined;
  private since = 0;
  private seen: Seen = { selected: false, read: [] };

  constructor(private telemetry: Pick<Telemetry, "hinted" | "tell">) {}

  /** For a new mission. */
  reset() {
    this.seen = { selected: false, read: [] };
    this.hint = undefined;
  }

  /** Once per picture. `on`: whether hints belong here at all; `away`: something else covers the board. */
  look(now: number, game: Game, hand: { tool: Tool | undefined; selected: Tower | Drill | undefined }, { on, away, guided }: { on: boolean; away: boolean; guided: boolean }) {
    const { seen, hint } = this;
    const { selected } = hand;
    if (selected && "kind" in selected) seen.selected = true;
    seen.tool = hand.tool;
    // The card of a tower is read alone: in the compact layout it covers the fields hints speak of.
    const next = on && !away && !selected ? hintOf(game, seen, knows, { guided, touch: touching() }) : undefined;
    if (next?.topic !== hint?.topic) {
      // Whoever went on without the button has had the time to read it, or will see it again another time.
      if (hint && hint.topic !== "first" && !away && now - this.since > READING * 1000) learn(hint.topic);
      this.since = now;
    }
    if (next && next.topic !== "first" && !game.state.wave) seen.opened = next.topic;
    this.hint = next;
    if (next) this.telemetry.hinted(next.id, game.state.wave);
    return this;
  }

  /** The player has read it. */
  heed = ({ id, topic, step, of }: Hint) => {
    // The hints of the first mission go on after one of them was read.
    if (step === of && topic !== "first") learn(topic);
    else this.seen.read.push(id);
  };

  /** The player wants no more of this topic. */
  skip = ({ id, topic }: Hint) => {
    this.telemetry.tell("hint.skip", { hint: id });
    learn(topic);
  };
}
