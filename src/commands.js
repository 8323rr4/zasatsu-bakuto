'use strict';

// Reads a shell command line the way a person would: which of its commands
// run tests, which build, lint or check types, and whether the exit code of
// the whole line still says something about them. Bash and PowerShell.

const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

// What often comes before the tool: VAR=1, sudo, time, timeout 60, npx,
// pnpm exec, uv run, & (PowerShell), ./ and .\
const PREFIXES = [
  /^\w+=(?:"[^"]*"|\S*)\s+/,
  /^\$env:\w+\s*=\s*\S+\s*/i,
  /^&\s+/,
  /^(?:sudo|time|nice|env|command|exec|nohup)\s+/i,
  /^timeout\s+(?:-\S+\s+)*\d+\w?\s+/i,
  /^cross-env\s+(?:\w+=\S+\s+)+/i,
  /^cmd(?:\.exe)?\s+\/c\s+/i,
  /^(?:npx|bunx|pnpx)\s+(?:-\S+\s+)*/i,
  /^(?:pnpm|yarn|npm)\s+(?:exec|dlx)\s+(?:--\s+)?/i,
  /^(?:uv|poetry|pipenv|hatch|rye|bundle)\s+(?:run|exec)\s+/i,
  /^(?:\.[\\/]|(?:vendor|node_modules)[\\/]\.?bin[\\/])/,
];

function bare(command) {
  let text = command.trim();
  for (let again = true; again;) {
    again = false;
    for (const re of PREFIXES) {
      const next = text.replace(re, '');
      if (next !== text) {
        text = next;
        again = true;
      }
    }
  }
  return text.replace(/^(\S+?)\.(?:cmd|exe|bat|ps1)\b/i, '$1');
}

// `git commit -m "make npm test pass"` runs no tests: quoted text goes away.
// Each command keeps the operator that follows it. With `quotes`, an empty
// list, what was quoted goes there and "§0" stays in its place.
// PowerShell 5 has no &&: `npm run build; if ($?) { npm test }`
const IF_OK = /;?\s*if\s*\(\s*(?:\$\?|\$LASTEXITCODE\s+-eq\s+0)\s*\)\s*\{([^{}]*)\}/gi;
function commandsIn(line, quotes = null) {
  for (let i = 0; i < 5 && String(line).search(IF_OK) >= 0; i++) line = String(line).replace(IF_OK, ' && $1'); // one inside another
  const hide = (m) => (quotes ? `"§${quotes.push(m.slice(1, -1)) - 1}"` : '""');
  const text = String(line)
    .replace(/;?\s*if\s*\(\s*(?:\$LASTEXITCODE\s+-ne\s+0|-not\s+\$\?|!\s*\$\?)\s*\)\s*\{[^{}]*\b(?:exit|return|throw)\b[^{}]*\}\s*(?:;|\n|$)/gi, ' && ')
    .replace(/\|\|\s*(?:exit|return)\b[^;&|\n]*(?:;|\n|$)/g, ' && ')
    // Passing the exit code on changes nothing.
    .replace(/;\s*exit\s+(?:\$LASTEXITCODE|\$\?)\s*;?\s*$/i, '')
    .replace(/\\\r?\n/g, ' ')
    .replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2\b/g, '') // here-documents are text, not commands
    .replace(/@"[\s\S]*?\n"@|@'[\s\S]*?\n'@/g, '""')
    // "C:\\Program Files\\nodejs\\npm.cmd" test: a quoted path at the start is the tool
    .replace(/(^|[;&|\n])(\s*)(["'])[^"'\n]*[\\/]([\w.-]+)\3/g, '$1$2$4')
    .replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, hide)
    .replace(/\d?>&\d|&>\S*|\d?>>?\s*\S+/g, ' ');
  const out = [];
  for (const m of text.matchAll(/([^;&|\n]*)(&&|\|\||;|\||&(?!\s*(?:"[^"]*"|\S*[\\/]))|\n|$|&)/g)) {
    const command = bare(m[1]);
    if (command) out.push({ command, then: m[2].trim() || (m[2] ? ';' : '') });
    else if (out.length && m[2] && m[2] !== '&') out[out.length - 1].then ||= m[2].trim();
  }
  return out;
}

const anchored = (parts) => new RegExp(`^(?:${parts.join('|')})`, 'i');
// npm test, npm run test:unit, npm --prefix app test, pnpm -r test,
// pnpm --filter web test, yarn workspace web test
const script = (names) => String.raw`(?:npm|pnpm|yarn|bun)\s+(?:(?:-\S+|--(?:prefix|filter|workspace|cwd|dir)(?:=|\s+)\S+|-[wCF]\s+\S+|workspace\s+\S+)\s+)*(?:run(?:-script)?\s+)?(?:(?:-\S+)\s+)*(?:${names})(?::[\w:-]+)?(?=\s|$)`;

const TEST = anchored([
  script('test|tests|t|e2e|spec'),
  String.raw`(?:jest|vitest(?:\s+(?:run|watch|related))?|mocha|ava|tap|playwright\s+test|cypress\s+run|bun\s+test|deno\s+test)\b`,
  String.raw`(?:turbo|nx|lerna|moon)\s+(?:run\s+|run-many\s+.*)?(?:-t\s+)?test\b`,
  String.raw`(?:pytest|tox|nox|rspec|phpunit|pest|ctest|flutter\s+test|swift\s+test|zig\s+build\s+test|mix\s+test)\b`,
  String.raw`(?:py|python3?)\s+(?:-m\s+(?:pytest|unittest)|\S*manage\.py\s+test)\b`,
  String.raw`php\s+artisan\s+test\b`,
  String.raw`(?:go|dotnet)\s+test\b`,
  String.raw`cargo\s+(?:\+\S+\s+)?(?:test|nextest)\b`,
  String.raw`(?:node|tsx)\s+(?:-\S+\s+)*--test\b`,
  String.raw`(?:\S*[\\/])?mvnw?\b.*\s(?:test|verify)\b`,
  String.raw`(?:\S*[\\/])?gradlew?\b.*\s\S*(?:test|check)\b`,
  String.raw`xcodebuild\b.*\btest\b`,
  String.raw`(?:make|just|task)\s+(?:test|tests|check)\b`,
  String.raw`Invoke-Pester\b`,
]);

// Builds, linters and type checks. Order matters: `npm run lint` is no build.
const CHECKS = [
  ['types', anchored([
    String.raw`(?:tsc|vue-tsc|mypy|pyright|basedpyright)\b`,
    script('typecheck|type-check|types|tsc|check-types|check:types'),
    String.raw`cargo\s+check\b`,
  ])],
  ['lint', anchored([
    String.raw`(?:eslint|oxlint|stylelint|biome\s+(?:check|lint|ci)|prettier\s+.*(?:--check|-c)\b|flake8|pylint|rubocop|golangci-lint|shellcheck|ktlint)\b`,
    String.raw`ruff\s+(?:check|format\s+--check)\b`,
    script('lint|format:check|eslint'),
    String.raw`cargo\s+(?:clippy|fmt\s+.*--check)\b`,
    String.raw`go\s+vet\b`,
  ])],
  ['build', anchored([
    script('build'),
    String.raw`(?:cargo|go|dotnet|docker|swift|flutter)\s+build\b`,
    String.raw`(?:turbo|nx)\s+(?:run\s+)?build\b`,
    String.raw`(?:\S*[\\/])?mvnw?\b.*\s(?:package|compile|install)\b`,
    String.raw`(?:\S*[\\/])?gradlew?\b.*\s\S*(?:build|assemble\w*)\b`,
    String.raw`(?:vite|next|webpack|rollup|astro|nuxt)\s+build\b`,
    String.raw`(?:webpack|rollup|esbuild|msbuild)\b`,
    String.raw`(?:make|just|task)\s+build\b`,
  ])],
];

function kindOf(command) {
  if (/\s(?:--help|--version|-h)\b/.test(command)) return null;
  if (TEST.test(command)) return 'test';
  for (const [kind, re] of CHECKS) if (re.test(command)) return kind;
  return null;
}

// What a run of tests or checks is about:
//   family  js, py, go…: pytest says nothing about npm test
//   suite   "unit" for test:unit, "e2e" for playwright
//   dir     where it ran, when the line says so
//   files   folders, files and patterns, or an empty list for all of them
//   names   test names picked with -t, -k, --grep…
const FAMILIES = [
  ['js', /^(?:npm|pnpm|yarn|bun|deno|node|tsx|jest|vitest|mocha|ava|tap|playwright|cypress|turbo|nx|lerna|moon|tsc|vue-tsc|eslint|oxlint|biome|vite|next|webpack|rollup|astro|nuxt|esbuild)\b/i],
  ['py', /^(?:python3?|py|pytest|tox|nox|mypy|pyright|basedpyright|flake8|pylint|ruff)\b/i],
  ['jvm', /(?:mvnw?|gradlew?|ktlint)\b/i],
  ['php', /^(?:php|phpunit|pest)\b/i],
  ['any', /^(?:make|just|task)\b/i], // could be anything
];
const familyOf = (command) => {
  if (/\bprettier\b|\bformat\b|\bfmt\b|\bstylelint\b/.test(command.replace(/--format\b/, ''))) return `${command.match(/prettier|stylelint/) || 'format'}`;
  const found = FAMILIES.find(([, re]) => re.test(command));
  return found ? found[0] : command.split(/\s/)[0].toLowerCase();
};
const NAMES = /^(?:-t|-k|-g|-m|-run|--run|--grep|--test-name-pattern|--testNamePattern)$/;
const PLACES = /^(?:--filter|--workspace|-w|--tests|-Dtest|--project|-p|--package|--testPathPatterns?|--prefix)$/;
const VALUED = /^(?:--reporter|--config|-c|--format|-f|--timeout|--output-?file|-o|--max-?workers|--max-warnings|-n|--mode|--shard|--retries|--testTimeout|--cache-location|--cov|--cov-report|--tag|--ext|--tb|--maxfail|-D|-W)$/i;
const SAME = /^(?:fix|cov|coverage|ci|all|once|run|watch|check|strict|prod|production|dev|quiet|verbose)$/i; // lint:fix is lint
const APART = /e2e|integration|playwright|cypress|smoke|visual/i; // suites "npm test" rarely runs
function scopeOf(command, kind, quotes, dir) {
  const re = kind === 'test' ? TEST : CHECKS.find(([k]) => k === kind)[1];
  const tool = command.match(re)[0];
  const unquote = (w) => w.replace(/"?§(\d+)"?/g, (_, n) => quotes[n]);
  const files = [];
  const names = [];
  const part = tool.match(/(?:^|\s)[\w-]+:([\w:-]+)$/) || tool.match(/(?:^|\s)(e2e)$/);
  const suite = part && !SAME.test(part[1]) ? part[1] : /^(?:playwright|cypress)\b/.test(tool) ? 'e2e' : null;
  for (const m of tool.matchAll(/(?:--(?:prefix|filter|workspace|cwd|dir)(?:=|\s+)|\s-[wCF]\s+|\bworkspace\s+)(\S+)/g)) files.push(m[1]);
  for (const m of command.matchAll(/(?:^|\s):([\w:-]+):\w+/g)) files.push(m[1]); // gradle :app:test
  const words = (/\b(?:mvnw?|gradlew?)\b/.test(tool) ? command : command.slice(tool.length)).split(/\s+/).filter((w) => w && !(tool.includes(w) && /\b(?:mvnw?|gradlew?)\b/.test(tool) && !/^-/.test(w)));
  for (let i = 0; i < words.length; i++) {
    const [flag, value] = words[i].split(/=(.*)/s);
    if (NAMES.test(flag)) names.push(value || words[++i] || '');
    else if (PLACES.test(flag)) files.push(value || words[++i] || '');
    else if (VALUED.test(flag) && value === undefined) i += 1;
    else if (!/^-/.test(words[i]) && !/^\d+$/.test(words[i])) files.push(words[i]);
  }
  return {
    family: familyOf(command),
    suite,
    dir,
    files: files.map((w) => tidy(unquote(w))).filter((w) => w && !/^(?:\.*|tsconfig\.json)$/.test(w)),
    names: names.map(unquote).filter(Boolean),
  };
}
const tidy = (file) => file.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/(?:\.\.\.)?$/, '');

// Test files that a red run named: then those are the ones that broke, even
// if all of them ran.
const FAILED_FILE = /^\s*(?:FAIL|FAILED|❯|×|\d+\) \[[^\]]+\] ›)\s+([\w./\\@-]+\.(?:[cm]?[jt]sx?|py|php|rb))\b/gm;
// eslint names the file on a line above its problems, tsc before each error.
const CHECKED_FILE = /^(\S+\.\w+)(?=\r?\n(?:\s+\d+:\d+\s+warning.*\r?\n)*\s+\d+:\d+\s+error\s)|^(\S+\.\w+)(?=\(\d+,\d+\): error TS)/gm;
const failedFiles = (text) => [...new Set([...text.matchAll(FAILED_FILE), ...text.matchAll(CHECKED_FILE)].map((m) => tidy(m[1] || m[2])))];

// "web" and "/home/me/shop/web" are the same folder, as far as anyone can tell.
const endsIn = (long, short) => long === short || long.endsWith(`/${short}`);
const samePlace = (a, b) => endsIn(a, b) || endsIn(b, a);
function reaches(green, red) {
  if (samePlace(green, red) || red.startsWith(`${green}/`) || red.startsWith(`${green}::`) || red.includes(`/${green}/`)) return true;
  if (/[*?{]/.test(green)) return red.startsWith(green.split(/[*?{]/)[0]) && red.endsWith((green.match(/\.\w+$/) || [''])[0]);
  // jest takes a part of the name: "cart" runs src/cart.test.js.
  return !green.includes('/') && red.split('/').pop().includes(green) && /\.\w+$/.test(red);
}
// Does a green run about `green` cover everything `red` was about?
function covers(green, red) {
  if (!green || !red) return true;
  if (green.family !== red.family && green.family !== 'any' && red.family !== 'any') return false;
  if (green.suite !== red.suite && (green.suite || APART.test(red.suite))) return false;
  if (green.dir && red.dir && !samePlace(tidy(green.dir), tidy(red.dir))) return false;
  if (green.names.length && green.names.join('\n') !== red.names.join('\n')) return false;
  if (!green.files.length) return true;
  // `cd api && eslint src` is about api/src, not about any src.
  const place = (g, r) => (green.dir && /^(?:\/|[a-z]:)/i.test(r) && !/^(?:\/|[a-z]:)/i.test(g) ? `${tidy(green.dir)}/${g}` : g);
  const all = (files) => files.length > 0 && files.every((r) => green.files.some((g) => reaches(place(g, r), r)));
  return all(red.files) || all(red.seen || []);
}

// What a command line runs, or null when it runs none of the above:
//   kind    test | types | lint | build (tests win over the rest)
//   groups  its commands, one list per && chain: a failure stops a chain, and
//           the exit code of the line is the one of the last chain. Each step:
//             kind    as above, or null for any other command
//             script  the npm script it runs, which npm names as it starts
//             scope   what it is about, see scopeOf
//             hidden  a pipe or || hides its exit code
//             filtered only some lines of its output are shown: `tsc | grep x`
// The script npm will name as it starts it, or null when it will not.
function scriptOf(command) {
  if (!/^(?:npm|pnpm)\s/.test(command) || /\s(?:-s|--silent|--loglevel|-r|--recursive|--filter|-F|--workspaces|-ws)(?:[=\s]|$)/.test(command.split(' -- ')[0])) return null;
  const words = command.replace(/\s(?:--prefix|--workspace|--dir|-w|-C)(?:=|\s+)\S+/g, '').split(/\s+/).slice(1);
  return words.filter((w) => !/^(?:-.*|run|run-script)$/.test(w))[0] || null;
}

const IDLE = /^(?:cd|echo|export|source|set|pushd|popd|Set-Location|Write-Output|Write-Host|true|:)(?:\s|$)/i; // no step of anything
function readCommand(line) {
  if (typeof line !== 'string' || !line.trim()) return null;
  const quotes = [];
  const commands = commandsIn(line, quotes);
  const kinds = commands.map(({ command }) => kindOf(command));
  const kind = kinds.includes('test') ? 'test' : kinds.find(Boolean);
  if (!kind) return null;
  // With `set -e` a line that fails stops the script, as && does.
  if (/\bset\s+-\w*e/.test(line)) for (const c of commands) if (c.then === ';') c.then = '&&';
  const pipefail = /\bset\s+-\w*o\s+pipefail\b|\bexit\s+\$LASTEXITCODE\b/i.test(line);
  // Looking for the errors themselves is no filter: none shown, none there.
  const forErrors = /\b(?:grep|rg|findstr|Select-String|sls)\s+(?:-\S+\s+)*["']?(?:error|TS\d*)\b/i.test(line);
  const groups = [[]];
  let dir = null;
  let piped = false; // the rest of a pipe only shows what came before
  commands.forEach(({ command, then }, i) => {
    const cd = command.match(/^(?:cd|pushd|Set-Location)\s+(\S+)/i);
    if (cd) dir = cd[1].replace(/"?§(\d+)"?/g, (_, n) => quotes[n]).replace(/[\\/]+$/, '');
    const group = groups[groups.length - 1];
    if (piped && !kinds[i]) {
      const source = group[group.length - 1];
      if (source && !forErrors && /^(?:e?grep|rg|findstr|Select-String|sls|awk|sed)\b/i.test(command)) source.filtered = true;
      if (source && then === '||') source.hidden = true;
    } else if (!IDLE.test(command)) {
      const script = kinds[i] ? scriptOf(command) : null;
      group.push({ command, kind: kinds[i], script, scope: kinds[i] ? scopeOf(command, kinds[i], quotes, dir) : null, hidden: then === '||' || then === '&' || (then === '|' && !pipefail), filtered: false });
    } else if (then !== '&&' && i > 0 && commands[i - 1].then === '||' && groups.length > 1) groups.pop(); // `|| true`
    piped = then === '|';
    if ((then === ';' || then === '||' || then === '&') && i < commands.length - 1) groups.push([]);
  });
  // `npm test; echo done`: the exit code is the one of echo.
  const lastIdle = IDLE.test(commands[commands.length - 1].command) && commands.length > 1 && commands[commands.length - 2].then !== '&&';
  if (lastIdle && groups[groups.length - 1].length) groups.push([]);
  return { kind, groups };
}

const isTestCommand = (line) => readCommand(line)?.kind === 'test';
// 'types' | 'lint' | 'build', or null.
function checkKind(line) {
  const found = readCommand(line);
  return found && found.kind !== 'test' ? found.kind : null;
}

module.exports = { SHELL_TOOLS, commandsIn, readCommand, covers, failedFiles, isTestCommand, checkKind };
