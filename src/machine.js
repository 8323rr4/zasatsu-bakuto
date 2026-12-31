'use strict';

// One machine for every conversation. Hakari has one domain: whatever any
// Claude Code conversation does spins the same reels, adds to the same
// totals and shares the same 確変 or 時短. To keep one machine coherent:
//   - only one test riichi plays at a time; tests started by another
//     conversation meanwhile are reserve balls (保留玉), as on a real machine
//   - the domain only closes when no conversation is still working
//   - a conversation that ends its turn during its own test riichi lets
//     that riichi expire, without closing the domain on the others
//   - during the 4:11 round every test result counts, whoever ran it

const { createGame } = require('./game');
const { createSessions, TURN_OVER } = require('./sessions');

// Worth a mark on the conversation's line, not a move of the machine.
const QUIET = new Set(['idle', 'agent-start', 'agent-stop', 'compact-start', 'compact-end']);

function createMachine({ game = createGame(), sessions = createSessions() } = {}) {
  let riichiOwner = null; // the conversation whose tests the riichi is waiting for

  function track(events, session) {
    for (const e of events) {
      if (e.type === 'riichi') riichiOwner = e.riichiKind === 'lottery' ? null : session.id;
      if (e.type === 'jackpot' || e.type === 'miss') riichiOwner = null;
    }
    return events;
  }

  function handle(signal) {
    const session = sessions.note(signal);
    const owned = riichiOwner !== null && game.riichiKind() !== 'lottery';
    const out = [];
    if (session.repeat || QUIET.has(signal.kind)) return { session, events: out };
    // Closing a conversation whose turn was already over moves nothing.
    if (signal.kind === 'session-end' && !['working', 'riichi', 'waiting'].includes(session.state)) return { session, events: out };
    if (TURN_OVER.has(signal.kind)) {
      if (sessions.busy(session.id).length) {
        if (owned && riichiOwner === session.id) out.push(...track(game.handle({ ...signal, kind: 'riichi-expire' }), session));
        out.push(game.announce(signal));
        return { session, events: out };
      }
      out.push(...track(game.handle(signal), session));
      return { session, events: out };
    }
    switch (signal.kind) {
      case 'check-start':
      case 'test-start':
        if (owned && riichiOwner !== session.id) {
          out.push(...game.handle({ ...signal, kind: 'tool-done', tool: 'Bash', key: null }));
          return { session, events: out };
        }
        break;
      case 'test-end':
        // Tests that play no riichi of their own still say how they went.
        if (!game.inRound() && owned && riichiOwner !== session.id) {
          out.push(game.report(signal));
          return { session, events: out };
        }
        break;
      case 'tool-done':
      case 'tool-fail':
        // Another conversation's build does not decide this one's riichi.
        if (signal.check && owned && riichiOwner !== session.id) {
          out.push(...game.handle({ ...signal, check: null }));
          return { session, events: out };
        }
        break;
      default:
        break;
    }
    out.push(...track(game.handle(signal), session));
    return { session, events: out };
  }

  return {
    handle,
    game,
    sessions,
    tick: () => game.tick(),
    resolve: (id) => game.resolve(id),
  };
}

module.exports = { createMachine, QUIET };
