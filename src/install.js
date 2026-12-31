'use strict';

// Adds/removes our hooks in a Claude Code settings file. Leaves every
// other setting and hook alone; our entries are found by MARKER (or the
// marker used before the rename, so old installs are cleaned up too).

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MARKER = '--zasatsu-bakuto';
const LEGACY_MARKERS = ['--agent-fever'];
// Every event we listen to, and the Claude Code version that brought it. An
// older Claude Code opens each terminal session with a warning about hook
// events it does not know, so those are left out for it.
const EVENTS = {
  PreToolUse: null,
  PostToolUse: null,
  PostToolUseFailure: null,
  SessionStart: null,
  UserPromptSubmit: null,
  Notification: null,
  Stop: null,
  SessionEnd: '1.0.85',
  SubagentStop: '1.0.41',
  PreCompact: '1.0.48',
  SubagentStart: '2.0.43',
  PermissionRequest: '2.0.45',
  PostCompact: '2.1.76',
  StopFailure: '2.1.78',
  Interrupt: '2.1.335',
};
const TOOL_EVENTS = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest'];
// With no version to go by, only the newest events are left out.
const ASSUMED_VERSION = '2.1.78';

function atLeast(version, wanted) {
  const a = String(version).split('.').map(Number);
  const b = String(wanted).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return true;
}

const eventsFor = (version) => Object.keys(EVENTS).filter((e) => !EVENTS[e] || atLeast(version || ASSUMED_VERSION, EVENTS[e]));

// The Claude Code on this computer: what `claude --version` says, and what
// the newest conversation says it ran on (the desktop app brings its own
// copy). The older of the two decides which events are safe.
function claudeVersion({ run = versionFromCommand, projects = path.join(os.homedir(), '.claude', 'projects') } = {}) {
  const found = [run(), versionFromTranscripts(projects)].filter(Boolean);
  return found.sort((a, b) => (atLeast(a, b) ? 1 : -1))[0] || null;
}

function versionFromCommand() {
  try {
    const { spawnSync } = require('node:child_process');
    const { stdout } = spawnSync('claude --version', { shell: true, encoding: 'utf8', timeout: 8000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    return (String(stdout).match(/\b(\d+\.\d+\.\d+)\b/) || [])[1] || null;
  } catch {
    return null;
  }
}

// Only the "version" field of the newest conversation file is looked at.
function versionFromTranscripts(dir) {
  let newest = null;
  try {
    for (const project of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!project.isDirectory()) continue;
      for (const name of fs.readdirSync(path.join(dir, project.name))) {
        if (!name.endsWith('.jsonl')) continue;
        const file = path.join(dir, project.name, name);
        const { mtimeMs, size } = fs.statSync(file);
        if (!newest || mtimeMs > newest.mtimeMs) newest = { file, mtimeMs, size };
      }
    }
    if (!newest) return null;
    const want = Math.min(newest.size, 256 * 1024);
    const buffer = Buffer.alloc(want);
    const fd = fs.openSync(newest.file, 'r');
    try {
      fs.readSync(fd, buffer, 0, want, newest.size - want);
    } finally {
      fs.closeSync(fd);
    }
    const all = [...buffer.toString('utf8').matchAll(/"version":"(\d+\.\d+\.\d+)"/g)];
    return all.length ? all[all.length - 1][1] : null;
  } catch {
    return null;
  }
}

function defaultSettingsPath() {
  return path.join(os.homedir(), '.claude', 'settings.json');
}

function hookCommand() {
  const hook = path.join(__dirname, 'hook.js').replace(/\\/g, '/');
  return `node "${hook}" ${MARKER}`;
}

// The status line hands the machine the plan's usage limits. A status line
// you already had keeps working: it is wrapped, passed along as --then
// (base64 of the original setting), and put back on uninstall.
function statusLineCommand(original = null) {
  const script = path.join(__dirname, 'statusline.js').replace(/\\/g, '/');
  const then = original ? ` --then ${Buffer.from(JSON.stringify(original)).toString('base64')}` : '';
  return `node "${script}" ${MARKER}${then}`;
}

function isOurStatusLine(statusLine) {
  return Boolean(statusLine && typeof statusLine.command === 'string' && statusLine.command.includes(MARKER));
}

// The status line that was there before ours, if any.
function originalStatusLine(statusLine) {
  if (!isOurStatusLine(statusLine)) return statusLine || null;
  const m = statusLine.command.match(/--then ([A-Za-z0-9+/=]+)/);
  if (!m) return null;
  try {
    return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

function withOurStatusLine(settings) {
  const original = originalStatusLine(settings.statusLine);
  return { ...settings, statusLine: { ...(original || {}), type: 'command', command: statusLineCommand(original) } };
}

function withoutOurStatusLine(settings) {
  if (!isOurStatusLine(settings.statusLine)) return { settings, removed: false };
  const original = originalStatusLine(settings.statusLine);
  const next = { ...settings };
  if (original) next.statusLine = original;
  else delete next.statusLine;
  return { settings: next, removed: true };
}

function readSettings(settingsPath) {
  if (!fs.existsSync(settingsPath)) return { settings: {}, existed: false };
  const text = fs.readFileSync(settingsPath, 'utf8');
  if (!text.trim()) return { settings: {}, existed: true };
  try {
    return { settings: JSON.parse(text), existed: true };
  } catch {
    throw Object.assign(new Error(`${settingsPath} is not valid JSON. Fix it first; nothing was changed.`), { code: 'BAD_SETTINGS', file: settingsPath });
  }
}

function isOurHook(hook) {
  return hook && typeof hook.command === 'string' && [MARKER, ...LEGACY_MARKERS].some((m) => hook.command.includes(m));
}

// Returns a copy of `hooks` without our entries, plus how many were removed.
function stripOurHooks(hooks = {}) {
  let removed = 0;
  const out = {};
  for (const [event, groups] of Object.entries(hooks)) {
    if (!Array.isArray(groups)) {
      out[event] = groups;
      continue;
    }
    const kept = [];
    for (const group of groups) {
      const inner = Array.isArray(group && group.hooks) ? group.hooks : [];
      const rest = inner.filter((h) => !isOurHook(h));
      removed += inner.length - rest.length;
      if (rest.length || !inner.length) kept.push(rest.length === inner.length ? group : { ...group, hooks: rest });
    }
    if (kept.length) out[event] = kept;
  }
  return { hooks: out, removed };
}

// `answer`: permissions can be answered on the machine. Only then does the
// permission hook hold Claude Code, for as long as the machine shows the
// buttons; every other hook runs in the background.
function withOurHooks(settings, command = hookCommand(), events = eventsFor(null), { answer = false } = {}) {
  const { hooks } = stripOurHooks(settings.hooks);
  const background = { type: 'command', command, async: true, timeout: 5 };
  const waiting = { type: 'command', command: `${command} --answer`, timeout: 40 };
  for (const event of events) {
    const handler = answer && event === 'PermissionRequest' ? waiting : background;
    (hooks[event] ||= []).push(TOOL_EVENTS.includes(event) ? { matcher: '*', hooks: [handler] } : { hooks: [handler] });
  }
  return { ...settings, hooks };
}

// Claude Code reads this file all the time: write a copy, then swap it in,
// so a crash or a full disk never leaves it half written.
function write(settingsPath, settings) {
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  const tmp = `${settingsPath}.zasatsu-${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}\n`);
  try {
    fs.renameSync(tmp, settingsPath);
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

const ourHooksIn = (settings) =>
  Object.values(settings.hooks || {}).flat().flatMap((g) => (g && Array.isArray(g.hooks) ? g.hooks : [])).filter(isOurHook);

function install({ settingsPath = defaultSettingsPath(), version = claudeVersion(), answer = false } = {}) {
  const { settings, existed } = readSettings(settingsPath);
  // The backup is the file as it was before Zasatsu Bakuto touched it:
  // installing again (after an update, say) keeps that one.
  let backupPath = null;
  if (existed) {
    backupPath = `${settingsPath}.zasatsu-bakuto-backup`;
    const clean = !ourHooksIn(settings).length && !isOurStatusLine(settings.statusLine);
    if (clean || !fs.existsSync(backupPath)) fs.copyFileSync(settingsPath, backupPath);
  }
  write(settingsPath, withOurStatusLine(withOurHooks(settings, hookCommand(), eventsFor(version), { answer })));
  return { settingsPath, backupPath, version, events: eventsFor(version) };
}

// Switches the permission hook between waiting for the machine and not.
// Touches nothing when our hooks are not installed.
function setAnswer(answer, { settingsPath = defaultSettingsPath() } = {}) {
  const { settings } = readSettings(settingsPath);
  const events = Object.keys(settings.hooks || {}).filter((e) => (Array.isArray(settings.hooks[e]) ? settings.hooks[e] : []).some((g) => g && Array.isArray(g.hooks) && g.hooks.some(isOurHook)));
  if (!events.includes('PermissionRequest')) return false;
  const next = withOurHooks(settings, hookCommand(), events, { answer });
  if (JSON.stringify(next) !== JSON.stringify(settings)) write(settingsPath, next);
  return true;
}

function uninstall({ settingsPath = defaultSettingsPath() } = {}) {
  const { settings, existed } = readSettings(settingsPath);
  if (!existed) return { settingsPath, removed: 0 };
  const { hooks, removed } = stripOurHooks(settings.hooks);
  let next = { ...settings, hooks };
  if (!Object.keys(hooks).length) delete next.hooks;
  const status = withoutOurStatusLine(next);
  next = status.settings;
  if (removed || status.removed) write(settingsPath, next);
  return { settingsPath, removed, statusLineRemoved: status.removed };
}

// What "ryoiki status" reports: are our hooks and status line there, and
// do they still point at files that exist (the folder may have moved)?
function inspect({ settingsPath = defaultSettingsPath(), version = claudeVersion() } = {}) {
  let settings;
  try {
    settings = readSettings(settingsPath).settings;
  } catch (err) {
    return { settingsPath, error: err.message, code: err.code };
  }
  const ours = ourHooksIn(settings);
  const statusLine = isOurStatusLine(settings.statusLine);
  const scripts = [...ours.map((h) => h.command), statusLine ? settings.statusLine.command : null]
    .filter(Boolean)
    .map((command) => (command.match(/node "([^"]+)"/) || [])[1])
    .filter(Boolean);
  const missing = [...new Set(scripts)].filter((file) => !fs.existsSync(file));
  // Hooks of another copy of this app that still exists.
  const here = __dirname.replace(/\\/g, '/');
  const elsewhere = scripts.some((file) => path.dirname(file).replace(/\\/g, '/') !== here);
  const legacy = ours.filter((h) => LEGACY_MARKERS.some((m) => h.command.includes(m))).length;
  return { settingsPath, hooks: ours.length, expected: eventsFor(version).length, version, statusLine, missing, legacy, elsewhere };
}

module.exports = { eventsFor, claudeVersion, atLeast, EVENTS, setAnswer, install, uninstall, inspect, withOurHooks, stripOurHooks, hookCommand, statusLineCommand, withOurStatusLine, withoutOurStatusLine, MARKER, LEGACY_MARKERS };
