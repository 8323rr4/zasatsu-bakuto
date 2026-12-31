'use strict';

// The song of the 4:11 round, written for this project: 160 bars at 153 beats
// a minute, which is 250.98 seconds. In the manga the round lasts exactly as
// long as a song, so this one starts with the jackpot, opens up when Hakari
// calls for the music (bar 5), and its last chord is the end of the round.
// No melody, sample or recording from the series or from any machine.

const { SR, hz, dice, Tape, pluck, hold, sine, saw, supersaw, pulse, fm, struck, bell, noise, filter, shape, drive, room, pingpong, limit, glue } = require('./dsp');

const BPM = 153;
const BEAT = 60 / BPM;
const STEP = BEAT / 4;
const BAR = BEAT * 4;
const BARS = 160;

// Chords: the bass note and three voices above it.
const A = [45, 61, 64, 69]; const B = [47, 63, 66, 71]; const Gsm = [44, 63, 66, 71]; const Csm = [49, 61, 64, 68];
const E = [40, 64, 68, 71]; const EGs = [44, 64, 68, 71]; const BDs = [51, 63, 66, 71]; const Fsm = [42, 61, 66, 69]; const Bsus = [47, 64, 66, 71];

// Melodies, bar by bar: [sixteenth, length in sixteenths, note].
const HOOK = [
  [[0, 2, 76], [3, 1, 76], [4, 2, 73], [6, 2, 76], [8, 2, 78], [10, 2, 76], [12, 2, 73], [14, 2, 71]],
  [[0, 2, 78], [3, 1, 78], [4, 2, 75], [6, 2, 78], [8, 4, 80], [12, 4, 78]],
  [[0, 2, 75], [3, 1, 75], [4, 2, 71], [6, 2, 75], [8, 2, 76], [10, 2, 75], [12, 2, 71], [14, 2, 68]],
  [[0, 6, 76], [6, 2, 75], [8, 8, 73]],
  [[0, 2, 76], [3, 1, 76], [4, 2, 73], [6, 2, 76], [8, 2, 78], [10, 2, 76], [12, 2, 73], [14, 2, 71]],
  [[0, 2, 78], [3, 1, 78], [4, 2, 80], [6, 2, 81], [8, 4, 83], [12, 4, 81]],
  [[0, 6, 80], [6, 2, 76], [8, 4, 73], [12, 4, 75]],
  [[0, 10, 76]],
];
const HOOK_CHORDS = [A, B, Gsm, Csm, A, B, Csm, Csm];
const VERSE = [
  [[2, 2, 68], [4, 2, 71], [6, 4, 71], [12, 4, 73]], [[0, 6, 71], [8, 2, 66], [10, 2, 68], [12, 4, 69]],
  [[0, 6, 68], [8, 2, 64], [10, 2, 68], [12, 4, 71]], [[0, 4, 71], [4, 4, 68], [8, 7, 66]],
  [[2, 2, 64], [4, 2, 69], [6, 4, 69], [12, 4, 71]], [[0, 6, 68], [8, 2, 64], [10, 2, 68], [12, 4, 71]],
  [[0, 4, 69], [4, 4, 68], [8, 4, 66], [12, 4, 64]], [[0, 10, 66]],
  [[2, 2, 68], [4, 2, 71], [6, 4, 71], [12, 4, 73]], [[0, 6, 71], [8, 2, 66], [10, 2, 68], [12, 4, 69]],
  [[0, 6, 68], [8, 2, 64], [10, 2, 68], [12, 4, 71]], [[0, 4, 71], [4, 4, 75], [8, 7, 71]],
  [[0, 4, 73], [4, 2, 71], [6, 4, 69], [12, 4, 73]], [[0, 6, 71], [8, 2, 68], [10, 2, 71], [12, 4, 76]],
  [[0, 4, 73], [4, 4, 71], [8, 4, 69], [12, 4, 68]], [[0, 4, 66], [4, 4, 68], [8, 4, 69], [12, 4, 71]],
];
const VERSE_CHORDS = [E, BDs, Csm, Gsm, A, EGs, Fsm, B, E, BDs, Csm, Gsm, A, EGs, Fsm, B];
const RISE = [
  [[0, 3, 69], [3, 3, 69], [6, 2, 71], [8, 7, 73]], [[0, 3, 71], [3, 3, 71], [6, 2, 73], [8, 7, 75]],
  [[0, 3, 73], [3, 3, 73], [6, 2, 75], [8, 7, 76]], [[0, 6, 78], [6, 2, 76], [8, 7, 75]],
  [[0, 2, 69], [2, 2, 73], [4, 4, 78], [8, 4, 76], [12, 4, 73]], [[0, 2, 71], [2, 2, 75], [4, 4, 80], [8, 4, 78], [12, 4, 75]],
  [[0, 2, 73], [2, 2, 76], [4, 4, 81], [8, 4, 80], [12, 4, 76]], [[0, 9, 78], [12, 2, 71], [14, 2, 73]],
];
const RISE_CHORDS = [Fsm, Gsm, A, B, Fsm, Gsm, A, B];
const CHORUS = [
  [[0, 3, 76], [3, 3, 76], [6, 2, 78], [8, 6, 80], [14, 2, 78]], [[0, 6, 78], [6, 2, 76], [8, 4, 75], [12, 4, 71]],
  [[0, 3, 75], [3, 3, 75], [6, 2, 76], [8, 4, 78], [12, 4, 75]], [[0, 10, 73], [12, 2, 71], [14, 2, 73]],
  [[0, 3, 76], [3, 3, 76], [6, 2, 78], [8, 4, 80], [12, 4, 81]], [[0, 6, 83], [6, 2, 81], [8, 4, 80], [12, 4, 78]],
  [[0, 12, 80], [12, 2, 78], [14, 2, 76]], [[0, 8, 76], [12, 2, 80], [14, 2, 81]],
  [[0, 3, 83], [3, 3, 81], [6, 2, 80], [8, 4, 81], [12, 4, 76]], [[0, 3, 81], [3, 3, 80], [6, 2, 78], [8, 4, 80], [12, 4, 75]],
  [[0, 3, 80], [3, 3, 78], [6, 2, 75], [8, 4, 71], [12, 4, 75]], [[0, 8, 76], [8, 2, 75], [10, 6, 73]],
  [[0, 3, 73], [3, 3, 76], [6, 2, 78], [8, 8, 81]], [[0, 3, 83], [3, 3, 81], [6, 2, 80], [8, 4, 78], [12, 4, 80]],
  [[0, 6, 76], [6, 2, 78], [8, 4, 80], [12, 4, 83]], [[0, 11, 78], [12, 2, 71], [14, 2, 73]],
];
const CHORUS_CHORDS = [A, B, Gsm, Csm, A, B, E, E, A, B, Gsm, Csm, Fsm, Gsm, A, B];
const BRIDGE = [
  [[0, 8, 68], [8, 8, 73]], [[0, 12, 76], [12, 4, 75]], [[0, 12, 71], [12, 4, 73]], [[0, 8, 75], [8, 8, 78]],
  [[0, 8, 76], [8, 8, 80]], [[0, 8, 81], [8, 4, 80], [12, 4, 76]], [[0, 4, 78], [4, 4, 80], [8, 8, 76]], [[0, 15, 78]],
  [[0, 8, 69], [8, 8, 73]], [[0, 8, 71], [8, 8, 75]], [[0, 8, 73], [8, 8, 76]], [[0, 8, 78], [8, 8, 76]],
  [[0, 12, 81], [12, 4, 80]], [[0, 8, 80], [8, 8, 78]], [[0, 8, 76], [8, 8, 73]], [[0, 15, 75]],
];
const BRIDGE_CHORDS = [Csm, A, E, B, Csm, A, E, B, Fsm, Gsm, A, A, Fsm, Gsm, A, B];
const LIFT = [[], [], [], [], [[0, 4, 73], [4, 4, 76], [8, 8, 80]], [[0, 4, 75], [4, 4, 78], [8, 8, 83]], [[0, 12, 81], [12, 4, 80]], [[0, 9, 78], [12, 2, 71], [14, 2, 73]]];
const LIFT_CHORDS = [A, A, B, B, A, Gsm, Fsm, Bsus];

// The song: [part, chords, melody, what plays].
const SONG = [
  { bars: 4, chords: [E, E, Bsus, B], tune: [], feel: 'open' },
  { bars: 8, chords: HOOK_CHORDS, tune: HOOK, feel: 'hook' },
  { bars: 16, chords: VERSE_CHORDS, tune: VERSE, feel: 'verse' },
  { bars: 8, chords: RISE_CHORDS, tune: RISE, feel: 'rise' },
  { bars: 16, chords: CHORUS_CHORDS, tune: CHORUS, feel: 'chorus' },
  { bars: 8, chords: HOOK_CHORDS, tune: HOOK, feel: 'hook' },
  { bars: 16, chords: VERSE_CHORDS, tune: VERSE, feel: 'verse', more: true },
  { bars: 8, chords: RISE_CHORDS, tune: RISE, feel: 'rise' },
  { bars: 16, chords: CHORUS_CHORDS, tune: CHORUS, feel: 'chorus', more: true },
  { bars: 16, chords: BRIDGE_CHORDS, tune: BRIDGE, feel: 'bridge' },
  { bars: 8, chords: LIFT_CHORDS, tune: LIFT, feel: 'lift' },
  { bars: 16, chords: CHORUS_CHORDS, tune: CHORUS, feel: 'chorus', more: true },
  { bars: 16, chords: CHORUS_CHORDS, tune: CHORUS, feel: 'chorus', more: true, last: true },
  { bars: 4, chords: [A, B, E, E], tune: [HOOK[4], HOOK[5], [[0, 14, 88]], []], feel: 'end' },
];

// A third below, inside E major.
const SCALE = [4, 6, 8, 9, 11, 1, 3];
const third = (m) => {
  const steps = [...Array(12)].map((_, i) => m - i).filter((n) => SCALE.includes(((n % 12) + 12) % 12));
  return steps[2];
};

function render() {
  const random = dice(411);
  const LEN = BARS * BAR;
  const drums = new Tape(LEN);
  const bass = new Tape(LEN);
  const band = new Tape(LEN);
  const lead = new Tape(LEN);
  const air = new Tape(LEN); // goes to the hall and to the echoes as well
  const kicks = [];

  // ---- The kit, struck once and used all along. ----
  const kick = drive(sine(0.26, (t) => 50 + 150 * Math.exp(-t / 0.018) + 40 * Math.exp(-t / 0.07), pluck(0.001, 0.085)), 1.8);
  const click = filter(shape(noise(0.01, random), pluck(0.0003, 0.0015)), 'low', 5200);
  const snares = [0, 1, 2].map(() => {
    const t = new Tape(0.32);
    t.add(sine(0.2, (x) => 186 + 60 * Math.exp(-x / 0.012), pluck(0.001, 0.045)), 0, 0.55);
    t.add(sine(0.12, 331, pluck(0.001, 0.025)), 0, 0.25);
    t.add({ l: filter(shape(noise(0.3, random), pluck(0.001, 0.07)), 'band', 3000, 0.5), r: filter(shape(noise(0.3, random), pluck(0.001, 0.07)), 'band', 3300, 0.5) }, 0, 0.8);
    return t;
  });
  const metal = (fade, len) => filter(filter(shape(struck(len, [3110, 4170, 5230, 6410, 7310, 8730, 9870].map((f) => [f * (0.99 + random() * 0.02), 0.4, len]), { random }).map((x) => x * 0.35 + (random() * 2 - 1) * 0.5), pluck(0.0008, fade)), 'high', 6200), 'low', 12000);
  const hats = [0, 1, 2, 3].map(() => metal(0.018, 0.09));
  const open = metal(0.09, 0.4);
  const crash = () => ({ l: filter(filter(shape(noise(2.6, random), pluck(0.002, 0.6)), 'high', 3400), 'low', 9800), r: filter(filter(shape(noise(2.6, random), pluck(0.002, 0.6)), 'high', 3400), 'low', 9800) });
  const crashes = [crash(), crash()];
  const tom = (f) => drive(sine(0.4, (t) => f * (1 + 0.6 * Math.exp(-t / 0.03)), pluck(0.001, 0.1)), 1.6);
  const toms = [165, 131, 98].map(tom);

  const kickAt = (t, g = 1) => { drums.add(kick, t, 0.62 * g).add(click, t, 0.2 * g); kicks.push([t, g]); };
  const snareAt = (t, g = 1) => { const s = snares[Math.floor(random() * 3)]; drums.add(s, t, 0.5 * g); air.add(s, t, 0.1 * g); };
  const hatAt = (t, g = 1) => drums.add(hats[Math.floor(random() * 4)], t, 0.62 * g * (0.85 + random() * 0.3), 0.28);

  // ---- Instruments ----
  const cache = new Map();
  const once = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };
  const bassNote = (t, m, len, g = 1) => bass.add(once(`b${m}|${len}`, () => {
    const s = len * STEP * 0.92;
    const x = filter(saw(s + 0.03, hz(m), hold(0.003, s, 0.025)), 'low', (q) => 260 + 1500 * Math.exp(-q / 0.07), 1.1);
    const sub = sine(s + 0.03, hz(m), hold(0.004, s, 0.025));
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh((x[i] * 0.8 + sub[i] * 0.55) * 1.7) * 0.6;
    return x;
  }), t, 0.42 * g);
  // A wall of saws. `len` in sixteenths.
  const wall = (t, notes, len, g, bright) => notes.forEach((m, i) => band.add(once(`w${m}|${len}|${bright}`, () => {
    const s = len * STEP * 0.96;
    return filter(filter(supersaw(s + 0.08, hz(m), hold(0.006, s, 0.07), { voices: 7, cents: 13, random }), 'low', (q) => bright * (0.55 + 0.45 * Math.exp(-q / 0.18)), 0.7), 'high', 190);
  }), t, 0.115 * g, (i - 1) * 0.25));
  // Muted guitar: fifths through an amplifier.
  const chug = (t, m, len, g) => band.add(once(`g${m}|${len}`, () => {
    const s = len * STEP * 0.8;
    const amp = (detune) => {
      const env = (q) => hold(0.002, s, 0.03)(q) * (len > 3 ? 1 : Math.exp(-q / 0.16));
      const mix = saw(s + 0.04, hz(m) * detune, env, random());
      const fifth = saw(s + 0.04, hz(m + 7) * detune, env, random());
      const oct = saw(s + 0.04, hz(m + 12) * detune, env, random());
      for (let i = 0; i < mix.length; i++) mix[i] = Math.tanh((mix[i] + fifth[i] * 0.8 + oct[i] * 0.5) * 3.2);
      return filter(filter(filter(mix, 'low', 4200, 0.8), 'low', 5200, 0.7), 'high', 130, 0.8);
    };
    return { l: amp(1.003), r: amp(0.997) };
  }), t, 0.13 * g);
  const pad = (t, notes, bars, g) => notes.forEach((m, i) => air.add(once(`p${m}|${bars}`, () => filter(supersaw(bars * BAR + 0.5, hz(m), (q) => Math.min(1, q / 0.4) * Math.min(1, Math.max(0, bars * BAR + 0.5 - q) / 0.5), { voices: 5, cents: 17, random }), 'low', 1500, 0.6)), t, 0.075 * g, (i - 1) * 0.5));
  const piano = (t, m, len, g, pan = 0) => air.add(once(`k${m}|${len}`, () => {
    const d = Math.min(1.1, 0.25 + len * STEP * 0.7);
    const x = fm(d * 4, hz(m), 1, (q) => 1.1 * Math.exp(-q / (d * 0.35)), pluck(0.003, d));
    const tine = fm(d * 2, hz(m), 14, (q) => 0.35 * Math.exp(-q / 0.05), pluck(0.002, d * 0.25));
    for (let i = 0; i < tine.length; i++) x[i] = x[i] * 0.8 + tine[i] * 0.16;
    return x;
  }), t, 0.2 * g, pan);
  const sparkle = (t, m, g, pan) => air.add(once(`s${m}`, () => bell(hz(m), 0.2, 0.5, random)), t, 0.085 * g, pan);

  // The singer. Three voices of synthesiser over one another; vibrato comes in
  // late, as it does when someone holds a note, and close notes slide.
  const voice = (tape, notes, start, { bright = 3200, body = 1, saws = 1, octave = 0, g = 1, pan = 0 } = {}) => {
    let before = null;
    for (const [s, len, m] of notes) {
      const t = start + s * STEP;
      const dur = len * STEP * 0.94;
      const slide = before && t - before.end < 0.05 && Math.abs(before.m - m) <= 5 ? before.m - m : 0;
      const f = (q) => hz(m + slide * Math.exp(-q / 0.018)) * (1 + 0.0055 * Math.min(1, Math.max(0, q - 0.16) / 0.2) * Math.sin(2 * Math.PI * 5.7 * q));
      const env = (q) => hold(0.012, dur, 0.06)(q) * (0.78 + 0.22 * Math.exp(-q / 0.12));
      const total = dur + 0.07;
      if (saws) {
        const x = filter(supersaw(total, f, env, { voices: 3, cents: 7, random }), 'low', (q) => bright * (0.7 + 0.6 * Math.exp(-q / 0.1)), 0.9);
        tape.add(x, t, 0.2 * saws * g, pan);
      }
      if (body) tape.add(filter(pulse(total, f, env, 0.3), 'low', 2600, 0.8), t, 0.12 * body * g, pan).add(sine(total, f, env), t, 0.06 * body * g, pan);
      if (octave) tape.add(sine(total, (q) => f(q) * 2, env), t, 0.05 * octave * g, pan);
      before = { m, end: t + len * STEP };
    }
  };

  // ---- The arrangement ----
  let bar = 0;
  for (const part of SONG) {
    const { feel } = part;
    for (let b = 0; b < part.bars; b++, bar++) {
      const t0 = bar * BAR;
      const at = (s) => t0 + s * STEP;
      const chord = part.chords[b % part.chords.length];
      const [root, ...top] = chord;
      const tune = part.tune[b] || [];
      const end = b === part.bars - 1;
      const eight = b % 8 === 7;

      if (feel === 'open') {
        // Under the fanfare: the floor hums, and the last bar climbs.
        pad(at(0), [52, 59, 64], 1, 0.5 + b * 0.25);
        if (b < 3) for (let s = 0; s < 16; s += 2) sparkle(at(s), [76, 83, 80, 88][(s / 2) % 4], 0.35 + b * 0.25, s % 4 ? 0.5 : -0.5);
        if (b === 2) for (let s = 0; s < 16; s += 4) { kickAt(at(s), 0.6); }
        if (b === 3) {
          for (let s = 0; s < 13; s += s < 8 ? 2 : 1) snareAt(at(s), 0.25 + s * 0.045);
          for (let s = 0; s < 12; s += 4) kickAt(at(s), 0.7);
          const up = filter(shape(noise(BAR * 0.86, random), (q) => (q / (BAR * 0.86)) ** 2.2), 'band', (q) => 700 * 9 ** (q / BAR), 1.2);
          drums.add(up, at(0), 0.22);
        }
        continue;
      }
      if (feel === 'end') {
        if (b === 0) drums.add(crashes[0], at(0), 0.16);
        if (b < 2) {
          for (let s = 0; s < 16; s += 4) kickAt(at(s));
          for (const s of [4, 12]) snareAt(at(s));
          if (b === 1) [8, 10, 12, 13, 14, 15].forEach((s, i) => drums.add(toms[Math.floor(i / 2)], at(s), 0.4, 0.4 - i * 0.16));
          for (let s = 0; s < 16; s += 2) bassNote(at(s), root + (s % 4 ? 12 : 0), 2);
          wall(at(0), top, 16, 1, 5200);
          voice(lead, tune, t0, { octave: 1 });
        } else if (b === 2) {
          // The last chord, and the hall answers.
          kickAt(at(0), 1.1); snareAt(at(0), 1); drums.add(crashes[1], at(0), 0.26);
          bassNote(at(0), 40, 16); wall(at(0), [64, 68, 71], 16, 1.25, 5600); wall(at(0), [52, 59, 76], 16, 0.9, 4200);
          [76, 80, 83, 88, 92, 95, 100].forEach((m, i) => sparkle(at(i), m, 1.3, Math.sin(i * 2)));
          voice(lead, tune, t0, { octave: 1, g: 0.8 });
        }
        continue;
      }

      const quiet = feel === 'verse' || feel === 'bridge';
      const full = feel === 'chorus' || feel === 'hook';

      // Drums
      if (b === 0) drums.add(crashes[bar % 2], at(0), full ? 0.2 : 0.11, 0.2);
      if (full && b === 8) drums.add(crashes[1], at(0), 0.14, -0.2);
      if (feel === 'bridge') {
        if (b >= 8) { kickAt(at(0), 0.7); snareAt(at(8), 0.55); for (let s = 0; s < 16; s += 4) hatAt(at(s), 0.5); }
      } else if (feel === 'lift') {
        for (let s = 0; s < 16; s += 4) kickAt(at(s), 0.55 + b * 0.05);
        const every = b < 4 ? 4 : b < 6 ? 2 : 1;
        for (let s = 0; s < (end ? 12 : 16); s += every) snareAt(at(s), 0.2 + (b * 16 + s) / 220);
        if (b >= 4 && b < 8) {
          const from = (b - 4) / 4;
          drums.add(filter(shape(noise(BAR, random), (q) => (from + q / BAR / 4) ** 2 * (end && q > BAR * 0.75 ? 0 : 1)), 'band', (q) => 600 * 10 ** (from + q / BAR / 4), 1.1), at(0), 0.26);
        }
      } else {
        for (let s = 0; s < 16; s += 4) kickAt(at(s), quiet ? 0.72 : 1);
        if (full && b % 2) kickAt(at(14), 0.6);
        for (const s of [4, 12]) snareAt(at(s), quiet ? 0.55 : 1);
        for (let s = 0; s < 16; s += quiet ? 2 : 1) if (s % 4 !== 2 || quiet) hatAt(at(s), s % 2 ? 0.35 : 0.7);
        if (full) for (let s = 2; s < 16; s += 4) drums.add(open, at(s), 0.36, 0.28);
        if (eight || end) {
          if (feel === 'rise' && end) for (let s = 8; s < 12; s++) snareAt(at(s), 0.35 + (s - 8) * 0.12);
          else [10, 11, 12, 13, 14, 15].forEach((s, i) => drums.add(toms[Math.floor(i / 2)], at(s), 0.3, 0.4 - i * 0.16));
        }
      }

      // Bass
      if (feel === 'bridge') { if (b >= 4) bassNote(at(0), root, 14, 0.8); }
      else if (feel === 'lift') for (let s = 0; s < (end ? 12 : 16); s += 2) bassNote(at(s), root, 2, 0.8);
      else for (let s = 0; s < 16; s += 2) bassNote(at(s), root + (s % 4 ? 12 : 0), 2, quiet ? 0.7 : 1);

      // Harmony
      if (full) {
        for (const [s, len] of [[0, 3], [3, 3], [6, 4], [10, 2], [12, 4]]) wall(at(s), top, len, feel === 'hook' ? 0.8 : 1, part.last ? 8200 : 6800);
        for (const [s, len] of [[0, 3], [3, 3], [6, 4], [10, 2], [12, 4]]) chug(at(s), root < 44 ? root + 12 : root, len, part.last ? 1.1 : 0.9);
        if (part.more) pad(at(0), top.map((m) => m + 12), 1, 0.6);
      } else if (feel === 'rise') {
        pad(at(0), top, 1, 0.9);
        for (let s = 0; s < 16; s += 2) wall(at(s), top, 1, 0.35 + b * 0.06, 2200 + b * 350);
        if (b >= 4) chug(at(0), root < 44 ? root + 12 : root, 14, 0.6);
      } else if (feel === 'verse') {
        for (const s of [0, 3, 6, 10, 13]) top.forEach((m, i) => piano(at(s), m, 2, s ? 0.4 : 0.55, (i - 1) * 0.35));
        if (part.more || b >= 8) pad(at(0), top, 1, 0.55);
        if (part.more) for (const s of [2, 6, 10, 14]) wall(at(s), top, 1, 0.32, 2000);
      } else if (feel === 'bridge') {
        pad(at(0), top, 1, 1);
        [0, 2, 4, 6, 8, 10, 12, 14].forEach((s, i) => piano(at(s), [root + 12, top[0], top[1], top[2], top[1] + 12, top[2], top[1], top[0]][i], 4, 0.5, Math.sin(i) * 0.4));
      } else if (feel === 'lift') {
        pad(at(0), top, 1, 0.9);
        for (let s = 0; s < (end ? 12 : 16); s += 2) wall(at(s), top, 1, 0.3 + b * 0.07, 1200 + b * 560);
      }

      // Bells going round the chord, on the off beats.
      if (full || (feel === 'rise' && b >= 4)) {
        const round = [top[0] + 12, top[1] + 12, top[2] + 12, top[1] + 24];
        for (let s = 0; s < 16; s++) if (s % 4 !== 0) sparkle(at(s), round[s % 4], part.last ? 0.8 : 0.55, s % 2 ? 0.6 : -0.6);
      }

      // The tune
      if (feel === 'verse') voice(lead, tune, t0, { saws: 0.4, bright: 2900, body: 1.1, g: 0.82 });
      else if (feel === 'rise') voice(lead, tune, t0, { saws: 0.65, bright: 3600, body: 0.95, g: 0.88 });
      else if (feel === 'bridge') for (const [s, len, m] of tune) { piano(at(s), m, len + 4, 1.25); sparkle(at(s), m + 12, 0.9, 0.2); }
      else if (feel === 'lift') voice(lead, tune, t0, { saws: 0.7, bright: 4000, octave: 0.6 });
      else voice(lead, tune, t0, { saws: 1, bright: feel === 'hook' ? 4600 : 5200, octave: part.more ? 1 : 0.5 });
      if (part.more && feel === 'chorus') voice(lead, tune.map(([s, len, m]) => [s, len, third(m)]), t0, { saws: 0.5, body: 0.3, bright: 4200, pan: 0.45, g: 0.75 });
      // Last time round, a second line sings against the first.
      if (part.last) {
        const high = [top[1] + 24, top[2] + 12];
        voice(air, [[0, 8, high[0] > 90 ? high[0] - 12 : high[0]], [8, 8, high[1]]], t0, { saws: 0.45, body: 0.2, bright: 2400, pan: -0.5, g: 0.8 });
      }
    }
  }

  // ---- The mix ----
  // Everything but the drums steps back for a moment at each kick.
  const duck = new Float32Array(drums.n).fill(1);
  for (const [t, g] of kicks) {
    const from = Math.round(t * SR);
    const n = Math.round(0.2 * SR);
    for (let i = 0; i < n && from + i < duck.length; i++) duck[from + i] = Math.min(duck[from + i], 1 - 0.5 * g * Math.min(1, i / 60) * (1 - i / n) ** 1.5);
  }
  const step = (tape, amount) => {
    for (let i = 0; i < tape.n; i++) {
      const d = 1 - (1 - duck[i]) * amount;
      tape.l[i] *= d;
      tape.r[i] *= d;
    }
  };
  step(bass, 1); step(band, 0.8); step(air, 0.6); step(lead, 0.22);

  const mix = new Tape(LEN);
  const send = new Tape(LEN).add(lead, 0, 0.5).add(air, 0, 0.8).add(band, 0, 0.16);
  mix.add(drums).add(bass).add(band).add(lead, 0, 1.12).add(air);
  mix.add(room(send, { seconds: 1.7, size: 1.3, dark: 4600, delay: 0.022 }), 0, 0.3);
  mix.add(pingpong(lead, STEP * 3, 0.34, 2600), 0, 0.26);
  mix.l = filter(mix.l, 'high', 34);
  mix.r = filter(mix.r, 'high', 34);
  // A little more air on top.
  for (const side of ['l', 'r']) {
    const top = filter(mix[side], 'high', 3800, 0.6);
    for (let i = 0; i < mix.n; i++) mix[side][i] += top[i] * 0.55;
  }
  glue(mix, 0.2, 1.7);
  // The last bar rings out to silence.
  const fade = 1.6;
  mix.each((x, t) => (t > LEN - fade ? x * Math.cos(((t - LEN + fade) / fade) * Math.PI * 0.5) ** 1.5 : x));
  let sum = 0;
  for (let i = 0; i < mix.n; i++) sum += mix.l[i] ** 2 + mix.r[i] ** 2;
  const gain = 0.15 / Math.sqrt(sum / mix.n / 2);
  return limit(mix.each((x) => x * gain), 0.82);
}

module.exports = { render, SECONDS: BARS * BAR, SONG };
