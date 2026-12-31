'use strict';

// Every effect of the machine. Four rules hold them together:
//   1. One key. All of them, and the music, are in E major, so two that play
//      at once agree with each other.
//   2. Layers. A hot effect has a body below, a tone in the middle and air on
//      top; the hall's speakers and yours lose one of them, never all.
//   3. The rarer, the bigger. What plays at every tool call is a soft tap;
//      what plays once a week may fill the room.
//   4. A room around it. Nothing is dry, nothing is mono.
//
// `level` is how loud the loudest moment is, in dB(A) below full scale.

const { hz, dice, Tape, pluck, hold, sine, supersaw, fm, struck, steel, bell, wood, plate, noise, filter, shape, drive, room, pingpong } = require('./dsp');

const E4 = 64; const Fs4 = 66; const Gs4 = 68; const A4 = 69; const B4 = 71; const Cs5 = 73; const Ds5 = 75;
const E5 = 76; const Fs5 = 78; const Gs5 = 80; const B5 = 83; const Cs6 = 85; const E6 = 88; const Fs6 = 90; const Gs6 = 92; const B6 = 95; const E7 = 100;

// Lays the dry sound in a room. `wet` is how much of the room you hear.
function inRoom(tape, wet, options) {
  const space = room(tape, options);
  return tape.add(space, 0, wet);
}
const fadeOut = (tape, seconds) => tape.each((x, t) => {
  const left = tape.n / 48000 - t;
  return left < seconds ? x * (0.5 - 0.5 * Math.cos((Math.PI * left) / seconds)) : x;
});

// Something heavy: a drop in pitch you feel, and overtones a small speaker
// can still play.
function boom(seconds, from, to, fade) {
  const f = (t) => to + (from - to) * Math.exp(-t / 0.035);
  const body = drive(sine(seconds, f, pluck(0.002, fade)), 3);
  const knock = sine(seconds, (t) => f(t) * 2.6, pluck(0.001, fade * 0.35));
  for (let i = 0; i < body.length; i++) body[i] = body[i] * 0.5 + knock[i] * 0.45;
  return filter(body, 'high', 42, 0.7);
}
// Air rushing by: filtered noise that opens and closes.
function whoosh(seconds, lo, hi, peakAt, random, q = 1.1) {
  const bend = (t) => (t < peakAt ? t / peakAt : Math.max(0, 1 - (t - peakAt) / (seconds - peakAt)));
  const side = () => shape(filter(noise(seconds, random), 'band', (t) => lo * (hi / lo) ** bend(t), q), (t) => bend(t) ** 1.8);
  return { l: side(), r: side() };
}
// Steel balls pouring (じゃらじゃら): hundreds of small knocks, thick at first.
function balls(seconds, perSecond, random, { from = 2300, to = 5200 } = {}) {
  const tape = new Tape(seconds + 0.2);
  const n = Math.round(seconds * perSecond);
  for (let i = 0; i < n; i++) {
    const t = seconds * random() ** 1.25;
    const f = from * (to / from) ** random();
    tape.add(steel(f, 0.5 + random() * 0.8, random), t, 0.12 + 0.35 * random() ** 2, random() * 1.6 - 0.8);
  }
  return { l: filter(tape.l, 'low', 7500), r: filter(tape.r, 'low', 7500) };
}

// キュイン. The pitch shoots up and rings. Not one tone: a tone, its fifth and
// its octave rise together with a metallic edge that melts as they arrive,
// over a soft thump, and the last note goes on ringing in the hall.
function kyuin(tape, at, { to = E6, rise = 0.2, ring = 0.5, bright = 1, gain = 1 } = {}) {
  const top = hz(to);
  const f = (t) => (t < rise ? top * 2 ** (-2.1 * (1 - t / rise) ** 1.6) : top);
  const shine = (t) => (t < rise ? 2.6 * bright : 2.6 * bright * Math.exp(-(t - rise) / 0.09) + 0.12);
  const env = (t) => (t < 0.012 ? (0.45 * t) / 0.012 : t < rise ? 0.45 + 0.55 * (t / rise) : Math.exp(-(t - rise) / ring));
  // The ring trembles, quicker than you can count.
  const beat = (t) => env(t) * (t < rise ? 1 : 0.88 + 0.12 * Math.cos(2 * Math.PI * 13 * (t - rise)));
  const s = rise + ring * 4.5;
  tape.add(fm(s, f, 2, shine, beat), at, 0.34 * gain, -0.25);
  tape.add(fm(s, (t) => f(t) * 1.004, 3, (t) => shine(t) * 0.5, beat), at, 0.26 * gain, 0.3);
  tape.add(sine(s, (t) => f(t) * 0.5, beat), at, 0.32 * gain);
  tape.add(sine(s, (t) => f(t) * 1.4983, (t) => beat(t) * (t < rise ? 0.6 : 1)), at, 0.12 * gain, 0.55);
  tape.add(sine(s, (t) => f(t) * 2.002, (t) => beat(t) * bright * (t < rise ? 0.5 : Math.exp(-(t - rise) / (ring * 0.8)))), at, 0.11 * gain, -0.6);
  tape.add(bell(top, ring * 0.9, 1), at + rise, 0.24 * gain, -0.4);
  tape.add(boom(0.35, 170, 74, 0.07), at + rise - 0.01, 0.26 * gain);
  return tape;
}

// A brass section of synthesisers: the filter opens a moment after the note.
function brass(seconds, notes, random, { open = 3600, rel = 0.12 } = {}) {
  const tape = new Tape(seconds + rel);
  notes.forEach((m, i) => {
    const s = supersaw(seconds + rel, (t) => hz(m) * (1 - 0.012 * Math.exp(-t / 0.03)), hold(0.012, seconds, rel), { voices: 5, cents: 9, random });
    tape.add(filter(s, 'low', (t) => 500 + open * (1 - Math.exp(-t / 0.03)) * (0.45 + 0.55 * Math.exp(-t / 0.35)), 0.8), 0, 0.3, (i / Math.max(1, notes.length - 1) - 0.5) * 0.7);
  });
  return tape;
}
// An electric piano, for what is said quietly.
const keys = (m, fade, bright = 1) => {
  const f = hz(m);
  const a = fm(fade * 5, f, 1, (t) => 0.9 * bright * Math.exp(-t / (fade * 0.5)), pluck(0.004, fade));
  const b = fm(fade * 5, f, 14, (t) => 0.25 * bright * Math.exp(-t / 0.05), pluck(0.002, fade * 0.4));
  for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.8 + b[i] * 0.2;
  return a;
};
const crash = (seconds, random, fade = 0.5) => {
  const one = () => shape(filter(filter(noise(seconds, random), 'high', 3200, 0.7), 'low', 9500), pluck(0.002, fade));
  return { l: one(), r: one() };
};

const EFFECTS = {
  // ---- At every tool call: as short and as soft as a finger on wood. ----
  // The reels turning: a breath, not a rattle.
  reels: {
    level: -46,
    render(random) {
      const tape = new Tape(0.5);
      const s = whoosh(0.46, 500, 1100, 0.1, random, 0.9);
      // The seven symbols going by, felt more than heard.
      tape.add(shape(s, (t) => 0.7 + 0.3 * Math.sin(2 * Math.PI * 19 * t)), 0, 1);
      return fadeOut(tape, 0.1);
    },
  },

  // Reserve ball: glass and steel, higher and brighter as it gets hotter.
  'ball-green': { level: -35, render: (random) => ballSound(random, [B5], 0.1, 0.5) },
  'ball-red': { level: -31, render: (random) => ballSound(random, [E6, B5], 0.16, 0.8) },
  'ball-gold': { level: -22, render: (random) => kyuin(ballSound(random, [E6, Gs6], 0.2, 0.9, 1.9), 0.13, { to: E6, rise: 0.17, ring: 0.3 }) },
  'ball-rainbow': { level: -20, render: (random) => rainbow(ballSound(random, [E6, Gs6, B6], 0.24, 1, 2.6), 0.16, random) },

  // シャッター: it slides, and it lands.
  'door-green': { level: -34, render: (random) => doorSound(random, 0.55, 0.9) },
  'door-red': { level: -30, render: (random) => doorSound(random, 0.8, 1) },
  'door-gold': { level: -22, render: (random) => kyuin(doorSound(random, 0.9, 2.1), 0.34, { to: E6, rise: 0.17, ring: 0.32 }) },
  'door-rainbow': { level: -20, render: (random) => rainbow(doorSound(random, 1, 2.8), 0.34, random) },

  // ---- Now and then ----
  // リーチ: everything stops, the pitch flies up, the band hits the chord.
  riichi: {
    level: -20,
    render(random) {
      const tape = new Tape(2.6);
      kyuin(tape, 0, { to: B5, rise: 0.19, ring: 0.34, bright: 0.9 });
      tape.add(brass(0.42, [E4 - 12, B4 - 12, E4, Gs4, B4], random, { open: 2800, rel: 0.4 }), 0.36, 0.55);
      tape.add(boom(0.7, 210, 62, 0.16), 0.36, 0.6);
      tape.add(crash(1.2, random, 0.25), 0.36, 0.1);
      return fadeOut(inRoom(tape, 0.34, { seconds: 1.3, size: 1.1 }), 0.5);
    },
  },
  // The wait: a heart, not an alarm. Two knocks, with enough above 100 Hz for
  // a laptop to play them.
  tension: {
    level: -36,
    render(random) {
      const tape = new Tape(0.85);
      const knock = (g) => {
        const b = filter(drive(sine(0.3, (t) => 78 + 80 * Math.exp(-t / 0.022), (t) => 0.85 * pluck(0.004, 0.06)(t)), 5), 'low', 520);
        return b.map((x) => x * g);
      };
      tape.add(knock(1), 0, 0.8).add(knock(0.66), 0.21, 0.8);
      tape.add(filter(noise(0.05, random), 'low', 500), 0, 0.06);
      return fadeOut(inRoom(tape, 0.16, { seconds: 0.7, dark: 1500 }), 0.2);
    },
  },
  // Cut-in: a blade of air and a blow.
  cutin: {
    level: -23,
    render(random) {
      const tape = new Tape(1.4);
      tape.add(whoosh(0.34, 700, 4200, 0.24, random), 0, 0.8);
      tape.add(boom(0.6, 230, 66, 0.13), 0.25, 0.6);
      tape.add(plate(hz(E4), 0.14, random), 0.25, 0.2);
      tape.add(brass(0.16, [E4 - 12, B4 - 12, Fs4], random, { open: 2600, rel: 0.25 }), 0.25, 0.5);
      return fadeOut(inRoom(tape, 0.3, { seconds: 1.1 }), 0.3);
    },
  },
  // 群予告: a train goes by. Two notes of a horn, and the wheels over the joints.
  swarm: {
    level: -26,
    render(random) {
      const tape = new Tape(2.3);
      const by = (t) => Math.exp(-(((t - 0.85) / 0.45) ** 2));
      const bend = (m) => (t) => hz(m) * (1 - 0.028 * Math.tanh((t - 0.85) * 4));
      for (const [m, g] of [[E4, 1], [Gs4, 0.9], [Cs5, 0.55]]) tape.add(filter(supersaw(1.9, bend(m), by, { voices: 3, cents: 6, random }), 'low', 1900), 0, 0.2 * g);
      tape.add(shape(whoosh(1.9, 300, 900, 0.85, random, 0.8), by), 0, 0.45);
      for (const t of [0.3, 0.4, 0.75, 0.85, 1.2, 1.3]) tape.add(boom(0.2, 160, 80, 0.04), t, 0.35 * by(t) + 0.1, (t - 0.85) * 1.1);
      return fadeOut(inRoom(tape, 0.25, { seconds: 1 }), 0.3);
    },
  },
  // 疑似連: one more hit for each time the sequence came back.
  'consec-2': { level: -23, render: (random) => consecSound(random, 2) },
  'consec-3': { level: -21.5, render: (random) => consecSound(random, 3) },
  'consec-4': { level: -20, render: (random) => consecSound(random, 4) },
  // The tape runs backwards: the knocks of a spin, played in reverse and
  // pulled up in pitch, so you hear the damage come undone.
  rewind: {
    level: -26,
    render(random) {
      const tape = new Tape(0.95);
      [B4, Gs4, E4, B4 - 12].forEach((m, i) => tape.add(keys(m, 0.09), 0.1 + i * 0.1, 0.5, i % 2 ? 0.4 : -0.4));
      tape.add(crash(0.6, random, 0.14), 0.1, 0.08);
      const back = inRoom(tape, 0.6, { seconds: 0.7 }).reverse();
      const out = new Tape(1.05);
      out.add(back, -0.32, 1);
      out.add(filter(supersaw(0.5, (t) => 330 * 2 ** (t * 3), (t) => Math.sin((Math.PI * t) / 0.5) ** 2, { voices: 3, cents: 20, random }), 'low', 2200), 0.05, 0.14);
      return fadeOut(out, 0.15);
    },
  },
  // Something failed: a dull blow, padded. No buzzer.
  hit: {
    level: -28,
    render(random) {
      const tape = new Tape(0.8);
      tape.add(boom(0.5, 170, 82, 0.075), 0, 0.8);
      tape.add(filter(shape(noise(0.14, random), pluck(0.001, 0.028)), 'low', 900), 0, 0.6);
      tape.add(plate(150, 0.05, random), 0.004, 0.12);
      return fadeOut(inRoom(tape, 0.2, { seconds: 0.6, dark: 1800 }), 0.2);
    },
  },
  // A miss: two notes that sit down. Nobody is told off.
  miss: {
    level: -28,
    render() {
      const tape = new Tape(1.5);
      tape.add(keys(Cs5, 0.16, 0.6), 0, 0.5, -0.15).add(keys(Gs4, 0.3, 0.5), 0.17, 0.55, 0.15).add(keys(Cs5 - 24, 0.25, 0.4), 0.17, 0.3);
      return fadeOut(inRoom(tape, 0.3, { seconds: 1, dark: 3000 }), 0.4);
    },
  },

  // ---- For you ----
  // あなたの番: three notes like the ones a station plays before a train. The
  // only everyday sound meant to be noticed from another window.
  chime: {
    level: -23,
    render(random) {
      const tape = new Tape(2.6);
      [[B4, 0], [E5, 0.17], [Gs5, 0.34]].forEach(([m, t], i) => {
        tape.add(bell(hz(m), 0.42 + i * 0.1, 0.55, random), t, 0.4, (i - 1) * 0.35);
        tape.add(keys(m, 0.3, 0.8), t, 0.3, (i - 1) * 0.2);
      });
      tape.add(keys(E4, 0.5, 0.4), 0.34, 0.22);
      return fadeOut(inRoom(tape, 0.34, { seconds: 1.5 }), 0.6);
    },
  },
  // A turn ended.
  done: {
    level: -28,
    render(random) {
      const tape = new Tape(1.6);
      tape.add(keys(B4, 0.16, 0.7), 0, 0.42, -0.2).add(keys(E5, 0.34, 0.7), 0.13, 0.5, 0.2).add(bell(hz(E5), 0.3, 0.3, random), 0.13, 0.16);
      return fadeOut(inRoom(tape, 0.3, { seconds: 1.1 }), 0.4);
    },
  },
  // A goal reached: a music box.
  feat: {
    level: -24,
    render(random) {
      const tape = new Tape(2.6);
      [E5, Gs5, B5, E6, Gs6].forEach((m, i) => tape.add(bell(hz(m), 0.38, 0.6, random), i * 0.085, 0.34, i * 0.3 - 0.6));
      [E4, B4, Gs5].forEach((m) => tape.add(keys(m, 0.6, 0.5), 0.34, 0.2));
      return fadeOut(inRoom(tape, 0.4, { seconds: 1.6 }), 0.6);
    },
  },

  // ---- Rare ----
  // 確定: the machine holds its breath, and then everything rises at once.
  kakutei: {
    level: -16,
    render(random) {
      const tape = new Tape(3.6);
      kyuin(tape, 0.05, { to: E6, rise: 0.24, ring: 0.6, bright: 1.15 });
      kyuin(tape, 0.05, { to: Gs5, rise: 0.24, ring: 0.5, bright: 0.7, gain: 0.5 });
      [E5, Gs5, B5, E6, Gs6, B6, E7].forEach((m, i) => tape.add(bell(hz(m), 0.3, 0.5, random), 0.34 + i * 0.048, 0.2, Math.sin(i * 1.9) * 0.8));
      tape.add(boom(1, 240, 58, 0.24), 0.28, 0.6);
      tape.add(crash(1.8, random, 0.45), 0.28, 0.1);
      return fadeOut(inRoom(tape, 0.42, { seconds: 2, size: 1.25 }), 0.8);
    },
  },
  // 大当たり: three pickups and the chord, timpani, a cymbal and the tray
  // filling. It sits on the beat of the music that starts with it (153 bpm).
  jackpot: {
    level: -15,
    render(random) {
      const tape = new Tape(5);
      const beat = 60 / 153;
      const step = beat / 2;
      const chords = [[B4 - 12, E4, Gs4, B4], [B4 - 12, Fs4, A4, Cs5], [Ds5 - 12, Fs4, B4, Ds5]];
      chords.forEach((c, i) => tape.add(brass(step * 0.72, c, random, { open: 4200, rel: 0.05 }), i * step, 0.62));
      tape.add(brass(beat * 4.4, [E4 - 12, B4 - 12, E4, Gs4, B4, E5], random, { open: 4600, rel: 0.7 }), 3 * step, 0.66);
      [0, 1, 2].forEach((i) => tape.add(boom(0.3, 180, 82, 0.08), i * step, 0.35));
      tape.add(boom(1.3, 260, 52, 0.3), 3 * step, 0.8);
      tape.add(crash(2.6, random, 0.7), 3 * step, 0.2);
      // Bells running up and coming down over the chord.
      const run = [E5, Gs5, B5, E6, Gs6, E6, B5, Gs5, B5, E6, Gs6, B6];
      run.forEach((m, i) => tape.add(bell(hz(m), 0.24, 0.55, random), 3 * step + (i * beat) / 4, 0.17, Math.sin(i * 1.3) * 0.7));
      tape.add(balls(2.2, 46, random), 3 * step + 0.25, 0.32);
      return fadeOut(inRoom(tape, 0.3, { seconds: 1.8, size: 1.2 }), 1);
    },
  },
  // The barrier breaks: a crack, a low fall, and glass that keeps raining in
  // tune with the chord.
  shatter: {
    level: -20,
    render(random) {
      const tape = new Tape(2.8);
      tape.add(shape(filter(noise(0.05, random), 'high', 1500), pluck(0.0005, 0.01)), 0, 0.5);
      tape.add(boom(0.9, 190, 62, 0.16), 0, 0.42);
      const scale = [E6, Fs6, Gs6, B6, E7, E7 + 4];
      for (let i = 0; i < 46; i++) {
        const t = 0.01 + 1.3 * random() ** 2.2;
        const f = hz(scale[Math.floor(random() * scale.length)]) * (1 + (random() - 0.5) * 0.03);
        tape.add(struck(0.4, [[f, 1, 0.05 + random() * 0.06], [f * 1.61, 0.5, 0.03], [f * 2.43, 0.3, 0.016]], { random }), t, (0.05 + 0.16 * random()) * (1 - t * 0.55), random() * 1.8 - 0.9);
      }
      return fadeOut(inRoom({ __proto__: Tape.prototype, n: tape.n, l: filter(tape.l, 'low', 8500), r: filter(tape.r, 'low', 8500) }, 0.4, { seconds: 1.9, size: 1.3 }), 0.8);
    },
  },
  // Steel in the tray, during the round.
  bonus: {
    level: -25,
    render(random) {
      const tape = new Tape(1.9);
      tape.add(bell(hz(B5), 0.12, 0.7, random), 0, 0.34, -0.2).add(bell(hz(E6), 0.34, 0.7, random), 0.075, 0.38, 0.2);
      tape.add(balls(0.9, 44, random), 0.1, 0.36);
      return fadeOut(inRoom(tape, 0.24, { seconds: 1 }), 0.4);
    },
  },
  // The body mends itself: a harp upwards and a breath of voices.
  heal: {
    level: -25,
    render(random) {
      const tape = new Tape(2.6);
      [E4, Gs4, B4, E5, Gs5, B5, E6].forEach((m, i) => tape.add(keys(m, 0.3, 0.5), i * 0.05, 0.24, i * 0.22 - 0.66));
      for (const m of [E5, Gs5, B5]) tape.add(filter(supersaw(1.7, hz(m), (t) => Math.sin(Math.min(1, t / 1.7) * Math.PI) ** 1.5, { voices: 5, cents: 12, random }), 'band', 1100, 0.8), 0.1, 0.12);
      return fadeOut(inRoom(tape, 0.45, { seconds: 1.7 }), 0.7);
    },
  },
  // The barrier closes: the lights go down floor by floor.
  close: {
    level: -26,
    render(random) {
      const tape = new Tape(2.4);
      [[E5, 0], [Cs5, 0.16], [Gs4, 0.32], [E4, 0.5]].forEach(([m, t]) => tape.add(keys(m, 0.32, 0.45), t, 0.34, 0.5 - t));
      tape.add(filter(supersaw(1.4, (t) => hz(E4 - 12) * 2 ** (-0.25 * t), (t) => Math.exp(-t / 0.5) * Math.min(1, t / 0.05), { voices: 5, cents: 12, random }), 'low', (t) => 900 * Math.exp(-t / 0.5) + 120), 0, 0.3);
      tape.add(boom(0.6, 110, 44, 0.16), 0.62, 0.5);
      return fadeOut(inRoom(tape, 0.35, { seconds: 1.5, dark: 2800 }), 0.6);
    },
  },
  // 領域展開: breath drawn in, a temple bell and a drum as the world goes
  // black, the crowd of voices, and the name of the domain lands at 2.95 s.
  expand: {
    level: -17,
    render(random) {
      const tape = new Tape(5.6);
      const swell = inRoom(new Tape(1).add(crash(0.9, random, 0.2), 0, 0.3).add(bell(hz(E5), 0.3, 1, random), 0, 0.3), 0.7, { seconds: 1 }).reverse();
      tape.add(swell, -0.38, 0.8);
      const f = hz(E4 - 24);
      const gong = struck(4.5, [[f, 1, 1.5], [f * 1.004, 0.7, 1.4], [f * 2.02, 0.75, 1.1], [f * 2.99, 0.5, 0.7], [f * 4.1, 0.42, 0.45], [f * 5.43, 0.3, 0.28], [f * 6.8, 0.2, 0.16], [f * 8.2, 0.14, 0.1]], { attack: 0.004, random });
      tape.add(gong, 0.6, 0.42);
      tape.add(boom(1.6, 170, 38, 0.45), 0.6, 1);
      const choir = (t) => Math.min(1, t / 1.6) ** 2 * (t > 2.25 ? Math.exp(-(t - 2.25) / 0.35) : 1);
      for (const m of [E4 - 12, B4 - 12, E4, Fs4, B4]) tape.add(filter(supersaw(3.2, hz(m), choir, { voices: 5, cents: 16, random }), 'band', (t) => 420 + 260 * t, 0.7), 0.7, 0.24);
      tape.add(whoosh(1.5, 250, 3000, 1.42, random, 0.8), 1.5, 0.5);
      tape.add(boom(1.6, 260, 36, 0.5), 2.95, 1.1);
      tape.add(brass(0.9, [E4 - 24, E4 - 12, B4 - 12, E4, B4], random, { open: 2400, rel: 0.8 }), 2.95, 0.5);
      tape.add(crash(2.2, random, 0.6), 2.95, 0.14);
      return fadeOut(inRoom(tape, 0.4, { seconds: 2.4, size: 1.35, dark: 4200 }), 1.2);
    },
  },

  // ---- Where the machine is ----
  'mode-increased': {
    level: -23,
    render(random) {
      const tape = new Tape(2.8);
      [E4, Gs4, B4, E5, Gs5, B5, E6].forEach((m, i) => tape.add(bell(hz(m), 0.4, 0.7, random), i * 0.07, 0.26, i * 0.25 - 0.75));
      tape.add(brass(0.7, [E4, B4, E5], random, { open: 3000, rel: 0.6 }), 0.42, 0.3);
      return fadeOut(inRoom(tape, 0.4, { seconds: 1.7 }), 0.7);
    },
  },
  // 時短: a departure melody, brisk.
  'mode-faster': {
    level: -25,
    render(random) {
      const tape = new Tape(2);
      [B4, E5, B4, E5, Gs5].forEach((m, i) => tape.add(bell(hz(m), 0.2, 0.5, random), i * 0.12, 0.32, i % 2 ? 0.3 : -0.3).add(keys(m, 0.14, 0.7), i * 0.12, 0.2));
      return fadeOut(inRoom(tape, 0.28, { seconds: 1.1 }), 0.5);
    },
  },
  'mode-normal': {
    level: -28,
    render() {
      const tape = new Tape(2);
      [B4, Gs4, E4].forEach((m, i) => tape.add(keys(m, 0.34, 0.4), i * 0.18, 0.36, 0.3 - i * 0.3));
      return fadeOut(inRoom(tape, 0.36, { seconds: 1.4, dark: 3200 }), 0.6);
    },
  },
};

// A reel stops: a tap on wood with a hint of a note. Five of them, from a
// scale where any order is a tune, so no two spins sound the same.
[B4 - 12, Cs5 - 12, E4, Fs4, Gs4, B4].forEach((m, i) => {
  EFFECTS[`stop-${i + 1}`] = {
    level: -39,
    render(random) {
      const tape = new Tape(0.42);
      tape.add(wood(hz(m), 0.045, random), 0, 0.5);
      tape.add(struck(0.06, [[410, 1, 0.008], [980, 0.4, 0.004]], { random }), 0, 0.35);
      tape.add(filter(shape(noise(0.012, random), pluck(0.0004, 0.002)), 'low', 2600), 0, 0.12);
      return fadeOut(inRoom(tape, 0.14, { seconds: 0.5, dark: 2600 }), 0.12);
    },
  };
  // 確変: the same taps with a small bell on top.
  EFFECTS[`stop-bell-${i + 1}`] = {
    level: -37,
    render(random) {
      const tape = new Tape(0.8);
      tape.add(wood(hz(m), 0.045, random), 0, 0.34);
      tape.add(bell(hz(m + 12), 0.11, 0.5, random), 0, 0.26);
      return fadeOut(inRoom(tape, 0.22, { seconds: 0.8, dark: 4200 }), 0.25);
    },
  };
});

function ballSound(random, notes, fade, bright, seconds = 0.9) {
  const tape = new Tape(seconds);
  notes.forEach((m, i) => {
    tape.add(bell(hz(m), fade, bright * 0.6, random), i * 0.07, 0.4 / (1 + i * 0.3), i % 2 ? 0.35 : -0.2);
    tape.add(steel(hz(m) * 1.51, 0.8, random), i * 0.07, 0.1 * bright);
  });
  return fadeOut(inRoom(tape, 0.24, { seconds: 0.8 }), Math.min(0.5, seconds / 3));
}
function doorSound(random, weight, seconds) {
  const tape = new Tape(seconds);
  tape.add(whoosh(0.3, 260, 1100, 0.2, random, 0.9), 0, 0.4 * weight);
  // Slats running past the frame, faster and faster.
  for (let i = 0; i < 9; i++) tape.add(plate(330 + 30 * random(), 0.018, random), 0.24 * (i / 9) ** 0.75, 0.035 * weight, random() - 0.5);
  tape.add(boom(0.35, 175, 78, 0.055), 0.26, 0.42 * weight);
  tape.add(plate(215, 0.07, random), 0.26, 0.2 * weight, -0.25).add(plate(331, 0.05, random), 0.268, 0.16 * weight, 0.3);
  tape.add(filter(shape(noise(0.08, random), pluck(0.0006, 0.014)), 'band', 1300, 0.6), 0.26, 0.3 * weight);
  return fadeOut(inRoom(tape, 0.22, { seconds: 0.8, dark: 2600 }), Math.min(0.5, seconds / 3));
}
// The hottest colour: the same rise three times, a chord at the top.
function rainbow(tape, at, random) {
  kyuin(tape, at, { to: E6, rise: 0.22, ring: 0.5, bright: 1.1 });
  kyuin(tape, at + 0.06, { to: Gs5, rise: 0.2, ring: 0.45, bright: 0.7, gain: 0.45 });
  [B5, E6, Gs6, B6].forEach((m, i) => tape.add(bell(hz(m), 0.28, 0.5, random), at + 0.26 + i * 0.055, 0.2, i * 0.5 - 0.75));
  return fadeOut(tape.add(pingpong(tape, 0.196, 0.35), 0, 0.22), 0.6);
}
function consecSound(random, n) {
  const tape = new Tape(1.6 + n * 0.12);
  const notes = [[E4, B4], [Gs4, E5], [B4, Gs5], [E5, B5]];
  for (let i = 0; i < n; i++) {
    const t = i * 0.13;
    const last = i === n - 1;
    tape.add(brass(last ? 0.3 : 0.07, notes[i], random, { open: 3400, rel: last ? 0.3 : 0.06 }), t, 0.6);
    tape.add(bell(hz(notes[i][1]), last ? 0.4 : 0.12, 0.7, random), t, 0.22);
    tape.add(boom(0.3, 170 + i * 15, 66, last ? 0.12 : 0.05), t, last ? 0.75 : 0.45);
  }
  tape.add(crash(1, random, 0.22), (n - 1) * 0.13, 0.05 + n * 0.02);
  return fadeOut(inRoom(tape, 0.3, { seconds: 1.2 }), 0.5);
}

module.exports = { EFFECTS, render: (name) => EFFECTS[name].render(dice([...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7))) };
