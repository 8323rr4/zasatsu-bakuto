'use strict';

// Acting from the machine: answering permissions, reaching the terminal,
// going quiet, and the "ryoiki" command.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn, spawnSync } = require('node:child_process');
const installer = require('../src/install');
const { createDomainServer } = require('../src/server');
const { createTerminals, findOwner } = require('../src/terminal');
const { pickLanguage, TEXT } = require('../src/cli-text');

const HOOK = path.join(__dirname, '..', 'src', 'hook.js');
const CLI = path.join(__dirname, '..', 'bin', 'ryoiki.js');
const temp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `zb-${name}-`));
const ask = { hook_event_name: 'PermissionRequest', session_id: 's1', cwd: '/w/shop', tool_name: 'Bash', tool_input: { command: 'rm -rf build && echo "done"' } };

async function open(extra = {}) {
  const dir = temp('act');
  const seen = [];
  const domain = createDomainServer({ port: 0, configFile: path.join(dir, 'c.json'), onBroadcast: (m) => seen.push(m), setAnswer: () => true, terminals: createTerminals({ focus: async () => true }), ...extra });
  const port = await domain.listen();
  // Someone has to be looking at the machine for it to offer an answer.
  const screen = http.get({ host: '127.0.0.1', port, path: '/stream' }, (res) => res.resume());
  screen.on('error', () => {});
  await new Promise((r) => setTimeout(r, 60));
  return { domain, port, seen, dir, post: (route) => fetch(`http://127.0.0.1:${port}${route}`, { method: 'POST' }), close: () => (screen.destroy(), domain.close()) };
}
function hook(port, payload, args = []) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [HOOK, ...args], { env: { ...process.env, ZASATSU_PORT: String(port) } });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out }));
    child.stdin.end(JSON.stringify(payload));
  });
}
const pending = async (domain) => {
  for (let i = 0; i < 100; i++) {
    const s = domain.sessions().list.find((x) => x.answer);
    if (s) return s.answer;
    await new Promise((r) => setTimeout(r, 30));
  }
  return null;
};

test('a click on the machine answers the permission, with the whole request on screen', async () => {
  const { domain, port, post, close } = await open();
  try {
    domain.setConfig({ answer: true });
    for (const [behavior, expected] of [['allow', { behavior: 'allow' }], ['deny', { behavior: 'deny', message: 'Denied on the Zasatsu Bakuto machine.' }]]) {
      const answered = hook(port, ask, ['--answer']);
      const offer = await pending(domain);
      assert.equal(offer.text, ask.tool_input.command);
      assert.equal((await post(`/answer?id=nope&behavior=${behavior}`)).status, 404);
      assert.equal((await post(`/answer?id=${offer.id}&behavior=${behavior}`)).status, 204);
      const { code, out } = await answered;
      assert.equal(code, 0);
      assert.deepEqual(JSON.parse(out).hookSpecificOutput, { hookEventName: 'PermissionRequest', decision: expected });
      assert.equal((await post(`/answer?id=${offer.id}&behavior=allow`)).status, 404, 'an answer works once');
    }
  } finally {
    await close();
  }
});

test('off by default, for long requests, and once the conversation moves on, Claude Code asks as usual', async () => {
  const { domain, port, close } = await open();
  try {
    assert.deepEqual(await hook(port, ask, ['--answer']), { code: 0, out: '' });
    domain.setConfig({ answer: true });
    assert.deepEqual(await hook(port, { ...ask, tool_input: { command: 'x'.repeat(900) } }, ['--answer']), { code: 0, out: '' }, 'never offer what cannot be read whole');
    assert.deepEqual(await hook(port, { ...ask, tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Which?' }] } }, ['--answer']), { code: 0, out: '' });
    const waiting = hook(port, ask, ['--answer']);
    assert.ok(await pending(domain));
    domain.ingest({ ...ask, hook_event_name: 'PostToolUse', tool_response: { stdout: '' } });
    assert.deepEqual(await waiting, { code: 0, out: '' });
  } finally {
    await close();
  }
});

test('answering rewrites only our permission hook, and only when it is installed', () => {
  const file = path.join(temp('set'), 'settings.json');
  const mine = { matcher: 'Bash', hooks: [{ type: 'command', command: 'my-guard' }] };
  fs.writeFileSync(file, JSON.stringify({ hooks: { PermissionRequest: [mine] } }));
  assert.equal(installer.setAnswer(true, { settingsPath: file }), false);
  installer.install({ settingsPath: file, version: '2.1.340' });
  const before = fs.readFileSync(file, 'utf8');
  assert.equal(installer.setAnswer(true, { settingsPath: file }), true);
  const { hooks } = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(hooks.PermissionRequest[0], mine);
  assert.match(hooks.PermissionRequest[1].hooks[0].command, /--answer$/);
  assert.equal(hooks.PermissionRequest[1].hooks[0].async, undefined);
  assert.equal(hooks.PreToolUse[0].hooks[0].async, true);
  installer.setAnswer(false, { settingsPath: file });
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

test('a click on a terminal conversation brings its window forward', async () => {
  const shown = [];
  const { domain, port, post, close } = await open({ terminals: createTerminals({ focus: async (o) => (shown.push(o), true) }) });
  const prompt = { hook_event_name: 'UserPromptSubmit', session_id: 's1', cwd: '/w/shop', prompt: 'hi' };
  const send = () => fetch(`http://127.0.0.1:${port}/event`, { method: 'POST', body: JSON.stringify(prompt) });
  try {
    assert.equal((await send()).headers.get('x-want-window'), '1');
    const tell = (body) => fetch(`http://127.0.0.1:${port}/terminal`, { method: 'POST', body: JSON.stringify(body) });
    assert.equal((await tell({ session: 'unknown', pid: 500, name: 'WindowsTerminal' })).status, 400);
    assert.equal((await tell({ session: 's1', pid: '500; calc', name: 'x' })).status, 400);
    assert.equal((await tell({ session: 's1', pid: 500, name: 'WindowsTerminal' })).status, 204);
    assert.equal((await send()).headers.get('x-want-window'), null, 'looked up once');
    assert.equal(domain.sessions().list[0].link, true);
    assert.equal((await post('/open?session=s1')).status, 204);
    assert.deepEqual(shown, [{ pid: 500, name: 'WindowsTerminal' }]);
  } finally {
    await close();
  }
});

test('looking for the window above a process never throws', async () => {
  const owner = await findOwner(process.pid);
  assert.ok(owner === null || (Number.isInteger(owner.pid) && owner.name));
});

test('the quiet ends by itself and never lasts more than a week', async () => {
  const { domain, close } = await open();
  try {
    assert.equal(domain.setConfig({ quietUntil: 'soon' }).quietUntil, 0);
    assert.ok(domain.setConfig({ quietUntil: Date.now() + 1e12 }).quietUntil <= Date.now() + 7 * 24 * 60 * 60 * 1000);
    assert.equal(domain.setConfig({ quietUntil: 0 }).quietUntil, 0);
  } finally {
    await close();
  }
});

test('"ryoiki" speaks the language of the computer', () => {
  assert.equal(pickLanguage({ env: { LANG: 'pt_BR.UTF-8' } }), 'pt');
  assert.equal(pickLanguage({ env: {}, locale: 'pt-BR' }), 'pt');
  assert.equal(pickLanguage({ env: { LANG: 'C.UTF-8' }, locale: 'en-US' }), 'en');
  assert.equal(pickLanguage({ env: { LANG: 'fr_FR' } }), 'en');
  assert.equal(pickLanguage({ translation: 'en', env: { LANG: 'pt_BR' } }), 'en');
  assert.deepEqual(Object.keys(TEXT.pt), Object.keys(TEXT.en));
});

test('"ryoiki" installs, repairs and leaves nothing behind when asked', () => {
  const home = temp('cli');
  const file = path.join(home, 'settings.json');
  const data = path.join(home, 'data');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [CLI, ...args, '--settings', file], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, ZASATSU_HOME: data, ZASATSU_PORT: '4999', LC_ALL: 'pt_BR.UTF-8' } });
    return { ...r, text: r.stdout + r.stderr };
  };
  fs.writeFileSync(file, '{"model":"opus"}');
  fs.mkdirSync(data);
  fs.writeFileSync(path.join(data, 'config.json'), '{}');
  assert.match(run('status').text, /Rode "ryoiki doctor"/);
  assert.match(run('install').text, /Ligado ao Claude Code/);
  assert.match(run('status').text, /no lugar, com a linha de status/);
  assert.equal(run('nope').status, 1);
  fs.writeFileSync(path.join(data, 'my-notes.txt'), 'keep me');
  assert.match(run('uninstall', '--all').text, /Não apaguei/);
  assert.ok(fs.existsSync(path.join(data, 'my-notes.txt')));
  fs.rmSync(path.join(data, 'my-notes.txt'));
  assert.match(run('uninstall', '--all').text, /Apaguei suas configurações/);
  assert.ok(!fs.existsSync(data));
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { model: 'opus' });
});
