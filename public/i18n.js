// Japanese text stays the star of the show; a small translation line goes
// under it in the computer's language (or the one picked in Settings).
// To add a language, add its code to LANGS and one entry per key.
(() => {
  'use strict';

  const LANGS = ['en', 'pt'];

  // key: [japanese, { en, pt }]
  const T = {
    tickerStart: ['エージェント待機中', { en: 'Run "ryoiki install", then open Claude Code', pt: 'Rode "ryoiki install" e abra o Claude Code' }],
    reconnecting: ['再接続中…', { en: 'Reconnecting…', pt: 'Reconectando…' }],
    previewDemo: ['▶ 領域展開', { en: 'Play the demo session', pt: 'Tocar a sessão de demonstração' }],
    previewNote: ['プレビュー', { en: 'Preview. In the desktop overlay and in OBS the background is transparent.', pt: 'Prévia. No overlay da área de trabalho e no OBS o fundo é transparente.' }],
    ready: ['スタンバイ', { en: 'Standing by', pt: 'Aguardando' }],
    expand: ['領域展開', { en: 'Domain Expansion', pt: 'Expansão de Domínio' }],
    expandFull: ['領域展開 坐殺博徒', { en: 'Domain Expansion: Idle Death Gamble', pt: 'Expansão de Domínio: Idle Death Gamble' }],
    sureHit: ['必中効果 · ルールの伝達', { en: 'Sure-hit effect: the rules are transferred', pt: 'Acerto garantido: as regras são transmitidas' }],
    riichi: ['リーチ!!', { en: 'Riichi! One number to go', pt: 'Riichi! Falta um número' }],
    riichiLottery: ['リーチ!!', { en: 'An effect turned into riichi!', pt: 'Um efeito virou riichi!' }],
    riichiCheck: ['リーチ!! 検査中', { en: 'Riichi! Checking the build', pt: 'Riichi! Conferindo o build' }],
    jackpot: ['大当たり!!', { en: 'Jackpot!', pt: 'Jackpot!' }],
    jackpotWord: ['大当たり', { en: 'JACKPOT', pt: 'JACKPOT' }],
    miss: ['ハズレ…', { en: 'Miss…', pt: 'Errou…' }],
    missLottery: ['ハズレ… 抽選のみ', { en: 'Miss: only the draw, nothing broke', pt: 'Errou: só o sorteio, nada quebrou' }],
    checkRed: ['ハズレ… 検査失敗', { en: 'Miss: the build or check failed', pt: 'Errou: o build ou a checagem falhou' }],
    checkGreenMiss: ['ハズレ… 検査は合格', { en: 'Miss, but the build or check passed', pt: 'Errou, mas o build ou a checagem passou' }],
    testsRedOnly: ['テスト失敗', { en: 'The tests failed', pt: 'Os testes falharam' }],
    testsUnknownOnly: ['テスト結果不明', { en: 'The tests ran, result unknown', pt: 'Os testes rodaram, resultado desconhecido' }],
    damage: ['被弾…', { en: 'Took a hit: something failed', pt: 'Levou um golpe: algo falhou' }],
    consecUndone: ['やり直し!!', { en: 'Done again: the damage is undone', pt: 'Refez a jogada: o dano sumiu' }],
    carried: ['確定 持ち越し!!', { en: 'Still guaranteed: it lands on the next green', pt: 'Garantido! Fica para o próximo verde' }],
    testsRed: ['ハズレ… テスト失敗', { en: 'Miss: tests are red', pt: 'Errou: testes vermelhos' }],
    testsGreenMiss: ['ハズレ… テストは合格', { en: 'Miss, but the tests passed', pt: 'Errou, mas os testes passaram' }],
    testsUnknown: ['ハズレ… 結果不明', { en: 'Miss: test result unknown', pt: 'Errou: resultado dos testes desconhecido' }],
    testPassed: ['テスト合格', { en: 'Last tests passed', pt: 'Últimos testes passaram' }],
    testFailed: ['テスト失敗', { en: 'Last tests failed', pt: 'Últimos testes falharam' }],
    checkPassed: ['ビルド成功', { en: 'Last build / lint / type check passed', pt: 'Último build / lint / checagem de tipos passou' }],
    checkFailed: ['ビルド失敗', { en: 'Last build / lint / type check failed', pt: 'Último build / lint / checagem de tipos falhou' }],
    checkUnknownMiss: ['ハズレ… 検査結果不明', { en: 'Miss: nobody can tell the result', pt: 'Errou: não dá para saber o resultado' }],
    checkUnknown: ['検査結果不明', { en: 'Last build / lint / type check: result unknown', pt: 'Último build / lint / checagem de tipos: resultado desconhecido' }],
    workTip: ['変更', { en: 'Files, and lines added and removed this turn', pt: 'Arquivos, e linhas a mais e a menos neste turno' }],
    milestoneTip: ['記録', { en: 'Last commit, push or pull request', pt: 'Último commit, push ou pull request' }],
    agentsTip: ['サブエージェント', { en: 'Subagents working', pt: 'Subagentes trabalhando' }],
    compactTip: ['コンテキスト圧縮中', { en: 'Compacting the conversation', pt: 'Resumindo a conversa para caber' }],
    contextTip: ['コンテキスト使用率', { en: 'Context window in use', pt: 'Janela de contexto em uso' }],
    stSilent: ['無音 {m}分', { en: 'silent for {m} min: long command or stuck?', pt: 'sem sinal há {m} min: comando longo ou travado?' }],
    testUnknownTip:['テスト結果不明', { en: 'Last test result unknown', pt: 'Resultado dos últimos testes desconhecido' }],
    testsCut: ['テスト中断', { en: 'Tests cut short: no result', pt: 'Testes interrompidos: sem resultado' }],
    testsGreen: ['テスト合格!!', { en: 'The tests passed!', pt: 'Os testes passaram!' }],
    healTestsRed: ['反転術式… テスト失敗', { en: 'Healed, but the tests failed', pt: 'Curado, mas os testes falharam' }],
    errLimit: ['呪力切れ · {who}', { en: 'Out of cursed energy: usage limit reached ({who})', pt: 'Energia esgotada: limite de uso atingido ({who})' }],
    errLogin: ['術式不発 · {who}', { en: 'The technique failed: sign in again ({who})', pt: 'A técnica falhou: entre na conta de novo ({who})' }],
    errApi: ['術式不発 · {who}', { en: 'The technique failed: API error ({who})', pt: 'A técnica falhou: erro da API ({who})' }],
    whyPermission: ['許可待ち', { en: 'asks permission', pt: 'pede permissão' }],
    whyQuestion: ['質問', { en: 'has a question', pt: 'tem uma pergunta' }],
    whyPlan: ['計画の確認', { en: 'plan ready for review', pt: 'plano pronto para você ver' }],
    whyLimit: ['上限', { en: 'stopped at the usage limit', pt: 'parou no limite de uso' }],
    whyLogin: ['ログイン', { en: 'needs you to sign in', pt: 'precisa que você entre na conta' }],
    whyResume: ['再開待ち', { en: 'the limit reset: press Enter to go on', pt: 'o limite renovou: aperte Enter para continuar' }],
    whyError: ['エラー', { en: 'stopped by an error', pt: 'parou por erro' }],
    moreWaiting: ['他 {n} 件', { en: '+{n} more waiting', pt: 'mais {n} esperando' }],
    stError: ['停止 · エラー', { en: 'stopped by an error', pt: 'parou por erro' }],
    stBackground: ['裏で {n} 件', { en: 'done, {n} running in the background', pt: 'terminou, {n} em segundo plano' }],
    doneFrom: ['ターン終了 · {who}', { en: '{who} finished', pt: '{who} terminou' }],
    doneStopped: ['中断', { en: 'You stopped the turn', pt: 'Você interrompeu o turno' }],
    doneBackground: ['裏で作業中 · {who}', { en: '{who} finished, {n} still running in the background', pt: '{who} terminou, {n} ainda em segundo plano' }],
    timeUp: ['時間切れ',{ en: 'Time up', pt: 'Tempo esgotado' }],
    reset: ['最初の舞台へ', { en: 'Back to the starting stage', pt: 'De volta ao estágio inicial' }],
    chance: ['チャンス!', { en: 'Chance!', pt: 'Chance!' }],
    hot: ['激アツ!!', { en: 'Red hot!', pt: 'Quentíssimo!' }],
    kakutei: ['確定!!!', { en: 'Guaranteed!', pt: 'Garantido!' }],
    kakuteiShort: ['確定', { en: 'Guaranteed', pt: 'Garantido' }],
    consec: ['疑似連 ×{n}', { en: 'Pseudo-consecutive ×{n}', pt: 'Pseudo-consecutivo ×{n}' }],
    consecFail: ['疑似連 失敗', { en: 'Pseudo-consecutive failed', pt: 'Pseudo-consecutivo falhou' }],
    consec4: ['4回目!! 確定', { en: '4th time! Jackpot guaranteed', pt: '4ª vez! Jackpot garantido' }],
    consec4Banner: ['疑似連×4 確定!!', { en: '×4: guaranteed!', pt: '×4: garantido!' }],
    group: ['群予告', { en: 'Group notice', pt: 'Aviso em grupo' }],
    groupOther: ['電車じゃない!? 確定!!', { en: 'Not trains!? Guaranteed!', pt: 'Não são trens!? Garantido!' }],
    yume: ['夢背景!!', { en: 'Yume background!', pt: 'Fundo da Yume!' }],
    cutinTitle: ['天ノ川カットイン', { en: 'Amanokawa cut-in', pt: 'Entrada da Amanokawa' }],
    cutinLine: ['先輩が助太刀!!', { en: 'Senpai jumps in to help!', pt: 'A senpai veio ajudar!' }],
    heal: ['自動反転術式', { en: 'Automatic Reverse Cursed Technique', pt: 'Técnica Amaldiçoada Reversa automática' }],
    healBanner: ['反転術式', { en: 'Reverse Cursed Technique', pt: 'Técnica Reversa' }],
    bonus: ['呪力ボーナス!!', { en: 'Cursed energy bonus!', pt: 'Bônus de energia amaldiçoada!' }],
    unlimited: ['呪力無制限', { en: 'Unlimited cursed energy', pt: 'Energia amaldiçoada ilimitada' }],
    roundEnd: ['呪力 復帰', { en: 'Cursed energy back to normal', pt: 'Energia volta ao normal' }],
    collapse: ['領域解除', { en: 'Domain closed', pt: 'Domínio desfeito' }],
    jitanEnd: ['時短終了 · 通常', { en: 'Faster spins over: normal', pt: 'Fim dos giros rápidos: normal' }],
    yourTurnFrom: ['あなたの番 · {who}', { en: 'Your turn · {who}', pt: 'Sua vez · {who}' }],
    whoNone: ['会話待ち', { en: 'Waiting for a conversation', pt: 'Aguardando uma conversa' }],
    usageSession: ['セッション', { en: 'Session', pt: 'Sessão' }],
    usageWeek: ['週間', { en: 'Week', pt: 'Semana' }],
    usageResets: ['リセット {t}', { en: 'resets in {t}', pt: 'renova em {t}' }],
    usageResetsOn: ['リセット {t}', { en: 'resets {t}', pt: 'renova {t}' }],
    moreConv: ['他 {n} 件', { en: '+{n} more', pt: '+{n} conversa(s)' }],
    openConv: ['会話を開く', { en: 'Open this conversation in Claude', pt: 'Abrir esta conversa no Claude' }],
    stIdle: ['待機', { en: 'idle', pt: 'parada' }],
    stWorking: ['作業中', { en: 'working', pt: 'trabalhando' }],
    stRiichi: ['リーチ', { en: 'riichi (tests running)', pt: 'riichi (testes rodando)' }],
    stWaiting: ['あなたの番', { en: 'waiting for you', pt: 'esperando você' }],
    stDone: ['終了', { en: 'done', pt: 'terminou' }],
    stRound: ['大当たり中', { en: 'jackpot round', pt: 'rodada do jackpot' }],
    yourTurn: ['あなたの番', { en: 'Your turn', pt: 'Sua vez' }],
    done: ['ターン終了', { en: 'Turn over', pt: 'Turno encerrado' }],
    modeNormal: ['通常 1/{odds}', { en: 'Normal', pt: 'Normal' }],
    modeIncreased: ['確変 1/{odds}', { en: 'Increased odds', pt: 'Chance aumentada' }],
    modeFaster: ['時短 1/{odds}', { en: 'Faster spins', pt: 'Giros rápidos' }],
    modeFasterLeft: ['時短 残{n} · 1/{odds}', { en: '{n} fast spins left', pt: 'Faltam {n} giros rápidos' }],
    domainOpen: ['領域展開中', { en: 'Domain open', pt: 'Domínio aberto' }],
    domainRound: ['大当たり中', { en: 'Jackpot round', pt: 'Rodada do jackpot' }],
    domainClosed: ['領域 未展開', { en: 'No domain', pt: 'Sem domínio' }],
    feverIncreased: ['確変突入!!', { en: 'Increased probability!', pt: 'Probabilidade aumentada!' }],
    feverFaster: ['時短突入', { en: 'Faster spins', pt: 'Giros rápidos' }],
    feverHidden: ['潜伏確変!!', { en: 'Hidden probability!', pt: 'Probabilidade oculta!' }],
    feverRound: ['呪力無制限 4:11 · 自動反転術式', { en: 'Unlimited cursed energy for 4:11 · automatic reverse cursed technique', pt: 'Energia amaldiçoada ilimitada por 4:11 · técnica reversa automática' }],
    hold: ['保留', { en: 'Reserve', pt: 'Reserva' }],
    consecLabel: ['疑似連', { en: 'Pseudo-consec. · ×4 = guaranteed', pt: 'Pseudo-consec. · ×4 = garantido' }],
    riichiCall: ['リーチ!!', { en: 'Riichi!', pt: 'Riichi!' }],
    yumeTag: ['夢背景', { en: 'Yume background', pt: 'Fundo da Yume' }],
    bestLabel: ['最高演出', { en: 'Best effect', pt: 'Melhor efeito' }],
    spins: ['回転', { en: 'Spins', pt: 'Giros' }],
    jackpots: ['大当たり', { en: 'Jackpots', pt: 'Jackpots' }],
    renchan: ['連チャン', { en: 'Streak', pt: 'Sequência' }],
    bestChain: ['最高連', { en: 'Best streak', pt: 'Recorde' }],
    barsTip: ['大当たり履歴', { en: 'Spins each of the last jackpots took', pt: 'Giros que cada um dos últimos jackpots levou' }],
    barsNone: ['大当たり履歴なし', { en: 'No jackpot yet', pt: 'Nenhum jackpot ainda' }],
    dayToday: ['今日', { en: 'Today', pt: 'Hoje' }],
    dayWeek: ['七日間', { en: '7 days', pt: '7 dias' }],
    dayGreen: ['合格', { en: 'test runs green', pt: 'testes verdes' }],
    dayRed: ['失敗', { en: 'red', pt: 'vermelhos' }],
    dayFixes: ['修理 {n}', { en: 'fixed {n}', pt: 'consertos {n}' }],
    dayCommits: ['記録 {n}', { en: 'commits {n}', pt: 'commits {n}' }],
    dayWait: ['待ち {n}', { en: 'waited {n}', pt: 'à sua espera {n}' }],
    dayNone: ['結果はまだ', { en: 'no results yet', pt: 'sem resultados ainda' }],
    dayNext: ['次の目標', { en: 'Next goal', pt: 'Próxima meta' }],
    answerYes: ['許可', { en: 'Allow', pt: 'Permitir' }],
    answerNo: ['拒否', { en: 'Deny', pt: 'Negar' }],
    quietUntil: ['静音 {t}まで', { en: 'quiet until {t}', pt: 'silêncio até {t}' }],
    openData: ['データを見る', { en: 'Open the data page', pt: 'Abrir a página de dados' }],
    featWord: ['実績解除', { en: 'Goal reached', pt: 'Meta alcançada' }],
    feat_green1: ['初合格', { en: 'First green tests', pt: 'Primeiros testes verdes' }],
    feat_green100: ['百回合格', { en: 'One hundred green runs', pt: 'Cem vezes no verde' }],
    feat_fix1: ['初修理', { en: 'Something broke and was fixed', pt: 'Quebrou e foi consertado' }],
    feat_fix10: ['修理十回', { en: 'Ten fixes', pt: 'Dez consertos' }],
    feat_fix50: ['修理五十回', { en: 'Fifty fixes', pt: 'Cinquenta consertos' }],
    feat_build5: ['ビルド復旧五回', { en: 'Five builds or checks repaired', pt: 'Cinco builds ou checagens consertados' }],
    feat_ship1: ['合格して記録', { en: 'A commit with the tests green', pt: 'Commit com os testes verdes' }],
    feat_ship25: ['合格して記録 二十五回', { en: '25 commits with the tests green', pt: '25 commits com os testes verdes' }],
    feat_days7: ['合格の日 七日', { en: 'Seven days with green tests, not in a row', pt: 'Sete dias com testes verdes, sem precisar ser seguidos' }],
    feat_days30: ['合格の日 三十日', { en: 'Thirty days with green tests, not in a row', pt: 'Trinta dias com testes verdes, sem precisar ser seguidos' }],
    feat_truth: ['本物の大当たり', { en: 'A jackpot from tests that really passed', pt: 'Jackpot com testes que passaram de verdade' }],
    feat_chain3: ['三連チャン', { en: 'Three jackpots in a row', pt: 'Três jackpots em sequência' }],
    feat_replay4: ['四回目で確定', { en: 'The 4th replay, guaranteed', pt: 'A 4ª repetição, garantida' }],
    feat_stories: ['全リーチ制覇', { en: 'All four riichi stories seen', pt: 'As quatro histórias de riichi vistas' }],
    feat_symbols: ['全図柄', { en: 'Jackpots with all seven characters', pt: 'Jackpot com os sete personagens' }],
    expectation: ['期待度', { en: 'Expectation', pt: 'Expectativa' }],
    line: ['私鉄純愛線', { en: 'Pure Love Line', pt: 'Linha do Amor Puro' }],
    stageNormal: ['通常ステージ', { en: 'Starting stage', pt: 'Estágio inicial' }],
    stageIncreased: ['確変ステージ', { en: 'Increased probability stage', pt: 'Estágio de probabilidade aumentada' }],
    stageFaster: ['時短ステージ', { en: 'Faster spins stage', pt: 'Estágio de giros rápidos' }],
    // Riichi scenarios (names from the rule sheet)
    transit: ['交通系ICカードリーチ', { en: 'Transit Card Riichi', pt: 'Riichi do Cartão de Transporte' }],
    seat: ['座席争奪通勤リーチ', { en: 'Seat Struggle Riichi', pt: 'Riichi da Disputa pelo Assento' }],
    potty: ['うっかり特快便意我慢リーチ', { en: 'Potty Emergency Riichi', pt: 'Riichi da Emergência no Banheiro' }],
    final: ['華金終電リーチ', { en: 'Friday Night Final Train Riichi', pt: 'Riichi do Último Trem de Sexta' }],
    transit1: ['夕輝、寝坊して改札へ!', { en: 'Yuki overslept and runs for the gate', pt: 'Yuki perdeu a hora e corre para a catraca' }],
    transit2: ['出社時刻まであとわずか!', { en: 'Work starts any minute now!', pt: 'O expediente já vai começar!' }],
    transit3: ['カードをタッチ… 通れるか!?', { en: 'The card touches the gate… will it open?', pt: 'O cartão encosta na catraca… vai abrir?' }],
    seat1: ['朝の満員電車、空席がひとつ!', { en: 'A packed morning train, and one free seat', pt: 'Trem lotado de manhã, e um assento vago' }],
    seat2: ['ライバルも気づいた!', { en: 'Someone else saw it too!', pt: 'Outra pessoa também viu!' }],
    seat3: ['座るのはどっちだ!?', { en: 'Who gets to sit?', pt: 'Quem vai conseguir sentar?' }],
    potty1: ['空、うっかり特快に乗車…', { en: 'Hiro got on the rapid by mistake…', pt: 'Hiro entrou no trem rápido sem querer…' }],
    potty2: ['次の停車駅は、まだ先!', { en: 'It does not stop any time soon!', pt: 'E ele demora para parar!' }],
    potty3: ['新百合ヶ丘まで持つか!?', { en: 'Can Hiro hold on until Shin-Yurigaoka?', pt: 'Hiro aguenta até Shin-Yurigaoka?' }],
    final1: ['金曜の夜、向かいのホームに夢', { en: 'Friday night: Yume is on the other platform', pt: 'Sexta à noite: Yume está na outra plataforma' }],
    final2: ['終電が入線…', { en: 'The last train is coming in…', pt: 'O último trem está chegando…' }],
    final3: ['夢は乗るのか、残るのか!?', { en: 'Does she get on, or stay?', pt: 'Ela embarca ou fica?' }],
    finalTease: ['電車が出る… 夢の姿はない', { en: 'The train leaves… and she is nowhere to be seen', pt: 'O trem parte… e ela não está lá' }],
    transitWin: ['夕輝、改札を通過! 定時に出社!', { en: 'Yuki made it through the gate on time!', pt: 'Yuki passou pela catraca a tempo!' }],
    transitLose: ['通れず… 夕輝、遅刻確定', { en: 'It stays shut… Yuki is late for work.', pt: 'Não abriu… Yuki vai se atrasar.' }],
    seatWin: ['夕輝、座席ゲット!', { en: 'Yuki got the last seat!', pt: 'Yuki pegou o último assento!' }],
    seatLose: ['座席を取られた…', { en: 'Someone else took the seat…', pt: 'Pegaram o assento…' }],
    pottyWin: ['空、新百合ヶ丘まで間に合った!', { en: 'Hiro reached Shin-Yurigaoka in time!', pt: 'Hiro chegou a Shin-Yurigaoka a tempo!' }],
    pottyLose: ['空、間に合わず…', { en: 'Hiro did not make it…', pt: 'Hiro não aguentou…' }],
    finalWin: ['夢は終電に乗らなかった!', { en: 'Yume did not board the final train!', pt: 'Yume não embarcou no último trem!' }],
    finalLose: ['夢は終電に乗ってしまった…', { en: 'Yume boarded the final train…', pt: 'Yume embarcou no último trem…' }],
    colorGreen: ['緑', { en: 'Green', pt: 'Verde' }],
    colorRed: ['赤', { en: 'Red', pt: 'Vermelho' }],
    colorGold: ['金', { en: 'Gold', pt: 'Dourado' }],
    colorRainbow: ['虹', { en: 'Rainbow', pt: 'Arco-íris' }],
    bestNone: ['—', { en: 'No effect yet', pt: 'Nenhum efeito' }],
    // Everything else on screen
    crHint: ['CR機: カードリーダー対応のパチンコ台 (確変あり)', { en: 'CR machine: card-reader pachinko, the kind allowed to have increased probability (確変)', pt: 'Máquina CR: pachinko de cartão (card reader), o tipo que pode ter probabilidade aumentada (確変)' }],
    titleName: ['私鉄純愛列車', { en: 'Private Pure Love Train', pt: 'Trem do Amor Puro' }],
    introVer: ['CR 私鉄純愛列車 Ver. 1/239', { en: 'Private Pure Love Train · jackpot 1 in 239', pt: 'Trem do Amor Puro · jackpot 1 em 239' }],
    odds: ['1/239', { en: 'Jackpot odds: 1 in 239', pt: 'Chance de jackpot: 1 em 239' }],
    sfxDo: ['ドッ', { en: 'THOOM', pt: 'TUM' }],
    sfxDon: ['ドン!!', { en: 'BOOM!!', pt: 'BUM!!' }],
    sfxDododo: ['ドドドド', { en: 'DOOM DOOM', pt: 'TUM TUM' }],
    sfxGogo: ['ゴゴゴ', { en: 'rumble', pt: 'tremor' }],
    shutter: ['シャッター', { en: 'Shutter doors', pt: 'Portas' }],
    expectationStars: ['期待度 {stars}', { en: 'Expectation {stars}', pt: 'Expectativa {stars}' }],
    holdHint: ['保留玉: 緑 < 赤 < 金', { en: 'Reserve balls: green < red < gold', pt: 'Bolas de reserva: verde < vermelho < dourado' }],
    consecHint: ['疑似連: ×4で確定', { en: 'Pseudo-consecutive: reaching ×4 guarantees the jackpot', pt: 'Pseudo-consecutivo: chegar a ×4 garante o jackpot' }],
    consecChips: ['×4で確定', { en: '×4 = guaranteed', pt: '×4 = garantido' }],
    bestHint: ['今のステージの最高演出', { en: 'Best effect on this stage', pt: 'Melhor efeito deste estágio' }],
    roundSong: ['♪ Admiring You ♪ 自動反転術式 ♪ 不死身 ♪', { en: 'Admiring You · automatic reverse cursed technique · unkillable', pt: 'Admiring You · técnica reversa automática · imortal' }],
    musicStart: ['音楽、スタート!!', { en: 'Music, start!', pt: 'Música, começa!' }],
    demo: ['デモ中', { en: 'Demo', pt: 'Demonstração' }],
    renchan2: ['{n}連チャン!!', { en: '{n} jackpots in a row!', pt: '{n} jackpots seguidos!' }],
  };

  let lang = 'en';

  // choice: auto | en | pt | es | ja (Japanese only)
  function setLang(choice) {
    if (choice === 'ja' || choice === 'off') {
      lang = null;
      return;
    }
    if (LANGS.includes(choice)) {
      lang = choice;
      return;
    }
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
    const code = nav.slice(0, 2).toLowerCase();
    lang = code === 'ja' ? null : LANGS.includes(code) ? code : 'en';
    if (typeof document !== 'undefined') document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang || 'ja';
  }

  function fill(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined ? vars[k] : ''));
  }

  function t(key, vars) {
    const entry = T[key];
    if (!entry) return { ja: key, tr: '' };
    return { ja: fill(entry[0], vars), tr: lang ? fill(entry[1][lang], vars) : '' };
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // Fill an element with Japanese and, when a language is on, its translation.
  function put(el, key, vars) {
    const { ja, tr } = t(key, vars);
    el.innerHTML = `<span class="ja" lang="ja">${esc(ja)}</span>${tr ? `<span class="tr">${esc(tr)}</span>` : ''}`;
    el.dataset.key = key;
  }

  // The sure-hit effect: the rules poured into the opponent's head, with far
  // more than anyone could use in a fight (ch. 183). What a jackpot does is
  // not among them: Kashimo has to find that out (ch. 186).
  const RULES = [
    ['「坐殺博徒」は実在のパチンコ台『CR私鉄純愛列車 1/239ver.』をモデルにした領域だ', { en: 'Idle Death Gamble is a domain modelled on a real pachinko machine', pt: 'Idle Death Gamble é um domínio baseado numa máquina de pachinko real' }],
    ['図柄を3つ揃えれば大当たり', { en: 'Line up three symbols for the jackpot', pt: 'Alinhe três símbolos para o jackpot' }],
    ['大当たり確率 約1/239 · 確変突入率 約75%', { en: 'Jackpot about 1/239 · increased probability about 75%', pt: 'Jackpot cerca de 1/239 · probabilidade aumentada ~75%' }],
    ['原作は通勤電車を舞台にした恋愛漫画', { en: 'The machine comes from a romance manga set on commuter trains', pt: 'A máquina vem de um mangá de romance em trens urbanos' }],
    ['登場人物は七人: 夕輝・雨矢・夢・空・小百合・涼香・紗夜花', { en: 'Seven characters: Yuki, Aya, Yume, Hiro, Sayuri, Suzuka, Sayaka', pt: 'Sete personagens: Yuki, Aya, Yume, Hiro, Sayuri, Suzuka, Sayaka' }],
    ['演出: 保留玉 · シャッター · 疑似連', { en: 'Effects: reserve balls, shutter doors, pseudo-consecutive', pt: 'Efeitos: bolas de reserva, portas, pseudo-consecutivo' }],
    ['一回以上演出を発生させたらリーチに発展', { en: 'One effect or more develops into riichi', pt: 'Um efeito ou mais vira riichi' }],
    ['緑 < 赤 < 金 · 虹色や4回目はそれだけで大当たりが確定', { en: 'Green < red < gold · rainbow, or the 4th time, guarantees the jackpot', pt: 'Verde < vermelho < dourado · arco-íris, ou a 4ª vez, garante o jackpot' }],
    ['交通系ICカードリーチ ★☆☆ · 座席争奪通勤リーチ ★★☆', { en: 'Transit Card Riichi ★☆☆ · Seat Struggle Riichi ★★☆', pt: 'Riichi do Cartão ★☆☆ · Riichi do Assento ★★☆' }],
    ['うっかり特快便意我慢リーチ ★★☆ · 華金終電リーチ ★★★', { en: 'Potty Emergency Riichi ★★☆ · Final Train Riichi ★★★', pt: 'Riichi do Banheiro ★★☆ · Riichi do Último Trem ★★★' }],
    ['華金終電リーチは期待度80%超え', { en: 'Friday Night Final Train riichi: over 80%', pt: 'Riichi do Último Trem de Sexta: mais de 80%' }],
    ['群予告: 電車以外なら大当たり確定', { en: 'Group notice: anything but trains is guaranteed', pt: 'Aviso em grupo: se não forem trens, é garantido' }],
    ['チャンスアップ: 夢背景 · 天ノ川カットイン', { en: 'Chance up: Yume background, Amanokawa cut-in', pt: 'Chance maior: fundo da Yume, entrada da Amanokawa' }],
    ['確変は次の大当たりまで · 時短は70回転または30回転', { en: 'Increased odds last until the next jackpot · faster spins, 70 or 30', pt: 'A chance aumentada dura até o próximo jackpot · giros rápidos, 70 ou 30' }],
  ];
  function rulesHtml() {
    const lines = RULES.map(([ja, tr], i) => {
      const text = `${esc(ja)}${lang ? ` (${esc(tr[lang])})` : ''}`;
      return i % 5 === 1 ? `<b>${text}</b>` : text;
    });
    return Array.from({ length: 6 }, (_, n) => [...lines.slice(n * 2), ...lines.slice(0, n * 2)].join('　')).join('　');
  }

  setLang('auto');
  window.DomainI18n = { t, put, setLang, rulesHtml, lang: () => lang, LANGS };
})();
