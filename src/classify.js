'use strict';

// Turns a raw agent hook payload (Claude Code format) into a small,
// agent-agnostic signal the game understands. Adapters for other agents
// only need to produce the same signal kinds.

const { SHELL_TOOLS, commandsIn, readCommand, isTestCommand, checkKind, failedFiles } = require('./commands');
const { firstFailedTest, firstError, milestone, changeOf, lastWords, modelName } = require('./reading');
const { responseText, judgeTestOutput, judgeCheckOutput, testSummary } = require('./results');

// Tools that stop the agent until you answer, whatever the permission mode.
const ASKING_TOOLS = { AskUserQuestion: 'question', ExitPlanMode: 'plan' };

// Which notifications mean "your turn". The rest (signed in, a background
// agent finished, an answer was sent…) are not calls for you.
const NOTIFICATIONS = {
  permission_prompt: 'permission',
  elicitation_dialog: 'question',
  elicitation_url_dialog: 'question',
  agent_needs_input: 'question',
  quota_auto_resume_stale: 'resume',
  quota_auto_resume_disabled: 'limit',
  auth_storage_failure: 'login',
};
const QUIET_NOTIFICATIONS = new Set(['auth_success', 'elicitation_complete', 'elicitation_response', 'agent_completed', 'quota_auto_resume_fired', 'plugin_notification']);

// Why a turn died. Claude Code's names, grouped by what you would do.
const ERRORS = {
  rate_limit: 'limit',
  billing_error: 'limit',
  account_on_hold: 'limit',
  authentication_failed: 'login',
  oauth_org_not_allowed: 'login',
  cloud_credential_error: 'login',
};

const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();

// The conversation's name: its title if it has one, else the start of the
// last prompt.
function conversationTitle(payload) {
  if (payload.session_title) return String(payload.session_title).slice(0, 60);
  if (typeof payload.prompt !== 'string') return undefined;
  const text = oneLine(payload.prompt);
  return text ? clip(text, 48) : undefined;
}

function sessionLabel(payload) {
  // Either separator: an agent on Windows may report to a machine that is not.
  if (payload.cwd) return String(payload.cwd).replace(/[\\/]+$/, '').split(/[\\/]/).pop();
  if (payload.session_id) return String(payload.session_id).slice(0, 8);
  return 'agent';
}

// What a tool call does, in a few words: the command it runs, the file it
// touches, or the server and tool for MCP.
function describeTool(payload) {
  const input = payload.tool_input || {};
  const name = String(payload.tool_name || 'tool');
  if (SHELL_TOOLS.has(name) && input.command) return `${name === 'PowerShell' ? 'PS' : '$'} ${clip(oneLine(input.command), 60)}`;
  const mcp = name.match(/^mcp__(?:plugin_)?(.+?)__(.+)$/);
  if (mcp) return clip(`${mcp[1].split('_').pop()}: ${mcp[2].replace(/_/g, ' ')}`, 60);
  const file = input.file_path || input.notebook_path || input.path;
  if (file) return `${name} ${clip(String(file).replace(/[\\/]+$/, '').split(/[\\/]/).pop(), 48)}`;
  const text = input.pattern || input.url || input.query || input.description || input.command || '';
  return text ? `${name} ${clip(oneLine(text), 48)}` : name;
}

// Everything a permission is asked for, word for word, or null when it is too
// long to read on the machine: you only answer there what you can see whole.
const WHOLE_MAX = 400;
function wholeAsk(payload) {
  const input = payload.tool_input || {};
  const name = String(payload.tool_name || 'tool');
  const text = SHELL_TOOLS.has(name) && typeof input.command === 'string' ? input.command.trim() : `${name} ${JSON.stringify(input)}`;
  return text.length <= WHOLE_MAX ? text : null;
}

// What it takes to say "the agent did the same thing again": the same kind
// of check, the same program, or the same tool on the same file.
function keyOf(payload, run = null) {
  if (run) return run.kind;
  const input = payload.tool_input || {};
  if (SHELL_TOOLS.has(payload.tool_name)) {
    const first = commandsIn(input.command || '').filter((c) => !/^(?:cd|export|echo)\b/.test(c.command))[0];
    return `run:${first ? first.command.split(/\s+/).slice(0, 2).join(' ') : ''}`;
  }
  return `${payload.tool_name}:${input.file_path || input.path || ''}`;
}

// The question itself, when the agent asks one.
function questionOf(input) {
  const first = input && Array.isArray(input.questions) ? input.questions[0] : null;
  return first && typeof first.question === 'string' ? clip(oneLine(first.question), 120) : null;
}

// A failed call that says nothing about the code: stopped by you, or cut by
// the time limit.
function cutShort(payload, text) {
  if (payload.is_interrupt) return true;
  return /^(?:\[Request interrupted|The user doesn't want|Command timed out|.*\bcommand timed out after\b)/im.test(text.slice(0, 2000)) || /\nCommand timed out after /.test(text);
}

// What each step of a chain prints when it breaks, the surest sign first: a
// build also shows type errors, and a test run also shows what did not compile.
const GO_ERROR = /^\S+\.go:\d+:\d+: /m;
const BROKE = [
  [(s) => s.kind === 'test', (text, tests) => Boolean(tests && tests.failed) || /^\s*(?:--- )?FAIL(?:ED)?\b(?!\s+to\b)|^not ok\b|\btest result: FAILED|^\s*Test suite failed to run|^\s*Errors\s+[1-9]\d* errors?\s*$|\bcoverage threshold\b.*\bnot met\b|^ERROR: Coverage for\b/m.test(text)],
  [(s) => /^git\s.*\bpush\b/.test(s.command), (text) => /^error: failed to push|^\s*! \[(?:remote )?rejected\]/m.test(text)],
  [(s) => /^git\s.*\bcommit\b/.test(s.command), (text) => /^(?:nothing (?:added )?to commit|no changes added to commit)/m.test(text)],
  // Any of cargo's commands compiles first.
  [(s) => /^cargo\s/.test(s.command), (text) => /^error: could not compile\b/m.test(text)],
  [(s) => s.kind === 'build' && !/^go\s/.test(s.command), (text) => /\berror during build\b|(?<!\[)\bBuild failed\b|\bFailed to compile\b|\bCompilation failed\b|\bBuild error occurred\b|: error (?:CS|MSB|FS)\d+|\bERROR in \S|^\s*(?:Error occurred prerendering page|Export encountered)/im.test(text)],
  [(s) => /^(?:go\s+(?:build|vet)|golangci-lint)\b/.test(s.command), (text) => GO_ERROR.test(text)],
  [(s) => s.kind === 'types', (text) => /\berror TS\d+|\bTS\d{4,}:|^Found \d+ errors? in \d+ files?|^\S+\.pyi?:\d+: error:/m.test(text)],
  [(s) => s.kind === 'lint' && !/^(?:go|golangci-lint)\b/.test(s.command), (text) => /✖ \d+ problems? \((?!0 errors)|^\s*\d+:\d+\s+error\s|^Code style issues found|\btoo many warnings\b|^Found [1-9]\d* errors?\.?$/m.test(text)],
];
const WORKED = {
  test: (text, tests) => (tests ? tests.passed > 0 && !tests.failed : /^ok\s+\S+/m.test(text)),
  build: (text) => /\bbuilt in \d|\bCompiled successfully\b|\bcompiled successfully\b|\bBuild succeeded\b|\bBUILD SUCCESS/i.test(text),
  types: (text) => /\bFound 0 errors\b|\bno issues found\b/i.test(text),
  lint: (text) => /\bAll checks passed\b|\bAll matched files use\b|✖ \d+ problems? \(0 errors/.test(text),
};

// How far a chain got: the steps before `done` worked, and `broken` is the one
// that did not, or -1 when nobody can tell. `failed` is what the exit code
// says: true, false, or null when a pipe hid it.
function howFar(steps, text, failed) {
  const tests = testSummary(text);
  const only = (list, is) => {
    const found = list.filter(is);
    return found.length === 1 ? steps.indexOf(found[0]) : -1;
  };
  // npm names each script as it starts it: whatever came before it worked.
  let done = 0;
  let end = steps.length;
  const scripts = steps.filter((s) => s.script);
  const started = (s) => {
    const seen = text.match(new RegExp(`^> \\S+(?:@\\S+)? ${s.script.replace(/[^\w:-]/g, '\\$&')}(?:\\s|$)`, 'gm')) || [];
    return seen.length > scripts.slice(0, scripts.indexOf(s)).filter((other) => other.script === s.script).length;
  };
  if (scripts.length && started(scripts[0])) {
    for (const s of scripts) {
      if (started(s)) done = steps.indexOf(s);
      else {
        end = steps.indexOf(s);
        break;
      }
    }
  }
  const missing = text.match(/Missing script: "?([\w:-]+)/);
  if (missing) return { done: Math.max(0, steps.findIndex((s) => s.script === missing[1])), broken: -1 };
  // Claude Code cuts the middle out of a very long output, names of scripts included.
  if (text.length > 25000 || /\[\d+ (?:characters|lines) truncated\]/.test(text)) end = steps.length;
  // Which one broke?
  if (failed !== false) {
    for (const [is, sign] of BROKE) {
      // Failed tests are failed tests, even if their script names a build after them.
      const found = steps.slice(sign === BROKE[0][1] ? 0 : done).filter(is);
      if (!found.length || !sign(text, tests)) continue;
      const at = found.length === 1 ? steps.indexOf(found[0]) : -1;
      return { done: at < 0 ? done : at, broken: at };
    }
  }
  if (failed === false) return { done: steps.length, broken: -1 };
  // "12 passed" and an exit code of 1 may be the coverage: only a line whose
  // exit code is hidden takes a step at its word.
  if (failed === null) for (const [kind, sign] of Object.entries(WORKED)) if (sign(text, tests)) done = Math.max(done, only(steps, (s) => s.kind === kind) + 1);
  // A chain stops where it breaks: with one step left, that is the one.
  return { done, broken: failed && end - done === 1 ? done : -1 };
}

// How far a line with a single check got.
function howFarAlone(run, text, failed) {
  let passed;
  // `npm test; exit 1`: that exit code is not about the tests.
  const said = run.masked ? text.replace(/^Exit code \d+$/m, '') : text;
  const broke = failed && !run.masked;
  if (run.kind === 'test') passed = broke ? false : judgeTestOutput(said, !run.masked);
  else passed = broke ? false : run.masked ? judgeCheckOutput(said, run.kind, run.filtered) : true;
  return { done: passed === true ? 1 : 0, broken: passed === false ? 0 : -1 };
}

function shellResult(base, payload, failed) {
  const input = payload.tool_input || {};
  const run = readCommand(input.command);
  const detail = describeTool(payload);
  const plainSignal = { ...base, kind: failed ? 'tool-fail' : 'tool-done', key: keyOf(payload, run), detail };
  const response = payload.tool_response;
  // A background command has only just started: its result is not in yet.
  if (input.run_in_background || (response && response.backgroundTaskId)) return plainSignal;

  const text = responseText(failed ? payload.error || response : response);
  const made = milestone(String(input.command || ''), text, failed);
  if (!run) return failed ? { ...plainSignal, failure: firstError(text), milestone: made } : { ...plainSignal, milestone: made };
  const cut = cutShort(payload, text) || Boolean(response && response.interrupted);
  const { steps } = run;
  const summary = run.kind === 'test' ? testSummary(text) : null;
  // Tests that failed under an exit code of 0: a script swallowed it.
  const exit = run.masked || (summary && summary.failed && !failed) ? null : failed;
  // Wrong folder: nothing ran.
  const lost = failed && /\b(?:cd|pushd|Set-Location)\b/.test(input.command) && /\bcd: .*(?:No such file|Not a directory)|^Set-Location: |^Set-Location : /m.test(text);
  const { done, broken } = cut || lost ? { done: 0, broken: -1 } : steps.length > 1 ? howFar(steps, text, exit) : howFarAlone(run, text, failed);
  const culprit = steps[broken] || null;
  const told = (s) => ({ key: s.kind, scope: s.scope });
  const signal = {
    ...plainSignal,
    cut,
    milestone: made,
    // What this line says is fine, and what it says is broken.
    greens: steps.slice(0, done).filter((s) => s.kind).map(told),
    red: culprit && culprit.kind ? { key: culprit.kind, scope: { ...culprit.scope, seen: run.masked ? [] : failedFiles(text) } } : null,
  };
  if (run.kind === 'test') {
    const passed = culprit && culprit.kind === 'test' ? false : steps.every((s, i) => s.kind !== 'test' || i < done) ? true : null;
    // `npm test && npm run build`: green tests, and a build that broke.
    const other = culprit && culprit.kind && culprit.kind !== 'test' ? { check: { type: culprit.kind, passed: false } } : {};
    return { ...signal, kind: 'test-end', key: 'test', passed, summary, failure: passed === false ? firstFailedTest(text) || firstError(text) : culprit ? firstError(text) : null, ...other };
  }
  const checks = steps.filter((s) => s.kind);
  const passed = culprit && culprit.kind ? false : checks.every((s) => steps.indexOf(s) < done) ? true : null;
  return { ...signal, check: { type: culprit && culprit.kind ? culprit.kind : passed ? checks[checks.length - 1].kind : run.kind, passed }, failure: passed === false ? firstError(text) : null };
}

function notification(base, payload) {
  const type = payload.notification_type;
  const text = payload.message ? clip(oneLine(payload.message), 120) : null;
  if (QUIET_NOTIFICATIONS.has(type)) return null;
  // The turn is over and you have not come back yet.
  if (type === 'idle_prompt' || (!type && /waiting for your input/i.test(text || ''))) return { ...base, kind: 'idle', detail: text };
  return { ...base, kind: 'attention', reason: NOTIFICATIONS[type] || (/permission/i.test(text || '') ? 'permission' : 'question'), confirmed: type === 'permission_prompt', detail: text || 'Agent needs you' };
}

function classify(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const base = {
    session: payload.session_id || 'default',
    label: sessionLabel(payload),
    title: conversationTitle(payload),
    tool: payload.tool_name || null,
    model: payload.agent_id ? null : modelName(payload.model), // not a subagent's
    agentId: payload.agent_id ? String(payload.agent_id) : null, // a subagent, or null for the conversation itself
    call: payload.tool_name ? `${payload.tool_name}:${JSON.stringify(payload.tool_input || {}).slice(0, 2000)}` : null, // which call this is about
    ranMs: Number.isFinite(payload.duration_ms) ? payload.duration_ms : 0, // without the time spent waiting for you
  };
  const input = payload.tool_input || {};
  const shell = SHELL_TOOLS.has(payload.tool_name);

  switch (payload.hook_event_name) {
    case 'PreToolUse': {
      const detail = describeTool(payload);
      if (ASKING_TOOLS[payload.tool_name]) return { ...base, kind: 'attention', reason: ASKING_TOOLS[payload.tool_name], detail: questionOf(input) || detail };
      const run = shell && !input.run_in_background ? readCommand(input.command) : null;
      if (!run) return { ...base, kind: 'tool-start', detail };
      return { ...base, kind: run.kind === 'test' ? 'test-start' : 'check-start', key: keyOf(payload, run), detail };
    }
    case 'PermissionRequest':
      // Asked the moment the prompt opens; the notification comes 6 s later.
      if (ASKING_TOOLS[payload.tool_name]) return { ...base, kind: 'attention', reason: ASKING_TOOLS[payload.tool_name], detail: questionOf(input) || describeTool(payload) };
      return { ...base, kind: 'attention', reason: 'permission', ask: true, detail: describeTool(payload), whole: wholeAsk(payload) };
    case 'PostToolUse':
      return shell ? shellResult(base, payload, false) : { ...base, kind: 'tool-done', key: keyOf(payload), detail: describeTool(payload), change: changeOf(payload) };
    case 'PostToolUseFailure':
      return shell ? shellResult(base, payload, true) : { ...base, kind: 'tool-fail', key: keyOf(payload), detail: describeTool(payload) };
    case 'Notification':
      return notification(base, payload);
    case 'Stop': {
      const background = Array.isArray(payload.background_tasks) ? payload.background_tasks.length : 0;
      return { ...base, kind: 'turn-end', background, said: lastWords(payload.last_assistant_message) };
    }
    case 'StopFailure':
      return { ...base, kind: 'turn-error', reason: ERRORS[payload.error] || 'error', detail: clip(oneLine(payload.last_assistant_message || payload.error_details || payload.error || 'API error'), 120) };
    case 'Interrupt':
      return { ...base, kind: 'interrupted' };
    // Claude Code's own helpers have no type: not agents you would know of.
    case 'SubagentStart':
      return payload.agent_type ? { ...base, kind: 'agent-start', agent: String(payload.agent_id || ''), detail: null } : null;
    case 'SubagentStop':
      return payload.agent_id ? { ...base, kind: 'agent-stop', agent: String(payload.agent_id), detail: null } : null;
    case 'PreCompact':
      return { ...base, kind: 'compact-start' };
    case 'PostCompact':
      return { ...base, kind: 'compact-end' };
    case 'SessionEnd':
      return { ...base, kind: 'session-end' };
    case 'UserPromptSubmit':
      return { ...base, kind: 'turn-start' };
    case 'SessionStart':
      return { ...base, kind: 'session-start' };
    default:
      return null;
  }
}

module.exports = { classify, describeTool, isTestCommand, checkKind, judgeTestOutput, testSummary, responseText };
