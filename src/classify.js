'use strict';

// Turns a raw agent hook payload (Claude Code format) into a small,
// agent-agnostic signal the game understands. Adapters for other agents
// only need to produce the same signal kinds.

const { SHELL_TOOLS, commandsIn, readCommand, isTestCommand, checkKind } = require('./commands');
const { firstFailedTest, firstError, milestone, changeOf, lastWords, modelName } = require('./reading');
const { responseText, judgeTestOutput, judgeCheckOutput, testSummary, withoutTheRest } = require('./results');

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

function shellResult(base, payload, failed) {
  const input = payload.tool_input || {};
  const run = readCommand(input.command);
  const detail = describeTool(payload);
  const plainSignal = { ...base, kind: failed ? 'tool-fail' : 'tool-done', key: keyOf(payload, run), detail };
  const response = payload.tool_response;
  // A background command has only just started: its result is not in yet.
  if (input.run_in_background || (response && response.backgroundTaskId)) return plainSignal;

  const text = responseText(failed ? payload.error || response : response);
  if (!run) return failed ? { ...plainSignal, failure: firstError(text) } : { ...plainSignal, milestone: milestone(String(input.command || ''), text) };
  const cut = cutShort(payload, text) || Boolean(response && response.interrupted);
  if (run.kind === 'test') {
    const summary = testSummary(text);
    let passed = judgeTestOutput(text, !failed && !run.masked);
    if (failed && run.followed && summary) passed = judgeTestOutput(withoutTheRest(text));
    // Failed, with nothing from the tests in it: red, unless something
    // before them in the chain (`npm run build && npm test`) may have failed.
    else if (failed && passed !== false) passed = false;
    if (failed && run.chained && !summary && !/\bFAIL|not ok\b/.test(text)) passed = null;
    if (cut) passed = null;
    return { ...base, kind: 'test-end', key: 'test', scope: run.scope, passed, summary, cut, detail, failure: passed === false ? firstFailedTest(text) || firstError(text) : null };
  }
  let type = run.kind;
  let passed = failed ? false : run.masked ? judgeCheckOutput(text, run.kind, run.filtered) : true;
  if (failed && run.next.length) {
    // `npm run lint && npm run build`: the step that broke is the last one
    // that started, and npm names each as it starts. Without names, nobody knows.
    const started = [run, ...run.next].filter((c) => c.name && new RegExp(`^> .*(?:^|\\s)${c.name.replace(/[^\w:-]/g, '\\$&')}(?:\\s|$)`, 'm').test(text)).pop();
    if (started) type = started.kind;
    else passed = null;
  } else if (failed && run.followed && judgeCheckOutput(withoutTheRest(text), 'build') !== false) {
    // `npm run build && deploy`: only the output says which of the two broke.
    passed = judgeCheckOutput(withoutTheRest(text), 'build');
  }
  if (cut) passed = null;
  return { ...plainSignal, key: type, check: { type, passed }, failure: passed === false ? firstError(text) : null, milestone: failed ? null : milestone(String(input.command || ''), text) };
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
