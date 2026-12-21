import type { GameEvent } from "../sim/types";
import { readFlag, writeFlag } from "../run/storage";

/** One sound: a tone gliding from `from` to `to` Hz, noise through a low-pass at `noise` Hz, or both. */
interface Recipe {
  from?: number;
  to?: number;
  wave?: OscillatorType;
  noise?: number;
  time: number;
  gain: number;
  /** Shortest pause between two of its kind, so crowds never pile up. */
  gap: number;
}

const RECIPES = {
  rail: { from: 900, to: 140, wave: "triangle", noise: 2600, time: 0.14, gain: 0.1, gap: 0.05 },
  launch: { from: 130, to: 60, noise: 700, time: 0.2, gain: 0.16, gap: 0.08 },
  blast: { from: 80, to: 32, noise: 480, time: 0.5, gain: 0.26, gap: 0.09 },
  arc: { from: 1500, to: 260, wave: "sawtooth", noise: 3400, time: 0.13, gain: 0.045, gap: 0.07 },
  spray: { noise: 1500, time: 0.28, gain: 0.07, gap: 0.1 },
  burst: { from: 240, to: 90, noise: 1700, time: 0.12, gain: 0.08, gap: 0.06 },
  frost: { from: 1250, to: 880, wave: "sine", time: 0.4, gain: 0.03, gap: 0.3 },
  death: { from: 210, to: 70, wave: "sawtooth", noise: 900, time: 0.16, gain: 0.05, gap: 0.05 },
  spores: { from: 120, to: 50, noise: 850, time: 0.26, gain: 0.12, gap: 0.08 },
  mine: { from: 1180, to: 1560, wave: "sine", time: 0.12, gain: 0.035, gap: 0.12 },
  build: { from: 170, to: 110, noise: 1100, time: 0.2, gain: 0.16, gap: 0.05 },
  upgrade: { from: 320, to: 960, wave: "triangle", time: 0.3, gain: 0.1, gap: 0.05 },
  sell: { from: 500, to: 190, wave: "triangle", time: 0.2, gain: 0.08, gap: 0.05 },
  bite: { from: 260, to: 130, wave: "square", noise: 1400, time: 0.09, gain: 0.05, gap: 0.12 },
  "drill-lost": { from: 200, to: 40, wave: "sawtooth", noise: 700, time: 0.6, gain: 0.2, gap: 0.2 },
  leak: { from: 330, to: 150, wave: "square", time: 0.4, gain: 0.1, gap: 0.25 },
  screech: { from: 700, to: 1900, wave: "sawtooth", noise: 3000, time: 0.7, gain: 0.09, gap: 0.5 },
  phase: { from: 90, to: 260, wave: "sawtooth", noise: 600, time: 1, gain: 0.16, gap: 0.5 },
  wave: { from: 196, to: 294, wave: "triangle", time: 0.7, gain: 0.12, gap: 0.5 },
  "wave-clear": { from: 392, to: 587, wave: "sine", time: 0.6, gain: 0.1, gap: 0.5 },
} satisfies Partial<Record<GameEvent["type"], Recipe>>;

export class Sound {
  on = readFlag("sound") !== "off";
  private context?: AudioContext;
  private out?: AudioNode;
  private noise?: AudioBuffer;
  private last = new Map<string, number>();

  constructor() {
    // Browsers only allow sound after the first gesture.
    const start = () => this.on && this.open();
    addEventListener("pointerdown", start);
    addEventListener("keydown", start);
    document.addEventListener("visibilitychange", () => void (document.hidden ? this.context?.suspend() : this.on && this.context?.resume()));
  }

  toggle() {
    this.on = !this.on;
    writeFlag("sound", this.on ? "on" : "off");
    if (this.on) this.open();
    else void this.context?.suspend();
  }

  private open() {
    if (this.context) return void (this.context.state === "suspended" && this.context.resume());
    const c = (this.context = new AudioContext());
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -18;
    const volume = c.createGain();
    volume.gain.value = 0.7;
    limiter.connect(volume).connect(c.destination);
    this.out = limiter;
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Reads the frame's events; never changes the game. */
  play(events: GameEvent[]) {
    if (!this.on || this.context?.state !== "running") return;
    const now = this.context.currentTime;
    for (const e of events) {
      const recipe: Recipe | undefined = (RECIPES as Partial<Record<string, Recipe>>)[e.type];
      if (!recipe || now - (this.last.get(e.type) ?? -9) < recipe.gap) continue;
      this.last.set(e.type, now);
      this.voice(recipe, now);
    }
  }

  private voice({ from, to, wave = "sine", noise, time, gain, }: Recipe, at: number) {
    const c = this.context!;
    const pitch = 0.94 + Math.random() * 0.12;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + time);
    env.connect(this.out!);
    if (from && to) {
      const o = c.createOscillator();
      o.type = wave;
      o.frequency.setValueAtTime(from * pitch, at);
      o.frequency.exponentialRampToValueAtTime(to * pitch, at + time);
      o.connect(env);
      o.start(at);
      o.stop(at + time);
    }
    if (noise) {
      const s = c.createBufferSource();
      s.buffer = this.noise!;
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(noise * pitch, at);
      f.frequency.exponentialRampToValueAtTime(noise * 0.25, at + time);
      s.connect(f).connect(env);
      s.start(at, Math.random() * 0.4, time);
    }
  }
}
