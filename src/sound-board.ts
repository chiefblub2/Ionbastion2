import { stagesOf } from "./content/races";
import { type Cue, cuesOf } from "./audio/cues";
import { JOBS, Mixer, renderJob } from "./audio/mixer";
import { RECIPES, SOUND_IDS, type SoundId } from "./audio/recipes";
import { compute } from "./audio/sound";
import { RATE, type Wave } from "./audio/synth";
import { towersOf } from "./content/builders";
import { Game, STEP } from "./sim/game";
import type { GameEvent } from "./sim/types";
import "./sound-board.css";

/** Development page (`/sounds.html`, not part of the build): every sound, and a crowded battle played by the real simulation. */
const GROUPS: [title: string, ids: SoundId[]][] = [
  [
    "Towers",
    [
      "rail", "launch", "blast", "arc", "spray", "burst", "frost", "saw", "cut", "lay", "gate", "vent", "harpoon", "pull", "takeoff", "strafe", "drop",
      "clamp", "douse", "missile", "tow", "pulse", "beam", "relay", "rifle", "flame", "baton", "chomp", "bulwark", "deploy", "wreck", "acid-burst",
    ],
  ],
  ["Hybrids", ["chitin", "spore", "synapse"]],
  ["Aliens", ["death-small", "death-medium", "death-large", "spores", "bite", "brood"]],
  ["Hive Matriarch", ["screech", "phase", "death-boss"]],
  ["Building and mining", ["build", "upgrade", "sell", "repair", "mine-ore", "exhausted", "drill-lost"]],
  ["Ember Rifts", ["death-ember", "death-slag", "crust", "crust-break", "flare", "pop", "heat", "spared"]],
  ["The Hive", ["death-bone", "adapt", "barrier"]],
  ["Frozen Reach and Sunken Dunes", ["death-ice", "freeze", "leap", "blizzard", "sandstorm", "death-shell"]],
  ["Signals", ["wave", "wave-clear", "leak", "won", "lost"]],
];
export interface Texts {
  title: string;
  intro: string;
  groups?: Record<string, string>;
  names?: Partial<Record<SoundId, string>>;
  play: string;
  battle: string;
  old?: string;
}
const TEXTS: Texts = { title: "Sounds", intro: "Click plays the next version.", play: "Play", battle: "Battle, 40 towers" };
const WIDTH = stagesOf(1)[3].map.width;
const pan = (p: { x: number }) => ((p.x + 0.5) / WIDTH) * 2 - 1;

/** Events of a crowded fight, with their time in seconds. */
export function battle(seconds = 18, towers = 40): { at: number; events: GameEvent[]; cues: Cue[] }[] {
  const game = new Game({ ...stagesOf(1)[3], hybrids: { railgun: "chitin", arc: "synapse" } });
  const s = game.state;
  const { width, height, path } = game.mission.map;
  const near = Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) }))
    .map((p) => ({ ...p, d: Math.min(...path.map((q) => Math.abs(q.x - p.x) + Math.abs(q.y - p.y))) }))
    .sort((a, b) => a.d - b.d || a.x - b.x);
  s.ore = 1e6;
  s.core = 1e6;
  for (const p of near) if (s.towers.length < towers) game.command({ type: "build", tower: towersOf(game.mission)[s.towers.length % towersOf(game.mission).length], x: p.x, y: p.y });
  game.drain();
  s.wave = game.mission.waves.length - 2;
  game.command({ type: "wave" });
  s.spawns = [];
  const out: ReturnType<typeof battle> = [];
  for (let t = 0; t < seconds; t += STEP) {
    if (Math.round(t / STEP) % 9 === 0) {
      const n = Math.round(t / STEP / 9);
      const kind = (["skitter", "gnawer", "skitter", "drifter", "skitter", "broodsac", "burrower", "bulwark"] as const)[n % 8];
      s.aliens.push({ id: s.nextId++, kind, hp: 260, maxHp: 260, wave: 1, distance: (n * 3.7) % 18, pace: 1, act: 0 });
    }
    game.tick();
    const events = game.drain().filter((e) => e.type !== "wave-clear" && e.type !== "end");
    out.push({ at: t, events, cues: events.flatMap((e) => cuesOf(e, game)) });
  }
  return out;
}

export function mount(root: HTMLElement, texts: Texts = TEXTS, old?: { one: Partial<Record<SoundId, () => void>>; events: (e: GameEvent[]) => void }) {
  let mixer: Mixer | undefined;
  const open = () => {
    if (mixer) {
      void (mixer.context as AudioContext).resume();
      return mixer;
    }
    const m = (mixer = new Mixer(new AudioContext()));
    m.setVolume(0.85);
    compute((i, wave) => m.add(JOBS[i].id, wave));
    return m;
  };
  let running = 0;
  const fight = (play: (step: ReturnType<typeof battle>[number]) => void) => {
    const mine = ++running;
    const steps = battle();
    const start = performance.now();
    const tick = () => {
      if (mine !== running) return;
      while (steps.length && steps[0].at * 1000 <= performance.now() - start) play(steps.shift()!);
      if (steps.length) requestAnimationFrame(tick);
    };
    tick();
  };
  const button = (label: string, act: () => void, className = "") => {
    const b = Object.assign(document.createElement("button"), { textContent: label, className });
    b.addEventListener("click", act);
    return b;
  };
  const el = (tag: string, text = "", ...children: Node[]) => {
    const e = Object.assign(document.createElement(tag), { textContent: text });
    e.append(...children);
    return e;
  };
  const row = (name: string, fresh: () => void, before?: () => void) => {
    const buttons = el("span", "", ...(before ? [button(texts.old ?? "Old", before, "old")] : []), button(texts.play, fresh));
    return el("li", "", el("b", name), buttons);
  };
  root.className = "sounds";
  root.replaceChildren(
    el("h1", texts.title),
    el("p", texts.intro),
    el("ul", "", row(texts.battle, () => { const m = open(); fight((s) => m.play(s.cues, pan)); }, old && (() => fight((s) => old.events(s.events))))),
    ...GROUPS.map(([title, ids]) =>
      el(
        "section",
        "",
        el("h2", texts.groups?.[title] ?? title),
        el("ul", "", ...ids.map((id) => row(texts.names?.[id] ?? id, () => { running++; open().play([{ id }], pan); }, old?.one[id] && (() => { running++; old.one[id]!(); }))))
      ),
    ),
  );
  // The first gesture anywhere starts computing, so the sounds are ready soon.
  addEventListener("pointerdown", open, { once: true });

  Object.assign(window, { __sounds: { measure } });
}

let waves: (readonly [SoundId, Wave])[] | undefined;
/** Renders the battle without speakers at the given device rate and measures it: peak, loudness per second, balance of the sides. */
async function measure(towers = 40, rate = RATE, seconds = 12) {
  const started = performance.now();
  waves ??= JOBS.map((job) => [job.id, renderJob(job)] as const);
  const computed = performance.now() - started;
  const context = new OfflineAudioContext(2, rate * (seconds + 1), rate);
  const mixer = new Mixer(context);
  mixer.setVolume(0.85);
  for (const [id, wave] of waves) mixer.add(id, wave);
  let voices = 0;
  for (const { at, cues } of battle(seconds, towers)) {
    voices += cues.length;
    mixer.play(cues, pan, at);
  }
  const heard = await context.startRendering();
  const [l, r] = [heard.getChannelData(0), heard.getChannelData(1)];
  const rms = (c: Float32Array, from = 0, to = c.length) => 20 * Math.log10(Math.sqrt(c.subarray(from, to).reduce((a, b) => a + b * b, 0) / (to - from)) + 1e-9);
  let peak = 0;
  let jump = 0;
  for (let i = 1; i < l.length; i++) {
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    jump = Math.max(jump, Math.abs(l[i] - l[i - 1]));
  }
  const round = (v: number) => Math.round(v * 10) / 10;
  return {
    computeMs: Math.round(computed),
    cues: voices,
    sounds: SOUND_IDS.length,
    groups: Object.keys(RECIPES).length === GROUPS.flatMap((g) => g[1]).length,
    peak: round(peak * 100) / 100,
    jump: round(jump * 100) / 100,
    left: round(rms(l)),
    right: round(rms(r)),
    perSecond: Array.from({ length: seconds }, (_, s) => round(rms(l, s * rate, (s + 1) * rate))),
  };
}
