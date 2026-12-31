'use strict';

// Renders every sound of the machine into public/sounds/. The sounds are
// written in scripts/sounds/: nothing is recorded or sampled.
//
//   npm run sounds                 # everything (needs ffmpeg)
//   npm run sounds -- chime done   # only these

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { SR, wav, limit } = require('./sounds/dsp');
const { EFFECTS, render } = require('./sounds/effects');

const OUT = path.join(__dirname, '..', 'public', 'sounds');

// The loudest 50 ms as the ear weighs it: dB(A) below full scale.
function loudest(tape) {
  // A-weighting, as the usual chain of filters (bilinear transform).
  const w = (f) => 2 * SR * Math.tan((Math.PI * f) / SR);
  const [w1, w2, w3, w4] = [20.6, 107.7, 737.9, 12194].map(w);
  const k = 2 * SR;
  const pole = (x, p) => { // low cut or high cut of one pole
    let a = 0;
    let b = 0;
    const g = k / (k + p);
    const r = (k - p) / (k + p);
    return x.map((v) => { const y = g * (v - a) + r * b; a = v; b = y; return y; });
  };
  const roof = (x, p) => {
    let a = 0;
    let b = 0;
    const g = p / (k + p);
    const r = (k - p) / (k + p);
    return x.map((v) => { const y = g * (v + a) + r * b; a = v; b = y; return y; });
  };
  let best = 0;
  const sum = new Float64Array(tape.n + 1);
  for (const side of [tape.l, tape.r]) {
    let x = Float64Array.from(side);
    for (const p of [w1, w1, w2, w3]) x = pole(x, p);
    for (const p of [w4, w4]) x = roof(x, p);
    for (let i = 0; i < x.length; i++) sum[i + 1] += (x[i] * 1.2589) ** 2 / 2;
  }
  for (let i = 0; i < tape.n; i++) sum[i + 1] += sum[i];
  const win = Math.round(SR * 0.05);
  for (let i = win; i <= tape.n; i += 64) best = Math.max(best, (sum[i] - sum[i - win]) / win);
  return 10 * Math.log10(best + 1e-12);
}

function encode(tape, name, rate) {
  const tmp = path.join(os.tmpdir(), `zb-${process.pid}-${name}.wav`);
  fs.writeFileSync(tmp, wav(tape));
  // bitexact: the same sound always makes the same file.
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libopus', '-b:a', rate, path.join(OUT, `${name}.ogg`)]);
  if (process.env.KEEP_WAV) fs.copyFileSync(tmp, path.join(process.env.KEEP_WAV, `${name}.wav`));
  fs.rmSync(tmp);
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  for (const [name, { level }] of Object.entries(EFFECTS)) {
    if (only.length && !only.includes(name)) continue;
    const tape = render(name);
    const gain = 10 ** ((level - loudest(tape)) / 20);
    limit(tape.each((x) => x * gain), 0.8);
    encode(tape, name, '96k');
  }
  if (!only.length || only.includes('round')) {
    const song = require('./sounds/music').render();
    encode(song, 'round', '80k');
  }
}

if (require.main === module) main();
module.exports = { loudest };
