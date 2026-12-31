'use strict';

// What the machine tells you must be what happened: results behind pipes,
// background commands, PowerShell, errors, interruptions, and calls that
// are not calls.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { classify } = require('../src/classify');
const { readCommand } = require('../src/commands');
const { createMachine } = require('../src/machine');
const { createSessions, CONFIRM_MS } = require('../src/sessions');
const { createGame } = require('../src/game');
const { createDomainServer } = require('../src/server');

const hook = (hook_event_name, extra = {}) => ({ hook_event_name, session_id: 's1', cwd: 'C:\\code\\shop', ...extra });
const ran = (command, stdout, tool_name = 'Bash') => classify(hook('PostToolUse', { tool_name, tool_input: { command }, tool_response: { stdout, stderr: '' } }));
const broke = (command, error, extra = {}) => classify(hook('PostToolUseFailure', { tool_name: 'Bash', tool_input: { command }, error, ...extra }));
const types = (events) => events.map((e) => e.type);

test('a pipe or "|| true" hides the exit code: the output decides, or nobody knows', () => {
  assert.equal(ran('npm run build 2>&1 | tail -5', 'src/a.ts(3,1): error TS2304: Cannot find name').check.passed, false);
  assert.equal(ran('npm run build || true', 'npm error code ELIFECYCLE').check.passed, false);
  assert.equal(ran('npx eslint . | tail', '✖ 3 problems (3 errors, 0 warnings)').check.passed, false);
  assert.equal(ran('npx eslint . | tail', '✖ 3 problems (0 errors, 3 warnings)').check.passed, null, 'only warnings: not said to have failed');
  assert.equal(ran('npx tsc --noEmit | head', '').check.passed, true, 'tsc prints nothing when all is well');
  assert.equal(ran('npm run build | tail', '✓ built in 2.1s').check.passed, true);
  assert.equal(ran('npm run build | tail -1', 'something else').check.passed, null);
  assert.equal(ran('npm run build', 'anything').check.passed, true, 'exit code 0 is enough');
  assert.equal(ran('npm test | tail -3', 'done').passed, null);
});

test('counts from runners that hide behind a pipe', () => {
  assert.equal(ran('node --test | tail', 'ℹ tests 5\nℹ pass 3\nℹ fail 2').passed, false);
  assert.equal(ran('bun test | tail', ' 11 pass\n 1 fail\nRan 12 tests across 3 files.').passed, false);
  assert.equal(ran('ctest | tail', '80% tests passed, 1 tests failed out of 5').passed, false);
  assert.deepEqual(ran('ctest', '100% tests passed, 0 tests failed out of 5').summary, { passed: 5, failed: 0 });
  assert.deepEqual(ran('cargo test', 'test result: ok. 4 passed; 0 failed; 0 ignored\ntest result: ok. 6 passed; 0 failed; 0 ignored').summary, { passed: 10, failed: 0 }, 'every binary counts');
  assert.deepEqual(broke('bundle exec rspec', 'Exit code 1\n12 examples, 1 failure').summary, { passed: 11, failed: 1 });
  assert.deepEqual(broke('vendor/bin/phpunit', 'Exit code 1\nTests: 12, Assertions: 30, Failures: 1.').summary, { passed: 11, failed: 1 });
});

test('the names of passing tests are not failures', () => {
  for (const line of ['✓ shows 2 errors when invalid', '✔ returns exit code 1', 'ok 3 - got 500 errors', 'test parses 3 failures ... ok']) {
    assert.equal(ran('npm test', `${line}\n5 passed`).passed, true, line);
    assert.equal(ran('npm test | tail', `${line}\n5 passed`).passed, true, `${line} (piped)`);
  }
});

test('PowerShell runs tests and builds too', () => {
  assert.equal(classify(hook('PreToolUse', { tool_name: 'PowerShell', tool_input: { command: 'npm test' } })).kind, 'test-start');
  assert.deepEqual(ran('npm test', '8 passed', 'PowerShell').summary, { passed: 8, failed: null });
  assert.equal(ran('.\\gradlew.bat build', 'BUILD SUCCESSFUL in 3s', 'PowerShell').check.type, 'build');
  assert.equal(readCommand('& "C:\\Program Files\\nodejs\\npm.cmd" test').kind, 'test');
});

test('more ways to run tests, and words that are not', () => {
  for (const c of ['npm t', 'npm run test:unit', 'npm --prefix app test', 'pnpm -r test', 'pnpm --filter web test', 'yarn workspace web test', 'turbo run test', 'nx test api',
    'php artisan test', 'python manage.py test', 'swift test', 'flutter test', 'timeout 60 npx vitest run', 'cross-env CI=1 jest', 'cd app && npm test', 'just test']) {
    assert.equal(readCommand(c)?.kind, 'test', c);
  }
  for (const c of ['npm run tests-fake', 'npm install', 'cat <<EOF > a.md\nnpm test\nEOF', 'cargo test --help', 'grep -r "npm test" .', 'git commit -m "npm test"']) {
    assert.equal(readCommand(c), null, c);
  }
});

test('a command sent to the background has no result yet', () => {
  assert.equal(classify(hook('PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test', run_in_background: true } })).kind, 'tool-start');
  const started = classify(hook('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test', run_in_background: true }, tool_response: { stdout: '', backgroundTaskId: 'b1' } }));
  assert.equal(started.kind, 'tool-done');
  const build = classify(hook('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm run build' }, tool_response: { stdout: '', backgroundTaskId: 'b1' } }));
  assert.equal(build.check, undefined);
});

test('stopped, timed out or never started: that is not a red test', () => {
  assert.equal(broke('npm test', 'Exit code 1\n1 failed').passed, false);
  assert.equal(broke('npm test', 'aborted', { is_interrupt: true }).passed, null);
  const slow = broke('npm test', 'Exit code 143\nCommand timed out after 2m 0s\n3 passed');
  assert.deepEqual([slow.passed, slow.cut], [null, true]);
  assert.equal(broke('npm run build && npm test', 'Exit code 2\nerror TS1005').passed, null, 'the build broke, the tests never ran');
  assert.equal(broke('npm run build && npm test', 'Exit code 1\n2 failed, 3 passed').passed, false);
  const s = createSessions();
  s.note({ kind: 'test-end', session: 'a', passed: true, summary: { passed: 3 } });
  s.note({ kind: 'test-end', session: 'a', passed: null, cut: true });
  assert.equal(s.list()[0].lastTest.passed, true, 'a cut run does not erase the last real result');
});

test('only notifications that need you are calls', () => {
  const n = (notification_type, message = 'x') => classify(hook('Notification', { notification_type, message }));
  for (const quiet of ['auth_success', 'agent_completed', 'elicitation_complete', 'elicitation_response', 'quota_auto_resume_fired', 'plugin_notification']) assert.equal(n(quiet), null, quiet);
  assert.deepEqual([n('permission_prompt').kind, n('permission_prompt').reason], ['attention', 'permission']);
  assert.equal(n('elicitation_dialog').reason, 'question');
  assert.equal(n('idle_prompt').kind, 'idle');
  const ask = classify(hook('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'rm -rf /home/x/data' } }));
  assert.deepEqual([ask.kind, ask.reason, ask.detail], ['attention', 'permission', '$ rm -rf /home/x/data'], 'says the whole command');
  const question = classify(hook('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Which  database?' }] } }));
  assert.deepEqual([question.reason, question.detail], ['question', 'Which database?']);
});

test('the reminder after a finished turn neither calls again nor holds the domain', () => {
  const m = createMachine({ game: createGame({ random: () => 0.99 }) });
  const send = (session, kind, extra) => m.handle({ session, label: session, kind, ...extra });
  send('a', 'turn-start');
  send('b', 'turn-start');
  send('a', 'turn-end');
  assert.deepEqual(send('a', 'idle').events, []);
  assert.equal(m.sessions.find('a').state, 'done');
  assert.ok(types(send('b', 'turn-end').events).includes('collapse'), 'the domain closes');
});

test('an unanswered prompt calls once; an answered one stops waiting', () => {
  let t = 1;
  const sessions = createSessions({ now: () => t });
  const m = createMachine({ game: createGame({ random: () => 0.99, now: () => t }), sessions });
  const ask = { session: 'a', label: 'a', kind: 'attention', reason: 'permission', ask: true, detail: '$ npm publish' };
  const again = { session: 'a', label: 'a', kind: 'attention', reason: 'permission', confirmed: true, detail: 'Claude needs your permission' };
  m.handle({ session: 'a', label: 'a', kind: 'turn-start' });
  assert.ok(types(m.handle(ask).events).includes('attention'));
  t += 6000;
  assert.deepEqual(m.handle(again).events, [], 'the notification 6 s later is the same call');
  assert.equal(sessions.list()[0].asks, '$ npm publish', 'and does not replace what it asks');
  t += 60000;
  assert.equal(sessions.list()[0].state, 'waiting', 'still waiting');
  m.handle({ session: 'a', label: 'a', kind: 'tool-done', ranMs: 20000 });
  assert.equal(sessions.find('a').waited, 46000, 'the 20 s the tool ran are not waiting');
  m.handle(ask);
  t += CONFIRM_MS;
  assert.equal(sessions.list()[0].state, 'working', 'no reminder came: you answered');
});

test('an API error or usage limit ends the turn and says so; Esc ends it too', () => {
  const m = createMachine({ game: createGame({ random: () => 0.99 }) });
  m.handle(classify(hook('UserPromptSubmit', { prompt: 'go' })));
  const { events } = m.handle(classify(hook('StopFailure', { error: 'rate_limit', last_assistant_message: 'API Error: Rate limit reached' })));
  const end = events.find((e) => e.type === 'turn-end');
  assert.equal(end.how, 'limit');
  const line = m.sessions.list()[0];
  assert.deepEqual([line.state, line.why, line.asks, line.turnStartedAt], ['error', 'limit', 'API Error: Rate limit reached', null]);
  m.handle(classify(hook('UserPromptSubmit', { prompt: 'again' })));
  const stopped = m.handle(classify(hook('Interrupt', { source: 'user', reason: 'stop' }))).events;
  assert.equal(stopped.find((e) => e.type === 'turn-end').how, 'interrupted');
  assert.equal(m.sessions.list()[0].state, 'idle');
  m.handle(classify(hook('SessionEnd', { reason: 'other' })));
  assert.equal(m.sessions.list().length, 0, 'its line goes away');
});

test('a turn that ends with tasks in the background says how many', () => {
  const m = createMachine({ game: createGame({ random: () => 0.99 }) });
  m.handle(classify(hook('UserPromptSubmit', { prompt: 'go' })));
  const { events } = m.handle(classify(hook('Stop', { background_tasks: [{ id: 'x', type: 'shell' }] })));
  assert.equal(events.find((e) => e.type === 'turn-end').background, 1);
  assert.equal(m.sessions.list()[0].background, 1);
});

test('during the 4:11 round red tests heal, green ones pay, and both say the result', () => {
  const game = createGame({ random: () => 0.99, pickSymbol: () => 7, saved: { carried: true } });
  const m = createMachine({ game });
  const send = (kind, extra) => m.handle({ session: 'a', label: 'a', kind, ...extra }).events;
  send('turn-start');
  send('test-start');
  send('test-end', { passed: true });
  assert.ok(game.inRound());
  const red = send('test-end', { passed: false, summary: { passed: 1, failed: 1 } })[0];
  assert.deepEqual([red.type, red.tests.passed], ['heal', false]);
  assert.equal(send('test-end', { passed: true })[0].type, 'bonus');
});

test('no request brings the server down, and no other site reads it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-'));
  const domain = createDomainServer({ port: 0, configFile: path.join(dir, 'c.json') });
  const port = await domain.listen();
  const status = (p, headers = {}) => new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: p, headers }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject));
  try {
    assert.equal(await status('/custom/%'), 400);
    assert.equal(await status('//'), 400);
    assert.equal(await status('/health', { 'Sec-Fetch-Site': 'cross-site' }), 403);
    assert.equal(await status('/health', { Origin: 'https://example.com' }), 403);
    const weird = await fetch(`http://127.0.0.1:${port}/event`, { method: 'POST', body: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 5, tool_input: 'x', session_id: {} }) });
    assert.ok(weird.status < 600);
    assert.equal(await status('/health'), 200, 'still up');
  } finally {
    await domain.close();
  }
});

test('a permission stays on screen while other work goes on beside it', () => {
  let at = 1e9;
  const sessions = createSessions({ now: () => at });
  const note = (event, extra, wait = 100) => {
    at += wait;
    return sessions.note(classify(hook(event, extra)));
  };
  const state = () => sessions.list()[0].state;
  const asking = { tool_name: 'Bash', tool_input: { command: 'npm publish' } };
  const read = { tool_name: 'Read', tool_input: { file_path: 'a.js' }, tool_response: {} };
  const ask = () => {
    note('PreToolUse', asking);
    note('PermissionRequest', asking);
  };
  ask();
  note('PostToolUse', { ...read, agent_id: 'sub1' }, 5000);
  note('PreToolUse', { ...read, agent_id: 'sub1' }, 5000);
  assert.equal(state(), 'waiting', 'a subagent answers nothing');
  note('PostToolUse', read);
  assert.equal(state(), 'waiting', 'nor does a call sent along with it');
  assert.equal(sessions.list()[0].asks, '$ npm publish');
  note('PostToolUse', { ...asking, tool_response: { stdout: '' } });
  assert.equal(state(), 'working', 'that very call ended: you answered');
  ask();
  note('PreToolUse', read, 4000);
  assert.equal(state(), 'working', 'the agent went on with something else: you said no');
  ask();
  note('UserPromptSubmit', { prompt: 'no, wait' });
  assert.equal(state(), 'working');
});

test('a jackpot put off by red tests waits for green tests, not for the next tool', () => {
  const game = createGame({ random: () => 0.9999, saved: { carried: true } }); // the draw itself never wins
  const signal = (kind, extra) => ({ kind, session: 's', label: 'x', tool: 'Read', key: 'Read:a.js', ...extra });
  game.handle(signal('turn-start'));
  for (let i = 0; i < 20; i++) assert.ok(!game.handle(signal('tool-done')).some((e) => e.type === 'riichi' || e.type === 'jackpot'));
  game.handle(signal('test-start', { key: 'test' }));
  assert.ok(game.handle(signal('test-end', { key: 'test', passed: true })).some((e) => e.type === 'jackpot'));
});

test('log lines are not results, and what follows the tests is not the tests', () => {
  assert.equal(ran('npx jest', 'Retrying 2 failed requests\n2 failed requests recovered\nTests:       5 passed, 5 total').passed, true);
  assert.equal(ran('npx jest | tail -20', 'error: connection refused (expected)\nTests:       5 passed, 5 total').passed, true);
  assert.equal(ran('pytest | tail', '===== 5 passed, 1 error in 0.31s =====').passed, false);
  assert.deepEqual(ran('npx vitest run | tail', ' Test Files  1 failed | 2 passed (3)\n      Tests  1 failed | 11 passed (12)').summary, { passed: 11, failed: 1 });
  const pushed = broke('npm test && git push', 'Exit code 1\n# pass 12\n# fail 0\nTo github.com:x/y.git\n ! [rejected] main -> main (fetch first)\nerror: failed to push some refs');
  assert.equal(pushed.passed, true);
  assert.equal(broke('npm test && git push', 'Exit code 1\n# pass 11\n# fail 1').passed, false);
  assert.equal(broke('npm run build && git push', 'Exit code 1\n✓ built in 2.1s\n ! [rejected] main -> main\nerror: failed to push some refs').check.passed, true);
  assert.equal(ran('tsc --noEmit | grep src/foo.ts', '').check.passed, null);
  assert.equal(ran('tsc --noEmit | grep error', '').check.passed, true);
  assert.equal(ran('turbo build | tail', ' Tasks:    3 successful, 4 total\nFailed:    web#build\n ERROR  run failed: command  exited (1)').check.passed, false);
});

test('a rejected push or a pull request that was not made is not announced', () => {
  assert.equal(ran('git push 2>&1 | tail -3', ' ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs').milestone, null);
  assert.equal(ran('gh pr create --fill 2>&1 | tail -1', 'pull request create failed: GraphQL: No commits between main and x').milestone, null);
  assert.equal(ran('git commit -m "docs: explain git push"', '[main 1234567] docs: explain git push').milestone.type, 'commit');
  assert.equal(ran('git push', '   1234567..89abcde  main -> main').milestone.text, 'main');
});

test('a small error leaves the line when the agent moves on; broken tests stay until they pass', () => {
  const sessions = createSessions();
  sessions.note(broke('ls foo', 'Exit code 2\nls: cannot access foo'));
  assert.ok(sessions.list()[0].failure);
  sessions.note(classify(hook('PreToolUse', { tool_name: 'Read', tool_input: { file_path: 'a.js' } })));
  assert.equal(sessions.list()[0].failure, null);
  sessions.note(broke('npm test', 'Exit code 1\n✗ sums the cart\n1 failed'));
  sessions.note(classify(hook('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: 'a.js' } })));
  assert.ok(sessions.list()[0].failure);
  sessions.note(ran('npm test', '12 passed'));
  assert.equal(sessions.list()[0].failure, null);
});

test('a check nobody can judge is a question mark, not a failure', () => {
  const s = createSessions();
  s.note(ran('npm run lint 2>&1 | tail -20', '\n> shop@1.0.0 lint\n> eslint .\n'));
  assert.equal(s.list()[0].lastCheck.passed, null);
  const context = { window: {} };
  require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'lines.js'), 'utf8'), context);
  assert.deepEqual({ ...context.window.DomainLines.checkChip(s.list()[0].lastCheck) }, { result: 'unknown', text: 'lint ?', key: 'checkUnknown' });
});

test('in a chain of checks, the one that broke gets the blame', () => {
  const both = broke('npm run lint && npm run build', 'Exit code 1\n\n> shop@1.0.0 lint\n> eslint .\n\n\n> shop@1.0.0 build\n> vite build\n\nerror during build:\nCould not resolve "./x"');
  assert.deepEqual(both.check, { type: 'build', passed: false });
  const first = broke('npm run lint && npm run build', 'Exit code 1\n\n> shop@1.0.0 lint\n> eslint .\n\n✖ 1 problem (1 error, 0 warnings)');
  assert.deepEqual(first.check, { type: 'lint', passed: false });
  assert.equal(broke('npx eslint . && npx webpack', 'Exit code 2\nOops').check.passed, null, 'nobody says which');
  assert.deepEqual(broke('npx eslint . && npx tsc', 'Exit code 2\nsrc/a.ts(1,1): error TS1005: x').check, { type: 'types', passed: false });
  assert.deepEqual(broke('npm run lint && npx tsc --noEmit', 'Exit code 2\n\n> shop@1.0.0 lint\n> eslint .\n\nsrc/a.ts(1,1): error TS1005: x').check, { type: 'types', passed: false });
  const pushed = broke('go test ./... && git push', 'Exit code 1\nok  \tshop\t0.2s\nTo github.com:a/b.git\n ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs');
  assert.equal(pushed.passed, true, 'the push was rejected, the tests passed');
  const built = broke('npm test && npm run build', 'Exit code 1\n\n> shop@1.0.0 test\n> jest\n\nTests:       12 passed, 12 total\n\n> shop@1.0.0 build\n> vite build\n\nerror during build:\nCould not resolve "./x"');
  assert.deepEqual([built.passed, built.check, built.failure], [true, { type: 'build', passed: false }, 'error during build:']);
  const lint = broke('npm run lint && npm test', 'Exit code 1\n\n> shop@1.0.0 lint\n> eslint .\n\n✖ 1 problem (1 error, 0 warnings)');
  assert.deepEqual([lint.passed, lint.check], [null, { type: 'lint', passed: false }], 'the tests never ran');
});

test('PowerShell chains without &&, and `set -e` scripts, stop at the first failure too', () => {
  const tests = '\n> shop@1.0.0 test\n> jest\n\nFAIL a.test.js\nTests:  1 failed, 1 total';
  const build = '\n> shop@1.0.0 build\n> vite build\n\nerror during build:\nx';
  assert.equal(broke('npm run build; if ($?) { npm test }', `Exit code 1\n\n> shop@1.0.0 build\n> vite build\n${tests}`).passed, false);
  for (const line of ['npm run build; if ($?) { npm test }', 'npm run build; if ($LASTEXITCODE -ne 0) { exit 1 }; npm test', 'set -e\nnpm run build\nnpm test']) {
    const s = broke(line, `Exit code 1\n${build}`);
    assert.deepEqual([s.passed, s.check], [null, { type: 'build', passed: false }], line);
  }
});

test('a script that is not there, a long output cut in the middle and scripts inside scripts blame nobody else', () => {
  const lint = '\n> shop@1.0.0 lint\n> eslint .\n\n';
  const missing = broke('npm run lint && npm test', `Exit code 1\n${lint}npm error Missing script: "test"`);
  assert.deepEqual([missing.passed, missing.check, missing.greens.map((g) => g.key)], [null, undefined, ['lint']]);
  assert.equal(broke('npm run lint && npm test', `Exit code 1\n${lint}... [51234 characters truncated] ...\nTests: 1 failed, 11 passed, 12 total`).passed, false);
  assert.equal(broke('npm run lint && npm test', `Exit code 1\n${lint}... [51234 characters truncated] ...\nbye`).check, undefined);
  const nested = broke('npm test && npm run build', 'Exit code 1\n\n> shop@1.0.0 test\n> npm run build && jest\n\n\n> shop@1.0.0 build\n> vite build\n\nbuilt in 1s\nTests: 1 failed, 11 passed, 12 total');
  assert.deepEqual([nested.passed, nested.check], [false, undefined]);
});

test('commands joined by ; are judged one by one', () => {
  const [test1, lint, build] = ['\n> shop@1.0.0 test\n> jest\n\nTests: 12 passed, 12 total\n', '\n> shop@1.0.0 lint\n> eslint .\n', '\n> shop@1.0.0 build\n> vite build\n\nerror during build:\nx'];
  const a = broke('npm test; npm run build', `Exit code 1\n${test1}${build}`);
  assert.deepEqual([a.passed, a.check, a.failure], [true, { type: 'build', passed: false }, 'error during build:']);
  const b = broke('npm run lint; npm run build', `Exit code 1\n${lint}${build}`);
  assert.deepEqual([b.check, b.reds.map((r) => r.key)], [{ type: 'build', passed: false }, ['build']]);
  const c = broke('npm run build; if ($LASTEXITCODE -eq 0) { npm run lint; if ($?) { npm test } }', 'Exit code 1\n\n> shop@1.0.0 build\n> vite build\n\nbuilt in 1s\n\n> shop@1.0.0 lint\n> eslint .\n\n> shop@1.0.0 test\n> jest\n\nTests: 1 failed, 3 passed, 4 total');
  assert.deepEqual([c.passed, c.greens.map((g) => g.key)], [false, ['build', 'lint']]);
  assert.equal(ran('npm run build 2>&1 | tail -20', '✓ built in 1.03s\nError: boom\n    at x').check.passed, null);
});

test('a pipe may cut the name of the script; some scripts are never named', () => {
  const lint = '\n> shop@1.0.0 lint\n> eslint .\n\n';
  const jest = '  ● a › b\n\nTests:       1 failed, 11 passed, 12 total';
  assert.deepEqual([ran('npm run lint && npm test 2>&1 | tail -30', lint + jest)].map((s) => [s.passed, s.failure, s.greens.map((g) => g.key)])[0], [false, 'a › b', ['lint']]);
  assert.deepEqual(ran('npm run lint && npm run build | tail -5', `${lint}error during build:\nx`).check, { type: 'build', passed: false });
  for (const line of ['npm run lint && npm --prefix web test', 'npm run lint && npm test --silent', 'npm run lint && pnpm --filter web test', 'npm run lint && pnpm -r test']) {
    const s = broke(line, `Exit code 1\n${lint}${jest}`);
    assert.deepEqual([s.passed, s.check], [false, undefined], line);
  }
  const e2e = broke('npx vitest run && npx playwright test', 'Exit code 1\n Tests  12 passed (12)\n  1) [chromium] › a.spec.ts:3:1 › login\n  1 failed\n  4 passed (4s)');
  assert.deepEqual(e2e.reds.map((r) => r.scope.suite), ['e2e']);
});

test('questions stay while a subagent works; an answer given on the machine shows at once', () => {
  const s = createSessions();
  const note = (event, extra) => s.note(classify(hook(event, extra)));
  const question = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Which color?' }] } };
  note('PreToolUse', question);
  note('PostToolUse', { tool_name: 'Read', tool_input: { file_path: 'a' }, tool_response: {}, agent_id: 'sub' });
  assert.equal(s.list()[0].state, 'waiting');
  note('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: { ...question.tool_input, answers: { 'Which color?': 'Blue' } }, tool_response: {} });
  assert.equal(s.list()[0].state, 'working');
  const ask = { tool_name: 'Bash', tool_input: { command: 'rm x' }, agent_id: 'sub' };
  note('PermissionRequest', ask);
  s.answered('s1');
  assert.equal(s.list()[0].state, 'working');
  note('PermissionRequest', ask);
  note('SubagentStop', { agent_id: 'sub', agent_type: 'Explore' });
  assert.equal(s.list()[0].state, 'working', 'whoever asked is gone');
});

test('commit and push in one go is a commit too; another test file going green fixes nothing', () => {
  const { milestone } = ran('git commit -am "x" && git push', '[main 1234567] x\n 1 file changed\nTo github.com:a/b.git\n   1234567..89abcde  main -> main');
  assert.deepEqual([milestone.type, milestone.commit], ['push', true]);
  const feats = require('../src/feats').createFeats({ dayKey: () => 'd' });
  feats.note(broke('npx vitest run a.test.js', 'Exit code 1\n Tests  1 failed (1)'));
  assert.equal(feats.note(ran('npx vitest run b.test.js', ' Tests  4 passed (4)')).fixed, false);
  assert.equal(feats.note(ran('npx vitest run a.test.js', ' Tests  1 passed (1)')).fixed, true);
  feats.note(broke('npx vitest run a.test.js', 'Exit code 1\n Tests  1 failed (1)'));
  assert.equal(feats.note(ran('npx vitest run', ' Tests  9 passed (9)')).fixed, true, 'all of them covers that one');
});

test('what broke leaves the line once it works again, however it was typed', () => {
  const pairs = [
    ['npm run lint && npm run build', 'Exit code 1\n\n> shop@1.0.0 lint\n> eslint .\n\n> shop@1.0.0 build\n> vite build\n\nerror during build:\nx', 'npm run lint && npm run build', 'built in 1.2s', true],
    ['npx jest a.test.js', 'Exit code 1\n● soma › um\nTests: 1 failed, 1 total', 'npx jest a.test.js 2>&1 | tail -20', 'Tests:       4 passed, 4 total', true],
    ['npx jest a.test.js', 'Exit code 1\n● soma › um\nTests: 1 failed, 1 total', 'npx jest --verbose ./a.test.js b.test.js', 'Tests:       4 passed, 4 total', true],
    ['npx jest auth', 'Exit code 1\n● a › b\nTests: 1 failed, 1 total', 'npx jest cart', 'Tests:       4 passed, 4 total', false],
    ['npm run test:unit', 'Exit code 1\n● a › b\nTests: 1 failed, 1 total', 'npm run test:e2e', '3 passed', false],
    ['npm run test:unit', 'Exit code 1\n● a › b\nTests: 1 failed, 1 total', 'npm test', '3 passed', true],
    ['pytest tests/a', 'Exit code 1\nFAILED tests/a/test_x.py::test_y - x\n1 failed in 0.1s', 'pytest tests/b', '3 passed in 0.1s', false],
    ['pytest tests/a/test_x.py', 'Exit code 1\nFAILED tests/a/test_x.py::test_y - x\n1 failed in 0.1s', 'pytest tests/', '3 passed in 0.1s', true],
    ['npx eslint src/a.js', 'Exit code 1\n  1:1  error  no x', 'npx eslint src/b.js', '', false],
    ['cd web && npm run build', 'Exit code 1\nerror during build:\nx', 'cd api && npm run build', '', false],
    ['npx jest a.test.js -t um', 'Exit code 1\n● soma › um\nTests: 1 failed, 1 total', 'npx jest a.test.js', 'Tests: 4 passed, 4 total', true],
    ['npm test', 'Exit code 1\nFAIL src/cart.test.js\n● a › b\nTests: 1 failed, 1 total', 'npx jest auth', 'Tests: 4 passed, 4 total', false],
    ['npm test', 'Exit code 1\nFAIL src/cart.test.js\n● a › b\nTests: 1 failed, 1 total', 'npx jest cart', 'Tests: 4 passed, 4 total', true],
    ['pytest', 'Exit code 1\nFAILED tests/test_a.py::test_x - e\n1 failed in 0.1s', 'npm test', 'Tests: 4 passed, 4 total', false],
    ['npm run test:e2e', 'Exit code 1\n● a › b\nTests: 1 failed, 1 total', 'npm test', 'Tests: 4 passed, 4 total', false],
    ['npm run lint', 'Exit code 1\n  1:1  error  no x', 'npx prettier --check .', '', false],
    ['npm run lint', 'Exit code 1\n  1:1  error  no x', 'npm run lint && npm test', 'Tests: 4 passed, 4 total', true],
    ['npm run lint', 'Exit code 1\n  1:1  error  no x', 'npm run lint:fix', '', true],
    ['npm run lint', 'Exit code 1\n/p/src/a.js\n  1:1  error  no x', 'npx eslint src --fix', '', true],
    ['npx eslint .', 'Exit code 1\n/p/web/src/a.js\n  1:1  error  no x', 'cd api && npx eslint src', '', false],
    ['npx eslint .', 'Exit code 1\n/p/web/src/a.js\n  1:1  error  no x', 'cd web && npx eslint src', '', true],
    ['npm run lint', 'Exit code 1\n/p/web/a.js\n  1:1  error  no x', 'npx eslint src --fix', '', false],
    ['npx tsc --noEmit', 'Exit code 2\na.ts(1,1): error TS1005: x', 'npx tsc --noEmit -p tsconfig.json', '', true],
    ['npm run build; if ($?) { npm test }', 'Exit code 1\n\n> shop@1.0.0 build\n> vite build\n\nbuilt in 1s\n\n> shop@1.0.0 test\n> jest\n\nFAIL a.test.js\n● a › b\nTests: 1 failed, 1 total', 'npm test', 'Tests: 1 passed, 1 total', true],
    ['npm test -- -t "adds an item"', 'Exit code 1\n● a › b\nTests: 1 failed, 1 total', "npm test -- -t 'adds an item'", '1 passed', true],
  ];
  for (const [red, redText, green, greenText, over] of pairs) {
    const sessions = createSessions();
    const feats = require('../src/feats').createFeats({ dayKey: () => 'd' });
    const first = broke(red, redText);
    const second = ran(green, greenText);
    sessions.note(first);
    feats.note(first);
    assert.ok(sessions.list()[0].failure, red);
    sessions.note(second);
    assert.equal(sessions.list()[0].failure === null, over, `${red} -> ${green}`);
    assert.equal(feats.note(second).fixed, over, `${red} -> ${green}`);
  }
});

test('a commit made before the rest of the line failed is still a commit; in a folder that is not there, nothing ran', () => {
  assert.equal(broke('git commit -am x && git push', 'Exit code 1\n[main 1234567] x\nTo x\n ! [rejected] main -> main\nerror: failed to push some refs').milestone.commit, true);
  assert.equal(broke('cd nope && npm test', 'Exit code 1\nbash: line 1: cd: nope: No such file or directory').passed, null);
});

test('tests and a commit on one line count as both; a page that did not build is no build', () => {
  const s = ran('npm test && git commit -am "x"', 'Tests: 3 passed, 3 total\n[main 1234567] x\n 1 file changed');
  assert.deepEqual([s.passed, s.milestone.commit], [true, true]);
  assert.equal(ran('npm run build 2>&1 | tail -30', ' ✓ Compiled successfully\nError occurred prerendering page "/x"\nExport encountered an error on /x/page').check.passed, false);
  assert.equal(ran('npx vitest run | tail', ' Tests  4 passed (4)\n     Errors  1 error').passed, false);
  assert.equal(ran('npx vitest run | tail', 'FAILED to connect, retrying\n Tests  12 passed (12)').passed, true);
});
