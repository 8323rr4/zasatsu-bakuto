'use strict';

// Small facts read from what the tools printed, so you do not have to open
// the terminal: which test broke, what the first error was, what was
// committed, how much changed, and what the agent said when it finished.

const { plain, withoutPassingLines } = require('./results');
const { commandsIn } = require('./commands');

const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const clean = (text) => text.replace(/\s+/g, ' ').trim();

// The name of the first test that failed, as each runner writes it.
const FAILED_TEST = [
  /^FAILED\s+(\S+::\S+)/m, // pytest
  /^\s*--- FAIL: (\S+)/m, // go
  /^test (\S+) \.\.\. FAILED/m, // cargo
  /^\s*●\s+(.+? › .+)$/m, // jest
  /^\s*(?:FAIL|×|❯)\s+(\S+\s+>\s+.+)$/m, // vitest
  /^not ok \d+ - (.+)$/m, // tap, node
  /^\s*[✖✗×✕]\s+(?!\d+ problems?)(.+?)(?:\s+\([\d.]+\s*m?s\))?$/m, // node, ava, jest
  /^rspec \S+ # (.+)$/m,
  /^\s*Failed\s+(\S.*?)\s+\[/m, // dotnet
  /^(?:FAIL|ERROR): (\S+) \(/m, // unittest
  /^\s*1\) (.+)$/m, // mocha, phpunit
  /^\s*\d+ - (\S+) \(Failed\)/m, // ctest
];
function firstFailedTest(raw) {
  const text = withoutPassingLines(plain(raw));
  for (const re of FAILED_TEST) {
    const m = text.match(re);
    if (m) return clip(clean(m[1]), 90);
  }
  return null;
}

// The first line that says what is wrong in a build, a linter or any command.
const ERROR_LINE = /\berror\b(?!s?[:\s]*0\b)|\bTS\d{4}\b|\bcannot\b|\bnot found\b|\bfailed\b|\bException\b|\bfatal:|\bundefined\b|^Code style issues|\bnot met\b|\btoo many warnings\b|\bnot reached\b|^\S+\.\w+:\d+:\d+: /i;
const NOISE = /^(?:Exit code \d+|npm (?:ERR!|error)( (code|errno|path|syscall|command|A complete log|Lifecycle).*)?|\s*at\s|error Command failed)/i;
function firstError(raw) {
  const lines = withoutPassingLines(plain(raw)).split('\n').map(clean).filter((line) => line && !NOISE.test(line));
  const at = lines.findIndex((line) => ERROR_LINE.test(line));
  if (at < 0) return null;
  // eslint names the file on a line of its own above.
  const file = /^\d+:\d+\s/.test(lines[at]) ? lines.slice(0, at).reverse().find((line) => /^\S+\.\w+$/.test(line)) : null;
  const name = file ? `${file.split(/[\\/]/).pop()}:` : '';
  return clip(`${name}${lines[at].replace(/^npm error\s+/, '')}`, 110);
}

const COMMITTED = /^\[(\S+)(?: \([^)]*\))? ([0-9a-f]{7,})\] (.+)$/m;

// git commit, git push and gh pr create that worked. `commit` says whether
// one was made on the way.
function milestone(line, raw, failed = false) {
  const text = plain(raw);
  // Quoted text is no command: git commit -m "explain git push".
  const command = commandsIn(line).map((c) => c.command).join('\n');
  const m = /\bgit\s+(?:-\S+\s+\S+\s+)*commit\b/.test(command) ? text.match(COMMITTED) : null;
  const commit = m ? { type: 'commit', text: clip(clean(m[3]), 72), commit: true } : null;
  // Made before the rest of the line failed: `git commit && git push`.
  if (failed) return commit;
  // Behind a pipe the exit code says nothing, so read what git and gh said.
  if (/^(?:error: |fatal: |GraphQL: |X |HTTP [45]\d\d)|^\s*! \[|\bfailed to push\b|\bnot mergeable\b|^pull request create failed/m.test(text)) return commit;
  if (/\bgh\s+pr\s+create\b/.test(command)) {
    const m = text.match(/\/pull\/(\d+)\b/);
    return m ? { type: 'pr', text: `PR #${m[1]}` } : null; // gh always prints its address
  }
  if (/\bgh\s+pr\s+merge\b/.test(command)) return { type: 'merge', text: 'merge' };
  if (/\bgit\s+(?:-\S+\s+\S+\s+)*push\b/.test(command)) {
    if (/Everything up-to-date/.test(text)) return null;
    const m = text.match(/^\s*(?:\S+\.\.\S+|\* \[new branch\])\s+(\S+)\s+->/m);
    return { type: 'push', text: m ? clip(m[1], 40) : 'push', commit: COMMITTED.test(text) };
  }
  return commit;
}

// How much an edit changed: { file, added, removed } or null.
function changeOf(payload) {
  const input = payload.tool_input || {};
  const response = payload.tool_response;
  const file = input.file_path || input.notebook_path;
  if (!file || !['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(payload.tool_name)) return null;
  let added = 0;
  let removed = 0;
  const patch = response && Array.isArray(response.structuredPatch) ? response.structuredPatch : null;
  if (patch && patch.length) {
    for (const hunk of patch) {
      for (const line of Array.isArray(hunk.lines) ? hunk.lines : []) {
        if (line[0] === '+') added += 1;
        if (line[0] === '-') removed += 1;
      }
    }
  } else if (typeof input.content === 'string') added = input.content.split('\n').length;
  else if (typeof input.new_string === 'string') {
    added = input.new_string.split('\n').length;
    removed = String(input.old_string || '').split('\n').length;
  }
  return { file: String(file), added, removed };
}

// The agent's last words, as one plain line: headings, lists, code and links
// lose their marks; the first sentence that says something is kept.
function lastWords(message) {
  if (typeof message !== 'string') return null;
  const lines = message
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]{1,3}([^*_`\n]+)[*_`]{1,3}/g, '$1')
    .split('\n')
    .map((line) => clean(line.replace(/^\s*(?:#{1,6}|[-*>]|\d+\.)\s+/, '')))
    .filter((line) => line.length > 1 && !/^[|\-=\s]+$/.test(line));
  if (!lines.length) return null;
  // A lone heading ("Summary") says less than the line after it.
  const first = lines[0].length < 14 && lines[1] ? lines[1] : lines[0];
  const sentence = first.match(/^.{20,}?[.!?](?=\s|$)/);
  return clip(sentence ? sentence[0] : first, 160);
}

// claude-opus-5-6 -> Opus 5.6
function modelName(id) {
  if (typeof id !== 'string') return null;
  const m = id.match(/claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/i);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : null;
}

module.exports = { firstFailedTest, firstError, milestone, changeOf, lastWords, modelName };
