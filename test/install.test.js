'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { install, uninstall, inspect, MARKER } = require('../src/install');

function tempSettings(content) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zb-'));
  const file = path.join(dir, 'settings.json');
  if (content !== undefined) fs.writeFileSync(file, JSON.stringify(content));
  return file;
}
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const feverCount = (settings) =>
  Object.values(settings.hooks || {}).flat().flatMap((g) => g.hooks).filter((h) => h.command.includes(MARKER)).length;

const existing = {
  model: 'opus',
  hooks: {
    PostToolUse: [{ matcher: 'Edit|Write', hooks: [{ type: 'command', command: 'prettier --write' }] }],
  },
};

test('install keeps other settings and hooks, and is idempotent', () => {
  const file = tempSettings(existing);
  const { backupPath } = install({ settingsPath: file, version: '2.1.340' });
  install({ settingsPath: file, version: '2.1.340' });
  const settings = read(file);
  assert.equal(settings.model, 'opus');
  assert.equal(settings.hooks.PostToolUse[0].hooks[0].command, 'prettier --write');
  assert.equal(feverCount(settings), 11);
  assert.equal(settings.hooks.Stop[0].matcher, undefined);
  assert.equal(settings.hooks.PreToolUse[0].matcher, '*');
  assert.equal(settings.hooks.PreToolUse[0].hooks[0].async, true);
  assert.ok(fs.existsSync(backupPath));
});

test('uninstall removes only our hooks', () => {
  const file = tempSettings(existing);
  install({ settingsPath: file, version: '2.1.340' });
  assert.equal(uninstall({ settingsPath: file }).removed, 11);
  assert.deepEqual(read(file), existing);
});

test('install creates a missing settings file', () => {
  const file = tempSettings();
  install({ settingsPath: file, version: '2.1.340' });
  assert.equal(feverCount(read(file)), 11);
});

test('install refuses to touch invalid JSON', () => {
  const file = tempSettings();
  fs.writeFileSync(file, '{ nope');
  assert.throws(() => install({ settingsPath: file, version: '2.1.340' }), /not valid JSON/);
  assert.equal(fs.readFileSync(file, 'utf8'), '{ nope');
});

test('hooks from before the rename (--agent-fever) are replaced, not doubled', () => {
  const legacy = { type: 'command', command: 'node "/old/src/hook.js" --agent-fever', async: true };
  const file = tempSettings({ hooks: { Stop: [{ hooks: [legacy] }], PreToolUse: [{ matcher: '*', hooks: [legacy] }] } });
  install({ settingsPath: file, version: '2.1.340' });
  const all = Object.values(read(file).hooks).flat().flatMap((g) => g.hooks);
  assert.equal(all.filter((h) => h.command.includes('--agent-fever')).length, 0);
  assert.equal(feverCount(read(file)), 11);
  assert.equal(uninstall({ settingsPath: file }).removed, 11);
  assert.equal(read(file).hooks, undefined);
});

test('installing again keeps the backup of the file as it was before us', () => {
  const file = tempSettings(existing);
  const { backupPath } = install({ settingsPath: file, version: '2.1.340' });
  install({ settingsPath: file, version: '2.1.340' });
  assert.deepEqual(read(backupPath), existing, 'the second install did not overwrite it with our own hooks');
  assert.deepEqual(fs.readdirSync(path.dirname(file)).filter((f) => f.endsWith('.tmp')), [], 'no temporary file left behind');
});

test('status tells whether the hooks are there and still point at real files', () => {
  const file = tempSettings(existing);
  assert.equal(inspect({ settingsPath: file, version: '2.1.340' }).hooks, 0);
  install({ settingsPath: file, version: '2.1.340' });
  const ok = inspect({ settingsPath: file, version: '2.1.340' });
  assert.deepEqual([ok.hooks, ok.expected, ok.statusLine, ok.missing.length, ok.legacy], [11, 11, true, 0, 0]);
  const moved = read(file);
  for (const groups of Object.values(moved.hooks)) for (const g of groups) for (const h of g.hooks) h.command = h.command.replace(/node "[^"]+"/, 'node "/gone/src/hook.js"');
  fs.writeFileSync(file, JSON.stringify(moved));
  assert.deepEqual(inspect({ settingsPath: file, version: '2.1.340' }).missing, ['/gone/src/hook.js']);
  fs.writeFileSync(file, '{ nope');
  assert.match(inspect({ settingsPath: file, version: '2.1.340' }).error, /not valid JSON/);
});

test('older Claude Code versions only get the hook events they know', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zasatsu-')), 'settings.json');
  const events = (version) => {
    install({ settingsPath: file, version });
    return Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).hooks);
  };
  assert.ok(events('2.1.335').includes('Interrupt'));
  assert.ok(!events('2.1.334').includes('Interrupt'), 'installing again for an older version takes it out');
  assert.ok(events('2.1.334').includes('StopFailure'));
  assert.deepEqual(events('2.0.44').filter((e) => ['PermissionRequest', 'StopFailure', 'Interrupt'].includes(e)), []);
  assert.ok(!events(null).includes('Interrupt'), 'unknown version: nothing that could warn');
  const check = inspect({ settingsPath: file, version: null });
  assert.equal(check.hooks, check.expected);
});

test('the Claude Code version comes from the command or from the newest conversation', () => {
  const { claudeVersion } = require('../src/install');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zasatsu-'));
  fs.mkdirSync(path.join(dir, 'p'));
  fs.writeFileSync(path.join(dir, 'p', 'a.jsonl'), '{"type":"user","version":"2.1.100"}\n{"type":"user","version":"2.1.340"}\n');
  assert.equal(claudeVersion({ run: () => null, projects: dir }), '2.1.340');
  assert.equal(claudeVersion({ run: () => '2.1.90', projects: dir }), '2.1.90', 'the older of the two');
  assert.equal(claudeVersion({ run: () => null, projects: path.join(dir, 'none') }), null);
});
