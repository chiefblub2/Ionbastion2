/** Building blocks that compute sounds sample by sample. No browser functions, so everything here runs in tests. */
export const RATE = 44100;
export type Wave = Float32Array;
/** A value over time in seconds. */
export type Curve = (t: number) => number;
export type Chance = () => number;

/** Repeatable chance for one variant of a sound. Never used by the simulation. */
export function chance(seed: number): Chance {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const curve = (c: Curve | number): Curve => (typeof c === "number" ? () => c : c);
/** Short rise, then dying away; after `fall` seconds about a third is left. */
export const hit = (fall: number, rise = 0.001): Curve => (t) => (t < rise ? t / rise : Math.exp((rise - t) / fall));
/** Rises, holds until `hold`, then fades. */
export const swell = (rise: number, hold: number, fall: number): Curve => (t) =>
  t < rise ? Math.sin(((t / rise) * Math.PI) / 2) : t < hold ? 1 : Math.exp((hold - t) / fall);
export const glide = (from: number, to: number, time: number): Curve => (t) => to + (from - to) * Math.exp(-t / time);

export function make(time: number, f: (t: number, i: number) => number): Wave {
  const w = new Float32Array(Math.ceil(time * RATE));
  for (let i = 0; i < w.length; i++) w[i] = f(i / RATE, i);
  return w;
}
/** Shapes a wave in place. */
export function shape(w: Wave, env: Curve) {
  for (let i = 0; i < w.length; i++) w[i] *= env(i / RATE);
  return w;
}
/** Saturation: gives low sounds the overtones that small speakers can play. */
export function drive(w: Wave, amount: number) {
  const norm = 1 / Math.tanh(amount);
  for (let i = 0; i < w.length; i++) w[i] = Math.tanh(w[i] * amount) * norm;
  return w;
}

/** Mixes layers `[wave, gain, start]` into one wave. */
export function mix(time: number, ...layers: [wave: Wave, gain: number, at?: number][]): Wave {
  const out = new Float32Array(Math.ceil(time * RATE));
  for (const [w, gain, at = 0] of layers) {
    const from = Math.round(at * RATE);
    const n = Math.min(w.length, out.length - from);
    for (let i = 0; i < n; i++) out[from + i] += w[i] * gain;
  }
  return out;
}

/** State variable filter whose cutoff may move. */
export function filter(w: Wave, type: "low" | "band" | "high", cutoff: Curve | number, q = 0.7): Wave {
  const at = curve(cutoff);
  const k = 1 / q;
  let s1 = 0;
  let s2 = 0;
  let g = 0;
  let a = 0;
  for (let i = 0; i < w.length; i++) {
    if (i % 16 === 0) {
      g = Math.tan((Math.PI * Math.min(RATE * 0.45, Math.max(15, at(i / RATE)))) / RATE);
      a = 1 / (1 + g * (g + k));
    }
    const v3 = w[i] - s2;
    const v1 = a * s1 + g * a * v3;
    const v2 = s2 + g * v1;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    w[i] = type === "low" ? v2 : type === "band" ? v1 * k : w[i] - k * v1 - v2;
  }
  return w;
}

export const noise = (time: number, r: Chance) => make(time, () => r() * 2 - 1);

/** Sine that may glide: the body of every impact. */
export function sine(time: number, freq: Curve | number): Wave {
  const f = curve(freq);
  let p = 0;
  return make(time, (t) => {
    p += f(t) / RATE;
    return Math.sin(p * 2 * Math.PI);
  });
}

/** Sawtooth without harsh aliasing. */
export function saw(time: number, freq: Curve | number, start = 0): Wave {
  const f = curve(freq);
  let p = start;
  return make(time, (t) => {
    const d = f(t) / RATE;
    p = (p + d) % 1;
    const edge = p < d ? (p / d) * (2 - p / d) - 1 : p > 1 - d ? ((p - 1) / d) * ((p - 1) / d + 2) + 1 : 0;
    return p * 2 - 1 - edge;
  });
}

/** One sine bending another: electric and metallic tones. */
export function fm(time: number, freq: Curve | number, ratio: number, depth: Curve | number): Wave {
  const f = curve(freq);
  const d = curve(depth);
  let a = 0;
  let b = 0;
  return make(time, (t) => {
    const step = (f(t) / RATE) * 2 * Math.PI;
    a += step;
    b += step * ratio;
    return Math.sin(a + Math.sin(b) * d(t));
  });
}

/** Overtones that make a struck body sound like steel, a tube, a crystal or stone. */
export const BODY = {
  steel: [1, 1.51, 2.27, 3.14, 4.21, 5.43, 6.8],
  tube: [1, 2.03, 2.96, 4.4],
  crystal: [1, 1.73, 2.41, 3.62, 5.1],
  stone: [1, 1.37, 1.92, 2.7],
};
/** A struck body: damped sines, the higher the shorter. */
export function ring(time: number, base: number, body: number[], fall: number, r: Chance): Wave {
  const out = new Float32Array(Math.ceil(time * RATE));
  body.forEach((ratio, n) => {
    const f = base * ratio * (0.985 + r() * 0.03);
    if (f > RATE * 0.4) return;
    const damp = Math.exp(-(1 + n * 0.45) / (fall * RATE));
    const w = (2 * Math.PI * f) / RATE;
    const c = 2 * damp * Math.cos(w);
    let y1 = Math.sin(w) * (0.6 + r() * 0.6) / (1 + n * 0.35);
    let y2 = 0;
    for (let i = 0; i < out.length; i++) {
      out[i] += y1;
      const y = c * y1 - damp * damp * y2;
      y2 = y1;
      y1 = y;
    }
  });
  return out;
}

/** Many tiny strikes at random moments: sparks, splinters, breaking shell. `rate` is strikes per second. */
export function grains(time: number, rate: Curve | number, from: number, to: number, fall: number, r: Chance): Wave {
  const out = new Float32Array(Math.ceil(time * RATE));
  const at = curve(rate);
  for (let t = 0; t < time; ) {
    const now = at(t);
    if (now < 1) break;
    const w = (2 * Math.PI * from * (to / from) ** r()) / RATE;
    const damp = Math.exp(-1 / (fall * (0.5 + r()) * RATE));
    const c = 2 * damp * Math.cos(w);
    let y1 = Math.sin(w) * (0.25 + r() * 0.75) * (r() < 0.5 ? -1 : 1);
    let y2 = 0;
    const start = Math.floor(t * RATE);
    const end = Math.min(out.length, start + Math.ceil(fall * 9 * RATE));
    for (let i = start; i < end; i++) {
      out[i] += y1;
      const y = c * y1 - damp * damp * y2;
      y2 = y1;
      y1 = y;
    }
    t += -Math.log(1 - r()) / now;
  }
  return out;
}

/** Bubbles: short sines whose pitch rises as they burst. */
export function bubbles(time: number, count: number, from: number, to: number, r: Chance): Wave {
  const layers: [Wave, number, number][] = [];
  for (let i = 0; i < count; i++) {
    const f = from * (to / from) ** r();
    const length = 0.03 + r() * 0.05;
    layers.push([shape(sine(length, (t) => f * (1 + (t / length) * 0.9)), (t) => Math.sin((t / length) * Math.PI) ** 2), 0.4 + r() * 0.6, r() * Math.max(0, time - length)]);
  }
  return mix(time, ...layers);
}

/** A throat: detuned rough voices through the resonances of a mouth. */
export function growl(time: number, pitch: Curve, mouth: number[], rough: number, r: Chance): Wave {
  const drift = filter(noise(time, r), "low", 9);
  let peak = 1e-6;
  for (const v of drift) peak = Math.max(peak, Math.abs(v));
  const wobble = (t: number) => 1 + (drift[Math.min(drift.length - 1, Math.floor(t * RATE))] / peak) * 0.13;
  const voices = [0.5, 0.985, 1, 1.02, 1.49].map((d): [Wave, number] => [saw(time, (t) => pitch(t) * d * wobble(t), r()), d === 0.5 ? 0.5 : 0.35]);
  const raw = mix(time, ...voices, [noise(time, r), 0.25]);
  let p = 0;
  for (let i = 0; i < raw.length; i++) {
    p += (rough * wobble(i / RATE)) / RATE;
    raw[i] *= 0.45 + 0.55 * Math.abs(Math.sin(p * Math.PI));
  }
  return drive(mix(time, [filter(raw.slice(), "low", mouth[0] * 0.8), 0.7], ...mouth.map((f, i): [Wave, number] => [filter(raw.slice(), "band", f, 4), 1.5 / (1 + i * 0.4)])), 2.2);
}

/** Loudest tenth of a second, without the lowest bass that hardly adds to loudness. */
export function loudness(w: Wave): number {
  const x = filter(w.slice(), "high", 120);
  const n = Math.round(RATE * 0.05);
  let best = 0;
  for (let i = 0; i < x.length; i += n) {
    let sum = 0;
    for (let j = i; j < Math.min(x.length, i + n * 2); j++) sum += x[j] * x[j];
    best = Math.max(best, Math.sqrt(sum / (n * 2)));
  }
  return best;
}

/** Equal loudness, no hum below hearing, no click at the end. */
export function finish(w: Wave, top = 9000): Wave {
  filter(w, "high", 28);
  filter(w, "low", top);
  const gain = 0.2 / Math.max(1e-6, loudness(w));
  const fade = Math.min(w.length / 3, RATE * 0.12);
  for (let i = 0; i < w.length; i++) {
    const v = w[i] * gain;
    // Rounds off peaks instead of cutting them.
    w[i] = (Math.abs(v) < 0.6 ? v : Math.sign(v) * (0.6 + 0.38 * Math.tanh((Math.abs(v) - 0.6) / 0.38))) * Math.min(1, (w.length - 1 - i) / fade);
  }
  return w;
}

/** The same sound for another sample rate; the gain keeps an echo equally strong. */
export function resample(w: Wave, rate: number): Wave {
  const step = RATE / rate;
  const out = new Float32Array(Math.floor(w.length / step));
  for (let i = 0; i < out.length; i++) {
    const at = i * step;
    const j = Math.floor(at);
    out[i] = (w[j] + ((w[j + 1] ?? 0) - w[j]) * (at - j)) * step;
  }
  return out;
}

/** Echo of a wide dark valley: a few early reflections, then a tail that loses its treble first. */
export function space(time: number, seed: number): [Wave, Wave] {
  const side = (s: number) => {
    const r = chance(s);
    const tail = shape(filter(noise(time, r), "low", glide(5200, 500, time * 0.22)), (t) => (t < 0.018 ? 0 : Math.exp(-(t - 0.018) / (time * 0.2))));
    for (let k = 0; k < 9; k++) tail[Math.floor((0.009 + r() * 0.07) * RATE)] += (r() < 0.5 ? -1 : 1) * (0.9 - k * 0.07);
    filter(tail, "high", 90);
    let sum = 0;
    for (const v of tail) sum += v * v;
    const gain = 1 / Math.sqrt(sum);
    return tail.map((v) => v * gain);
  };
  return [side(seed), side(seed + 1)];
}
