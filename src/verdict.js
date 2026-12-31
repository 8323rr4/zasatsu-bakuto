'use strict';

// What became of each step of a command line. A line can hold many: tests,
// a build and a push joined by &&, by ; or hidden behind a pipe. The rule:
// say it worked or broke only with proof, and "nobody knows" otherwise.

const { judgeTestOutput, judgeCheckOutput, testSummary } = require('./results');

// What each step of a chain prints when it breaks, the surest sign first: a
// build also shows type errors, and a test run also shows what did not compile.
const GO_ERROR = /^\S+\.go:\d+:\d+: /m;
const BROKE = [
  [(s) => s.kind === 'test', (text, tests) => Boolean(tests && tests.failed) || /^\s*(?:--- )?FAIL(?:ED)?\b(?!\s+to\b)|^not ok\b|\btest result: FAILED|^\s*Test suite failed to run|^\s*Errors\s+[1-9]\d* errors?\s*$|^> Task \S*test\S* FAILED|\bcoverage threshold\b.*\bnot met\b|^ERROR: Coverage for\b/m.test(text)],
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

const signOf = (step) => BROKE.find(([is]) => is(step));

// npm names each script as it starts it ("> shop@1.0.0 lint"), so what was
// printed from there on is that step's own, until the next one is named.
function split(steps, text) {
  const cut = text.length > 25000 || /\[\d+ (?:characters|lines) truncated\]/.test(text); // names may be gone
  const name = (s, flags) => new RegExp(`^> \\S+(?:@\\S+)? ${s.script.replace(/[^\w:-]/g, '\\$&')}(?:\\s|$)`, flags);
  // The same script twice and named once: no telling which one it was.
  const twice = (s) => steps.filter((o) => o.script === s.script).length > Math.max(1, (text.match(name(s, 'gm')) || []).length);
  let from = 0;
  const heads = steps.map((s) => {
    if (!s.script || twice(s)) return -1;
    const m = text.slice(from).match(name(s, 'm'));
    if (!m) return -1;
    const at = from + m.index;
    from = at + m[0].length;
    return at;
  });
  const named = !cut && heads.some((at) => at >= 0);
  return steps.map((s, i) => {
    const next = heads.slice(i + 1).find((at) => at >= 0);
    const before = heads.slice(0, i + 1).filter((at) => at >= 0).pop();
    return {
      started: heads[i] >= 0,
      waiting: named && Boolean(s.script) && heads[i] < 0 && !twice(s) && !s.hidden, // npm would have named it, and no pipe cut that
      text: text.slice(before === undefined ? 0 : before, next === undefined ? text.length : next),
      // Who else may have printed this: steps without a name of their own.
      others: steps.filter((o, j) => j !== i && (o.kind || !o.script) && heads.slice(Math.min(i, j) + 1, Math.max(i, j) + 1).every((at) => at < 0)),
    };
  });
}

// What a step's own words say: 'ok', 'bad' or null.
function words(step, part) {
  const { others } = part;
  const text = part.text.replace(/^Exit code \d+$/m, '');
  const verdict = (passed) => (passed === null ? null : passed ? 'ok' : 'bad');
  if (!others.length) {
    if (step.kind === 'test') return verdict(judgeTestOutput(text));
    if (step.kind) return verdict(judgeCheckOutput(text, step.kind, step.filtered));
  }
  const tests = testSummary(text);
  const sign = signOf(step);
  if (sign && sign[1](text, tests) && !others.some((o) => sign[0](o))) {
    // A build prints type errors too: they are tsc's own only after the build is done.
    if (step.kind !== 'types' || !others.some((o) => o.kind === 'build') || WORKED.build(text)) return 'bad';
    return null;
  }
  if (step.kind && WORKED[step.kind](text, tests) && !others.some((o) => o.kind === step.kind) && !(sign && sign[1](text, tests))) return 'ok';
  return null;
}

// The outcome of every step of one && chain. `exit`: true when it failed,
// false when it worked, null when nobody can tell.
function judgeChain(chain, parts, exit) {
  const out = chain.map(() => null);
  if (!chain.length) return out;
  const said = chain.map((s, i) => words(s, parts[i]));
  const before = (n) => {
    for (let i = 0; i < n; i++) out[i] ??= chain[i].hidden ? said[i] : 'ok';
  };
  const last = chain.length - 1;
  if (exit === false) {
    before(chain.length);
    // A script can swallow the exit code of its runner.
    chain.forEach((s, i) => {
      const tests = s.kind === 'test' ? testSummary(parts[i].text) : null;
      if (tests && tests.failed > 0) out[i] = parts[i].others.some((o) => o.kind === 'test') ? null : 'bad';
    });
    return out;
  }
  // A step that started proves the ones before it worked.
  const from = Math.max(0, parts.map((p) => p.started).lastIndexOf(true));
  const wait = parts.findIndex((p, i) => i > from && p.waiting);
  const to = wait < 0 ? chain.length : wait;
  before(from);
  const may = chain.map((s, i) => i).filter((i) => i >= from && i < to && (i === last || !chain[i].hidden));
  let broken = -1;
  // `npm run build` may lint first, and npm names that lint too.
  const nested = exit && may.length === 1 && chain[may[0]].script && !['build', 'test'].includes(chain[may[0]].kind) && /\berror during build\b|\bFailed to compile\b/.test(parts[may[0]].text) ? chain.slice(0, may[0]).findIndex((s) => s.kind === 'build') : -1;
  if (nested >= 0) {
    broken = nested;
    out.fill(null, nested);
  } else if (exit && may.length === 1) [broken] = may;
  else {
    // The surest sign first; two of the same kind are one kind that broke.
    for (const [is, sign] of BROKE) {
      const found = may.filter((i) => is(chain[i]) && !parts[i].others.some((o) => is(o) && !chain.includes(o)) && (exit ? sign(parts[i].text, testSummary(parts[i].text)) : said[i] === 'bad'));
      if (!found.length) continue;
      const kinds = new Set(found.map((i) => chain[i].kind));
      const builds = chain[found[0]].kind === 'types' && may.some((i) => i < found[0] && chain[i].kind === 'build') && !WORKED.build(parts[found[0]].text);
      // Playwright and a unit test runner report in their own ways.
      const e2e = found.length > 1 ? found.find((i) => /\bplaywright\b/.test(chain[i].command)) : undefined;
      if (kinds.size === 1 && !builds) broken = e2e === undefined ? found[0] : /^\s*\d+\) \[[^\]]+\] ›/m.test(parts[e2e].text) ? e2e : found.find((i) => i !== e2e);
      break;
    }
    if (broken < 0 && !exit) broken = may.find((i) => said[i] === 'bad') ?? -1;
  }
  if (broken >= 0) {
    before(broken);
    out[broken] = 'bad';
    return out;
  }
  // An exit code of 1 is never good news: "12 passed" may have broken the
  // coverage. Only a line that hides its exit code takes a step at its word.
  if (exit === null) {
    const ok = said.lastIndexOf('ok');
    before(ok);
    if (ok >= 0) out[ok] = 'ok';
  }
  return out;
}

// [{ step, outcome, text }] for every test, build, lint and type check of the line.
function judgeLine(run, raw, failed) {
  const text = String(raw);
  const steps = run.groups.flat();
  const parts = split(steps, text);
  const outcomes = [];
  let n = 0;
  run.groups.forEach((chain, g) => {
    const mine = parts.slice(n, n + chain.length);
    n += chain.length;
    const known = g === run.groups.length - 1 && chain.length && !chain[chain.length - 1].hidden;
    outcomes.push(...judgeChain(chain, mine, known ? failed : null));
  });
  // npm could not find the script: it never ran, whatever came before did.
  const missing = text.match(/Missing script: "?([\w:-]+)/);
  const lost = missing ? steps.findIndex((s) => s.script === missing[1]) : -1;
  if (lost >= 0) {
    for (let i = lost; i < steps.length; i++) outcomes[i] = null;
    const chain = run.groups.find((c) => c.includes(steps[lost]));
    for (const s of chain.slice(0, chain.indexOf(steps[lost]))) if (!s.hidden) outcomes[steps.indexOf(s)] = 'ok';
  }
  // `npm test` may itself run the build and then fail: those tests failed.
  const tests = testSummary(text);
  if (failed && tests && tests.failed) {
    const only = steps.findIndex((s) => s.kind === 'test');
    if (only >= 0 && steps.filter((s) => s.kind === 'test').length === 1 && outcomes[only] !== 'bad') {
      outcomes[only] = 'bad';
      const chain = run.groups.find((c) => c.includes(steps[only]));
      const at = chain.indexOf(steps[only]);
      chain.forEach((s, i) => {
        if (i > at) outcomes[steps.indexOf(s)] = null;
        else if (i < at && !s.hidden) outcomes[steps.indexOf(s)] = 'ok'; // or the tests would not have run
      });
    }
  }
  return steps.map((step, i) => ({ step, outcome: outcomes[i], text: parts[i].text })).filter(({ step }) => step.kind);
}

module.exports = { judgeLine };
