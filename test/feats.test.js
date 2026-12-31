'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFeats, FEATS } = require('../src/feats');
const { createGame } = require('../src/game');
const { createDomainServer } = require('../src/server');
const { dayKey } = require('../src/daily');

const DAY = 24 * 60 * 60 * 1000;
const tests = (passed, session = 'a', key = 'npm test') => ({ kind: 'test-end', session, key, passed, ...(passed ? { greens: [{ key: 'test' }] } : { reds: [{ key: 'test' }] }) });

test('fixing what broke counts, running green again and again does not', () => {
  const feats = createFeats({ dayKey });
  assert.equal(feats.note(tests(true)).fixed, false);
  assert.equal(feats.note(tests(false)).fixed, false);
  assert.equal(feats.note(tests(true, 'b')).fixed, false, 'another conversation fixed nothing');
  const { fixed, unlocked } = feats.note(tests(true));
  assert.equal(fixed, true);
  assert.deepEqual(unlocked, ['fix1']);
  assert.equal(feats.note(tests(true)).fixed, false);
});

test('a commit counts as on green only while the code is as it was when the tests passed', () => {
  const feats = createFeats({ dayKey });
  const commit = { kind: 'tool-done', session: 'a', tool: 'Bash', milestone: { type: 'commit', text: 'x', commit: true } };
  feats.note(commit);
  feats.note(tests(true));
  feats.note({ kind: 'tool-done', session: 'a', tool: 'Edit' });
  feats.note(commit);
  assert.equal(feats.saved().counts.greenCommits, 0);
  feats.note(tests(true));
  assert.deepEqual(feats.note(commit).unlocked, ['ship1']);
});

test('green days need not be in a row, and nothing is lost by resting', () => {
  let at = Date.UTC(2026, 0, 5, 15);
  const feats = createFeats({ dayKey, now: () => at });
  for (let i = 0; i < 7; i++) {
    feats.note(tests(true));
    at += DAY * (i % 2 ? 1 : 9);
  }
  assert.ok(feats.list().find((f) => f.id === 'days7').at);
  const back = createFeats({ dayKey, saved: JSON.parse(JSON.stringify(feats.saved())) });
  assert.equal(back.list().find((f) => f.id === 'days30').have, 7);
  assert.deepEqual(back.note(tests(true)).unlocked, [], 'a goal is announced once');
});

test('連チャン goes on over breaks and ends with the odds, not with the turn', () => {
  const rolls = createGame({ random: () => 0, pickSymbol: () => 7, now: () => 0 });
  const bash = (kind, extra = {}) => ({ kind, session: 's', label: 'x', tool: 'Bash', key: 'npm test', ...extra });
  rolls.handle(bash('turn-start'));
  rolls.handle(bash('test-start'));
  const won = rolls.handle(bash('test-end', { passed: true })).find((e) => e.type === 'jackpot');
  assert.equal(won.stats.renchan, 1);
  assert.equal(won.stats.since, 0);
  assert.deepEqual(won.stats.hits.map((h) => [h.odd, h.real]), [[true, true]]);
  rolls.handle({ kind: 'turn-end', session: 's' });
  assert.equal(rolls.stats().renchan, 1, 'resting does not end the chain');
  const again = createGame({ saved: rolls.saved() });
  assert.equal(again.snapshot().stats.hits.length, 1);
  assert.equal(again.snapshot().mode, 'increased');
});

test('the machine says when a goal is reached, unless you switched it off', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-feats-'));
  const seen = [];
  const domain = createDomainServer({ port: 0, configFile: path.join(dir, 'c.json'), onBroadcast: (m) => seen.push(m) });
  const port = await domain.listen();
  const run = (session_id, stdout, name = 'PostToolUse') => {
    domain.ingest({ hook_event_name: 'PreToolUse', session_id, cwd: '/p', tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_use_id: stdout });
    domain.ingest({ hook_event_name: name, session_id, cwd: '/p', tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_use_id: stdout, tool_response: { stdout }, error: stdout });
  };
  try {
    run('a', 'Tests: 3 passed, 3 total');
    assert.deepEqual(seen.filter((m) => m.type === 'feat').map((m) => m.ids[0]), ['green1']);
    assert.equal(seen.filter((m) => m.type === 'day').pop().today.testsGreen, 1);
    domain.setConfig({ feats: false });
    run('a', 'Tests: 1 failed, 3 total', 'PostToolUseFailure');
    run('a', 'Tests: 3 passed, 3 total');
    assert.equal(seen.filter((m) => m.type === 'feat').length, 1);
    const data = await (await fetch(`http://127.0.0.1:${port}/stats`)).json();
    assert.equal(data.today.fixes, 1);
    assert.equal(data.feats.length, FEATS.length);
    assert.equal(data.days.length, 1);
  } finally {
    await domain.close();
  }
  assert.ok(fs.existsSync(path.join(dir, 'feats.json')));
});
