#!/usr/bin/env node
'use strict';

// Claude Code hook entry point. Forwards the hook payload to the local
// server and gets out of the way: it always exits 0, even when the server is
// not running. It prints nothing and holds nothing up, with one exception you
// switch on yourself ("answer on the machine"): then the permission hook
// waits a little for your click and hands Claude Code your answer. With no
// click, Claude Code asks as usual.

const http = require('node:http');

const port = Number(process.env.ZASATSU_PORT || process.env.FEVER_PORT) || 4111;
// The machine only reads the end of a tool's output (classify.js reads the
// last 20 000 characters), so a huge test log is cut here: it would
// otherwise be refused for its size and the riichi would never end.
const KEEP_CHARS = 20000;
const answering = process.argv.includes('--answer');
const chunks = [];

const done = () => process.exit(0);
let limit = setTimeout(done, 1500);
const allow = (ms) => {
  clearTimeout(limit);
  limit = setTimeout(done, ms);
};

function trimmed(raw, payload) {
  if (raw.length <= 2 * KEEP_CHARS || !payload) return raw;
  for (const key of ['tool_response', 'tool_input', 'error', 'last_assistant_message']) {
    const value = payload[key];
    if (typeof value === 'string' && value.length > KEEP_CHARS) payload[key] = value.slice(-KEEP_CHARS);
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) if (typeof v === 'string' && v.length > KEEP_CHARS) value[k] = v.slice(-KEEP_CHARS);
    }
  }
  return Buffer.from(JSON.stringify(payload));
}

function post(path, body, timeout) {
  return new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': body.length }, timeout },
      (res) => {
        const parts = [];
        res.on('data', (c) => parts.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(parts).toString('utf8') }));
      },
    );
    req.on('error', () => resolve(null));
    req.on('timeout', () => req.destroy());
    req.end(body);
  });
}

async function run() {
  const raw = Buffer.concat(chunks);
  let payload = null;
  try {
    payload = JSON.parse(raw.toString('utf8'));
  } catch {
    /* sent as it is */
  }
  const waits = answering && payload && payload.hook_event_name === 'PermissionRequest';
  if (waits) allow(35000);
  const res = await post(waits ? '/event?answer=1' : '/event', trimmed(raw, payload), waits ? 34000 : 1000);
  if (waits && res && res.status === 200) {
    let answer = null;
    try {
      answer = JSON.parse(res.text);
    } catch {
      /* no answer */
    }
    if (answer && ['allow', 'deny'].includes(answer.behavior)) {
      const decision = answer.behavior === 'allow' ? { behavior: 'allow' } : { behavior: 'deny', message: 'Denied on the Zasatsu Bakuto machine.' };
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } }), done);
      return;
    }
  }
  // The machine does not know this conversation's window yet: look it up.
  if (res && res.headers['x-want-window'] && payload && payload.session_id) {
    allow(4500);
    const { findOwner } = require('./terminal');
    const owner = await findOwner(process.ppid);
    if (owner) await post('/terminal', Buffer.from(JSON.stringify({ session: payload.session_id, ...owner })), 1000);
  }
  done();
}

process.stdin.on('data', (chunk) => chunks.push(chunk));
process.stdin.on('error', done);
process.stdin.on('end', run);
