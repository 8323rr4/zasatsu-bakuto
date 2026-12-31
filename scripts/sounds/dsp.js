'use strict';

// A small studio in plain JavaScript: oscillators, struck metal, filters, a
// hall and a limiter. scripts/build-sounds.js uses it to render every sound
// of the machine. Nothing here is a recording.

const SR = 48000;
const TAU = Math.PI * 2;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The same dice every time, so the same files come out.
function dice(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A stereo tape.
class Tape {
  constructor(seconds) {
    this.n = Math.ceil(seconds * SR);
    this.l = new Float32Array(this.n);
    this.r = new Float32Array(this.n);
  }

  // Lays a mono or stereo sound down at `at` seconds. pan: -1 left, 1 right.
  add(sound, at = 0, gain = 1, pan = 0) {
    const [l, r] = sound.l ? [sound.l, sound.r] : [sound, sound];
    const a = ((pan + 1) * Math.PI) / 4;
    const gl = gain * Math.cos(a) * Math.SQRT2;
    const gr = gain * Math.sin(a) * Math.SQRT2;
    const from = Math.round(at * SR);
    for (let i = Math.max(0, -from); i < l.length && from + i < this.n; i++) {
      this.l[from + i] += l[i] * gl;
      this.r[from + i] += r[i] * gr;
    }
    return this;
  }

  each(fn) {
    for (let i = 0; i < this.n; i++) {
      this.l[i] = fn(this.l[i], i / SR, 0);
      this.r[i] = fn(this.r[i], i / SR, 1);
    }
    return this;
  }

  reverse() {
    this.l.reverse();
    this.r.reverse();
    return this;
  }

  peak() {
    let p = 0;
    for (let i = 0; i < this.n; i++) p = Math.max(p, Math.abs(this.l[i]), Math.abs(this.r[i]));
    return p;
  }
}

const make = (seconds, fn) => {
  const out = new Float32Array(Math.ceil(seconds * SR));
  for (let i = 0; i < out.length; i++) out[i] = fn(i / SR, i);
  // A sound that stops short clicks: the last few milliseconds let go.
  const soft = Math.min(out.length, 288);
  for (let i = 0; i < soft; i++) out[out.length - 1 - i] *= i / soft;
  return out;
};

// Rises over `a` seconds, then dies away with a time constant of `d`.
const pluck = (a, d) => (t) => (t < a ? 0.5 - 0.5 * Math.cos((Math.PI * t) / a) : Math.exp(-(t - a) / d));
// Rises, holds and lets go: for notes with a length.
const hold = (a, len, rel) => (t) => {
  if (t < a) return 0.5 - 0.5 * Math.cos((Math.PI * t) / a);
  if (t < len) return 1;
  return t < len + rel ? 0.5 + 0.5 * Math.cos((Math.PI * (t - len)) / rel) : 0;
};

// ---- Oscillators. `freq` is a number or a function of time. ----
const at = (v, t) => (typeof v === 'function' ? v(t) : v);

function sine(seconds, freq, env, phase = 0) {
  let p = phase;
  return make(seconds, (t) => {
    p += at(freq, t) / SR;
    return Math.sin(TAU * p) * env(t);
  });
}

// A sawtooth or a pulse without the harsh foldover of a naive one (polyBLEP).
const blep = (p, d) => {
  if (p < d) { const x = p / d; return x + x - x * x - 1; }
  if (p > 1 - d) { const x = (p - 1) / d; return x * x + x + x + 1; }
  return 0;
};
function saw(seconds, freq, env, phase = 0) {
  let p = phase;
  return make(seconds, (t) => {
    const d = at(freq, t) / SR;
    p += d;
    if (p >= 1) p -= 1;
    return (2 * p - 1 - blep(p, d)) * env(t);
  });
}
function pulse(seconds, freq, env, width = 0.5, phase = 0) {
  let p = phase;
  return make(seconds, (t) => {
    const d = at(freq, t) / SR;
    p += d;
    if (p >= 1) p -= 1;
    let q = p + 1 - width;
    if (q >= 1) q -= 1;
    return ((p < width ? 1 : -1) + blep(p, d) - blep(q, d)) * 0.7 * env(t);
  });
}
// Many saws slightly out of tune with each other, spread left to right.
function supersaw(seconds, freq, env, { voices = 7, cents = 14, random = Math.random } = {}) {
  const tape = new Tape(seconds);
  for (let v = 0; v < voices; v++) {
    const k = voices === 1 ? 0 : (v / (voices - 1)) * 2 - 1;
    const f = (t) => at(freq, t) * 2 ** ((k * cents) / 1200);
    tape.add(saw(seconds, f, env, random()), 0, 1 / Math.sqrt(voices), k * 0.8 * (v % 2 ? 1 : -1));
  }
  return tape;
}
// Two-operator FM, the sound of the bells and electric pianos of the 80s, and
// of many machines in the hall.
function fm(seconds, freq, ratio, index, env, { phase = 0 } = {}) {
  let c = phase;
  let m = 0;
  return make(seconds, (t) => {
    const f = at(freq, t);
    c += f / SR;
    m += (f * ratio) / SR;
    return Math.sin(TAU * c + at(index, t) * Math.sin(TAU * m)) * env(t);
  });
}

// ---- Things that are struck. A body rings in several modes at once, and the
// high ones die first: [frequency, level, seconds to fade]. ----
function struck(seconds, modes, { attack = 0.0008, random = Math.random } = {}) {
  const out = new Float32Array(Math.ceil(seconds * SR));
  for (const [f, level, fade] of modes) {
    if (f > SR * 0.42) continue;
    const phase = random() * TAU;
    const w = (TAU * f) / SR;
    const n = Math.min(out.length, Math.ceil(fade * 7 * SR));
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      out[i] += Math.sin(phase + w * i) * level * Math.exp(-t / fade) * Math.min(1, t / attack);
    }
  }
  return out;
}
// A steel ball against glass or a pin: small, quick, never quite in tune.
const steel = (f, size, random) => struck(0.12 * size + 0.03, [
  [f, 1, 0.022 * size], [f * 1.52, 0.55, 0.014 * size], [f * 2.31, 0.32, 0.009 * size], [f * 0.41, 0.35, 0.006],
], { random });
// A tuned bell: the partials of a celesta, soft at the top.
const bell = (f, fade, bright = 1, random = Math.random) => struck(Math.min(4, fade * 6), [
  [f, 1, fade], [f * 1.003, 0.35, fade * 0.9], [f * 2, 0.32 * bright, fade * 0.55], [f * 3.01, 0.2 * bright, fade * 0.3],
  [f * 4.2, 0.12 * bright, fade * 0.14], [f * 6.3, 0.07 * bright, fade * 0.07],
], { attack: 0.002, random });
// The bar of a marimba: round, wooden, short.
const wood = (f, fade, random) => struck(fade * 7, [[f, 1, fade], [f * 3.93, 0.22, fade * 0.28], [f * 9.2, 0.07, fade * 0.1]], { attack: 0.0015, random });
// A sheet of metal: a shutter door, a gate.
const plate = (f, fade, random) => struck(fade * 6, [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.11, 6.67].map((k, i) => [f * k * (1 + (random() - 0.5) * 0.02), 0.8 ** i, fade / (1 + i * 0.35)]), { random });

// ---- Noise and filters ----
const noise = (seconds, random) => make(seconds, () => random() * 2 - 1);

// State-variable filter: 'low', 'band' or 'high', with a cutoff that can move.
function filter(sound, kind, cutoff, q = 0.7) {
  if (sound.l) {
    sound.l = filter(sound.l, kind, cutoff, q);
    sound.r = filter(sound.r, kind, cutoff, q);
    return sound;
  }
  const out = new Float32Array(sound.length);
  let a = 0;
  let b = 0;
  let g = 0;
  const k = 1 / q;
  for (let i = 0; i < sound.length; i++) {
    if (i % 16 === 0) g = Math.tan((Math.PI * clamp(at(cutoff, i / SR), 15, SR * 0.45)) / SR);
    const h = (sound[i] - (g + k) * a - b) / (1 + g * (g + k));
    const band = g * h + a;
    const low = g * band + b;
    a = g * h + band;
    b = g * band + low;
    out[i] = kind === 'low' ? low : kind === 'high' ? h : band * k;
  }
  return out;
}
const shape = (sound, env) => {
  const each = (x) => { for (let i = 0; i < x.length; i++) x[i] *= env(i / SR); };
  if (sound.l) { each(sound.l); each(sound.r); } else each(sound);
  return sound;
};
const drive = (sound, amount) => {
  const k = 1 / Math.tanh(amount);
  const each = (x) => { for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * amount) * k; };
  if (sound.l) { each(sound.l); each(sound.r); } else each(sound);
  return sound;
};

// ---- Space ----
// A room: eight echoes that feed each other (feedback delay network), with
// the highs dying first, as they do between real walls.
function room(input, { seconds = 1.2, dark = 5200, delay = 0.012, size = 1 } = {}) {
  const lines = [1123, 1327, 1571, 1801, 2063, 2311, 2609, 2887].map((n) => Math.round(n * size));
  const N = lines.length;
  const buf = lines.map((n) => new Float32Array(n));
  const pos = new Int32Array(N);
  const low = new Float32Array(N);
  const gain = lines.map((n) => 10 ** ((-3 * n) / SR / seconds));
  const damp = Math.exp((-TAU * dark) / SR);
  const pre = Math.round(delay * SR);
  const out = new Tape(input.n / SR);
  // First the walls close by scatter the sound, or it would ring like a pipe.
  const scatter = (x, turns) => turns.reduce((from, n) => {
    const line = new Float32Array(n);
    let p = 0;
    return from.map((s) => {
      const old = line[p];
      const y = old - 0.62 * s;
      line[p] = s + 0.62 * y;
      p = (p + 1) % n;
      return y;
    });
  }, x);
  input = { n: input.n, l: scatter(input.l, [229, 173, 611, 447]), r: scatter(input.r, [241, 163, 593, 461]) };
  const v = new Float32Array(N);
  for (let i = 0; i < input.n; i++) {
    const inL = i >= pre ? input.l[i - pre] : 0;
    const inR = i >= pre ? input.r[i - pre] : 0;
    let sum = 0;
    for (let j = 0; j < N; j++) {
      const x = buf[j][pos[j]];
      low[j] = x * (1 - damp) + low[j] * damp;
      v[j] = low[j] * gain[j];
      sum += v[j];
    }
    let l = 0;
    let r = 0;
    for (let j = 0; j < N; j++) {
      buf[j][pos[j]] = (j % 2 ? inR : inL) * 0.5 + v[j] - (2 / N) * sum; // Householder: loses nothing, mixes all
      pos[j] = (pos[j] + 1) % lines[j];
      if (j % 2) r += v[j] * (j % 4 === 1 ? 1 : -1);
      else l += v[j] * (j % 4 === 0 ? 1 : -1);
    }
    out.l[i] = l * 0.6;
    out.r[i] = r * 0.6;
  }
  return out;
}
// Echoes that jump from side to side.
function pingpong(input, seconds, feedback, dark = 3500) {
  const n = Math.round(seconds * SR);
  const out = new Tape(input.n / SR);
  const k = Math.exp((-TAU * dark) / SR);
  let a = 0;
  let b = 0;
  for (let i = n; i < input.n; i++) {
    a = (input.l[i - n] * 0.5 + input.r[i - n] * 0.5 + out.r[i - n] * feedback) * (1 - k) + a * k;
    b = out.l[i - n] * feedback * (1 - k) + b * k;
    out.l[i] = a;
    out.r[i] = b;
  }
  return out;
}

// ---- Master ----
// Turns peaks down before they arrive, so nothing clips and nothing crackles.
function limit(tape, ceiling = 0.89, ahead = 0.004, release = 0.09) {
  const look = Math.round(ahead * SR);
  const need = new Float32Array(tape.n);
  for (let i = 0; i < tape.n; i++) need[i] = Math.min(1, ceiling / Math.max(1e-9, Math.abs(tape.l[i]), Math.abs(tape.r[i])));
  const back = Math.exp(-1 / (release * SR));
  const go = 1 - Math.exp(-3 / look);
  let g = 1;
  let want = 1;
  const gains = new Float32Array(tape.n);
  // Smallest gain needed in the next few milliseconds.
  const queue = [];
  let head = 0;
  for (let i = 0; i < tape.n + look; i++) {
    if (i < tape.n) {
      while (queue.length > head && need[queue[queue.length - 1]] >= need[i]) queue.pop();
      queue.push(i);
    }
    const j = i - look;
    if (j < 0) continue;
    while (queue[head] < j) head++;
    want = need[queue[head]];
    g = want < g ? g + (want - g) * go : want + (g - want) * back;
    gains[j] = Math.min(g, need[j]);
  }
  for (let i = 0; i < tape.n; i++) {
    tape.l[i] *= gains[i];
    tape.r[i] *= gains[i];
  }
  return tape;
}
// Glue: a gentle compressor over the whole mix.
function glue(tape, threshold = 0.25, ratio = 2.5, attack = 0.02, release = 0.18) {
  const a = 1 - Math.exp(-1 / (attack * SR));
  const r = 1 - Math.exp(-1 / (release * SR));
  let e = 0;
  for (let i = 0; i < tape.n; i++) {
    const x = Math.sqrt((tape.l[i] ** 2 + tape.r[i] ** 2) / 2);
    e += (x - e) * (x > e ? a : r);
    const g = e > threshold ? (threshold * (e / threshold) ** (1 / ratio)) / e : 1;
    tape.l[i] *= g;
    tape.r[i] *= g;
  }
  return tape;
}

// 32-bit float WAV, for the encoder.
function wav(tape) {
  const data = Buffer.alloc(tape.n * 8);
  for (let i = 0; i < tape.n; i++) {
    data.writeFloatLE(tape.l[i], i * 8);
    data.writeFloatLE(tape.r[i], i * 8 + 4);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(3, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(SR, 24);
  head.writeUInt32LE(SR * 8, 28);
  head.writeUInt16LE(8, 32);
  head.writeUInt16LE(32, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

module.exports = { SR, TAU, hz, clamp, dice, Tape, make, pluck, hold, sine, saw, pulse, supersaw, fm, struck, steel, bell, wood, plate, noise, filter, shape, drive, room, pingpong, limit, glue, wav };
