'use strict';

// Idle Death Gamble: CR Private Pure Love Train Ver. 1/239, played by an AI
// coding agent. Rules follow the rule sheet Hakari shows in chapter 183
// ("CR私鉄純愛列車") and the fights in chapters 182-190; the agent's hook
// events are the fight.
//
//   Domain Expansion ........ the user sends a prompt (or the agent acts while
//                              no domain is open)
//   Spin + lottery .......... every finished tool call draws at about 1/239
//   Notice effects 予告演出 ... Edit/Write = shutter doors, other tools =
//                              reserve balls. Green < red < gold; rainbow only
//                              ever appears on a winning draw
//   Pseudo-consecutive 疑似連  the sequence is replayed and the damage undone:
//                              something failed and the agent does it again.
//                              x2, x3, x4; x4 confirms the jackpot. Risky
//                              outside increased probability (ch. 187)
//   Riichi .................. develops once at least one effect has played
//                              (ch. 183): two of the three numbers show and one
//                              of four scenarios plays. Tests, builds, linters
//                              and type checks always bring one, and their real
//                              result decides it; other effects bring one now
//                              and then, the hotter the likelier
//   Chance up ............... Yume background, Amanokawa cut-in, group notice
//                              (anything but trains = confirmed)
//   Result .................. red never hits; green hits with the scenario's
//                              reliability. A miss sends the stage back to the
//                              start. A confirmed jackpot that meets red tests
//                              is owed: it lands on the next green
//   Jackpot ................. the domain disappears; 4:11 of unlimited cursed
//                              energy ("Admiring You"). Failures are healed by
//                              the automatic reverse cursed technique
//   Game flow ............... odd triple = 確変 (increased probability) until
//                              the next jackpot; even = 時短 (faster spins) for
//                              70 or 30 spins, then normal. Kakuhen entry ~75%.
//                              An even jackpot can secretly be 潜伏確変 (hidden
//                              probability, ch. 189)
//
// Outcomes are decided here so every overlay shows the same machine.

const SYMBOLS = 7;
const ROUND_MS = (4 * 60 + 11) * 1000;
const LOTTERY_RIICHI_MS = 7000;

const ODDS = { normal: 1 / 239, faster: 1 / 239, increased: 1 / 24, hidden: 1 / 24 };
// Green tests, and green builds, linters or type checks (they run far more
// often). The manga: over 20% from the first good sign on (ch. 187).
const BASE_HIT = {
  test: { normal: 0.25, faster: 0.25, increased: 0.6, hidden: 0.6 },
  check: { normal: 0.08, faster: 0.08, increased: 0.3, hidden: 0.3 },
};
// How often a plain effect develops into a riichi of its own.
const DEVELOP = { green: 0.03, red: 0.12, gold: 0.4, rainbow: 1 };
const COLOR_RANK = { green: 1, red: 2, gold: 3, rainbow: 4 };
const COLOR_BONUS = { green: 0, red: 0.15, gold: 0.35 };
// 疑似連: the first redo shows x2. "4回目" (x4) confirms, i.e. three redos.
const GUARANTEE_CONSECUTIVE = 3;
// Chance a 疑似連 fails to replay. Hakari only relies on it in increased
// probability because it is risky otherwise; the manga gives no number.
const CONSECUTIVE_FAIL = { normal: 0.5, faster: 0.5, increased: 0.1, hidden: 0.1 };
const KAKUHEN_RATE = 0.75; // 確変突入率 約75% (rule sheet)
const JITAN_SPINS = [70, 30]; // 規定回数消化 70 or 30回転 (rule sheet)
const HIDDEN_RATE = 0.25; // ours: the manga only says "a chance"

const SCENARIOS = {
  transit: { id: 'transit', jp: '交通系ICカードリーチ', name: 'Transit Card Riichi', stars: 1 },
  seat: { id: 'seat', jp: '座席争奪通勤リーチ', name: 'Seat Struggle Riichi', stars: 2 },
  potty: { id: 'potty', jp: 'うっかり特快便意我慢リーチ', name: 'Potty Emergency Riichi', stars: 2 },
  final: { id: 'final', jp: '華金終電リーチ', name: 'Friday Night Final Train Riichi', stars: 3 },
};
// Scenario choice depends on the (already decided) outcome, like a real
// pachinko machine. However likely a hit was, the final train on a miss is
// kept rare enough for it to hit about 85% of the time ("期待度80%超え").
const HIT_WEIGHTS = { transit: 1, seat: 3, potty: 3, final: 8 };
const MISS_WEIGHTS = { transit: 8, seat: 4, potty: 4 };
const FINAL_TRUST = 0.85;
function scenarioWeights(hit, chance) {
  if (hit) return HIT_WEIGHTS;
  const total = (table) => Object.values(table).reduce((a, b) => a + b, 0);
  const p = Math.min(chance, 0.95);
  const share = Math.min(0.5, ((p * HIT_WEIGHTS.final) / total(HIT_WEIGHTS) / (1 - p)) * ((1 - FINAL_TRUST) / FINAL_TRUST));
  return { ...MISS_WEIGHTS, final: (total(MISS_WEIGHTS) * share) / (1 - share) };
}
// Chance-up presentations, also chosen from the decided outcome.
const CHANCE_UP = {
  hit: { yume: 0.35, amanokawa: 0.3, group: 0.25, groupOther: 0.4 },
  miss: { yume: 0.05, amanokawa: 0.04, group: 0.08, groupOther: 0 },
};

const KEEP_HITS = 10; // jackpots on the data counter
const TURN_OVER = new Set(['turn-end', 'turn-error', 'interrupted', 'session-end']);
const DOOR_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

// `saved` is what `saved()` returned before: totals and the probability mode
// carry over when the app restarts. A domain, riichi or round in progress
// does not.
function createGame({ random = Math.random, now = Date.now, pickSymbol, saved = null } = {}) {
  const stats = { spins: 0, jackpots: 0, misses: 0, domains: 0, renchan: 0, bestRenchan: 0, since: 0 };
  let hits = []; // the last jackpots, as a data counter shows them
  let mode = 'normal'; // normal | increased | faster | hidden
  let jitanLeft = 0; // spins left in faster spins (also shown during hidden)
  let domain = 'closed'; // closed | open | round
  let stage = freshStage();
  let riichi = null;
  let round = null;
  let turnActive = false;
  let token = 0;
  let owed = 0; // lottery wins drawn while another riichi was playing
  let carried = false; // a confirmed jackpot that met red tests: the next green pays it
  const damage = new Set(); // what failed, until the agent does it again
  let waiting = null; // tests or checks that started while another riichi played
  let last = { label: 'agent', session: 'default' };
  if (saved && typeof saved === 'object') restore(saved);

  function restore(data) {
    for (const key of Object.keys(stats)) {
      const v = data.stats && data.stats[key];
      if (Number.isInteger(v) && v >= 0) stats[key] = v;
    }
    if (['normal', 'increased', 'faster', 'hidden'].includes(data.mode)) mode = data.mode;
    if (Number.isInteger(data.jitanLeft) && data.jitanLeft >= 0 && data.jitanLeft <= 100) jitanLeft = data.jitanLeft;
    if ((mode === 'faster') && !jitanLeft) mode = 'normal';
    carried = data.carried === true;
    if (Array.isArray(data.hits)) {
      hits = data.hits.filter((h) => h && Number.isInteger(h.spins) && h.spins >= 0 && Number.isFinite(h.at)).slice(-KEEP_HITS).map((h) => ({ spins: h.spins, odd: h.odd === true, real: h.real === true, at: h.at }));
    }
  }

  function freshStage() {
    return { holds: [], best: null, consecutive: 0 };
  }

  const pick = pickSymbol || (() => 1 + Math.floor(random() * SYMBOLS));
  const ODD = [1, 3, 5, 7];
  const EVEN = [2, 4, 6];
  function winningSymbol() {
    if (pickSymbol) return pickSymbol();
    const set = random() < KAKUHEN_RATE ? ODD : EVEN;
    return set[Math.floor(random() * set.length)];
  }

  // Hidden probability looks like faster spins, then like normal.
  function visibleMode() {
    if (mode === 'hidden') return jitanLeft > 0 ? 'faster' : 'normal';
    return mode;
  }

  function weighted(table) {
    const entries = Object.entries(table);
    let roll = random() * entries.reduce((sum, [, w]) => sum + w, 0);
    for (const [key, w] of entries) {
      roll -= w;
      if (roll < 0) return key;
    }
    return entries[entries.length - 1][0];
  }

  function indicatorColor(won) {
    return won
      ? weighted({ red: 20, gold: 50, rainbow: 30 })
      : weighted({ green: 705, red: 220, gold: 75 });
  }

  function losingReels() {
    const a = pick();
    let b = pick();
    if (b === a) b = (b % SYMBOLS) + 1; // two equal would read as a riichi
    return [a, b, pick()];
  }

  function guaranteed() {
    return carried || stage.best === 'rainbow' || stage.consecutive >= GUARANTEE_CONSECUTIVE;
  }

  function event(type, extra = {}) {
    return {
      type,
      label: last.label,
      session: last.session,
      mode: visibleMode(),
      // The jackpot odds the player sees (潜伏確変 hides its better odds).
      odds: Math.round(1 / ODDS[visibleMode()]),
      jitanLeft: mode === 'faster' || mode === 'hidden' ? jitanLeft : 0,
      domain,
      stage: {
        holds: [...stage.holds],
        best: stage.best,
        consecutive: stage.consecutive,
        guaranteed: guaranteed(),
        carried,
      },
      stats: { ...stats, hits },
      roundEndsAt: round ? round.endsAt : null,
      at: now(),
      ...extra,
    };
  }

  function expand() {
    domain = 'open';
    stage = freshStage();
    stats.domains += 1;
    return event('expand');
  }

  function addIndicator(kind, color) {
    if (kind === 'ball') {
      stage.holds.push(color);
      if (stage.holds.length > 4) stage.holds.shift();
    }
    if (kind === 'consecutive') {
      if (random() < CONSECUTIVE_FAIL[mode]) return false;
      stage.consecutive += 1;
    }
    if (!stage.best || COLOR_RANK[color] > COLOR_RANK[stage.best]) stage.best = color;
    return true;
  }

  // Faster spins run out after its 70 or 30 spins.
  function countJitan() {
    if (mode !== 'faster' && mode !== 'hidden') return false;
    if (jitanLeft <= 0) return false;
    jitanLeft -= 1;
    if (jitanLeft === 0 && mode === 'faster') {
      mode = 'normal';
      stats.renchan = 0;
      return true;
    }
    return false;
  }

  function chanceUps(hit) {
    const odds = CHANCE_UP[hit ? 'hit' : 'miss'];
    const ups = {};
    if (random() < odds.yume) ups.yume = true;
    if (random() < odds.amanokawa) ups.amanokawa = true;
    if (random() < odds.group) ups.group = random() < odds.groupOther ? 'other' : 'train';
    return ups;
  }

  // `chance` is how likely this riichi was to hit (see scenarioWeights).
  function startRiichi(kind, hit, chance, detail) {
    const symbol = hit ? winningSymbol() : pick();
    const scenario = SCENARIOS[weighted(scenarioWeights(hit, chance))];
    const ups = chanceUps(hit);
    token += 1;
    riichi = { kind, hit, symbol, scenario, token, sure: guaranteed() || ups.group === 'other' };
    const extra = { reels: [symbol, symbol, null], scenario, riichiKind: kind, chanceUps: ups, detail };
    if (kind === 'lottery') Object.assign(extra, { resolveIn: LOTTERY_RIICHI_MS, token });
    return event('riichi', extra);
  }

  function hitChanceIfGreen(kind) {
    if (guaranteed()) return 1;
    return Math.min(0.95, BASE_HIT[kind][mode] + (COLOR_BONUS[stage.best] || 0) * (kind === 'test' ? 1 : 0.5));
  }

  // Tests, a build, a linter or a type check started: their riichi.
  function startReal(kind, signal) {
    const out = [];
    stats.spins += 1;
    stats.since += 1;
    countJitan();
    // They failed before and run again: 疑似連, the sequence is replayed.
    if (hurtBy(signal)) out.push(replay(signal));
    // Riichi only develops after at least one effect; a reserve ball is thrown.
    if (!stage.best) addIndicator('ball', indicatorColor(false));
    const chance = hitChanceIfGreen(kind);
    out.push(startRiichi(kind, random() < chance, chance, signal.detail));
    return out;
  }

  // 疑似連: what failed is done again and the damage comes undone, if the
  // replay holds. Outside increased probability it often does not (ch. 187).
  function replay(signal) {
    const color = indicatorColor(false);
    const held = addIndicator('consecutive', color);
    if (!held) stage.consecutive = 0;
    damage.delete(wound(signal));
    return event('replay', { reels: losingReels(), indicator: { kind: 'consecutive', color, failed: !held }, detail: signal.detail });
  }

  // `tests` is the real test result ({ passed, summary }) when tests decided.
  function jackpot(detail, tests = null) {
    const { symbol, scenario, kind } = riichi;
    const odd = symbol % 2 === 1;
    const hiddenRevealed = mode === 'hidden';
    // 連チャン: jackpots in a row without going back to normal probability.
    stats.renchan = mode === 'normal' ? 1 : stats.renchan + 1;
    const wasGuaranteed = guaranteed();
    if (odd) {
      mode = 'increased';
      jitanLeft = 0;
    } else {
      mode = random() < HIDDEN_RATE ? 'hidden' : 'faster';
      jitanLeft = JITAN_SPINS[random() < 0.5 ? 0 : 1];
    }
    riichi = null;
    carried = false;
    damage.clear();
    waiting = null;
    stage = freshStage();
    domain = 'round';
    round = { endsAt: now() + ROUND_MS };
    stats.jackpots += 1;
    hits = [...hits, { spins: stats.since, odd, real: Boolean(tests && tests.passed), at: now() }].slice(-KEEP_HITS);
    stats.since = 0;
    stats.bestRenchan = Math.max(stats.bestRenchan, stats.renchan);
    return event('jackpot', {
      reels: [symbol, symbol, symbol],
      scenario,
      odd,
      hiddenRevealed,
      guaranteed: wasGuaranteed,
      nextMode: visibleMode(),
      roundMs: ROUND_MS,
      detail,
      tests,
      riichiKind: kind,
    });
  }

  function miss(reason, detail, tests = null) {
    const { symbol, scenario, sure, kind } = riichi;
    // Confirmed means confirmed: red tests only put it off.
    if (sure && kind !== 'lottery') carried = true;
    // The replays so far still count while the agent keeps at it.
    const consecutive = damage.size ? stage.consecutive : 0;
    riichi = null;
    stage = { ...freshStage(), consecutive };
    stats.misses += 1;
    return event('miss', { reels: [symbol, symbol, (symbol % SYMBOLS) + 1], scenario, reason, detail, tests, riichiKind: kind });
  }

  function spin(signal, kind) {
    stats.spins += 1;
    stats.since += 1;
    const jitanEnded = countJitan();
    const won = random() < ODDS[mode];
    const color = indicatorColor(won);
    if (riichi) {
      // A riichi is already playing: the spin is held as a reserve ball.
      addIndicator('ball', color);
      if (won) owed += 1;
      return [event('hold', { indicator: { kind: 'ball', color }, jitanEnded, detail: signal.detail })];
    }
    const out = [];
    if (hurtBy(signal)) out.push(replay(signal));
    else {
      addIndicator(kind, color);
      out.push(event('spin', { reels: losingReels(), indicator: { kind, color }, jitanEnded, detail: signal.detail }));
    }
    // A jackpot put off by red tests waits for green ones, not for any tool.
    const sure = !carried && guaranteed();
    const develops = won || sure || random() < DEVELOP[color];
    if (develops) out.push(startRiichi('lottery', won || sure, ODDS[mode] / 0.08, signal.detail));
    return out;
  }

  // Something the agent did failed: damage, until it does it again.
  const wound = (signal) => `${signal.session}|${signal.key}`;
  const hurtBy = (signal) => Boolean(signal.key) && damage.has(wound(signal));
  function hurt(signal) {
    if (signal.key) damage.add(wound(signal));
    for (const { key } of signal.reds || []) damage.add(wound({ session: signal.session, key })); // `lint && build`: also the step that broke
  }

  // The riichi of tests or checks that had to wait for another one.
  function startWaiting() {
    if (!waiting || riichi || domain !== 'open') return [];
    const { kind, signal } = waiting;
    waiting = null;
    return startReal(kind, signal);
  }

  // How a turn ended: on its own, by an error or a usage limit, or by you.
  function turnOver(signal) {
    turnActive = false;
    const how = { 'turn-error': signal.reason || 'error', interrupted: 'interrupted', 'session-end': 'interrupted' }[signal.kind] || null;
    return event('turn-end', { how, detail: signal.detail, background: signal.background || 0 });
  }

  // What comes after a miss: a win still owed, or a riichi that waited.
  function next() {
    const paid = payOwed();
    return paid.length ? paid : startWaiting();
  }
  const forget = (kind) => {
    if (waiting && waiting.kind === kind) waiting = null;
  };

  // A win drawn while another riichi played is played next.
  function payOwed() {
    if (!owed || riichi || domain !== 'open') return [];
    owed -= 1;
    return [startRiichi('lottery', true, ODDS[mode])];
  }

  function handle(raw) {
    if (!raw) return [];
    const over = TURN_OVER.has(raw.kind);
    const signal = over ? { ...raw, kind: 'turn-end' } : raw;
    last = { label: signal.label, session: signal.session };
    const out = [];
    // Works again: nothing left to undo.
    for (const { key } of signal.greens || []) damage.delete(wound({ session: signal.session, key }));
    const working = ['turn-start', 'tool-start', 'tool-done', 'tool-fail', 'test-start', 'test-end', 'check-start'].includes(signal.kind);
    if (working) turnActive = true;
    if (working && domain === 'closed') out.push(expand());

    if (domain === 'round') {
      switch (signal.kind) {
        case 'tool-done':
          out.push(random() < 0.1 ? event('bonus', { detail: signal.detail }) : event('status', { detail: signal.detail }));
          break;
        case 'tool-fail':
          out.push(event('heal', { detail: signal.detail }));
          break;
        case 'test-end':
          // The round heals and pays, and still says what the tests said.
          out.push(event(signal.passed === false ? 'heal' : signal.passed ? 'bonus' : 'status', { detail: signal.detail, tests: { passed: signal.passed, summary: signal.summary || null } }));
          break;
        case 'attention':
          out.push(event('attention', { detail: signal.detail }));
          break;
        case 'turn-end':
          out.push(turnOver(raw));
          break;
        case 'riichi-expire':
          break;
        default:
          out.push(event('status', { detail: signal.detail }));
      }
      return out;
    }

    switch (signal.kind) {
      case 'turn-start':
      case 'session-start':
      case 'tool-start':
        out.push(event('status', { detail: signal.detail }));
        break;

      case 'tool-done':
        if (signal.check && riichi && riichi.kind === 'check') {
          if (signal.check.passed === true) {
            out.push(...(riichi.hit ? [jackpot(signal.detail)] : [miss('check-green', signal.detail), ...next()]));
          } else {
            if (signal.check.passed === false) hurt(signal);
            out.push(miss(signal.check.passed === false ? 'check-red' : 'unknown', signal.detail), ...next());
          }
          break;
        }
        if (signal.check) forget('check');
        out.push(...spin(signal, DOOR_TOOLS.has(signal.tool) ? 'door' : 'ball'));
        break;

      case 'tool-fail': {
        const check = riichi && riichi.kind === 'check' && signal.check;
        if (check) {
          hurt(signal);
          out.push(miss(signal.check.passed === false ? 'check-red' : signal.cut ? 'cut' : 'unknown', signal.detail, null), ...next());
          break;
        }
        hurt(signal);
        out.push(event('damage', { detail: signal.detail }));
        break;
      }

      case 'check-start':
      case 'test-start': {
        const kind = signal.kind === 'test-start' ? 'test' : 'check';
        if (riichi) {
          // Tests matter more than a plain check that is waiting.
          if (!waiting || kind === 'test') waiting = { kind, signal };
          out.push(event('status', { detail: signal.detail }));
          break;
        }
        out.push(...startReal(kind, signal));
        break;
      }

      case 'test-end': {
        // The real result always comes with the show: green tests that lose
        // the draw miss as 'tests-green', never as a bare ハズレ.
        const tests = { passed: signal.passed, summary: signal.summary || null };
        if (signal.passed === false) hurt(signal);
        if (!riichi || riichi.kind !== 'test') {
          forget('test');
          out.push(event('result', { detail: signal.detail, tests, cut: Boolean(signal.cut) }));
          break;
        }
        if (signal.cut) out.push(miss('cut', signal.detail, tests));
        else if (signal.passed === false) out.push(miss('tests-red', signal.detail, tests));
        else if (signal.passed == null) out.push(miss('unknown', signal.detail, tests));
        else out.push(riichi.hit ? jackpot(signal.detail, tests) : miss('tests-green', signal.detail, tests));
        out.push(...next());
        break;
      }

      case 'attention':
        out.push(event('attention', { detail: signal.detail }));
        break;

      // The conversation that started the tests ended its turn while others
      // keep the domain open: its riichi expires, the domain stays.
      case 'riichi-expire':
        if (riichi && riichi.kind !== 'lottery') out.push(miss('expired'), ...next());
        break;

      case 'turn-end':
        owed = 0;
        waiting = null;
        damage.clear();
        if (riichi && riichi.kind !== 'lottery') out.push(miss('expired'));
        if (!riichi) {
          domain = 'closed';
          stage = freshStage();
          out.push(event('collapse'));
        }
        out.push(turnOver(raw));
        break;

      default:
        break;
    }
    return out;
  }

  // A riichi of the lottery plays for a few seconds, then shows its number.
  function resolve(id) {
    if (!riichi || riichi.token !== id || domain !== 'open') return [];
    if (riichi.hit) return [jackpot()];
    const out = [miss('lottery'), ...next()];
    // The turn ended meanwhile: nothing holds the domain any more.
    if (!turnActive && !riichi) {
      domain = 'closed';
      stage = freshStage();
      out.push(event('collapse'));
    }
    return out;
  }

  // Called about once a second: ends the 4:11 round.
  function tick() {
    if (domain !== 'round' || now() < round.endsAt) return [];
    round = null;
    domain = 'closed';
    const out = [event('round-end')];
    if (turnActive) out.push(expand());
    return out;
  }

  return {
    handle,
    // Tells the screen a turn ended while others keep the domain open.
    announce(signal) {
      last = { label: signal.label, session: signal.session };
      const active = turnActive;
      const e = turnOver(signal);
      turnActive = active;
      return e;
    },
    // The result of tests that have no riichi on screen.
    report(signal) {
      last = { label: signal.label, session: signal.session };
      return event('result', { detail: signal.detail, tests: { passed: signal.passed, summary: signal.summary || null }, cut: Boolean(signal.cut) });
    },
    inRound: () => domain === 'round',
    resolve,
    tick,
    stats: () => ({ ...stats }),
    snapshot: () => event('hello'),
    saved: () => ({ stats: { ...stats }, mode, jitanLeft, hits, ...(carried ? { carried } : {}) }),
    riichiKind: () => (riichi ? riichi.kind : null),
  };
}

module.exports = { createGame, SCENARIOS, ROUND_MS, ODDS, SYMBOLS, KAKUHEN_RATE, JITAN_SPINS, scenarioWeights };
