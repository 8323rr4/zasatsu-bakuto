'use strict';

// User settings, stored in ~/.zasatsu-bakuto/config.json (or $ZASATSU_HOME).
// Unknown keys and out-of-range values are dropped, so a bad file never
// breaks the overlay.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { env } = require('./env');

const LEGACY_HOME = path.join(os.homedir(), '.agent-fever');

// Moves the folder used before the rename (settings and custom art/music)
// to the new place, once. Never overwrites: if the new folder already
// exists, the old one is left alone.
function migrateHome(from, to) {
  if (!fs.existsSync(from) || fs.existsSync(to)) return false;
  try {
    fs.renameSync(from, to);
  } catch {
    // A file is busy or the folders are on different drives: copy instead.
    fs.cpSync(from, to, { recursive: true });
  }
  return true;
}

const HOME = env('HOME') || path.join(os.homedir(), '.zasatsu-bakuto');
if (!env('HOME')) {
  try {
    migrateHome(LEGACY_HOME, HOME);
  } catch {
    // Settings fall back to the defaults; nothing else depends on this.
  }
}
const CONFIG_FILE = path.join(HOME, 'config.json');

const DEFAULTS = {
  position: 'br', // br | bl | tr | tl
  scale: 1, // 0.3 - 2
  layout: 'normal', // normal | compact | mini
  opacity: 1, // 0.3 - 1
  intro: 'smart', // smart | full | compact | off: the Domain Expansion
  jackpot: 'full', // full | compact | off: the 大当たり screen
  idleDim: true,
  onTop: true, // keep the machine above every other window
  notify: true, // system notifications: an agent needs you, stopped, or went silent
  notifyWhen: 'hidden', // hidden: only while the machine is discreet or hidden · always
  notifyDone: 'long', // a turn that ended: off | long (it ran a minute or more) | all
  feats: true, // say it on the machine when a goal is reached (see feats.js)
  muted: false,
  quietUntil: 0, // no sound, no notifications and nothing full screen until then (ms)
  answer: false, // answer permission requests on the machine (see asks in server.js)
  shortcuts: true, // Ctrl+Alt+Z shows or hides the machine, Ctrl+Alt+X opens who waits for you
  display: 0, // 0: the main screen · 1, 2…: that one, counted from the left
  autostart: false, // Windows: open the domain when you sign in
  discreet: false, // one switch for work: mini, silent, nothing full screen
  show: { crest: true, lamps: true, indicators: true, ticker: true, stats: true, day: true, usage: true },
  sound: { volume: 0.6, effects: true, music: true, voice: true },
  translation: 'auto', // auto | en | pt | ja (Japanese only)
  machines: 'shared', // shared: one machine for every conversation · each: one per conversation
  lines: 'all', // conversation lines: one per active conversation, up to 1, 2, 3 or 'all' (as many as fit on screen); 0 hides them
  motion: 'auto', // auto (follow the system) | full | reduced
};

const ENUMS = {
  position: ['br', 'bl', 'tr', 'tl'],
  intro: ['smart', 'full', 'compact', 'off'],
  jackpot: ['full', 'compact', 'off'],
  translation: ['auto', 'en', 'pt', 'ja'],
  motion: ['auto', 'full', 'reduced'],
  layout: ['normal', 'compact', 'mini'],
  machines: ['shared', 'each'],
  notifyWhen: ['hidden', 'always'],
  notifyDone: ['off', 'long', 'all'],
};
const QUIET_MAX_MS = 7 * 24 * 60 * 60 * 1000;
const RANGES = { scale: [0.3, 2], opacity: [0.3, 1], volume: [0, 1] };

function clean(input) {
  const src = input && typeof input === 'object' ? input : {};
  const out = structuredClone(DEFAULTS);
  for (const key of Object.keys(ENUMS)) if (ENUMS[key].includes(src[key])) out[key] = src[key];
  for (const key of ['scale', 'opacity']) {
    const n = Number(src[key]);
    if (Number.isFinite(n)) out[key] = Math.min(RANGES[key][1], Math.max(RANGES[key][0], n));
  }
  for (const key of ['idleDim', 'onTop', 'notify', 'feats', 'muted', 'discreet', 'answer', 'shortcuts', 'autostart']) if (typeof src[key] === 'boolean') out[key] = src[key];
  if (Number.isFinite(src.quietUntil) && src.quietUntil > 0) out.quietUntil = Math.min(Math.round(src.quietUntil), Date.now() + QUIET_MAX_MS);
  if (Number.isInteger(src.display) && src.display >= 0 && src.display <= 9) out.display = src.display;
  if (src.lines === 'all' || (Number.isInteger(src.lines) && src.lines > 3)) out.lines = 'all';
  else if (Number.isInteger(src.lines) && src.lines >= 0) out.lines = src.lines;
  for (const key of Object.keys(DEFAULTS.show)) {
    if (src.show && typeof src.show[key] === 'boolean') out.show[key] = src.show[key];
  }
  if (src.sound) {
    const v = Number(src.sound.volume);
    if (Number.isFinite(v)) out.sound.volume = Math.min(1, Math.max(0, v));
    for (const key of ['effects', 'music', 'voice']) if (typeof src.sound[key] === 'boolean') out.sound[key] = src.sound[key];
  }
  return out;
}

// Shallow merge of a patch, one level deep for `show` and `sound`.
// { reset: true } starts from the defaults, so none is forgotten.
function merge(current, patch) {
  const p = patch && typeof patch === 'object' ? patch : {};
  if (p.reset === true) current = DEFAULTS;
  return clean({
    ...current,
    ...p,
    show: { ...current.show, ...(p.show || {}) },
    sound: { ...current.sound, ...(p.sound || {}) },
  });
}

function load(file = CONFIG_FILE) {
  try {
    return clean(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return clean({});
  }
}

function save(config, file = CONFIG_FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
}

// Whether a folder is ours to delete: the default one, or one that holds
// nothing but files this app writes.
const OUR_FILES = new Set(['config.json', 'machine.json', 'daily.json', 'feats.json', 'custom', 'statusline-last.json', 'sound-log.json']);
function ownsHome(dir) {
  if (path.resolve(dir) === path.join(os.homedir(), '.zasatsu-bakuto')) return true;
  return fs.readdirSync(dir).every((name) => OUR_FILES.has(name));
}

module.exports = { ownsHome, migrateHome, LEGACY_HOME, DEFAULTS, HOME, CONFIG_FILE, clean, merge, load, save };
