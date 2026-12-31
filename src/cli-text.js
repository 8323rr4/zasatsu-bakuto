'use strict';

// What the "ryoiki" command says, in the language of the computer (or the
// one picked in Settings). Same rule as the machine: Japanese stays.

const TEXT = {
  en: {
    help: (port) => `
  ryoiki — 領域展開 · 坐殺博徒 (Zasatsu Bakuto, Idle Death Gamble)
  Kinji Hakari's domain, played by your AI coding agent.

  ryoiki install      add the hooks to Claude Code (a backup of its settings is kept)
  ryoiki tenkai       領域展開 open the machine (tray icon, click-through)
  ryoiki kaijo        領域解除 close it
  ryoiki status       is it open, what the day looked like, is anything missing
  ryoiki doctor       find what is wrong and repair it
  ryoiki demo         play a scripted agent session on the machine
  ryoiki guide        遊び方 what every effect means
  ryoiki data         データ the week, the last jackpots and your goals
  ryoiki settings     size, sound, notifications…
  ryoiki serve        server only; add http://127.0.0.1:${port}/ to OBS as a browser source
  ryoiki uninstall    remove the hooks and the Windows start-up entry (--all: your data too)

  options
    --settings <file> use another Claude Code settings file (e.g. .claude/settings.json)
    --foreground      keep "ryoiki tenkai" attached to this terminal
    ZASATSU_PORT=<n>  change the port (default ${port})
`,
    unknown: (c) => `There is no "ryoiki ${c}".`,
    notOpen: 'The domain is not open. Open it with "ryoiki tenkai".',
    alreadyOpen: '領域展開 · The domain is already open.',
    noElectron: 'Could not get Electron, the program that draws the window. Check the internet connection and try again (from the source folder, run "npm install" first). "ryoiki serve" works without it.',
    firstTime: 'First time: downloading Electron (about 110 MB)…',
    opened: '領域展開 坐殺博徒 · The domain is open. Look for the tray icon; try "ryoiki demo".',
    noHooks: 'Claude Code is not connected yet: run "ryoiki install".',
    alreadyClosed: 'The domain is already closed.',
    cannotClose: 'Could not close the domain. Quit it from the tray icon.',
    closed: '領域解除 · The domain is closed.',
    serving: (port) => `Zasatsu Bakuto server on http://127.0.0.1:${port}/  (preview: http://127.0.0.1:${port}/?preview)`,
    badSettings: (file) => `${file} is not valid JSON. Fix it first; nothing was changed.`,
    busy: (port) => `Port ${port} is busy. Is the domain already open?`,
    demo: 'Demo session playing (about 55 seconds).',
    installed: (file) => `Connected to Claude Code (${file}).`,
    backup: (file) => `Your settings as they were: ${file}`,
    installNext: 'New Claude Code conversations will play the machine. Open it with "ryoiki tenkai".',
    removed: (n, file) => `Removed ${n} hooks from ${file}.`,
    noneFound: 'No Zasatsu Bakuto hooks found.',
    autostartGone: 'It no longer opens with Windows.',
    dataGone: (dir) => `Deleted your settings, totals and custom files (${dir}).`,
    dataKept: (dir) => `Your settings, totals and custom files stay in ${dir}. "ryoiki uninstall --all" deletes them too.`,
    dataOdd: (dir) => `Did not delete ${dir}: it does not look like this app's folder. Delete it yourself if you want to.`,
    lastStep: 'To remove the program itself: npm uninstall -g zasatsu-bakuto',
    window: 'Opened.',
    open: (port) => `領域展開 · The domain is open on port ${port}.`,
    shut: '領域解除 · The domain is closed.',
    portTaken: (port) => `Port ${port} is used by another program. Set ZASATSU_PORT to another number.`,
    today: 'Today', week: 'Last 7 days',
    day: (d, wait) => `${d.turns} turn${d.turns === 1 ? '' : 's'}, ${d.tools} tool call${d.tools === 1 ? '' : 's'} (${d.toolFails} failed), ${d.tests ? `tests ${d.testsGreen} green / ${d.testsRed} red` : 'no tests'}${d.checks ? `, builds and checks ${d.checksGreen} ok / ${d.checksRed} failed` : ''}${d.fixes ? `, ${d.fixes} fixed` : ''}${d.commits ? `, ${d.commits} commits` : ''}${wait ? `, agents waited for you ${wait.total} (${d.waits}×, ${wait.avg} each)` : ''}.`,
    hooksError: (e) => `Claude Code settings: ${e}`,
    hooksNone: (file) => `Hooks: not in ${file}.`,
    hooksMoved: (list) => `Hooks: they point at ${list}, which no longer exists.`,
    hooksPart: (n, of, line) => `Hooks: ${n} of ${of}${line ? '' : ', no status line'}.`,
    hooksOk: (n, file) => `Hooks: all ${n} in place, with the status line (${file}).`,
    runDoctor: 'Run "ryoiki doctor" to repair it.',
    repaired: 'Repaired: the hooks and the status line are in place.',
    allGood: 'Nothing to repair.',
    openNow: 'Opening the domain…',
    node: (v) => `Node ${v} is too old for this version: install Node 22 or newer from https://nodejs.org.`,
    claudeOld: (v) => `Claude Code ${v}: some notices (usage limit, Esc) need a newer one. Update it when you can, then run "ryoiki doctor".`,
    claudeNone: 'Claude Code was not found on this computer. Install it first, or open it once.',
    noEvents: 'No event has arrived today. Conversations that were already open when you installed only connect when reopened.',
    usageNever: 'Plan usage: Claude Code in a terminal sends it; the desktop app does not.',
    usageAt: (when, limits) => `Plan usage: last seen at ${when}${limits ? '' : ' (this account has no plan limits)'}.`,
  },
  pt: {
    help: (port) => `
  ryoiki — 領域展開 · 坐殺博徒 (Zasatsu Bakuto, Idle Death Gamble)
  O domínio de Kinji Hakari, jogado pelo seu agente de código.

  ryoiki install      liga a máquina ao Claude Code (guarda uma cópia das configurações dele)
  ryoiki tenkai       領域展開 abre a máquina (ícone na bandeja; os cliques passam por ela)
  ryoiki kaijo        領域解除 fecha
  ryoiki status       se está aberta, como foi o dia e se falta algo
  ryoiki doctor       acha o que está errado e conserta
  ryoiki demo         toca uma sessão de exemplo na máquina
  ryoiki guide        遊び方 o que cada efeito significa
  ryoiki data         データ a semana, os últimos jackpots e suas metas
  ryoiki settings     tamanho, som, avisos…
  ryoiki serve        só o servidor; use http://127.0.0.1:${port}/ no OBS como fonte de navegador
  ryoiki uninstall    tira os hooks e a abertura com o Windows (--all: apaga seus dados também)

  opções
    --settings <arq>  usa outro arquivo de configurações do Claude Code (ex.: .claude/settings.json)
    --foreground      mantém o "ryoiki tenkai" preso a este terminal
    ZASATSU_PORT=<n>  muda a porta (padrão ${port})
`,
    unknown: (c) => `Não existe "ryoiki ${c}".`,
    notOpen: 'O domínio não está aberto. Abra com "ryoiki tenkai".',
    alreadyOpen: '領域展開 · O domínio já está aberto.',
    noElectron: 'Não consegui o Electron, o programa que desenha a janela. Confira a internet e tente de novo (na pasta do código, rode "npm install" antes). O "ryoiki serve" funciona sem ele.',
    firstTime: 'Primeira vez: baixando o Electron (uns 110 MB)…',
    opened: '領域展開 坐殺博徒 · Domínio aberto. Procure o ícone na bandeja; experimente "ryoiki demo".',
    noHooks: 'O Claude Code ainda não está ligado à máquina: rode "ryoiki install".',
    alreadyClosed: 'O domínio já está fechado.',
    cannotClose: 'Não consegui fechar o domínio. Saia pelo ícone da bandeja.',
    closed: '領域解除 · Domínio fechado.',
    serving: (port) => `Servidor do Zasatsu Bakuto em http://127.0.0.1:${port}/  (prévia: http://127.0.0.1:${port}/?preview)`,
    badSettings: (file) => `${file} não é um JSON válido. Conserte o arquivo primeiro; nada foi mudado.`,
    busy: (port) => `A porta ${port} está ocupada. O domínio já está aberto?`,
    demo: 'Sessão de exemplo tocando (uns 55 segundos).',
    installed: (file) => `Ligado ao Claude Code (${file}).`,
    backup: (file) => `Suas configurações como estavam: ${file}`,
    installNext: 'As próximas conversas do Claude Code vão jogar na máquina. Abra com "ryoiki tenkai".',
    removed: (n, file) => `Tirei ${n} hooks de ${file}.`,
    noneFound: 'Nenhum hook do Zasatsu Bakuto encontrado.',
    autostartGone: 'Não abre mais com o Windows.',
    dataGone: (dir) => `Apaguei suas configurações, totais e arquivos próprios (${dir}).`,
    dataKept: (dir) => `Suas configurações, totais e arquivos próprios continuam em ${dir}. "ryoiki uninstall --all" apaga também.`,
    dataOdd: (dir) => `Não apaguei ${dir}: não parece ser a pasta deste app. Apague você, se quiser.`,
    lastStep: 'Para tirar o programa: npm uninstall -g zasatsu-bakuto',
    window: 'Aberto.',
    open: (port) => `領域展開 · Domínio aberto na porta ${port}.`,
    shut: '領域解除 · Domínio fechado.',
    portTaken: (port) => `A porta ${port} está em uso por outro programa. Defina ZASATSU_PORT com outro número.`,
    today: 'Hoje', week: 'Últimos 7 dias',
    day: (d, wait) => `${d.turns} turno${d.turns === 1 ? '' : 's'}, ${d.tools} ferramenta${d.tools === 1 ? '' : 's'} (${d.toolFails} falharam), ${d.tests ? `testes ${d.testsGreen} verdes / ${d.testsRed} vermelhos` : 'nenhum teste'}${d.checks ? `, builds e checagens ${d.checksGreen} ok / ${d.checksRed} com falha` : ''}${d.fixes ? `, consertos: ${d.fixes}` : ''}${d.commits ? `, commits: ${d.commits}` : ''}${wait ? `, agentes esperaram você ${wait.total} (${d.waits}×, ${wait.avg} cada)` : ''}.`,
    hooksError: (e) => `Configurações do Claude Code: ${e}`,
    hooksNone: (file) => `Hooks: não estão em ${file}.`,
    hooksMoved: (list) => `Hooks: apontam para ${list}, que não existe mais.`,
    hooksPart: (n, of, line) => `Hooks: ${n} de ${of}${line ? '' : ', sem a linha de status'}.`,
    hooksOk: (n, file) => `Hooks: os ${n} no lugar, com a linha de status (${file}).`,
    runDoctor: 'Rode "ryoiki doctor" para consertar.',
    repaired: 'Consertado: hooks e linha de status no lugar.',
    allGood: 'Nada para consertar.',
    openNow: 'Abrindo o domínio…',
    node: (v) => `O Node ${v} é antigo demais para esta versão: instale o Node 22 ou mais novo em https://nodejs.org.`,
    claudeOld: (v) => `Claude Code ${v}: alguns avisos (limite de uso, Esc) pedem um mais novo. Atualize quando puder e rode "ryoiki doctor".`,
    claudeNone: 'Não achei o Claude Code neste computador. Instale primeiro, ou abra uma vez.',
    noEvents: 'Nenhum evento chegou hoje. Conversas que já estavam abertas na instalação só se ligam depois de reabertas.',
    usageNever: 'Uso do plano: o Claude Code no terminal envia; o app de desktop, não.',
    usageAt: (when, limits) => `Uso do plano: visto por último em ${when}${limits ? '' : ' (esta conta não tem limites de plano)'}.`,
  },
};

function pickLanguage({ translation = 'auto', env = process.env, locale = Intl.DateTimeFormat().resolvedOptions().locale } = {}) {
  if (TEXT[translation]) return translation;
  const wanted = env.LC_ALL || env.LC_MESSAGES || env.LANG || '';
  const code = (/^(C|POSIX)?(\.|$)/.test(wanted) ? locale : wanted).slice(0, 2).toLowerCase();
  return TEXT[code] ? code : 'en';
}

module.exports = { TEXT, pickLanguage };
