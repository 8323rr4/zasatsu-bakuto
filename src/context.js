'use strict';

// How full a conversation's context window is, for apps that run no status
// line (the desktop app). Every hook names the conversation's own file on
// this computer; only the token counts of its last answer are read.

const fs = require('node:fs');

const TAIL = 256 * 1024;

// `size` is the window in tokens; without it a percentage would be a guess.
function contextFrom(file, size) {
  if (!(size > 0) || typeof file !== 'string' || !file.endsWith('.jsonl')) return null;
  let fd = null;
  try {
    const { size: bytes } = fs.statSync(file);
    const want = Math.min(bytes, TAIL);
    const buffer = Buffer.alloc(want);
    fd = fs.openSync(file, 'r');
    fs.readSync(fd, buffer, 0, want, bytes - want);
    const lines = buffer.toString('utf8').split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      if (!lines[i].includes('"usage"')) continue;
      let entry;
      try {
        entry = JSON.parse(lines[i]);
      } catch {
        continue; // cut in half by the tail
      }
      if (entry.isSidechain) continue; // a subagent has a window of its own
      const usage = entry.message && entry.message.usage;
      if (!usage) continue;
      const tokens = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].reduce((sum, k) => sum + (Number(usage[k]) || 0), 0);
      return tokens > 0 ? Math.min(100, (tokens / size) * 100) : null;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

module.exports = { contextFrom };
