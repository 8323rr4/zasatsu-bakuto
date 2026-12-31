'use strict';

// 実績: small goals tied to work that came out right (tests green, things
// that broke and were fixed, commits made on green) and to the machine's own
// curiosities. Nothing here pays for using more, and nothing is lost by
// resting: every count only goes up. Kept in feats.json, on this computer.

const FEATS = [
  { id: 'green1', count: 'greens', target: 1 },
  { id: 'fix1', count: 'fixes', target: 1 },
  { id: 'ship1', count: 'greenCommits', target: 1 },
  { id: 'truth', count: 'realJackpots', target: 1 },
  { id: 'build5', count: 'checkFixes', target: 5 },
  { id: 'fix10', count: 'fixes', target: 10 },
  { id: 'days7', count: 'greenDays', target: 7 },
  { id: 'ship25', count: 'greenCommits', target: 25 },
  { id: 'fix50', count: 'fixes', target: 50 },
  { id: 'green100', count: 'greens', target: 100 },
  { id: 'days30', count: 'greenDays', target: 30 },
  { id: 'chain3', count: 'bestChain', target: 3 },
  { id: 'replay4', count: 'fourth', target: 1 },
  { id: 'stories', count: 'stories', target: 4 },
  { id: 'symbols', count: 'symbols', target: 7 },
];
const COUNTS = ['greens', 'fixes', 'checkFixes', 'greenCommits', 'realJackpots', 'greenDays', 'bestChain', 'fourth'];
const STORIES = ['transit', 'seat', 'potty', 'final'];
const EDITS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const MAX_BROKEN = 200;

function createFeats({ now = Date.now, dayKey, saved = null } = {}) {
  const counts = Object.fromEntries(COUNTS.map((k) => [k, 0]));
  const stories = new Set();
  const symbols = new Set();
  const done = {}; // id -> when
  let lastGreenDay = null;
  const broken = new Map(); // session|command -> what failed and was not fixed yet
  const green = new Set(); // conversations whose code is as it was when the tests passed

  if (saved && typeof saved === 'object') {
    for (const k of COUNTS) if (Number.isInteger(saved.counts && saved.counts[k]) && saved.counts[k] >= 0) counts[k] = saved.counts[k];
    for (const s of Array.isArray(saved.stories) ? saved.stories : []) if (STORIES.includes(s)) stories.add(s);
    for (const s of Array.isArray(saved.symbols) ? saved.symbols : []) if (Number.isInteger(s) && s >= 1 && s <= 7) symbols.add(s);
    if (saved.done && typeof saved.done === 'object') {
      for (const f of FEATS) if (Number.isFinite(saved.done[f.id])) done[f.id] = saved.done[f.id];
    }
    if (typeof saved.lastGreenDay === 'string') lastGreenDay = saved.lastGreenDay;
  }

  const have = (f) => Math.min(f.target, f.count === 'stories' ? stories.size : f.count === 'symbols' ? symbols.size : counts[f.count]);

  // What was broken in this conversation and now passes: the same tests or
  // check, or a run of all the tests, which covers any part of them.
  function fixed(signal, passed) {
    const about = `${signal.session}|${signal.key || signal.kind}`;
    const id = `${about}|${signal.scope || ''}`;
    if (passed === false) {
      if (broken.size >= MAX_BROKEN) broken.delete(broken.keys().next().value);
      broken.set(id, true);
      return false;
    }
    if (passed !== true) return false;
    const mended = signal.scope ? [id] : [...broken.keys()].filter((k) => k.startsWith(`${about}|`));
    return mended.filter((k) => broken.delete(k)).length > 0;
  }

  // Returns { fixed, unlocked: [ids] }.
  function note(signal, events = []) {
    let repaired = false;
    if (signal.kind === 'test-end') {
      repaired = fixed(signal, signal.passed);
      if (signal.passed === true) {
        counts.greens += 1;
        green.add(signal.session);
        const day = dayKey(now());
        if (day !== lastGreenDay) {
          lastGreenDay = day;
          counts.greenDays += 1;
        }
      } else green.delete(signal.session);
    }
    if (signal.check) {
      const checked = fixed(signal, signal.check.passed);
      if (checked) counts.checkFixes += 1;
      repaired = repaired || checked;
    }
    if (repaired) counts.fixes += 1;
    if (signal.kind === 'tool-done' && EDITS.has(signal.tool)) green.delete(signal.session);
    if (signal.milestone && signal.milestone.commit && green.has(signal.session)) counts.greenCommits += 1;
    if (signal.kind === 'session-end') green.delete(signal.session);
    return { fixed: repaired, unlocked: noteEvents(events) };
  }

  // Events of the machine itself (also those that come from its timers).
  function noteEvents(events) {
    for (const e of events) {
      if (e.type === 'riichi' && STORIES.includes(e.scenario.id)) stories.add(e.scenario.id);
      if (e.type === 'jackpot') {
        symbols.add(e.reels[0]);
        if (e.tests && e.tests.passed) counts.realJackpots += 1;
        counts.bestChain = Math.max(counts.bestChain, e.stats.renchan);
      }
      if (e.type === 'replay' && !e.indicator.failed && e.stage.consecutive >= 3) counts.fourth += 1;
    }
    const unlocked = [];
    for (const f of FEATS) {
      if (done[f.id] || have(f) < f.target) continue;
      done[f.id] = now();
      unlocked.push(f.id);
    }
    return unlocked;
  }

  const list = () => FEATS.map((f) => ({ id: f.id, have: have(f), target: f.target, at: done[f.id] || null }));

  return {
    note,
    noteEvents,
    list,
    // The open goal that is closest, for the machine's own line.
    next: () => list().filter((f) => !f.at).sort((a, b) => b.have / b.target - a.have / a.target)[0] || null,
    saved: () => ({ counts: { ...counts }, stories: [...stories], symbols: [...symbols], done: { ...done }, lastGreenDay }),
  };
}

module.exports = { createFeats, FEATS };
