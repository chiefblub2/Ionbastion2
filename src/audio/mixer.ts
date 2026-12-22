import type { Cue } from "./cues";
import { type Bus, RECIPES, type Recipe, SOUND_IDS, type SoundId, render } from "./recipes";
import { RATE, type Wave, chance, resample, space } from "./synth";

/**
 * Keeps crowds pleasant. Equal sounds of one frame become one voice, and the more often a sound plays, the quieter
 * each one gets, so that forty towers are fuller than four but hardly louder.
 */
export class Crowd {
  private seen = new Map<SoundId, { at: number; heat: number; last: number }>();

  /** Gain of `count` equal sounds at `now`; 0 leaves them out. */
  admit(id: SoundId, count: number, now: number): number {
    const recipe: Recipe = RECIPES[id];
    const s = this.seen.get(id) ?? { at: now, heat: 0, last: -99 };
    s.heat *= Math.exp((s.at - now) / 0.6);
    s.at = now;
    this.seen.set(id, s);
    if (now - s.last < recipe.gap) return 0;
    s.last = now;
    const gain = Math.min(1.5, Math.sqrt(count)) / Math.sqrt(1 + s.heat * (recipe.bus === "big" ? 0.4 : 0.75));
    s.heat++;
    return gain;
  }
}

const VOICES = 30;
/** Share of each group that goes into the echo. */
const ECHO: Record<Bus, number> = { shot: 0.11, body: 0.16, big: 0.34, near: 0.13 };

/** Plays finished waves: buses, echo, ducking and the final limiter. Works on a live or an offline context. */
export class Mixer {
  private crowd = new Crowd();
  private buffers = new Map<SoundId, AudioBuffer[]>();
  private buses = {} as Record<Bus, GainNode>;
  private world: GainNode;
  private volume: GainNode;
  private ends: number[] = [];
  private turn = new Map<SoundId, number>();
  private random = chance(5);

  constructor(readonly context: BaseAudioContext) {
    const c = context;
    const master = c.createGain();
    // Long waves stay easy on the ears: less treble overall.
    const shelf = c.createBiquadFilter();
    shelf.type = "highshelf";
    shelf.frequency.value = 5000;
    shelf.gain.value = -4;
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 8;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.18;
    // Whatever still sticks out is rounded off, never cut.
    const soft = c.createWaveShaper();
    soft.curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const x = (i / 512 - 1) * 1.5;
      return Math.abs(x) < 0.6 ? x / 1.5 : (Math.sign(x) * (0.6 + 0.38 * Math.tanh((Math.abs(x) - 0.6) / 0.38))) / 1.5;
    });
    this.volume = c.createGain();
    const lift = c.createGain();
    lift.gain.value = 1 / 1.5;
    const back = c.createGain();
    back.gain.value = 1.5;
    master.connect(shelf).connect(limiter).connect(lift).connect(soft).connect(back).connect(this.volume).connect(c.destination);

    // Unlike other buffers, an echo must have exactly the rate of the device, often 48 kHz.
    const [left, right] = space(1.9, 77).map((w) => resample(w, c.sampleRate));
    const valley = c.createBuffer(2, left.length, c.sampleRate);
    valley.getChannelData(0).set(left);
    valley.getChannelData(1).set(right);
    const echo = c.createConvolver();
    echo.normalize = false;
    echo.buffer = valley;
    this.world = c.createGain();
    this.world.connect(master);
    echo.connect(this.world);
    for (const bus of Object.keys(ECHO) as Bus[]) {
      const g = (this.buses[bus] = c.createGain());
      const send = c.createGain();
      send.gain.value = ECHO[bus];
      g.connect(send).connect(echo);
      // The player's own clicks stay audible while the game is paused.
      g.connect(bus === "near" ? master : this.world);
    }
  }

  add(id: SoundId, wave: Wave) {
    const buffer = this.context.createBuffer(1, wave.length, RATE);
    buffer.getChannelData(0).set(wave);
    this.buffers.set(id, [...(this.buffers.get(id) ?? []), buffer]);
  }

  setVolume(volume: number) {
    this.volume.gain.setTargetAtTime(volume, this.context.currentTime, 0.03);
  }

  /** Pausing the game also stops the battle's sounds. */
  setPaused(paused: boolean) {
    this.world.gain.setTargetAtTime(paused ? 0 : 1, this.context.currentTime, 0.05);
  }

  /** The cues of one frame. `pan` maps a place on the board to -1 (left) … 1 (right). */
  play(cues: Cue[], pan: (at: NonNullable<Cue["at"]>) => number, now = this.context.currentTime) {
    const groups = new Map<SoundId, Cue[]>();
    for (const cue of cues) groups.set(cue.id, [...(groups.get(cue.id) ?? []), cue]);
    this.ends = this.ends.filter((t) => t > now);
    for (const [id, group] of groups) {
      const versions = this.buffers.get(id);
      if (!versions) continue;
      const recipe: Recipe = RECIPES[id];
      if (this.ends.length >= VOICES && (recipe.bus === "shot" || recipe.bus === "body")) continue;
      const gain = this.crowd.admit(id, group.length, now);
      if (!gain) continue;
      // Never the same version twice in a row.
      const turn = (this.turn.get(id) ?? 0) + 1 + Math.floor(this.random() * Math.max(1, versions.length - 1));
      this.turn.set(id, turn);
      const source = this.context.createBufferSource();
      source.buffer = versions[turn % versions.length];
      const speed = (source.playbackRate.value = (group[0].speed ?? 1) * (recipe.versions > 1 ? 0.96 + this.random() * 0.08 : 1));
      const level = this.context.createGain();
      level.gain.value = gain * 10 ** (recipe.level / 20) * 1.6;
      const side = this.context.createStereoPanner();
      const places = group.flatMap((c) => (c.at ? [pan(c.at)] : []));
      side.pan.value = places.length ? Math.max(-0.75, Math.min(0.75, (places.reduce((a, b) => a + b, 0) / places.length) * 0.7)) : 0;
      source.connect(level).connect(side).connect(this.buses[recipe.bus]);
      source.start(now);
      source.onended = () => side.disconnect();
      this.ends.push(now + source.buffer.duration / speed);
      if (recipe.bus === "big") this.duck(now, recipe.level > -4 ? 0.4 : 0.62);
    }
  }

  /** Small sounds step back for a moment. */
  private duck(now: number, to: number) {
    for (const bus of ["shot", "body"] as const) {
      const { gain } = this.buses[bus];
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(to, now, 0.012);
      gain.setTargetAtTime(1, now + 0.14, 0.22);
    }
  }
}

/** Every version of every sound, the player's own first. */
export const JOBS = SOUND_IDS.flatMap((id) => Array.from({ length: RECIPES[id].versions }, (_, version) => ({ id, version })));
export const renderJob = (job: (typeof JOBS)[number]) => render(job.id, job.version);
