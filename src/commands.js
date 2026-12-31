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
function commandsIn(line, quotes = null) {
  const hide = (m) => (quotes ? `"§${quotes.push(m.slice(1, -1)) - 1}"` : '""');
  const text = String(line)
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

// Which part of the tests or the code a command is about: folders, files and
// names, or an empty list for all of it. "npm run test:unit" is about "unit".
const NAMING = /^(?:-t|-k|-m|-g|-run|--run|--grep|--filter|--tests|--project|-p|--test-name-pattern|--testNamePattern|--testPathPattern)$/;
const VALUED = /^(?:--reporter|--config|-c|--format|-f|--timeout|--output-?file|-o|--max-?workers|--max-warnings|-n|--mode|--shard|--retries|--testTimeout|--cache-location)$/i;
function targetsOf(command, kind, quotes) {
  const re = kind === 'test' ? TEST : CHECKS.find(([k]) => k === kind)[1];
  const tool = command.match(re)[0];
  const words = [];
  const part = tool.match(/(?:^|\s)[\w-]+:([\w:-]+)$/) || tool.match(/\s(e2e)$/);
  if (part) words.push(part[1]);
  for (const m of tool.matchAll(/(?:--(?:prefix|filter|workspace|cwd|dir)(?:=|\s+)|\s-[wCF]\s+|\bworkspace\s+)(\S+)/g)) words.push(m[1]);
  const rest = command.slice(tool.length).split(/\s+/).filter(Boolean);
  for (let i = 0; i < rest.length; i++) {
    const [flag, value] = rest[i].split(/=(.*)/s);
    if (NAMING.test(flag)) words.push(value || rest[++i] || '');
    else if (VALUED.test(flag) && value === undefined) i += 1;
    else if (!/^-/.test(rest[i]) && !/^\d+$/.test(rest[i])) words.push(rest[i]);
  }
  return words
    .map((w) => w.replace(/"?§(\d+)"?/g, (_, n) => quotes[n]).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/(?:\.\.\.)?$/, ''))
    .filter((w) => w && !/^\.+$/.test(w));
}

// Does a run about `green` say something about everything `red` was about?
function covers(green, red) {
  const a = green || { dir: null, targets: [] };
  const b = red || { dir: null, targets: [] };
  if (a.dir && b.dir && a.dir !== b.dir) return false;
  if (!a.targets.length) return true;
  return b.targets.length > 0 && b.targets.every((r) => a.targets.some((g) => r === g || r.startsWith(`${g}/`) || r.startsWith(`${g}::`)));
}

// What a command line runs, or null when it runs none of the above:
//   kind    test | types | lint | build (tests win over the rest)
//   scope   what it is about: { dir, targets }
//   steps   every command of the line, when && joins them all: a failure
//           stops there, so all before it went well
//   at      which of them this is about
//   masked  the exit code of the line is not the exit code of that command:
//           `npm test | tail`, `npm run build || true`, `tsc; echo done`
//   chained something before it in an && chain can fail first
//   followed something after it in the chain can fail: `npm test && git push`
//   filtered only some lines of its output are shown: `tsc | grep src/foo.ts`
function readCommand(line) {
  if (typeof line !== 'string' || !line.trim()) return null;
  const quotes = [];
  const commands = commandsIn(line, quotes);
  const kinds = commands.map(({ command }) => kindOf(command));
  let at = kinds.indexOf('test');
  if (at < 0) at = kinds.findIndex(Boolean);
  if (at < 0) return null;
  const pipefail = /\bset\s+-\w*o\s+pipefail\b/.test(line);
  const errexit = /\bset\s+-\w*e/.test(line);
  let masked = false;
  for (let i = at; i < commands.length - 1; i++) {
    const { then } = commands[i];
    if (then === '&&') continue;
    if ((then === '|' && pipefail) || (then === ';' && errexit)) continue;
    masked = true;
  }
  if (commands[commands.length - 1].then === '&') masked = true;
  const after = commands.slice(at + 1);
  const followed = after.length > 0 && commands[at].then === '&&';
  // Looking for the errors themselves is no filter: none shown, none there.
  const filtered = commands[at].then === '|' && after.some((c) => /^(?:e?grep|rg|findstr|Select-String|sls|awk|sed)\b/i.test(c.command)) && !/\b(?:grep|rg|findstr|Select-String|sls)\s+(?:-\S+\s+)*["']?(?:error|TS\d*)\b/i.test(line);
  let dir = null;
  const read = commands.map(({ command }, i) => {
    const cd = command.match(/^(?:cd|pushd|Set-Location)\s+(\S+)/i);
    if (cd) dir = cd[1].replace(/"?§(\d+)"?/g, (_, n) => quotes[n]).replace(/[\\/]+$/, '');
    // npm names each script as it starts it: "> shop@1.0.0 lint".
    const script = /^(?:npm|pnpm)\s/.test(command) ? command.split(/\s+/).slice(1).filter((w) => !/^(?:-.*|run|run-script)$/.test(w))[0] || null : null;
    return { command, kind: kinds[i], script: kinds[i] ? script : null, scope: kinds[i] ? { dir, targets: targetsOf(command, kinds[i], quotes) } : null };
  });
  const joined = commands.every((c, i) => c.then === '&&' || i === commands.length - 1) && !masked;
  return {
    kind: kinds[at],
    scope: read[at].scope,
    steps: joined ? read : [read[at]],
    at: joined ? at : 0,
    masked,
    followed,
    filtered,
    chained: commands.slice(0, at).some((c) => c.then === '&&' && !/^(?:cd|export|source|set|pushd|Set-Location)\b/i.test(c.command)),
  };
}

const isTestCommand = (line) => readCommand(line)?.kind === 'test';
// 'types' | 'lint' | 'build', or null.
function checkKind(line) {
  const found = readCommand(line);
  return found && found.kind !== 'test' ? found.kind : null;
}

module.exports = { SHELL_TOOLS, commandsIn, readCommand, covers, isTestCommand, checkKind };
