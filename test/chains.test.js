'use strict';

// Thousands of made-up command lines whose real outcome is known: the machine
// may say it does not know, but never something false.

const test = require('node:test');
const assert = require('node:assert/strict');
const { classify } = require('../src/classify');
const { createSessions } = require('../src/sessions');
const { createFeats } = require('../src/feats');

const npm = (name, tool, out) => `\n> shop@1.0.0 ${name}\n> ${tool}\n\n${out}`;
const ESLINT_OK = '\n/p/src/a.ts\n  3:1  warning  Unexpected console  no-console\n\n✖ 1 problem (0 errors, 1 warning)\n';
const ESLINT_BAD = '\n/p/src/a.ts\n  3:1  error  x is not defined  no-undef\n\n✖ 1 problem (1 error, 0 warnings)\n';
const JEST_OK = 'PASS src/a.test.ts\nTests:       4 passed, 4 total\n';
const JEST_BAD = 'FAIL src/a.test.ts\n  ● cart › adds\n\nTests:       1 failed, 3 passed, 4 total\n';
const TSC_BAD = "src/a.ts(3,1): error TS2322: Type 'x' is not assignable.\n";
const VITE_OK = '✓ built in 1.20s\n';
const VITE_BAD = 'error during build:\nCould not resolve "./x"\n';
const STEPS = [
  ['npm run lint', 'lint', npm('lint', 'eslint .', ESLINT_OK), npm('lint', 'eslint .', ESLINT_BAD)],
  ['npx eslint .', 'lint', ESLINT_OK, ESLINT_BAD],
  ['yarn lint', 'lint', `$ eslint .${ESLINT_OK}`, `$ eslint .${ESLINT_BAD}`],
  ['npx tsc --noEmit', 'types', '', TSC_BAD],
  ['npm run typecheck', 'types', npm('typecheck', 'tsc', ''), npm('typecheck', 'tsc', TSC_BAD)],
  ['npm test', 'test', npm('test', 'jest', JEST_OK), npm('test', 'jest', JEST_BAD)],
  ['npx jest', 'test', JEST_OK, JEST_BAD],
  ['pytest -q', 'test', '4 passed in 0.10s\n', 'FAILED tests/test_a.py::test_x - assert 1 == 2\n1 failed, 3 passed in 0.10s\n'],
  ['go test ./...', 'test', 'ok  \tshop/cart\t0.2s\n', '--- FAIL: TestAdd (0.00s)\nFAIL\nFAIL\tshop/cart\t0.2s\n'],
  ['npm run build', 'build', npm('build', 'vite build', VITE_OK), npm('build', 'vite build', VITE_BAD)],
  ['npx vite build', 'build', VITE_OK, VITE_BAD],
  ['go build ./...', 'build', '', './main.go:3:1: undefined: x\n'],
  ['git push', null, 'To github.com:a/b.git\n   1234567..89abcde  main -> main\n', 'To github.com:a/b.git\n ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs\n'],
  ['git commit -am "npm test && done"', null, '[main 1234567] npm test && done\n 1 file changed\n', 'On branch main\nnothing to commit, working tree clean\n'],
  ['./deploy.sh', null, 'deployed\n', 'connection refused\n'],
];

// The same dice every time.
function dice(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const LAST = [
  ['cargo build', 'build', '    Finished dev [unoptimized] target(s) in 0.1s\n', 'error: could not compile `shop` (bin "shop") due to 1 previous error\n'],
  ['cargo test', 'test', 'running 4 tests\ntest result: ok. 4 passed; 0 failed; 0 ignored\n', 'error: could not compile `shop` (test "a") due to 1 previous error\n'],
  ['npx next build', 'build', ' ✓ Compiled successfully\n', ' ✓ Compiled successfully\n> Build error occurred\n'],
  ['npm run lint -- --max-warnings 0', 'lint', npm('lint', 'eslint .', ''), npm('lint', 'eslint .', `${ESLINT_OK}\nESLint found too many warnings (maximum: 0).\n`)],
  ['npm test -- --coverage', 'test', npm('test', 'jest', JEST_OK), npm('test', 'jest', `${JEST_OK}Jest: "global" coverage threshold for lines (90%) not met: 80%\n`)],
];
const ALL = [...STEPS, ...LAST];
const TAILS = ['', '', '', ' 2>&1 | tail -40', ' || true', '; echo done'];

test('whatever is chained, nothing false is said, and a green line leaves no red behind', () => {
  const random = dice(7);
  const pick = (list) => list[Math.floor(random() * list.length)];
  let known = 0;
  let judged = 0;
  for (let round = 0; round < 6000; round++) {
    const count = 1 + Math.floor(random() * 3);
    const steps = [];
    while (steps.length < count) {
      const step = pick(ALL);
      if (!steps.includes(step)) steps.push(step);
    }
    const tail = pick(TAILS);
    // Bash and PowerShell, joined by && or not.
    const joins = steps.map((_, i) => (i ? pick([' && ', ' && ', '; ', '; if ($?) { ']) : ''));
    const line = steps.reduce((all, s, i) => (!i ? s[0] : joins[i].endsWith('{ ') ? `${all}; if ($?) { ${s[0]} }` : all + joins[i] + s[0]), '') + tail;
    const breaks = steps.map(() => random() < 0.3);
    // Now and then a step breaks without a word of it in what it prints.
    const mute = !tail && !joins.includes('; ') && random() < 0.2;
    // What each step came to: ok, bad, or never, when the chain stopped before.
    const play = (broken) => {
      let going = true;
      return steps.map((s, i) => {
        if (i && joins[i] === '; ') going = true;
        if (!going) return 'never';
        going = !broken[i];
        return broken[i] ? 'bad' : 'ok';
      });
    };
    const run = (results) => {
      const text = steps.map((s, i) => (results[i] === 'never' ? '' : s[results[i] === 'bad' && (!mute || /commit/.test(s[0])) ? 3 : 2])).join('') + (/echo/.test(tail) ? 'done\n' : '');
      const last = results.slice(Math.max(0, joins.lastIndexOf('; ')));
      const failed = last.includes('bad') && !tail;
      const base = { session_id: 's', cwd: '/p', tool_name: 'Bash', tool_input: { command: line } };
      return classify(failed ? { ...base, hook_event_name: 'PostToolUseFailure', error: `Exit code 1\n${text}` } : { ...base, hook_event_name: 'PostToolUse', tool_response: { stdout: text, stderr: '' } });
    };
    const results = play(breaks);
    const said = run(results);
    const why = `${line} (${results})`;
    const truth = (kind) => {
      const mine = results.filter((r, i) => steps[i][1] === kind);
      return { ok: mine.includes('ok') && !mine.includes('bad'), some: mine.includes('ok'), bad: mine.includes('bad') };
    };
    if (said.kind === 'test-end') {
      if (said.passed === true) assert.ok(truth('test').ok, `tests green: ${why}`);
      if (said.passed === false) assert.ok(truth('test').bad, `tests red: ${why}`);
    }
    if (said.check && said.check.passed === true) assert.ok(truth(said.check.type).ok, `${said.check.type} ok: ${why}`);
    if (said.check && said.check.passed === false) assert.ok(truth(said.check.type).bad, `${said.check.type} broken: ${why}`);
    for (const r of said.reds || []) assert.ok(truth(r.key).bad, `red ${r.key}: ${why}`);
    for (const g of said.greens || []) assert.ok(truth(g.key).some, `green ${g.key}: ${why}`);
    if (said.milestone && said.milestone.commit) assert.ok(steps.some((s, i) => /commit/.test(s[0]) && results[i] === 'ok'), `commit: ${why}`);
    if (steps.some((s) => s[1])) {
      judged += 1;
      if (said.kind === 'test-end' ? said.passed !== null : said.check && said.check.passed !== null) known += 1;
    }
    // Mended, and the same line again with nothing hiding its exit code.
    if (tail || joins.includes('; ')) continue;
    const sessions = createSessions();
    const feats = createFeats({ dayKey: () => 'd' });
    sessions.note(said);
    feats.note(said);
    const again = run(steps.map(() => 'ok'));
    sessions.note(again);
    const seen = sessions.list()[0];
    assert.equal(seen.failure, null, `text left behind: ${why}`);
    assert.ok(!seen.lastCheck || seen.lastCheck.passed !== false, `badge left behind: ${why}`);
    assert.ok(!seen.lastTest || seen.lastTest.passed !== false, `tests left behind: ${why}`);
    assert.equal(feats.note(again).fixed, Boolean(said.reds && said.reds.length), `fixed: ${why}`);
  }
  assert.ok(known / judged > 0.7, `it knows most of the time: ${(100 * known / judged).toFixed(0)}%`);
});
