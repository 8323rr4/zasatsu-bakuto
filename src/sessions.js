'use strict';

const { covers } = require('./commands');

// The conversations playing the machine. There is one machine for all of
// them (see machine.js); this keeps what the overlay's conversation lines
// show: a stable colour, the project and title, what each one is doing,
// its last action, how long its turn has run, whether it went silent, its
// last real test and build/lint results and how full its context is.

const ACTIVE_MS = 15 * 60 * 1000; // a conversation silent this long no longer holds the domain open
const FORGET_MS = 3 * 60 * 60 * 1000; // conversations idle this long are dropped
const SILENT_MS = 5 * 60 * 1000; // a working conversation with no event this long may be stuck
const WAIT_CAP_MS = 30 * 60 * 1000; // a wait longer than this is you being away, not the agent waiting

// A stable, readable colour per conversation id.
function colorFor(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  const s = 0.75;
  const l = 0.62;
  const k = (n) => (n + hue / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const STATE_BY_KIND = {
  'session-start': 'idle',
  'turn-start': 'working',
  'tool-start': 'working',
  'tool-done': 'working',
  'tool-fail': 'working',
  'test-start': 'riichi',
  'check-start': 'riichi',
  'test-end': 'working',
  attention: 'waiting',
  'turn-end': 'done',
  'turn-error': 'error',
  interrupted: 'idle',
};
const TURN_OVER = new Set(['turn-end', 'turn-error', 'interrupted', 'session-end']);
// Claude Code repeats an unanswered permission prompt as a notification
// after about 6 s. Once we have seen it do so, a prompt that is not repeated
// was answered: the line goes back to work instead of waiting for the tool.
const CONFIRM_MS = 10 * 1000;
// A permission is still open while other work goes on beside it (a subagent,
// tools running at once). It is answered when that very call ends, when a new
// message or the end of the turn says so, or when the same agent starts its
// next call; one that starts within this time was sent along with the first.
const ALONGSIDE_MS = 1500;
const TOOL_KINDS = new Set(['tool-start', 'test-start', 'check-start', 'tool-done', 'tool-fail', 'test-end']);
const BUSY = new Set(['working', 'riichi', 'waiting']);

function createSessions({ now = Date.now } = {}) {
  const map = new Map();
  let confirms = false; // this Claude Code repeats unanswered permission prompts
  let seq = 0; // orders conversations that act in the same millisecond

  function summary(s) {
    // Working, but silent for so long it no longer holds the domain open
    // (see busy): the turn was interrupted (Esc sends no Stop) or the app
    // missed its end. The line stops claiming it works.
    const gone = (s.state === 'working' || s.state === 'riichi') && now() - s.lastAt >= ACTIVE_MS;
    return {
      id: s.id,
      label: s.label,
      title: s.title,
      color: s.color,
      state: gone ? 'idle' : answered(s) ? 'working' : s.state,
      why: s.state === 'waiting' || s.state === 'error' ? s.why || null : null, // permission | question | plan | limit | login | resume | error
      asks: s.state === 'waiting' || s.state === 'error' ? s.asks || null : null, // what it wants to do, or the error
      waitingSince: s.state === 'waiting' && !answered(s) ? s.waitingSince || null : null,
      background: s.state === 'done' ? s.background || 0 : 0, // tasks still running after the turn
      detail: s.detail,
      lastAt: s.lastAt,
      turnStartedAt: gone ? null : s.turnStartedAt || null,
      silent: !gone && silent(s),
      lastTest: s.lastTest || null,
      lastCheck: s.lastCheck || null,
      context: s.context ?? null,
      compacting: Boolean(s.compacting),
      agents: s.agents ? s.agents.size : 0,
      failure: s.failure || null, // what broke, until it works again
      milestone: s.milestone || null, // the last commit, push or pull request of the turn
      work: s.work && s.work.files.size ? { files: s.work.files.size, added: s.work.added, removed: s.work.removed } : null,
      said: s.state === 'done' ? s.said || null : null, // the agent's last words
      model: s.model || null,
      cost: s.cost ?? null,
    };
  }

  const answered = (s) => s.state === 'waiting' && s.asked && !s.confirmed && confirms && now() - s.asked >= CONFIRM_MS;

  // Working, but nothing has happened for a while: a long command, or stuck.
  function silent(s) {
    return (s.state === 'working' || s.state === 'riichi') && now() - s.lastAt >= SILENT_MS;
  }

  // Work that goes on while a permission waits for you: it answers nothing.
  function isBeside(s, signal) {
    if (s.state !== 'waiting' || !s.askedBy || !TOOL_KINDS.has(signal.kind)) return false;
    // A question comes back with your answers in it, so its name is enough.
    if (signal.call === s.askedBy.call || (s.askedBy.question && signal.tool === s.askedBy.tool)) return false;
    if ((signal.agentId || null) !== s.askedBy.agent) return true;
    return !/-start$/.test(signal.kind) || now() - s.askedBy.at < ALONGSIDE_MS;
  }

  // Records what a conversation just did and returns it.
  function note(signal) {
    let s = map.get(signal.session);
    if (!s) {
      s = { id: signal.session, label: signal.label, title: null, color: colorFor(signal.session), state: 'idle', detail: null, lastAt: now() };
      map.set(s.id, s);
    }
    if (signal.label) s.label = signal.label;
    if (signal.title) s.title = signal.title;
    const beside = isBeside(s, signal);
    // How long the agent sat waiting for you: from "your turn" (a permission
    // or a question) or the end of its turn, to when it works again.
    const working = !beside && (STATE_BY_KIND[signal.kind] === 'working' || STATE_BY_KIND[signal.kind] === 'riichi');
    s.waited = 0;
    s.repeat = false;
    if (signal.kind === 'attention') {
      if (signal.confirmed) confirms = true;
      // The same prompt again: one call is enough.
      s.repeat = s.state === 'waiting' && (signal.confirmed || (s.why === signal.reason && s.asks === signal.detail));
      s.confirmed = Boolean(signal.confirmed);
      if (!s.repeat) s.asked = signal.ask ? now() : null;
      const question = ['question', 'plan'].includes(signal.reason);
      if ((signal.ask || question) && signal.call) s.askedBy = { call: signal.call, tool: signal.tool, question, agent: signal.agentId || null, at: now() };
      else if (!s.repeat && !signal.confirmed) s.askedBy = null;
      if (!s.repeat || !s.asks) {
        s.why = signal.reason || 'question';
        s.asks = signal.detail || null;
      }
    }
    if (signal.kind === 'turn-error') {
      s.why = signal.reason || 'error';
      s.asks = signal.detail || null;
    }
    if (signal.kind === 'turn-end') s.background = signal.background || 0;
    if (working && s.waitingSince) {
      // The tool's own running time is not time spent waiting for you.
      const waited = Math.max(0, now() - s.waitingSince - (signal.ranMs || 0));
      s.waited = waited <= WAIT_CAP_MS ? waited : 0;
      s.waitingSince = null;
    }
    if ((signal.kind === 'attention' || TURN_OVER.has(signal.kind)) && !s.waitingSince) s.waitingSince = now();
    if (signal.kind === 'turn-start' || (!s.turnStartedAt && STATE_BY_KIND[signal.kind] === 'working')) s.turnStartedAt = now();
    if (TURN_OVER.has(signal.kind)) s.turnStartedAt = null;
    s.beside = beside;
    if (STATE_BY_KIND[signal.kind] && !beside) s.state = STATE_BY_KIND[signal.kind];
    // "Still waiting for your input": the turn is over, even if its end was missed.
    if (signal.kind === 'idle' && BUSY.has(s.state)) {
      s.state = 'done';
      s.turnStartedAt = null;
    }
    if (signal.detail && !['attention', 'idle', 'turn-error'].includes(signal.kind)) s.detail = signal.detail;
    // The last test run's real result, whatever the machine made of it: a
    // riichi can miss on green tests, and tests from a conversation that
    // does not own the riichi play no riichi at all.
    if (signal.kind === 'test-end' && !signal.cut) s.lastTest = { passed: signal.passed ?? null, summary: signal.summary || null, at: now() };
    if (signal.model) s.model = signal.model;
    if (signal.kind === 'turn-start') {
      s.work = null;
      s.milestone = null;
      s.failure = null;
    }
    if (signal.change) {
      s.work ||= { files: new Set(), added: 0, removed: 0 };
      s.work.files.add(signal.change.file);
      s.work.added += signal.change.added;
      s.work.removed += signal.change.removed;
    }
    if (signal.milestone) s.milestone = signal.milestone;
    // Broken tests and builds stay in sight until they pass; any other error
    // goes away as soon as the agent moves on.
    if (signal.failure) s.failure = { ...((signal.reds || [])[0] || { key: signal.key, scope: null }), text: signal.failure, stays: Boolean(signal.reds && signal.reds.length) };
    else if (s.failure && (s.failure.stays ? mended(s.failure, signal) : TOOL_KINDS.has(signal.kind))) s.failure = null;
    if (signal.kind === 'turn-end') s.said = signal.said || null;
    if (signal.kind === 'agent-start') (s.agents ||= new Set()).add(signal.agent);
    if (signal.kind === 'agent-stop' && s.agents) s.agents.delete(signal.agent);
    // The subagent that asked is gone: nobody waits for that answer any more.
    if (signal.kind === 'agent-stop' && s.state === 'waiting' && s.askedBy && s.askedBy.agent === signal.agent) goOn(s);
    if (TURN_OVER.has(signal.kind) && !signal.background) s.agents = null;
    s.compacting = signal.kind === 'compact-start' || (s.compacting && signal.kind === 'agent-stop');
    if (signal.kind === 'session-end') map.delete(s.id); // its line goes away
    // Checks that passed on the way to the tests count too.
    const passed = (signal.greens || []).filter((g) => g.key !== 'test').pop();
    if (signal.check) s.lastCheck = { ...signal.check, at: now() };
    else if (passed) s.lastCheck = { type: passed.key, passed: true, at: now() };
    s.lastAt = now();
    s.seq = ++seq;
    for (const [id, other] of map) if (now() - other.lastAt > FORGET_MS) map.delete(id);
    return s;
  }

  // You answered: the agent works again before its next event says so.
  function goOn(s) {
    if (!s || s.state !== 'waiting') return;
    s.state = 'working';
    s.waitingSince = null;
    s.askedBy = null;
  }

  // Conversations still in the middle of a turn, other than `except`.
  function busy(except) {
    return [...map.values()].filter((s) => s.id !== except && BUSY.has(s.state) && now() - s.lastAt < ACTIVE_MS);
  }

  // The share of the context window in use, from the status line.
  function setContext(id, used) {
    const s = map.get(id);
    if (!s || !Number.isFinite(used)) return false;
    const next = Math.max(0, Math.min(100, Math.round(used)));
    if (s.context === next) return false;
    s.context = next;
    return true;
  }

  // What the status line knows and the hooks do not.
  function setMeta(id, { title, cost } = {}) {
    const s = map.get(id);
    if (!s) return false;
    const before = JSON.stringify([s.title, s.cost]);
    if (typeof title === 'string' && title.trim()) s.title = title.trim().slice(0, 60);
    s.cost = Number.isFinite(cost) && cost >= 0 ? Math.round(cost * 100) / 100 : null;
    return JSON.stringify([s.title, s.cost]) !== before;
  }

  // Whoever needs you comes first, longest wait on top; then what broke, who
  // is working and who finished, each by who acted last.
  const rank = (s) => (s.state === 'waiting' ? 0 : s.state === 'error' ? 1 : BUSY.has(s.state) ? 2 : 3);
  const order = (a, b) => rank(a) - rank(b) || (a.state === 'waiting' ? (a.waitingSince || 0) - (b.waitingSince || 0) : 0);

  return {
    note,
    setMeta,
    answered: (id) => goOn(map.get(id)),
    busy,
    setContext,
    silentIds: () => [...map.values()].map(summary).filter((s) => s.silent).map((s) => s.id).sort().join(','),
    find: (id) => map.get(id) || null,
    list: () => [...map.values()].sort((a, b) => b.lastAt - a.lastAt || b.seq - a.seq).map(summary).sort(order),
    summary,
  };
}

// Green now, or run again with a result nobody can read: either way what the
// line says is old news. Another file going green says nothing about it.
function mended(failure, signal) {
  if ((signal.greens || []).some((g) => g.key === failure.key && covers(g.scope, failure.scope))) return true;
  const unknown = signal.kind === 'test-end' ? signal.passed == null && failure.key === 'test' : Boolean(signal.check) && signal.check.passed == null && signal.check.type === failure.key;
  return unknown && !signal.cut;
}

module.exports = { createSessions, colorFor, ACTIVE_MS, SILENT_MS, WAIT_CAP_MS, CONFIRM_MS, TURN_OVER };
