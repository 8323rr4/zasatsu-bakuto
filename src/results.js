'use strict';

// Reads the real result of tests, builds, linters and type checks from what
// they printed. The exit code decides whenever it can; the text is only
// read when a pipe or `|| true` hid the exit code.

const MAX_OUTPUT = 20000;
const tailOf = (text) => (text.length > MAX_OUTPUT ? text.slice(-MAX_OUTPUT) : text);
// eslint-disable-next-line no-control-regex
const plain = (text) => tailOf(String(text)).replace(/\u001b\[[0-9;]*m/g, '');

function responseText(response) {
  if (response == null) return '';
  if (typeof response === 'string') return response;
  if (Array.isArray(response)) return response.map((part) => (part && typeof part.text === 'string' ? part.text : '')).join('\n');
  const parts = [];
  for (const key of ['stdout', 'stderr', 'output', 'error', 'content', 'result']) {
    const value = response[key];
    if (typeof value === 'string') parts.push(value);
    else if (Array.isArray(value)) parts.push(responseText(value));
  }
  return parts.length ? parts.join('\n') : JSON.stringify(response);
}

// A line that names one passing test ("✓ shows 2 errors when invalid",
// "ok 3 - returns exit code 1") says nothing about failures.
const PASSING_LINE = /^\s*(?:[✓✔√]|ok \d+\b|PASS(?:ED)?\b|\[\s*(?:OK|PASSED)\s*\])|(?:\.\.\. ok|\bPASSED(?:\s+\[\s*\d+%\])?)\s*$/;
const withoutPassingLines = (text) => text.split('\n').filter((line) => !PASSING_LINE.test(line)).join('\n');

const sum = (text, re, group = 1) => {
  let total = null;
  for (const m of text.matchAll(re)) total = (total || 0) + Number(m[group] || 0);
  return total;
};
const last = (text, re) => {
  let value = null;
  for (const m of text.matchAll(re)) value = Number(m[1]);
  return value;
};

// How many tests passed and failed, as the runner reported it, or null.
function testSummary(raw) {
  const text = plain(raw);
  const count = (passed, failed) => ({ passed: passed === null ? null : Math.max(0, passed), failed });

  const maven = [...text.matchAll(/Tests run:\s*(\d+),\s*Failures:\s*(\d+),\s*Errors:\s*(\d+)/g)].pop();
  if (maven) {
    const failed = Number(maven[2]) + Number(maven[3]);
    return count(Number(maven[1]) - failed, failed);
  }
  // cargo prints one result per test binary.
  if (/^test result: /m.test(text)) return count(sum(text, /^test result: .*?(\d+) passed/gm) || 0, sum(text, /^test result: .*?(\d+) failed/gm) || 0);
  const unittest = last(text, /^Ran (\d+) tests? in /gm);
  if (unittest !== null) {
    const failed = (last(text, /\bfailures=(\d+)/g) || 0) + (last(text, /\berrors=(\d+)/g) || 0);
    return count(unittest - failed, failed);
  }
  const ctest = [...text.matchAll(/\btests passed, (\d+) tests? failed out of (\d+)/g)].pop();
  if (ctest) return count(Number(ctest[2]) - Number(ctest[1]), Number(ctest[1]));
  const rspec = [...text.matchAll(/^(\d+) examples?, (\d+) failures?/gm)].pop();
  if (rspec) return count(Number(rspec[1]) - Number(rspec[2]), Number(rspec[2]));
  const phpunit = [...text.matchAll(/^Tests: (\d+), Assertions: \d+(.*)$/gm)].pop();
  if (phpunit) {
    const failed = (last(phpunit[2], /Failures: (\d+)/g) || 0) + (last(phpunit[2], /Errors: (\d+)/g) || 0);
    return count(Number(phpunit[1]) - failed, failed);
  }
  const phpunitOk = last(text, /^OK \((\d+) tests?,/gm);
  if (phpunitOk !== null) return count(phpunitOk, 0);

  const body = withoutPassingLines(text);
  const first = (...res) => res.reduce((found, re) => found ?? last(body, re), null);
  const passed = first(/(?:^|[^\w.])(\d+)\s+(?:passed|passing)\b/gi, /\bPassed:\s*(\d+)/g, /^[#ℹ]\s*pass (\d+)/gm, /^\s*(\d+) pass$/gm);
  const failed = first(/(?:^|[^\w.])(\d+)\s+(?:failed|failing)\b/gi, /\bFailed:\s*(\d+)/g, /^[#ℹ]\s*fail (\d+)/gm, /^\s*(\d+) fail$/gm);
  return passed === null && failed === null ? null : count(passed, failed);
}

// Only outside lines that name a passing test. FAIL counts at the start of a
// line (jest, go, pytest, unittest).
const TEST_FAILED = [
  /^\s*(--- )?FAIL(ED)?\b/m,
  /^\s*Failed!\s/m,
  /\bBUILD FAIL(URE|ED)\b/,
  /^Traceback \(most recent call last\)/m,
  /^npm (ERR!|error)/m,
  /^error(\[E\d+\])?:/m,
  /\btest result: FAILED/,
  /^not ok\b/m,
  /^\s*[1-9]\d*\s+(errors?|failures?)\b/im,
  /^Exit code [1-9]/m,
];
const TEST_PASSED = [/^\s*PASS\b/m, /^ok\s+\S+/m, /^OK( \(|$)/m, /\ball tests passed\b/i, /^\s*Passed!\s/m, /\bBUILD SUCCESS(FUL)?\b/];

// true = green, false = red, null = could not tell.
function judgeTestOutput(raw, exitOk = false) {
  const text = plain(raw);
  const counted = testSummary(text);
  // Even with exit code 0: a script can swallow its runner's exit code.
  if (counted && counted.failed > 0) return false;
  if (exitOk) return true;
  const body = withoutPassingLines(text);
  if (TEST_FAILED.some((re) => re.test(body))) return false;
  if (counted && counted.passed > 0) return true;
  return TEST_PASSED.some((re) => re.test(text)) ? true : null;
}

const CHECK_FAILED = [
  /\berror TS\d+:/,
  /\bFound [1-9]\d* errors?\b/i,
  /✖ \d+ problems? \((?!0 errors)/,
  /^\s*\d+:\d+\s+error\s/m,
  /^error(\[E\d+\])?:/m,
  /\berror: could not compile\b/,
  /^npm (ERR!|error)/m,
  /\b(Build failed|Failed to compile|Compilation failed|BUILD FAIL(URE|ED))\b/i,
  /^(ERROR|✘ \[ERROR\]|error during build)\b/m,
  /\bERROR in \S/,
  /: error (CS|MSB|FS)\d+/,
  /^\S+:\d+:\d+: (error|undefined|cannot|syntax error)\b/m,
  /^Code style issues found/m,
  /^Exit code [1-9]/m,
];
const CHECK_PASSED = [
  /\bFound 0 errors\b/i, /\bno issues found\b/i, /\bAll checks passed\b/i, /\bAll matched files use\b/i, /\bBUILD SUCCESS(FUL)?\b/,
  /\bbuilt in \d/i, /\bCompiled successfully\b/i, /\bBuild succeeded\b/i, /^\s*Finished\b.*\btarget\(s\)/m, /\bcompiled (successfully|with \d+ warnings?)\b/i,
];

// tsc, eslint and the like print nothing when all is well.
function judgeCheckOutput(raw, type) {
  const text = plain(raw).trim();
  if (CHECK_FAILED.some((re) => re.test(text))) return false;
  if (CHECK_PASSED.some((re) => re.test(text))) return true;
  return !text && type !== 'build' ? true : null;
}

module.exports = { responseText, judgeTestOutput, judgeCheckOutput, testSummary, plain, withoutPassingLines, MAX_OUTPUT };
