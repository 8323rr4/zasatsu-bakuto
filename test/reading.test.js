'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { firstFailedTest, firstError, milestone, changeOf, lastWords, modelName } = require('../src/reading');
const { contextFrom } = require('../src/context');
const { classify } = require('../src/classify');
const { createSessions } = require('../src/sessions');

test('names the first test that failed, whatever the runner', () => {
  const cases = [
    ['  ● cart › adds an item\n\n    expect(received).toBe(expected)', 'cart › adds an item'],
    [' FAIL  src/cart.test.ts > cart > adds an item\nAssertionError', 'src/cart.test.ts > cart > adds an item'],
    ['FAILED tests/test_cart.py::test_adds - assert 1 == 2\n1 failed, 3 passed', 'tests/test_cart.py::test_adds'],
    ['--- FAIL: TestAdds (0.00s)\n    cart_test.go:10', 'TestAdds'],
    ['test cart::adds ... FAILED\ntest result: FAILED. 1 passed; 1 failed', 'cart::adds'],
    ['ok 1 - a\nnot ok 2 - adds an item\n# fail 1', 'adds an item'],
    ['✔ fine (1ms)\n✖ adds an item (2.3ms)', 'adds an item'],
    ['✓ fine\n✗ keeps the session\nTests: 1 failed', 'keeps the session'],
    ['  1 failing\n\n  1) cart adds an item:\n     Error', 'cart adds an item:'],
    ['rspec ./spec/cart_spec.rb:12 # Cart adds an item', 'Cart adds an item'],
  ];
  for (const [text, name] of cases) assert.equal(firstFailedTest(text), name);
  assert.equal(firstFailedTest('✖ 3 problems (3 errors, 0 warnings)'), null);
});

test('finds the line that says what went wrong', () => {
  assert.equal(firstError("Exit code 2\nsrc/a.ts(3,1): error TS2304: Cannot find name 'x'."), "src/a.ts(3,1): error TS2304: Cannot find name 'x'.");
  assert.equal(firstError('Exit code 1\nC:\\app\\src\\a.js\n  3:10  error  x is not defined  no-undef'), 'a.js:3:10 error x is not defined no-undef');
  assert.equal(firstError('npm error code ENOENT\nnpm error Missing script: "buid"\nfatal: not a git repository'), 'fatal: not a git repository');
  assert.equal(firstError('Exit code 1\n0 errors'), null);
});

test('commits, pushes and pull requests', () => {
  assert.deepEqual(milestone('git commit -m "x"', '[main 3a580d2] Fix the cart\n 2 files changed'), { type: 'commit', text: 'Fix the cart', commit: true });
  assert.equal(milestone('git commit -m "x"', 'nothing to commit'), null);
  assert.deepEqual(milestone('git push -u origin fix', 'To github.com:x/y.git\n * [new branch]      fix -> fix'), { type: 'push', text: 'fix', commit: false });
  assert.equal(milestone('git push', 'Everything up-to-date'), null);
  assert.deepEqual(milestone('gh pr create --fill', 'https://github.com/x/y/pull/12'), { type: 'pr', text: 'PR #12' });
  assert.equal(milestone('git status', ''), null);
});

test('adds up what a turn changed and starts over on the next prompt', () => {
  const edit = (file, lines) => classify({ hook_event_name: 'PostToolUse', session_id: 'a', tool_name: 'Edit', tool_input: { file_path: file }, tool_response: { structuredPatch: [{ lines }] } });
  assert.deepEqual(changeOf({ tool_name: 'Write', tool_input: { file_path: 'x', content: 'a\nb' }, tool_response: { type: 'create', structuredPatch: [] } }), { file: 'x', added: 2, removed: 0 });
  const s = createSessions();
  s.note({ kind: 'turn-start', session: 'a' });
  s.note(edit('a.js', [' x', '+1', '+2', '-3']));
  s.note(edit('a.js', ['+1']));
  s.note(edit('b.js', ['-1']));
  assert.deepEqual(s.list()[0].work, { files: 2, added: 3, removed: 2 });
  s.note({ kind: 'turn-start', session: 'a' });
  assert.equal(s.list()[0].work, null);
});

test("keeps the agent's last words, without the marks", () => {
  assert.equal(lastWords('## Summary\n\nFixed the **login** bug in `auth.ts`. Tests pass.'), 'Fixed the login bug in auth.ts.');
  assert.equal(lastWords('```js\ncode\n```\n- See [the PR](https://x.y) for details'), 'See the PR for details');
  assert.equal(lastWords(''), null);
  assert.equal(lastWords(undefined), null);
  assert.ok(lastWords('word '.repeat(100)).length <= 160);
});

test('what broke stays on the line until the same thing works', () => {
  const s = createSessions();
  s.note({ kind: 'test-end', session: 'a', key: 'test', passed: false, failure: 'adds an item', reds: [{ key: 'test', scope: null }] });
  s.note({ kind: 'tool-done', session: 'a', key: 'Read:x' });
  assert.equal(s.list()[0].failure.text, 'adds an item');
  s.note({ kind: 'test-end', session: 'a', key: 'test', passed: true, greens: [{ key: 'test', scope: null }] });
  assert.equal(s.list()[0].failure, null);
});

test('whoever needs you comes first, the longest wait on top', () => {
  let t = 1;
  const s = createSessions({ now: () => t });
  const at = (session, kind) => { t += 1000; s.note({ kind, session, reason: 'permission', detail: session }); };
  at('w1', 'attention'); at('w2', 'attention'); at('e', 'turn-error'); at('b', 'tool-done');
  assert.deepEqual(s.list().map((x) => x.id), ['w1', 'w2', 'e', 'b']);
});

test('subagents and compaction show while they last', () => {
  const s = createSessions();
  const hook = (name, extra) => s.note(classify({ hook_event_name: name, session_id: 'a', ...extra }));
  assert.equal(classify({ hook_event_name: 'SubagentStart', agent_type: '', agent_id: 'i' }), null, "Claude Code's own helpers do not count");
  hook('SubagentStart', { agent_type: 'Explore', agent_id: '1' });
  hook('SubagentStart', { agent_type: 'Explore', agent_id: '2' });
  hook('SubagentStop', { agent_type: 'Explore', agent_id: '1' });
  assert.equal(s.list()[0].agents, 1);
  hook('PreCompact', {});
  assert.equal(s.list()[0].compacting, true);
  hook('PostCompact', {});
  assert.equal(s.list()[0].compacting, false);
});

test('the context in use comes from the conversation file when no status line runs', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zb-')), 'c.jsonl');
  const line = (input, extra = {}) => JSON.stringify({ message: { usage: { input_tokens: input, cache_read_input_tokens: 1000, output_tokens: 9 } }, ...extra });
  fs.writeFileSync(file, `${line(1)}\n${line(99000)}\n${line(5, { isSidechain: true })}\n{"type":"user"}\n`);
  assert.equal(contextFrom(file, 200000), 50);
  assert.equal(contextFrom(file, undefined), null, 'no window size, no guess');
  assert.equal(contextFrom('/etc/passwd', 200000), null);
});

test('model names people recognise', () => {
  assert.equal(modelName('claude-opus-5-6[1m]'), 'Opus 5.6');
  assert.equal(modelName('claude-opus-5'), 'Opus 5');
  assert.equal(modelName('claude-haiku-4-5-20251001'), 'Haiku 4.5');
  assert.equal(modelName('gpt'), null);
});
