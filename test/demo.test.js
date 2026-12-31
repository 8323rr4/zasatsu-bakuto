'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { classify } = require('../src/classify');
const { createGame } = require('../src/game');
const { demoScript, seeded, DEMO_SEED } = require('../src/demo');

test('the seeded demo always tells the whole story', () => {
  let t = 0;
  const game = createGame({ random: seeded(DEMO_SEED), now: () => t });
  const events = [];
  for (const { delay, payload } of demoScript()) {
    t = delay;
    events.push(...game.handle(classify(payload)));
  }
  const find = (type) => events.find((e) => e.type === type);
  assert.equal(events[0].type, 'expand');
  assert.equal(find('miss').reason, 'tests-red');
  assert.deepEqual(events.filter((e) => e.type === 'replay').map((e) => e.stage.consecutive), [1, 2, 3], 'what failed is done again: ×2, ×3, ×4');
  assert.ok(find('attention'), 'it calls you');
  const jackpot = find('jackpot');
  assert.ok(jackpot.guaranteed, 'pseudo-consecutive x4 guarantees it');
  assert.ok(find('heal'), 'failures heal during the round');
  assert.ok(!events.some((e) => e.riichiKind === 'lottery'));
  assert.equal(jackpot.reels[0], 3, 'three 3s on the final train, as in chapter 183');
  const second = events.filter((e) => e.type === 'riichi')[1];
  assert.equal(second.scenario.id, 'final');
  assert.deepEqual(second.chanceUps, { yume: true, amanokawa: true, group: 'other' });
});
