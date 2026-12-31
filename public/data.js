// The data page: what your agents delivered, day by day, the machine's own
// counter and the goals. Read from GET /stats; nothing leaves this computer.
(async () => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const i18n = window.DomainI18n;
  const { elapsed } = window.DomainLines;
  const TEXT = {
    en: {
      title: 'Your data', intro: 'What your agents delivered, counted on this computer from Claude Code events. Nothing is sent anywhere.',
      week: 'The last 7 days', days: 'Test runs, day by day', machine: 'The machine', goals: 'Goals',
      turns: 'turns', tests: 'test runs', testsSub: '{g} green · {r} red', fixes: 'broke and fixed', commits: 'commits', checks: 'builds and checks', checksSub: '{g} ok · {r} failed',
      wait: 'agents waited for you', waitSub: '{n} times, {avg} each', green: 'green', red: 'red', none: 'No test run in these 14 days yet. When your agent runs the tests, each day shows here.',
      since: 'spins since the last jackpot', jackpots: 'jackpots', chain: 'best streak', spins: 'spins in all',
      hitWhen: 'Jackpot', hitSpins: 'Spins it took', hitMode: 'Then', hitBy: 'Decided by', kakuhen: '確変 increased odds', jitan: '時短 faster spins', real: 'green tests', draw: 'the draw or a check',
      goalsNote: 'Goals count work that came out right, not how much you use. Counts only go up: days off cost nothing. You can switch the notices off in Settings.', reached: 'reached {d}', off: 'The machine is not open. Run "ryoiki tenkai".', foot: 'Kept for five weeks in your zasatsu-bakuto folder.',
    },
    pt: {
      title: 'Seus dados', intro: 'O que seus agentes entregaram, contado neste computador pelos eventos do Claude Code. Nada é enviado para fora.',
      week: 'Últimos 7 dias', days: 'Testes rodados, dia a dia', machine: 'A máquina', goals: 'Metas',
      turns: 'turnos', tests: 'rodadas de teste', testsSub: '{g} verdes · {r} vermelhas', fixes: 'quebrou e foi consertado', commits: 'commits', checks: 'builds e checagens', checksSub: '{g} ok · {r} com falha',
      wait: 'agentes esperando você', waitSub: '{n} vezes, {avg} cada', green: 'verdes', red: 'vermelhas', none: 'Nenhum teste rodado nestes 14 dias. Quando o agente rodar os testes, cada dia aparece aqui.',
      since: 'giros desde o último jackpot', jackpots: 'jackpots', chain: 'maior sequência', spins: 'giros no total',
      hitWhen: 'Jackpot', hitSpins: 'Giros até sair', hitMode: 'Depois', hitBy: 'Decidido por', kakuhen: '確変 chance aumentada', jitan: '時短 giros rápidos', real: 'testes verdes', draw: 'sorteio ou checagem',
      goalsNote: 'As metas contam trabalho que deu certo, não quanto você usa. A contagem só sobe: folga não custa nada. Dá para desligar os avisos nas Configurações.', reached: 'alcançada em {d}', off: 'A máquina não está aberta. Rode "ryoiki tenkai".', foot: 'Guardado por cinco semanas na sua pasta do zasatsu-bakuto.',
    },
  };

  let data;
  let config = {};
  try {
    config = await (await fetch('/config')).json();
    data = await (await fetch('/stats')).json();
  } catch { /* shown below */ }
  i18n.setLang(config.translation || 'auto');
  const lang = i18n.lang() || 'en';
  const w = TEXT[lang] || TEXT.en;
  const locale = lang === 'pt' ? 'pt-BR' : undefined;
  const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
  document.title = `Idle Death Gamble · ${w.title}`;
  $('title').textContent = w.title;
  $('intro').textContent = data ? w.intro : w.off;
  if (!data) return void document.querySelectorAll('.card').forEach((c) => { c.hidden = true; });
  for (const [id, key] of [['h-work', 'week'], ['h-days', 'days'], ['h-machine', 'machine'], ['h-goals', 'goals']]) $(id).textContent = w[key];
  $('goals-note').textContent = w.goalsNote;
  $('foot').textContent = w.foot;

  const el = (tag, className, text) => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  function tile(box, value, label, sub) {
    const t = el('div', 'tile');
    t.append(el('b', '', String(value)), el('span', '', label));
    if (sub) t.append(el('small', '', sub));
    box.append(t);
  }
  const { week } = data;
  tile($('tiles'), week.turns, w.turns);
  tile($('tiles'), week.testsGreen + week.testsRed, w.tests, fill(w.testsSub, { g: week.testsGreen, r: week.testsRed }));
  tile($('tiles'), week.fixes, w.fixes);
  tile($('tiles'), week.checksGreen + week.checksRed, w.checks, fill(w.checksSub, { g: week.checksGreen, r: week.checksRed }));
  tile($('tiles'), week.commits, w.commits);
  tile($('tiles'), week.waitMs ? elapsed(week.waitMs) : 0, w.wait, week.waits ? fill(w.waitSub, { n: week.waits, avg: elapsed(week.waitMs / week.waits) }) : '');

  // The last 14 days, resting days included as empty places.
  const byDate = new Map(data.days.map((d) => [d.date, d]));
  const last = new Date(`${data.date}T12:00:00`);
  const pad = (n) => String(n).padStart(2, '0');
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(last);
    d.setDate(d.getDate() - (13 - i));
    return { when: d, ...(byDate.get(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`) || { testsGreen: 0, testsRed: 0 }) };
  });
  const top = Math.max(1, ...days.map((d) => d.testsGreen + d.testsRed));
  const NS = 'http://www.w3.org/2000/svg';
  for (const [i, d] of days.entries()) {
    const f = el('figure', i === 13 ? 'today' : '');
    const label = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(d.when);
    f.title = `${label}: ${fill(w.testsSub, { g: d.testsGreen, r: d.testsRed })}`;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 20 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', f.title);
    const g = (d.testsGreen / top) * 98;
    const r = (d.testsRed / top) * 98;
    for (const [y, h, c] of [[100 - g, g, '#59d98c'], [100 - g - r - (g && r ? 1.5 : 0), r, '#ff6b81']]) {
      if (!h) continue;
      const rect = document.createElementNS(NS, 'rect');
      for (const [k, v] of Object.entries({ x: 2, y, width: 16, height: h, fill: c })) rect.setAttribute(k, v);
      svg.append(rect);
    }
    const stack = el('div', 'stack');
    stack.append(svg);
    f.append(stack, el('figcaption', '', i % 2 ? label : '\u00a0'));
    $('days').append(f);
  }
  $('legend').append(el('i', 'g'), w.green, el('i', 'r'), w.red);
  if (!days.some((d) => d.testsGreen + d.testsRed)) {
    $('days').hidden = true;
    $('legend').textContent = w.none;
  }

  const m = data.machine;
  tile($('machine'), m.since, w.since);
  tile($('machine'), m.jackpots, w.jackpots);
  tile($('machine'), m.bestRenchan, w.chain);
  tile($('machine'), m.spins, w.spins);
  if (m.hits.length) {
    const tr = el('tr');
    for (const k of ['hitWhen', 'hitSpins', 'hitMode', 'hitBy']) tr.append(el('th', '', w[k]));
    $('hits-head').append(tr);
    for (const h of [...m.hits].reverse()) {
      const row = el('tr');
      row.append(
        el('td', '', new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(h.at))),
        el('td', '', String(h.spins)), el('td', '', h.odd ? w.kakuhen : w.jitan), el('td', '', h.real ? w.real : w.draw),
      );
      $('hits').append(row);
    }
  }

  for (const f of data.feats) {
    const li = el('li', f.at ? 'done' : '');
    const { ja, tr } = i18n.t(`feat_${f.id}`);
    li.append(el('span', '', tr || ja), el('span', 'jp', tr ? ja : ''));
    li.append(el('span', 'n', f.at ? fill(w.reached, { d: new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(new Date(f.at)) }) : `${f.have}/${f.target}`));
    $('goals').append(li);
  }
})();
