'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, ROUND_MS } = require('../src/game');

const signal = (kind, extra = {}) => ({ kind, session: 's1', label: 'shop', ...extra });

// Scripted randomness: values are consumed in order, then `fallback` repeats.
function rng(values, fallback = 0.5) {
  const queue = [...values];
  return () => (queue.length ? queue.shift() : fallback);
}
function clock(start = 0) {
  let t = start;
  const now = () => t;
  now.advance = (ms) => (t += ms);
  return now;
}
const types = (events) => events.map((e) => e.type);
const red = (game) => {
  game.handle(signal('test-start', { key: 'test' }));
  return game.handle(signal('test-end', { key: 'test', passed: false }));
};
// Three red runs, then a fourth: 疑似連 ×4.
function fourthRun(game) {
  for (let i = 0; i < 3; i++) red(game);
  const events = game.handle(signal('test-start', { key: 'test' }));
  return events[events.length - 1];
}

test('a prompt expands the domain in normal probability', () => {
  const game = createGame({ random: rng([]) });
  const events = game.handle(signal('turn-start'));
  assert.deepEqual(types(events), ['expand', 'status']);
  assert.equal(events[0].mode, 'normal');
  assert.equal(events[0].domain, 'open');
});

test('tool calls spin: edits are shutter doors, other tools reserve balls', () => {
  const game = createGame({ random: rng([]) });
  game.handle(signal('turn-start'));
  const [door] = game.handle(signal('tool-done', { tool: 'Edit' }));
  const [ball] = game.handle(signal('tool-done', { tool: 'Read' }));
  assert.deepEqual([door.indicator.kind, ball.indicator.kind], ['door', 'ball']);
  assert.equal(ball.stage.holds.length, 1);
  assert.notEqual(door.reels[0], door.reels[1]);
  assert.equal(ball.stats.spins, 2);
});

test('a failure is damage; doing it again is 疑似連, and undoes it', () => {
  const game = createGame({ random: rng([], 0.99) });
  game.handle(signal('turn-start'));
  const [hit] = game.handle(signal('tool-fail', { tool: 'Bash', key: 'run:npm run' }));
  assert.deepEqual([hit.type, hit.stage.consecutive], ['damage', 0], 'failing alone earns nothing');
  assert.equal(game.handle(signal('tool-done', { tool: 'Read', key: 'Read:a' }))[0].type, 'spin', 'something else is not the replay');
  const [redo] = game.handle(signal('tool-done', { tool: 'Bash', key: 'run:npm run' }));
  assert.deepEqual([redo.type, redo.stage.consecutive], ['replay', 1]);
  assert.equal(game.handle(signal('tool-done', { tool: 'Bash', key: 'run:npm run' }))[0].type, 'spin', 'undone once');
});

test('the replay often fails outside increased probability, rarely inside', () => {
  const rate = (mode) => {
    let held = 0;
    for (let i = 0; i < 3000; i++) {
      const game = createGame({ saved: { mode } });
      game.handle(signal('turn-start'));
      game.handle(signal('tool-fail', { key: 'k' }));
      if (!game.handle(signal('tool-done', { key: 'k' })).find((e) => e.type === 'replay').indicator.failed) held += 1;
    }
    return held / 3000;
  };
  assert.ok(Math.abs(rate('normal') - 0.5) < 0.05);
  assert.ok(Math.abs(rate('increased') - 0.9) < 0.04);
});

test('riichi always follows at least one indicator', () => {
  const game = createGame({ random: rng([]) });
  game.handle(signal('turn-start'));
  const [riichi] = game.handle(signal('test-start'));
  assert.ok(riichi.stage.best);
  assert.equal(riichi.stage.holds.length, 1);
});

test('red tests always miss and send the stage back to the start', () => {
  const game = createGame({ random: rng([]) });
  game.handle(signal('turn-start'));
  game.handle(signal('tool-done', { tool: 'Edit' }));
  const [riichi] = game.handle(signal('test-start'));
  assert.equal(riichi.type, 'riichi');
  assert.equal(riichi.reels[2], null);
  assert.ok(riichi.scenario.name.endsWith('Riichi'));
  const [miss] = game.handle(signal('test-end', { passed: false }));
  assert.deepEqual([miss.type, miss.reason], ['miss', 'tests-red']);
  assert.notEqual(miss.reels[2], miss.reels[0]);
  assert.equal(miss.stage.best, null);
  assert.equal(miss.domain, 'open');
});

test('the fourth run (疑似連 ×4) guarantees the jackpot on green tests', () => {
  const game = createGame({ random: rng([], 0.99) }); // 0.99 would lose any normal draw
  game.handle(signal('turn-start'));
  const riichi = fourthRun(game);
  assert.equal(riichi.stage.consecutive, 3);
  assert.equal(riichi.stage.guaranteed, true);
  const [win] = game.handle(signal('test-end', { key: 'test', passed: true }));
  assert.deepEqual([win.type, win.guaranteed, new Set(win.reels).size], ['jackpot', true, 1]);
});

test('confirmed means confirmed: red tests only put the jackpot off, even past the turn', () => {
  const game = createGame({ random: rng([], 0.99) });
  game.handle(signal('turn-start'));
  fourthRun(game);
  const [miss] = game.handle(signal('test-end', { key: 'test', passed: false }));
  assert.deepEqual([miss.type, miss.stage.carried], ['miss', true]);
  game.handle(signal('turn-end'));
  const later = createGame({ random: rng([], 0.99), saved: game.saved() });
  later.handle(signal('turn-start'));
  later.handle(signal('test-start'));
  assert.equal(later.handle(signal('test-end', { passed: true }))[0].type, 'jackpot');
  assert.equal(later.snapshot().stage.carried, false, 'paid once');
});

test('builds, linters and type checks bring a riichi too, decided by their real result', () => {
  const game = createGame({ random: rng([], 0.99) });
  game.handle(signal('turn-start'));
  const [riichi] = game.handle(signal('check-start', { key: 'build' }));
  assert.deepEqual([riichi.type, riichi.riichiKind], ['riichi', 'check']);
  assert.equal(game.handle(signal('tool-fail', { key: 'build', check: { type: 'build', passed: false } }))[0].reason, 'check-red');
  assert.equal(game.handle(signal('check-start', { key: 'build' }))[0].type, 'replay', 'the build runs again');
  assert.equal(game.handle(signal('tool-done', { key: 'build', check: { type: 'build', passed: true } }))[0].reason, 'check-green');
});

test('tests that start during another riichi get theirs right after', () => {
  const game = createGame({ random: rng([0.99, 0.5, 0.5, 0.1, 0.5, 0.01], 0.99) }); // draw lost, green, three reels, it develops anyway
  game.handle(signal('turn-start'));
  const events = game.handle(signal('tool-done', { tool: 'Read' }));
  assert.deepEqual(types(events), ['spin', 'riichi']);
  assert.equal(game.handle(signal('test-start'))[0].type, 'status');
  assert.deepEqual(types(game.resolve(events[1].token)), ['miss', 'riichi']);
  assert.equal(game.riichiKind(), 'test');
});

test('a session without tests still sees riichi, and jackpots stay at about 1/239 a draw', () => {
  let seen = 0;
  let wins = 0;
  let spins = 0;
  const final = { hit: 0, miss: 0 };
  for (let i = 0; i < 6000; i++) {
    const game = createGame();
    game.handle(signal('turn-start'));
    let any = false;
    for (let j = 0; j < 30 && !game.inRound(); j++) {
      const riichi = game.handle(signal('tool-done', { tool: 'Read' })).find((e) => e.type === 'riichi');
      if (!riichi) continue;
      any = true;
      const [end] = game.resolve(riichi.token);
      if (end.type === 'jackpot') wins += 1;
      if (riichi.scenario.id === 'final') final[end.type === 'jackpot' ? 'hit' : 'miss'] += 1;
    }
    spins += game.stats().spins;
    if (any) seen += 1;
  }
  assert.ok(seen / 6000 > 0.8, `riichi in ${seen / 60}% of the sessions`);
  assert.ok(Math.abs(wins / spins - 1 / 239) < 0.0012, `1/${Math.round(spins / wins)}`);
  assert.ok(final.hit / (final.hit + final.miss) > 0.8, `final train ${final.hit}/${final.hit + final.miss}`);
});

test('jackpot opens a 4:11 round, heals failures, then the domain re-expands', () => {
  const now = clock();
  const game = createGame({ random: rng([], 0.99), now });
  game.handle(signal('turn-start'));
  fourthRun(game);
  const [win] = game.handle(signal('test-end', { passed: true }));
  assert.equal(win.roundMs, ROUND_MS);
  assert.equal(ROUND_MS, 251000);
  assert.equal(win.domain, 'round');
  assert.deepEqual(types(game.handle(signal('tool-fail'))), ['heal']);
  now.advance(ROUND_MS - 1000);
  assert.deepEqual(game.tick(), []);
  now.advance(1000);
  assert.deepEqual(types(game.tick()), ['round-end', 'expand']);
});

test('odd jackpot carries increased probability into the next domain; even gives faster spins', () => {
  for (const [symbol, odd, nextMode, odds] of [[3, true, 'increased', 24], [4, false, 'faster', 239]]) {
    const game = createGame({ random: rng([], 0.99), pickSymbol: () => symbol });
    assert.equal(game.handle(signal('turn-start'))[0].odds, 239, 'normal: 1/239');
    fourthRun(game);
    const [win] = game.handle(signal('test-end', { passed: true }));
    assert.equal(win.odd, odd);
    assert.equal(win.nextMode, nextMode);
    assert.equal(game.snapshot().mode, nextMode);
    assert.equal(game.snapshot().odds, odds, 'the badge shows the odds of the new mode');
  }
});

test('even jackpot can secretly carry hidden probability, revealed on the next jackpot', () => {
  const now = clock();
  const game = createGame({ random: rng([], 0.01), now, pickSymbol: () => 2 });
  game.handle(signal('turn-start'));
  game.handle(signal('test-start'));
  const [first] = game.handle(signal('test-end', { passed: true }));
  assert.deepEqual([first.type, first.nextMode, first.hiddenRevealed], ['jackpot', 'faster', false]);
  now.advance(ROUND_MS);
  const [, expanded] = game.tick();
  assert.equal(expanded.mode, 'faster');
  game.handle(signal('test-start'));
  const [second] = game.handle(signal('test-end', { passed: true }));
  assert.deepEqual([second.type, second.hiddenRevealed], ['jackpot', true]);
});

test('a won 1/239 lottery starts a riichi that resolves into a jackpot', () => {
  const game = createGame({ random: rng([], 0.001) }); // 0.001 < 1/239
  game.handle(signal('turn-start'));
  const events = game.handle(signal('tool-done', { tool: 'Read' }));
  assert.deepEqual(types(events), ['spin', 'riichi']);
  const riichi = events[1];
  assert.equal(riichi.riichiKind, 'lottery');
  assert.ok(riichi.resolveIn > 0);
  assert.equal(game.handle(signal('tool-done', { tool: 'Read' }))[0].type, 'hold');
  const [win] = game.resolve(riichi.token);
  assert.equal(win.type, 'jackpot');
  assert.deepEqual(game.resolve(riichi.token), []);
});

test('turn end closes the domain and resets the renchan', () => {
  const game = createGame({ random: rng([]) });
  game.handle(signal('turn-start'));
  game.handle(signal('test-start'));
  const events = game.handle(signal('turn-end'));
  assert.deepEqual(types(events), ['miss', 'collapse', 'turn-end']);
  assert.equal(events[1].domain, 'closed');
  assert.equal(game.handle(signal('tool-done'))[0].type, 'expand');
});

test('faster spins last 70 or 30 spins, then the machine is back to normal', () => {
  const now = clock();
  // 0.99: lose every draw, no consecutive failure; jitan length draw 0.99 -> 30 spins
  const game = createGame({ random: rng([], 0.99), now, pickSymbol: () => 2 });
  game.handle(signal('turn-start'));
  fourthRun(game);
  const [win] = game.handle(signal('test-end', { passed: true }));
  assert.equal(win.nextMode, 'faster');
  assert.equal(win.jitanLeft, 30);
  now.advance(ROUND_MS);
  game.tick();
  let ended = null;
  for (let i = 0; i < 30; i++) {
    const [e] = game.handle(signal('tool-done', { tool: 'Read' }));
    if (e.jitanEnded) ended = e;
  }
  assert.ok(ended, 'faster spins ended');
  assert.equal(ended.mode, 'normal');
});

test('about 75% of jackpots enter increased probability', () => {
  let odd = 0;
  const runs = 4000;
  for (let i = 0; i < runs; i++) {
    const game = createGame();
    game.handle(signal('turn-start'));
    for (let j = 0; j < 80 && !game.snapshot().stage.carried; j++) {
      if (game.riichiKind() === 'test') game.handle(signal('test-end', { key: 'test', passed: false }));
      game.handle(signal('test-start', { key: 'test' }));
      if (game.snapshot().stage.guaranteed) break;
    }
    const [e] = game.handle(signal('test-end', { passed: true }));
    if (e.type === 'jackpot' && e.odd) odd += 1;
  }
  const rate = odd / runs;
  assert.ok(rate > 0.71 && rate < 0.79, `kakuhen rate ${rate}`);
});

test('riichi carries canon scenario names and chance-ups', () => {
  const game = createGame({ random: rng([], 0.01) });
  game.handle(signal('turn-start'));
  const [riichi] = game.handle(signal('test-start'));
  assert.ok(riichi.scenario.jp.endsWith('リーチ'));
  assert.equal(typeof riichi.chanceUps, 'object');
  assert.ok(riichi.chanceUps.yume);
});

test('green tests that lose the draw say the tests passed; the real result rides on every outcome', () => {
  const game = createGame({ random: rng([], 0.99) }); // 0.99 loses the green-test draw
  game.handle(signal('turn-start'));
  game.handle(signal('test-start'));
  const [miss] = game.handle(signal('test-end', { passed: true, summary: { passed: 12, failed: 0 } }));
  assert.deepEqual([miss.type, miss.reason], ['miss', 'tests-green']);
  assert.deepEqual(miss.tests, { passed: true, summary: { passed: 12, failed: 0 } });

  game.handle(signal('test-start'));
  const [red] = game.handle(signal('test-end', { passed: false, summary: { passed: 11, failed: 1 } }));
  assert.deepEqual([red.reason, red.tests.passed, red.tests.summary.failed], ['tests-red', false, 1]);

  game.handle(signal('test-start'));
  const [unknown] = game.handle(signal('test-end', { passed: null }));
  assert.deepEqual([unknown.reason, unknown.tests], ['unknown', { passed: null, summary: null }]);
});
