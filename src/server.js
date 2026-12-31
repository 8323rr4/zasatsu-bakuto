'use strict';

// Local event bus. Hooks POST raw payloads to /event, overlays subscribe to
// /stream (Server-Sent Events). Bound to 127.0.0.1 only.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { classify } = require('./classify');
const { createGame } = require('./game');
const { createMachine, QUIET } = require('./machine');
const { createEach } = require('./each');
const { createLinks } = require('./links');
const { createDaily, dayKey } = require('./daily');
const { createFeats } = require('./feats');
const { createTerminals } = require('./terminal');
const installer = require('./install');
const { contextFrom } = require('./context');
const { createSessions } = require('./sessions');
const { demoScript, previewScript, seeded, DEMO_SEED } = require('./demo');
const settings = require('./config');
const { env } = require('./env');

const DEFAULT_PORT = Number(env('PORT')) || 4111;
const MAX_BODY = 5 * 1024 * 1024;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const CUSTOM_DIR = env('CUSTOM_DIR') || path.join(settings.HOME, 'custom');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ogg': 'audio/ogg' };

// Sends a file, or the part of it a player asks for: without this a song
// cannot start in the middle.
function sendFile(req, res, full, type) {
  const { size } = fs.statSync(full);
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const start = range ? Number(range[1]) : 0;
  const end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (range && start > end) return res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
  res.writeHead(range ? 206 : 200, { 'Content-Type': type, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` }) });
  return fs.createReadStream(full, { start, end: Math.max(end, 0) }).pipe(res);
}

const MAX_CONFIG_BODY = 64 * 1024;
const SOUND_LOG = env('SOUND_LOG') === '1'; // debugging aid, see overlay.js
const SAVE_DELAY_MS = 1000; // machine.json is written at most once a second
// Names a request may use to reach us. Anything else is a page that pointed
// its own domain at 127.0.0.1 (DNS rebinding) and must not read the stream.
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
// Media people may add to the custom folder.
const CUSTOM_MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
};

function customFiles() {
  try {
    return fs.readdirSync(CUSTOM_DIR).filter((name) => CUSTOM_MIME[path.extname(name).toLowerCase()]);
  } catch {
    return [];
  }
}

// Hands a claude:// link to the operating system (used by "ryoiki serve").
function openExternal(link) {
  const { spawn } = require('node:child_process');
  const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', link]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [link]];
  spawn(opener[0], opener[1], { stdio: 'ignore', detached: true }).unref();
}

// The machine saved by an earlier run, if any.
function readSaved(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function createDomainServer({
  port = DEFAULT_PORT,
  log = () => {},
  configFile = settings.CONFIG_FILE,
  machineFile = path.join(path.dirname(configFile), 'machine.json'),
  dailyFile = path.join(path.dirname(configFile), 'daily.json'),
  featsFile = path.join(path.dirname(configFile), 'feats.json'),
  onBroadcast = () => {},
  onOpenWindow = null, // set by the desktop app: opens its settings / guide window
  onQuit = () => process.exit(0), // "ryoiki kaijo"; the desktop app quits Electron instead
  makeGame = (saved) => createGame({ saved }),
  each = createEach(),
  links = createLinks(),
  terminals = createTerminals(),
  setAnswer = installer.setAnswer, // rewrites our permission hook when "answer on the machine" changes
  onOpenLink = openExternal, // opens a claude:// link to a conversation
  onPointer = () => {}, // the desktop app lets clicks through while the pointer is over a line
  isShown = () => true, // the desktop app: false while the machine is hidden
  onRaise = () => {}, // the desktop app brings the overlay to the front
} = {}) {
  const clients = new Set();
  let config = settings.load(configFile);
  // Two ways to play, chosen in the settings ("machines"):
  //   shared: one machine for every conversation; its totals and 確変/時短
  //           survive restarts
  //   each:   one machine per conversation; the overlay follows one of them
  // Both are kept up to date, so switching is instant.
  const machine = createMachine({ game: makeGame(readSaved(machineFile)) });
  const perConversation = () => config.machines === 'each';
  // Shown in "each" mode until a conversation has talked to us.
  const idleGame = createGame();
  const { sessions } = machine;
  const daily = createDaily({ saved: readSaved(dailyFile) });
  const feats = createFeats({ dayKey, saved: readSaved(featsFile) });
  // What is on disk, per file, so an unchanged state is not written again.
  const onDisk = new Map([[machineFile, JSON.stringify(machine.game.saved())], [dailyFile, JSON.stringify(daily.saved())], [featsFile, JSON.stringify(feats.saved())]]);
  let saveTimer = null;

  function write(file, value) {
    const text = JSON.stringify(value);
    if (text === onDisk.get(file)) return;
    onDisk.set(file, text);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // Whole or not at all: a file cut in half would read as empty totals.
      fs.writeFileSync(`${file}.tmp`, `${text}\n`);
      fs.renameSync(`${file}.tmp`, file);
    } catch (err) {
      log(`could not save ${path.basename(file)}: ${err.message}`);
    }
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    write(machineFile, machine.game.saved());
    write(dailyFile, daily.saved());
    write(featsFile, feats.saved());
  }

  // Hooks arrive several times a second; the disk only needs the latest.
  function persist() {
    if (saveTimer) return;
    saveTimer = setTimeout(saveNow, SAVE_DELAY_MS);
    saveTimer.unref();
  }

  function broadcast(message) {
    onBroadcast(message);
    const data = `data: ${JSON.stringify(message)}\n\n`;
    for (const res of clients) res.write(data);
  }

  const resolveTimers = new Set();
  // While the demo plays it gets its own seeded machine; real hook events
  // still reach the real machine but are not shown until the demo ends.
  let demoGame = null;
  const liveGame = () => (perConversation() ? each.game() || idleGame : machine.game);
  const shown = () => demoGame || liveGame();

  // Who an event came from, for the overlay's conversation lines.
  const whoOf = (s) => (s ? { id: s.id, label: s.label, title: s.title, color: s.color } : null);
  let lastWho = null;

  // The lines show how long each turn has run and which conversation went
  // silent; both change with time alone, so the lines are re-sent when a
  // conversation goes silent and every half minute while one is working.
  let lastSilent = '';
  let linesSentAt = Date.now();
  const LINES_REFRESH_MS = 30 * 1000;

  const canOpen = (id) => links.has(id) || terminals.has(id);

  // Permissions waiting for a click on the machine (only when you switched
  // that on). The hook's own request is held open: a click answers it; with
  // none in time, or once the conversation moves on, it is let go and Claude
  // Code asks as usual. The machine only offers what it can show whole.
  const ANSWER_MS = 30 * 1000;
  const asks = new Map(); // conversation id -> { id, text, until, close }
  function hold(session, text, res) {
    release(session);
    const ask = { id: randomUUID(), text, until: Date.now() + ANSWER_MS };
    const timer = setTimeout(() => release(session, ask), ANSWER_MS);
    ask.close = (body) => {
      clearTimeout(timer);
      if (res.writableEnded) return;
      if (body) res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
      else res.writeHead(204).end();
    };
    res.on('close', () => release(session, ask)); // answered in the terminal meanwhile
    asks.set(session, ask);
  }
  function release(session, only = asks.get(session), body = null) {
    if (!only || asks.get(session) !== only) return;
    asks.delete(session);
    only.close(body);
    broadcast(sessionsMessage());
  }
  const answerFor = (id) => {
    const ask = asks.get(id);
    return ask ? { id: ask.id, text: ask.text, until: ask.until } : null;
  };

  // While the demo plays, its own conversation fills the lines.
  let demoSessions = null;
  function sessionsMessage() {
    linesSentAt = Date.now();
    if (demoSessions) {
      // …but a real conversation that needs you still shows.
      const real = sessions.list().filter((s) => s.state === 'waiting').map((s) => ({ ...s, link: canOpen(s.id), answer: answerFor(s.id) }));
      return { type: 'sessions', list: [...real, ...demoSessions.list().map((s) => ({ ...s, link: false }))] };
    }
    return { type: 'sessions', list: sessions.list().map((s) => ({ ...s, link: canOpen(s.id), answer: answerFor(s.id) })) };
  }

  function currentWho() {
    if (demoGame) return null;
    if (!perConversation()) return lastWho;
    const followed = each.followed() && sessions.find(each.followed());
    return followed ? whoOf(followed) : null;
  }

  // The plan's usage limits, sent by the status line (src/statusline.js):
  // the 5-hour session and the 7-day week, each { used: %, resetsAt: s }.
  let usage = null;
  function usageWindow(w) {
    if (!w || typeof w !== 'object') return null;
    const used = Number(w.used);
    if (!Number.isFinite(used) || used < 0 || used > 1000) return null;
    const resetsAt = Number.isFinite(Number(w.resetsAt)) && w.resetsAt !== null ? Number(w.resetsAt) : null;
    if (resetsAt !== null && resetsAt * 1000 < Date.now()) return null; // that window already reset
    return { used, resetsAt };
  }
  function usageMessage() {
    if (!usage) return { type: 'usage', usage: null };
    const session = usageWindow(usage.session);
    const week = usageWindow(usage.week);
    return { type: 'usage', usage: session || week ? { session, week, at: usage.at } : null };
  }

  // The day and the week in numbers, and the goal that is closest.
  let lastDay = '';
  function dayMessage() {
    const { date, today, week } = daily.report();
    const list = feats.list();
    return { type: 'day', date, today, week, next: feats.next(), done: list.filter((f) => f.at).length, total: list.length };
  }
  function sendDay() {
    const message = dayMessage();
    const text = JSON.stringify(message);
    if (text === lastDay) return;
    lastDay = text;
    broadcast(message);
  }

  // Goals and the day follow the machine that plays for everyone, in both
  // ways to play. The demo never counts.
  function count(events, unlocked = feats.noteEvents(events)) {
    for (const e of events) if (e.type === 'jackpot') daily.jackpot();
    if (unlocked.length && config.feats && !demoGame) broadcast({ type: 'feat', ids: unlocked });
  }

  function hello() {
    return { ...shown().snapshot(), config, who: currentWho(), sessions: sessionsMessage(), usage: usageMessage().usage, day: dayMessage(), soundLog: SOUND_LOG };
  }

  // Resolve timers fire later; they always emit through the game that asked.
  function emit(events, source = shown(), who = null) {
    // A machine that is not on screen plays on, unseen: its draws still land.
    const visible = source === shown();
    for (const e of events) {
      if (visible) {
        log(`${e.type.padEnd(9)} ${e.label}${e.detail ? ` · ${e.detail}` : ''}`);
        broadcast(who ? { ...e, who } : e);
      }
      if (e.resolveIn) {
        const timer = setTimeout(() => {
          resolveTimers.delete(timer);
          const later = emit(source.resolve(e.token), source, who);
          if (source.isDemo) return;
          if ((source === machine.game) === !perConversation()) count(later);
          sendDay();
          persist();
        }, e.resolveIn);
        resolveTimers.add(timer);
      }
    }
    return events;
  }

  // Without a status line (the desktop app), the context in use comes from
  // the conversation's own file, at most every few seconds.
  const contextReadAt = new Map();
  let statusLineAt = 0;
  function readContext(payload, signal) {
    if (!payload.transcript_path || payload.agent_id || Date.now() - statusLineAt < 60000) return;
    if (signal.kind !== 'turn-end' && Date.now() - (contextReadAt.get(signal.session) || 0) < 8000) return;
    contextReadAt.set(signal.session, Date.now());
    if (contextReadAt.size > 200) contextReadAt.clear();
    const size = payload.context_window && Number(payload.context_window.context_window_size);
    const used = contextFrom(payload.transcript_path, size);
    if (used !== null) sessions.setContext(signal.session, used);
  }

  function ingest(payload) {
    const signal = classify(payload);
    if (!signal) return [];
    const startedAt = (sessions.find(signal.session) || {}).turnStartedAt;
    const { session, events } = machine.handle(signal);
    if (signal.kind !== 'attention' && !session.beside) release(session.id);
    // A repeated call for you, or a reminder, moves nothing.
    const quiet = session.repeat || QUIET.has(signal.kind);
    const own = each.handle(quiet ? { ...signal, kind: 'quiet' } : signal, session, sessions);
    const played = perConversation() ? own.events : events;
    let unlocked = [];
    if (!session.repeat) {
      const noted = feats.note(signal, played);
      unlocked = noted.unlocked;
      daily.note(signal, session.waited, noted);
    }
    for (const e of [...events, ...own.events]) {
      if (e.type === 'turn-end') Object.assign(e, { line: sessions.summary(session), ranMs: startedAt ? Date.now() - startedAt : 0 });
      // What broke travels with the show, so the screen can name it.
      if (signal.failure && ['miss', 'result', 'damage', 'heal'].includes(e.type)) e.failure = `✗ ${signal.failure}`;
    }
    const who = whoOf(session);
    lastWho = who;
    if (perConversation() && own.switched && !demoGame) broadcast({ ...hello(), type: 'hello' });
    emit(events, machine.game, who);
    emit(own.events, own.game, who);
    // The demo, or another conversation, has the screen: one that needs you
    // still says so.
    if (demoGame || (perConversation() && !own.onScreen)) {
      for (const e of played) if (e.type === 'attention') broadcast({ type: 'call', who, detail: e.detail });
    }
    count(played, unlocked);
    readContext(payload, signal);
    persist();
    broadcast(sessionsMessage());
    sendDay();
    return played;
  }

  const ticker = setInterval(() => {
    const events = machine.tick();
    const silent = sessions.silentIds();
    const working = sessions.busy(null).length > 0;
    if (events.length) {
      emit(events, machine.game, lastWho);
      persist();
    }
    if (events.length || silent !== lastSilent || (working && Date.now() - linesSentAt >= LINES_REFRESH_MS)) {
      lastSilent = silent;
      broadcast(sessionsMessage());
    }
    for (const { game, events: own } of each.tick()) emit(own, game, currentWho());
    if (demoGame) emit(demoGame.tick(), demoGame);
  }, 1000);
  ticker.unref();

  // Plays a scripted session on its own machine, then hands the overlay
  // back to the real one.
  let demoTimers = [];
  function play(demo, steps, tailMs) {
    demoTimers.forEach(clearTimeout);
    demo.isDemo = true;
    demoGame = demo;
    demoSessions = createSessions();
    broadcast({ ...demo.snapshot(), config, who: null, sessions: sessionsMessage() });
    demoTimers = steps.map(({ delay, payload }) => setTimeout(() => {
      const signal = classify(payload);
      const who = { ...whoOf(demoSessions.note(signal)), demo: true }; // no system notification for it
      emit(demo.handle(signal), demo, who);
      broadcast(sessionsMessage());
    }, delay));
    const end = steps[steps.length - 1].delay + tailMs;
    demoTimers.push(setTimeout(() => {
      demoGame = null;
      demoSessions = null;
      broadcast({ ...hello(), type: 'hello' });
    }, end));
  }

  function runDemo() {
    play(createGame({ random: seeded(DEMO_SEED) }), demoScript(), 4000);
  }

  // Short previews for the settings page: the Domain Expansion, or a
  // guaranteed jackpot.
  function runPreview(kind) {
    const demo = createGame({ random: () => 0.99, pickSymbol: () => 7 });
    play(demo, previewScript(kind), kind === 'jackpot' ? 9000 : 4000);
  }

  // Answers whether there was somewhere to go.
  function openConversation(id) {
    const link = links.linkFor(id);
    if (link) onOpenLink(link);
    else if (terminals.has(id)) terminals.show(id).then((ok) => ok || broadcast(sessionsMessage()));
    else return false;
    return true;
  }

  function setConfig(patch) {
    const answered = config.answer;
    config = settings.merge(config, patch);
    if (config.answer !== answered) {
      try {
        // Without our permission hook there is nothing to answer.
        if (!setAnswer(config.answer) && config.answer) log('the permission hook is not installed: run "ryoiki install"');
      } catch (err) {
        log(`could not change the permission hook: ${err.message}`);
        config = settings.merge(config, { answer: answered });
      }
      if (!config.answer) for (const id of [...asks.keys()]) release(id);
    }
    try {
      settings.save(config, configFile);
    } catch (err) {
      log(`could not save settings: ${err.message}`);
    }
    broadcast({ type: 'config', config });
    if (patch && ('machines' in patch || patch.reset) && !demoGame) broadcast({ ...hello(), type: 'hello' });
    return config;
  }

  // Requests from web pages other than our own are refused: a random site
  // must not be able to drive the overlay. Hooks send no Origin header.
  function foreign(req) {
    // Browsers say so when another site asks, even for an <img>.
    if (req.headers['sec-fetch-site'] === 'cross-site') return true;
    const origin = req.headers.origin;
    if (!origin) return false;
    try {
      const { hostname } = new URL(origin);
      return hostname !== '127.0.0.1' && hostname !== 'localhost';
    } catch {
      return true;
    }
  }

  function localHost(req) {
    const host = String(req.headers.host || '').toLowerCase();
    const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
    return LOCAL_HOSTS.has(name);
  }

  function readJson(req, res, limit, done) {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) req.destroy();
      else chunks.push(chunk);
    });
    req.on('end', () => {
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      } catch {
        body = undefined;
      }
      try {
        done(body);
      } catch (err) {
        log(`could not use ${req.url}: ${err.stack || err.message}`);
        if (!res.headersSent) res.writeHead(500);
        res.end();
      }
    });
  }

  // Nothing a request contains may bring the machine down.
  const server = http.createServer((req, res) => {
    try {
      route(req, res);
    } catch (err) {
      log(`bad request ${req.method}: ${err.message}`);
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });

  function route(req, res) {
    const url = new URL(req.url, 'http://localhost');

    if (!localHost(req) || foreign(req)) return res.writeHead(403).end();

    if (req.method === 'POST' && url.pathname === '/event') {
      return readJson(req, res, MAX_BODY, (body) => {
        if (!body) return res.writeHead(400).end();
        ingest(body);
        const id = typeof body.session_id === 'string' ? body.session_id : null;
        if (id && config.answer && clients.size && isShown() && url.searchParams.get('answer') === '1') {
          const signal = classify(body);
          if (signal && signal.reason === 'permission' && signal.whole) {
            hold(id, signal.whole, res);
            return broadcast(sessionsMessage());
          }
        }
        // A terminal conversation: let the hook find its window, once.
        if (id && ['SessionStart', 'UserPromptSubmit'].includes(body.hook_event_name) && !canOpen(id)) res.setHeader('X-Want-Window', '1');
        res.writeHead(204).end();
      });
    }

    if (req.method === 'POST' && url.pathname === '/usage') {
      return readJson(req, res, MAX_CONFIG_BODY, (body) => {
        if (!body) return res.writeHead(400).end();
        const session = usageWindow(body.session);
        const week = usageWindow(body.week);
        // How full one conversation's context window is.
        const ctx = body.context && typeof body.context === 'object' ? body.context : null;
        const ctxChanged = Boolean(ctx && typeof ctx.session === 'string' && sessions.setContext(ctx.session, Number(ctx.used)));
        const meta = body.meta && typeof body.meta === 'object' ? body.meta : null;
        const metaChanged = Boolean(meta && typeof meta.session === 'string' && sessions.setMeta(meta.session, { title: meta.title, cost: meta.cost }));
        statusLineAt = Date.now();
        if (!session && !week && !ctx && !meta) return res.writeHead(400).end();
        if (session || week) {
          usage = { session, week, at: Date.now() };
          broadcast(usageMessage());
        }
        if (ctxChanged || metaChanged) broadcast(sessionsMessage());
        res.writeHead(204).end();
      });
    }

    if (req.method === 'POST' && url.pathname === '/demo') {
      runDemo();
      return res.writeHead(204).end();
    }

    if (req.method === 'POST' && url.pathname === '/window') {
      const name = url.searchParams.get('name');
      if (!['settings', 'guide', 'data'].includes(name)) return res.writeHead(400).end();
      if (!onOpenWindow) return res.writeHead(404).end();
      onOpenWindow(name);
      return res.writeHead(204).end();
    }

    if (req.method === 'POST' && url.pathname === '/terminal') {
      return readJson(req, res, MAX_CONFIG_BODY, (body) => {
        if (!body || !sessions.find(body.session) || !terminals.set(body.session, body)) return res.writeHead(400).end();
        broadcast(sessionsMessage());
        res.writeHead(204).end();
      });
    }

    // A click on 許可 or 拒否.
    if (req.method === 'POST' && url.pathname === '/answer') {
      const found = [...asks].find(([, ask]) => ask.id === url.searchParams.get('id'));
      const behavior = url.searchParams.get('behavior');
      if (!found || !['allow', 'deny'].includes(behavior)) return res.writeHead(404).end();
      sessions.answered(found[0]);
      release(found[0], found[1], { behavior });
      return res.writeHead(204).end();
    }

    // Click on a conversation line: open that conversation in the Claude app,
    // or bring its terminal forward.
    if (req.method === 'POST' && url.pathname === '/open') {
      const id = url.searchParams.get('session');
      if (!canOpen(id)) return res.writeHead(404).end();
      openConversation(id);
      return res.writeHead(204).end();
    }

    // The overlay's note of every sound it played (see overlay.js).
    if (req.method === 'POST' && url.pathname === '/sound-log') {
      return readJson(req, res, MAX_CONFIG_BODY, (body) => {
        if (!Array.isArray(body)) return res.writeHead(400).end();
        if (!SOUND_LOG) return res.writeHead(204).end();
        const file = path.join(path.dirname(configFile), 'sound-log.json');
        let log = [];
        try {
          log = JSON.parse(fs.readFileSync(file, 'utf8'));
        } catch {
          /* first entries */
        }
        const discreet = Boolean(config.discreet);
        const muted = Boolean(config.muted);
        for (const e of body.slice(0, 200)) log.push({ ...e, discreet, mutedSetting: muted });
        try {
          fs.writeFileSync(file, JSON.stringify(log.slice(-500)));
        } catch {
          /* only a note */
        }
        res.writeHead(204).end();
      });
    }

    // The page asks to be brought to the front when something happens.
    if (req.method === 'POST' && url.pathname === '/raise') {
      onRaise();
      return res.writeHead(204).end();
    }

    if (req.method === 'POST' && url.pathname === '/pointer') {
      onPointer(url.searchParams.get('over') === '1');
      return res.writeHead(204).end();
    }

    if (req.method === 'POST' && url.pathname === '/quit') {
      saveNow();
      res.writeHead(204).end();
      return setTimeout(onQuit, 50);
    }

    if (req.method === 'POST' && url.pathname === '/preview') {
      const kind = url.searchParams.get('kind');
      if (!['expand', 'jackpot'].includes(kind)) return res.writeHead(400).end();
      runPreview(kind);
      return res.writeHead(204).end();
    }

    if (url.pathname === '/config') {
      if (req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(config));
      }
      if (req.method === 'POST') {
        return readJson(req, res, MAX_CONFIG_BODY, (body) => {
          if (!body) return res.writeHead(400).end();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(setConfig(body)));
        });
      }
    }

    if (req.method === 'GET' && url.pathname === '/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify(hello())}\n\n`);
      clients.add(res);
      const keepAlive = setInterval(() => res.write(': ping\n\n'), 15000);
      req.on('close', () => {
        clearInterval(keepAlive);
        clients.delete(res);
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/custom/manifest.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ files: customFiles(), dir: CUSTOM_DIR }));
    }

    if (req.method === 'GET' && url.pathname.startsWith('/custom/')) {
      const name = path.basename(decodeURIComponent(url.pathname.slice('/custom/'.length)));
      if (!customFiles().includes(name)) return res.writeHead(404).end();
      return sendFile(req, res, path.join(CUSTOM_DIR, name), CUSTOM_MIME[path.extname(name).toLowerCase()]);
    }

    if (req.method === 'GET' && url.pathname === '/icon.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' });
      return fs.createReadStream(path.join(PUBLIC_DIR, 'app-icon.png')).pipe(res);
    }

    // The day so far: turns, tests, builds and how long agents waited for you.
    if (req.method === 'GET' && url.pathname === '/stats') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ...daily.report(), days: daily.history(), feats: feats.list(), machine: { ...machine.game.snapshot().stats, mode: machine.game.snapshot().mode } }));
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ app: 'zasatsu-bakuto', clients: clients.size }));
    }

    if (req.method === 'GET') {
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const full = path.join(PUBLIC_DIR, file);
      if (!full.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        return res.writeHead(404).end();
      }
      return sendFile(req, res, full, MIME[path.extname(full)] || 'application/octet-stream');
    }

    res.writeHead(405).end();
  }

  return {
    server,
    ingest,
    runDemo,
    runPreview,
    setConfig,
    sessions: () => sessionsMessage(),
    config: () => config,
    usage: () => usageMessage().usage,
    stats: () => daily.report(),
    openConversation,
    // Whoever has waited longest for you.
    openWaiting: () => sessions.list().filter((s) => s.state === 'waiting').some((s) => openConversation(s.id)),
    listen: () =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', () => resolve(server.address().port));
      }),
    close: () =>
      new Promise((resolve) => {
        demoTimers.forEach(clearTimeout);
        resolveTimers.forEach(clearTimeout);
        for (const id of [...asks.keys()]) release(id);
        saveNow();
        clearInterval(ticker);
        for (const res of clients) res.end();
        server.close(() => resolve());
      }),
  };
}

module.exports = { createDomainServer, DEFAULT_PORT };
