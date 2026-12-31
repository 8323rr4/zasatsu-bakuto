#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const installer = require('../src/install');
const settings = require('../src/config');
const { env } = require('../src/env');
const { TEXT, pickLanguage } = require('../src/cli-text');

const PORT = Number(env('PORT')) || 4111;
const URL_BASE = `http://127.0.0.1:${PORT}`;
const [command = 'help', ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(`--${name}`);
const option = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
};
const lang = pickLanguage({ translation: settings.load().translation });
const say = TEXT[lang];
const settingsPath = option('settings');
const post = (route) => fetch(`${URL_BASE}${route}`, { method: 'POST' }).catch(() => null);

// 'open' | 'closed' | 'other' (another program has the port)
async function portState() {
  try {
    const res = await fetch(`${URL_BASE}/health`, { signal: AbortSignal.timeout(1500) });
    const body = await res.json().catch(() => ({}));
    return ['zasatsu-bakuto', 'agent-fever'].includes(body.app) ? 'open' : 'other';
  } catch (err) {
    return err.cause && err.cause.code === 'ECONNREFUSED' ? 'closed' : 'other';
  }
}
const isRunning = async () => (await portState()) === 'open';
async function mustRun() {
  if (await isRunning()) return;
  console.error(say.notOpen);
  process.exit(1);
}

function readHome(name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(settings.HOME, name), 'utf8'));
  } catch {
    return null;
  }
}

function openMachine(foreground) {
  let electron;
  try {
    // The Electron package downloads the program itself the first time.
    const home = path.dirname(require.resolve('electron/package.json'));
    if (!fs.existsSync(path.join(home, 'path.txt'))) console.log(say.firstTime);
    electron = require('electron');
  } catch {
    console.error(say.noElectron);
    process.exit(1);
  }
  const child = spawn(electron, [path.join(__dirname, '..', 'src', 'electron-main.js')], {
    stdio: foreground ? 'inherit' : 'ignore',
    detached: !foreground,
    windowsHide: true,
  });
  if (!foreground) child.unref();
}

const minutes = (ms) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`);
function dayLine(name, d) {
  const wait = d.waits ? { total: minutes(d.waitMs), avg: minutes(d.waitMs / d.waits) } : null;
  return `${name}: ${say.day({ ...d, tests: d.testsGreen + d.testsRed, checks: d.checksGreen + d.checksRed }, wait)}`;
}

// Prints what is wrong with the hooks. Answers whether there is something to repair.
function reportHooks(check) {
  if (check.error) console.log(check.code === 'BAD_SETTINGS' ? say.badSettings(check.settingsPath) : say.hooksError(check.error));
  else if (!check.hooks) console.log(say.hooksNone(check.settingsPath));
  else if (check.missing.length) console.log(say.hooksMoved(check.missing.join(', ')));
  else if (check.legacy || check.hooks !== check.expected || !check.statusLine || check.elsewhere) console.log(say.hooksPart(check.hooks, check.expected, check.statusLine));
  else {
    console.log(say.hooksOk(check.hooks, check.settingsPath));
    return false;
  }
  return true;
}

async function report(state) {
  if (state === 'open') return fetch(`${URL_BASE}/stats`).then((r) => r.json()).catch(() => null);
  return require('../src/daily').createDaily({ saved: readHome('daily.json') }).report();
}

const commands = {
  async tenkai() {
    const state = await portState();
    if (state === 'open') return console.log(say.alreadyOpen);
    if (state === 'other') {
      console.error(say.portTaken(PORT));
      process.exit(1);
    }
    openMachine(flag('foreground'));
    if (flag('foreground')) return;
    console.log(say.opened);
    if (!installer.inspect({ settingsPath, version: null }).hooks) console.log(say.noHooks);
  },

  async kaijo() {
    if (!(await isRunning())) return console.log(say.alreadyClosed);
    const res = await post('/quit');
    if (!res || !res.ok) {
      console.error(say.cannotClose);
      process.exit(1);
    }
    console.log(say.closed);
  },

  async serve() {
    const { createDomainServer } = require('../src/server');
    const domain = createDomainServer({ log: (line) => console.log(line) });
    try {
      console.log(say.serving(await domain.listen()));
      // Ctrl+C: save the machine (its totals, 確変/時短) before leaving.
      for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => domain.close().then(() => process.exit(0)));
    } catch (err) {
      console.error(err.code === 'EADDRINUSE' ? say.busy(PORT) : err.message);
      process.exit(1);
    }
  },

  async demo() {
    await mustRun();
    await post('/demo');
    console.log(say.demo);
  },

  install() {
    const result = installer.install({ settingsPath, answer: settings.load().answer });
    console.log(say.installed(result.settingsPath));
    if (result.backupPath) console.log(say.backup(result.backupPath));
    console.log(say.installNext);
  },

  async uninstall() {
    const result = installer.uninstall({ settingsPath });
    console.log(result.removed || result.statusLineRemoved ? say.removed(result.removed, result.settingsPath) : say.noneFound);
    if (require('../src/autostart').removeAutostart()) console.log(say.autostartGone);
    if (await isRunning()) {
      await post('/quit');
      for (let i = 0; i < 30 && (await isRunning()); i++) await new Promise((r) => setTimeout(r, 100));
      console.log(say.closed);
    }
    if (flag('all')) fs.rmSync(`${result.settingsPath}.zasatsu-bakuto-backup`, { force: true });
    if (fs.existsSync(settings.HOME)) {
      if (!flag('all')) console.log(say.dataKept(settings.HOME));
      // Never delete a folder that is not plainly ours.
      else if (!settings.ownsHome(settings.HOME)) console.log(say.dataOdd(settings.HOME));
      else {
        fs.rmSync(settings.HOME, { recursive: true, force: true });
        console.log(say.dataGone(settings.HOME));
      }
    }
    console.log(say.lastStep);
  },

  async status() {
    const state = await portState();
    console.log(state === 'open' ? say.open(PORT) : state === 'other' ? say.portTaken(PORT) : say.shut);
    const data = await report(state);
    if (data) for (const [name, d] of [[say.today, data.today], [say.week, data.week]]) console.log(dayLine(name, d));
    if (reportHooks(installer.inspect({ settingsPath }))) console.log(say.runDoctor);
    // Plan usage comes from Claude Code's status line, which only some
    // Claude Code apps run (the terminal does; the desktop app does not).
    const note = readHome('statusline-last.json');
    console.log(note ? say.usageAt(new Date(note.at).toLocaleString(lang === 'pt' ? 'pt-BR' : undefined), note.limits) : say.usageNever);
  },

  // Finds what keeps the machine from working and puts it right.
  async doctor() {
    if (Number(process.versions.node.split('.')[0]) < 22) console.log(say.node(process.versions.node));
    const check = installer.inspect({ settingsPath });
    if (!check.version && !fs.existsSync(path.join(os.homedir(), '.claude'))) console.log(say.claudeNone);
    else if (check.version && !installer.atLeast(check.version, installer.EVENTS.Interrupt)) console.log(say.claudeOld(check.version));
    if (reportHooks(check)) {
      if (check.error) return process.exit(1); // a broken file is yours to fix: nothing was changed
      installer.install({ settingsPath, version: check.version || undefined, answer: settings.load().answer });
      console.log(say.repaired);
    } else console.log(say.allGood);
    const state = await portState();
    if (state === 'other') {
      console.log(say.portTaken(PORT));
      process.exit(1);
    }
    if (state === 'closed') {
      console.log(say.openNow);
      openMachine(false);
      return;
    }
    console.log(say.open(PORT));
    const data = await report(state);
    if (data && !data.today.turns && !data.today.tools) console.log(say.noEvents);
  },

  async window(name) {
    await mustRun();
    // The desktop app opens its own window; with "ryoiki serve" use the browser.
    const res = await post(`/window?name=${name}`);
    if (res && res.ok) return console.log(say.window);
    const url = `${URL_BASE}/${name}.html`;
    const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
    const child = spawn(opener[0], opener[1], { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
    console.log(url);
  },
};
for (const name of ['settings', 'guide', 'data']) commands[name] = () => commands.window(name);
commands.start = commands.tenkai;
commands.stop = commands.kaijo;

async function main() {
  if (command !== 'window' && Object.hasOwn(commands, command)) return commands[command]();
  if (!['help', '--help', '-h'].includes(command)) {
    console.error(say.unknown(command));
    process.exitCode = 1;
  }
  console.log(say.help(PORT));
}

main().catch((err) => {
  console.error(err.code === 'BAD_SETTINGS' ? say.badSettings(err.file) : err.message);
  process.exit(1);
});
