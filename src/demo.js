'use strict';

// A scripted agent session in real Claude Code hook format that walks
// through the domain: expansion, indicators, a red-test riichi that misses,
// failures done again (pseudo-consecutive x2, x3), the tests run again (x4,
// guaranteed), a green-test jackpot, healing, and a call for you. The demo machine uses a fixed seed so it tells this story every
// time; real sessions use real randomness.

const DEMO_SEED = 3958;

// mulberry32: small deterministic PRNG.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function demoScript() {
  const base = { session_id: 'demo-session', cwd: '/home/dev/my-app' };
  const tool = (event, name, input, extra = {}) => ({ ...base, hook_event_name: event, tool_name: name, tool_input: input, ...extra });
  const test = { command: 'npm test', description: 'Run tests' };
  const migrate = { command: 'npm run migrate' };
  const failed = () => tool('PostToolUseFailure', 'Bash', migrate, { error: 'Exit code 1' });
  const again = () => tool('PostToolUse', 'Bash', migrate, { tool_response: { stdout: 'done', stderr: '' } });

  const steps = [
    [0, { ...base, hook_event_name: 'UserPromptSubmit', prompt: 'fix the login bug' }],
    [3400, tool('PostToolUse', 'Read', { file_path: 'src/auth.ts' })],
    [4700, tool('PostToolUse', 'Edit', { file_path: 'src/auth.ts' })],
    [6000, tool('PostToolUse', 'Grep', { pattern: 'session' })],
    [7300, tool('PreToolUse', 'Bash', test)],
    [12800, tool('PostToolUseFailure', 'Bash', test, { error: 'Exit code 1\n\u2717 keeps the session after login\nTests: 1 failed, 11 passed' })],
    [17600, failed()],
    [19000, again()],
    [20800, failed()],
    [22200, again()],
    [24600, tool('PostToolUse', 'Edit', { file_path: 'src/session.ts' })],
    [26600, tool('PreToolUse', 'Bash', test)],
    [34000, tool('PostToolUse', 'Bash', test, { tool_response: { stdout: 'Tests: 12 passed, 12 total', stderr: '', interrupted: false } })],
    [44000, tool('PostToolUseFailure', 'Bash', { command: 'npm run lint' }, { error: 'Exit code 1' })],
    [46000, tool('PostToolUse', 'Read', { file_path: 'src/user.ts' })],
    [48000, tool('PermissionRequest', 'Bash', { command: 'git push' })],
    [52000, tool('PostToolUse', 'Bash', { command: 'git push' }, { tool_response: { stdout: '', stderr: '' } })],
    [54000, { ...base, hook_event_name: 'Stop' }],
  ];
  return steps.map(([delay, payload]) => ({ delay, payload }));
}

// Short scripts for the settings page previews.
function previewScript(kind) {
  const base = { session_id: 'preview', cwd: '/preview' };
  const prompt = { ...base, hook_event_name: 'UserPromptSubmit', prompt: 'preview' };
  if (kind === 'expand') return [{ delay: 0, payload: prompt }];
  const test = { command: 'npm test' };
  const lint = { ...base, tool_name: 'Bash', tool_input: { command: 'npm run migrate' } };
  const fail = { ...lint, hook_event_name: 'PostToolUseFailure', error: 'Exit code 1' };
  const again = { ...lint, hook_event_name: 'PostToolUse', tool_response: { stdout: 'done' } };
  const red = { ...base, hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', tool_input: test, error: 'Exit code 1\n1 failed' };
  return [
    [0, prompt],
    [3400, red], [3500, fail], [3600, again], [4400, fail], [4500, again],
    [6200, { ...base, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: test }],
    [9200, { ...base, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: test, tool_response: { stdout: '3 passed' } }],
  ].map(([delay, payload]) => ({ delay, payload }));
}

module.exports = { demoScript, previewScript, seeded, DEMO_SEED };
