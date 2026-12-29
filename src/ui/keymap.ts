/** What a key can do in a mission: its text on the page of the controls and the key it has at first. */
const KEYS = {
  pause: ["Pause", "space"],
  wave: ["Start wave", "n"],
  speed: ["Game speed", "x"],
  auto: ["Auto-start", "t"],
  mods: ["Modifiers", "i"],
  slim: ["Small build menu", "b"],
  meter: ["Frame rate", "f"],
  tool1: ["1st tower", "1"],
  tool2: ["2nd tower", "2"],
  tool3: ["3rd tower", "3"],
  tool4: ["4th tower", "4"],
  tool5: ["5th tower", "5"],
  tool6: ["6th tower", "6"],
  tool7: ["Drill", "7"],
  cellUp: ["Next cell up", "arrowup"],
  cellDown: ["Next cell down", "arrowdown"],
  cellLeft: ["Next cell left", "arrowleft"],
  cellRight: ["Next cell right", "arrowright"],
  place: ["Build or select", "enter"],
  upgrade: ["Upgrade", "u"],
  sell: ["Sell", "delete"],
  repair: ["Repair drill", "h"],
  priority: ["Target priority", "p"],
  // By their place on the keyboard: they lie together in every layout.
  up: ["Up", "KeyW"],
  down: ["Down", "KeyS"],
  left: ["Left", "KeyA"],
  right: ["Right", "KeyD"],
  turnLeft: ["Turn left", "KeyQ"],
  turnRight: ["Turn right", "KeyE"],
  zoomIn: ["Zoom in", "pageup"],
  zoomOut: ["Zoom out", "pagedown"],
  reset: ["Show the whole board", "r"],
} as const satisfies Record<string, readonly [string, string]>;

export type Action = keyof typeof KEYS;
export const ACTIONS = Object.keys(KEYS) as Action[];
export const actionText = (action: Action) => KEYS[action][0];
/** The page of the controls, part by part. */
export const GROUPS: [string, Action[]][] = [
  ["Mission", ["pause", "wave", "speed", "auto", "mods", "slim", "meter"]],
  ["Selected tower or drill", ["upgrade", "sell", "repair", "priority"]],
  ["Building", ["tool1", "tool2", "tool3", "tool4", "tool5", "tool6", "tool7", "cellUp", "cellDown", "cellLeft", "cellRight", "place"]],
  ["Camera", ["up", "down", "left", "right", "turnLeft", "turnRight", "zoomIn", "zoomOut", "reset"]],
];

type Press = Pick<KeyboardEvent, "key" | "code">;

/** How a key is noted: what it types in small letters, because with Caps Lock on the same key sends a capital. The row of digits is always digits. */
export function nameOf({ key, code }: Press) {
  if (/^Digit\d$/.test(code)) return code.slice(5);
  return key === " " ? "space" : key.toLowerCase();
}

/** Keys that belong to the browser, only go with others, or leave whatever is open. */
const TAKEN = /^(escape|tab|shift|control|alt|altgraph|meta|os|capslock|numlock|scrolllock|contextmenu|dead|unidentified|process|f\d+)$/;

const LABELS: Record<string, string> = { arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→", delete: "Del", insert: "Ins", pageup: "PgUp", pagedown: "PgDn" };
const labelOf = (key: string) => LABELS[key] ?? (key.startsWith("Key") ? key.slice(3) : key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1));
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Which key does what. */
export class Keymap {
  private keys = Object.fromEntries(ACTIONS.map((a) => [a, KEYS[a][1]])) as Record<Action, string>;

  /** `stored`: what `text` gave. Whatever is damaged there counts as never changed. */
  constructor(stored?: string, private changed: (text: string) => void = () => {}) {
    try {
      const own = JSON.parse(stored || "{}") as Record<string, unknown>;
      const next = { ...this.keys };
      for (const a of ACTIONS) if (typeof own[a] === "string" && own[a] && own[a].length < 20) next[a] = own[a];
      if (new Set(ACTIONS.map((a) => labelOf(next[a]))).size === ACTIONS.length) this.keys = next;
    } catch {
      // The usual keys.
    }
  }

  /** What was changed, to be stored. */
  get text() {
    const own = ACTIONS.filter((a) => this.keys[a] !== KEYS[a][1]).map((a) => [a, this.keys[a]]);
    return own.length ? JSON.stringify(Object.fromEntries(own)) : "";
  }

  of(press: Press): Action | undefined {
    const name = nameOf(press);
    return ACTIONS.find((a) => this.keys[a] === name) ?? ACTIONS.find((a) => this.keys[a] === press.code);
  }

  /** The key as the player reads it. */
  label = (action: Action) => labelOf(this.keys[action]);
  html = (action: Action) => escape(this.label(action));

  /** Gives an action another key. Whatever had that key gets the old one, so nothing is ever left without. Says whether the key can be used. */
  assign(action: Action, press: Press) {
    const name = nameOf(press);
    if (TAKEN.test(name)) return false;
    const other = ACTIONS.find((a) => labelOf(this.keys[a]) === labelOf(name));
    if (other === action) return true;
    if (other) this.keys[other] = this.keys[action];
    this.keys[action] = name;
    this.changed(this.text);
    return true;
  }

  reset() {
    for (const a of ACTIONS) this.keys[a] = KEYS[a][1];
    this.changed(this.text);
  }
}
