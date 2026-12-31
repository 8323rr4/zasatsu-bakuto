// The machine's own music for the 4:11 round, composed for this project and
// played live by the browser: no recording, no melody from the series. Drums,
// bass, chords and a lead over eight bars, with a second half that opens up.
// It fades to the background after the first half minute, so it can stay on
// while you work. Your own round.mp3, if you add one, plays in its place.
(() => {
  'use strict';

  const BPM = 152;
  const STEP = 60 / BPM / 4; // sixteenth notes
  const LOUD_S = 30;
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  // Eight bars: root of the bass and the chord above it, in E major.
  const BARS = [
    [45, [61, 64, 69]], [47, [63, 66, 71]], [44, [59, 63, 68]], [49, [61, 64, 68]],
    [45, [61, 64, 69]], [47, [59, 63, 66]], [40, [59, 64, 68]], [47, [63, 66, 69]],
  ];
  // The lead: [bar, step, midi, length in steps].
  const LEAD_A = [
    [0, 0, 76, 3], [0, 3, 80, 3], [0, 6, 78, 2], [0, 10, 76, 2], [0, 12, 73, 4],
    [1, 0, 75, 6], [1, 6, 71, 2], [1, 8, 78, 6], [2, 0, 80, 2], [2, 2, 78, 2], [2, 4, 75, 4], [2, 10, 71, 2], [2, 12, 75, 4],
    [3, 0, 73, 10], [4, 0, 76, 3], [4, 3, 76, 3], [4, 6, 80, 4], [4, 12, 81, 4],
    [5, 0, 80, 4], [5, 4, 78, 4], [5, 8, 75, 6], [6, 0, 76, 8], [6, 10, 71, 2], [6, 12, 73, 2], [6, 14, 75, 2], [7, 0, 78, 12],
  ];
  const LEAD_B = [
    [0, 0, 85, 6], [0, 6, 83, 2], [0, 8, 80, 8], [1, 2, 78, 2], [1, 4, 80, 2], [1, 6, 83, 6], [1, 12, 87, 4],
    [2, 0, 87, 4], [2, 4, 83, 4], [2, 8, 80, 8], [3, 4, 80, 2], [3, 6, 81, 2], [3, 8, 83, 8],
    [4, 0, 85, 4], [4, 4, 83, 2], [4, 6, 81, 6], [4, 12, 80, 4], [5, 0, 78, 8], [5, 8, 83, 8], [6, 0, 80, 12], [7, 0, 78, 4], [7, 4, 80, 4], [7, 8, 82, 8],
  ];
  const byStep = (notes) => {
    const map = new Map();
    for (const [bar, step, midi, len] of notes) map.set(bar * 16 + step, [midi, len]);
    return map;
  };
  const PARTS = [byStep(LEAD_A), byStep(LEAD_B)];
  const LOOP = BARS.length * 16;

  function create(ctx, destination) {
    const bus = ctx.createGain();
    const lead = ctx.createGain();
    const echo = ctx.createDelay(1);
    const back = ctx.createGain();
    echo.delayTime.value = STEP * 3;
    back.gain.value = 0.28;
    lead.connect(bus);
    lead.connect(echo).connect(back).connect(echo);
    back.connect(bus);
    bus.connect(destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    let timer = null;
    let step = 0;
    let next = 0;

    function note(out, type, midi, t, dur, vol, { to, cut } = {}) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(typeof midi === 'number' && midi > 0 ? hz(midi) : 100, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(vol, t + 0.006);
      env.gain.setValueAtTime(vol, t + Math.max(0.007, dur * 0.6));
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = osc;
      if (cut) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = cut;
        node = node.connect(f);
      }
      node.connect(env).connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
    function hit(t, dur, vol, type, freq) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const env = ctx.createGain();
      env.gain.setValueAtTime(vol, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(env).connect(bus);
      src.start(t, Math.random() * 0.2, dur + 0.02);
    }

    function play(at, t) {
      const pos = at % LOOP;
      const bar = Math.floor(pos / 16);
      const s = pos % 16;
      const second = Math.floor(at / LOOP) % 2 === 1;
      const [root, chord] = BARS[bar];
      if (s % 4 === 0) note(bus, 'sine', 45, t, 0.16, 0.5, { to: 42 }); // kick
      if (s === 4 || s === 12) hit(t, 0.13, 0.22, 'highpass', 1700);
      if (s % 2 === 0) hit(t, s % 4 === 2 ? 0.07 : 0.03, s % 4 === 2 ? 0.09 : 0.05, 'highpass', 7500);
      if (bar === 7 && s >= 12) hit(t, 0.08, 0.2, 'highpass', 1500);
      if (s % 2 === 0) note(bus, 'sawtooth', root + (s % 4 === 2 ? 12 : 0), t, STEP * 1.7, 0.13, { cut: 700 });
      if ([0, 3, 6, 10, 12].includes(s)) for (const m of chord) note(bus, 'square', m, t, STEP * (second ? 2.6 : 1.4), 0.022, { cut: second ? 3200 : 2000 });
      const n = PARTS[second ? 1 : 0].get(pos);
      if (n) {
        note(lead, 'sawtooth', n[0], t, STEP * n[1], 0.06, { cut: 3600 });
        note(lead, 'triangle', n[0] + 12, t, STEP * n[1], 0.03);
      }
    }

    return {
      // `from`: seconds of the round already gone.
      start(volume, from = 0) {
        this.stop();
        const t = ctx.currentTime;
        step = Math.floor(from / STEP);
        next = t + 0.06;
        this.base = volume;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(from < LOUD_S ? volume : volume * 0.4, t);
        if (from < LOUD_S) {
          bus.gain.setValueAtTime(volume, t + LOUD_S - from);
          bus.gain.linearRampToValueAtTime(volume * 0.4, t + LOUD_S - from + 6);
        }
        const fill = () => {
          // After the computer slept, go on from now.
          if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
          while (next < ctx.currentTime + 1.5) {
            play(step, next);
            step += 1;
            next += STEP;
          }
        };
        fill();
        timer = setInterval(fill, 400);
      },
      stop() {
        if (!timer) return;
        clearInterval(timer);
        timer = null;
        const t = ctx.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setTargetAtTime(0, t, 0.15);
      },
      setVolume(volume) {
        if (timer) bus.gain.setTargetAtTime(volume * 0.4, ctx.currentTime, 0.1);
      },
      playing: () => Boolean(timer),
    };
  }

  window.RoundMusic = { create, LOOP_SECONDS: LOOP * STEP };
})();
