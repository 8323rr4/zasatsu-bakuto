'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC = path.join(__dirname, '..', 'public');
const { createDomainServer } = require('../src/server');
const { EFFECTS, render } = require('../scripts/sounds/effects');

// sound.js runs in the page: give it a window with nothing in it but what it
// uses, and keep what it asks to play.
function machine(own = () => null) {
  const window = {};
  const Audio = class { addEventListener() {} pause() {} play() { return Promise.resolve(); } };
  new Function('window', 'Audio', 'performance', fs.readFileSync(path.join(PUBLIC, 'sound.js'), 'utf8'))(window, Audio, performance);
  const sound = window.MachineSound.create(own);
  const played = [];
  sound.play = (name, { gain = 1 } = {}) => played.push({ name, gain });
  return { sound, played, NAMES: window.MachineSound.NAMES };
}

test('every sound of the machine has its file, its source and a small size', () => {
  const { NAMES } = machine();
  assert.deepEqual([...NAMES].sort(), Object.keys(EFFECTS).sort());
  let total = 0;
  for (const name of [...NAMES, 'round']) {
    const file = path.join(PUBLIC, 'sounds', `${name}.ogg`);
    assert.equal(fs.readFileSync(file).subarray(0, 4).toString(), 'OggS', name);
    total += fs.statSync(file).size;
  }
  assert.ok(total < 5e6, `${total} bytes`);
});

test('every event of the machine plays a sound that exists', () => {
  const { sound, played, NAMES } = machine();
  for (const color of ['green', 'red', 'gold', 'rainbow']) { sound.ball(color); sound.door(color); }
  for (const mode of ['normal', 'faster', 'increased', 'hidden']) { sound.modeIn(mode); sound.reels(); for (let i = 0; i < 3; i++) sound.stop(mode); }
  for (const n of [1, 2, 3, 4, 5]) sound.consec(n);
  for (const name of ['riichi', 'tension', 'swarm', 'cutin', 'kakutei', 'jackpot', 'shatter', 'miss', 'hit', 'rewind', 'heal', 'bonus', 'expand', 'close', 'chime', 'done', 'feat']) sound[name]();
  for (const { name } of played) assert.ok(NAMES.includes(name), name);
  // Your own file takes the place of the machine's.
  const mine = machine((name) => (name === 'jackpot' ? 'x' : null));
  mine.sound.jackpot();
  mine.sound.kakutei();
  assert.deepEqual(mine.played.map((p) => p.name), ['kakutei']);
});

test('what repeats gets softer, and the heartbeat of a long リーチ ends', () => {
  const { sound, played } = machine();
  for (let i = 0; i < 40; i++) sound.reels();
  assert.equal(played[0].gain, 1);
  assert.ok(played[10].gain < 0.7);
  assert.ok(played[39].gain >= 0.35 && played[39].gain < 0.4);
  played.length = 0;
  for (let beat = 0; beat < 60; beat++) sound.tension(beat);
  assert.ok(played.length < 30, `${played.length} beats`);
  // Rendering is repeatable: the same file every time.
  const [a, b] = [render('done'), render('done')];
  assert.deepEqual(Buffer.from(a.l.buffer).equals(Buffer.from(b.l.buffer)), true);
});

test('the song can start in the middle: the server sends the part asked for', async () => {
  const server = createDomainServer({ port: 0 });
  const port = await server.listen();
  try {
    const url = `http://127.0.0.1:${port}/sounds/round.ogg`;
    const whole = await fetch(url);
    assert.equal(whole.headers.get('content-type'), 'audio/ogg');
    const bytes = Buffer.from(await whole.arrayBuffer());
    const part = await fetch(url, { headers: { Range: 'bytes=1000-1099' } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-range'), `bytes 1000-1099/${bytes.length}`);
    assert.ok(Buffer.from(await part.arrayBuffer()).equals(bytes.subarray(1000, 1100)));
    assert.equal((await fetch(url, { headers: { Range: `bytes=${bytes.length}-` } })).status, 416);
  } finally {
    await server.close();
  }
});
