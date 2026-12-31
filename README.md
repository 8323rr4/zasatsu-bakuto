<a href="https://8323rr4.github.io/zasatsu-bakuto/"><img width="100%" alt="Zasatsu Bakuto: o agente trabalha, o domínio se abre, a máquina gira a cada ferramenta e os testes verdes dão o jackpot" src="assets/zasatsu-banner.svg" /></a>

<p align="center">
  <a href="https://8323rr4.github.io/zasatsu-bakuto/"><strong>Site do projeto</strong></a> ·
  <a href="https://8323rr4.github.io/zasatsu-bakuto/#maquina"><strong>Ver a máquina ao vivo</strong></a> ·
  <a href="#comece-em-3-passos"><strong>Instalar</strong></a> ·
  <a href="#as-regras-do-domínio"><strong>Regras</strong></a>
</p>

<p align="center">
  <strong>Português</strong> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/8323rr4/zasatsu-bakuto/actions/workflows/test.yml"><img alt="test" src="https://github.com/8323rr4/zasatsu-bakuto/actions/workflows/test.yml/badge.svg" /></a>
  <img alt="Versão 0.3.0" src="https://img.shields.io/badge/vers%C3%A3o-0.3.0-ffd23f?style=flat-square" />
  <img alt="Node.js 22+" src="https://img.shields.io/badge/node.js-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" />
  <img alt="Electron" src="https://img.shields.io/badge/electron-45-47848F?style=flat-square&logo=electron&logoColor=white" />
  <img alt="Usa os hooks do Claude Code" src="https://img.shields.io/badge/Claude%20Code-hooks-D97757?style=flat-square" />
  <img alt="Eventos 100% locais" src="https://img.shields.io/badge/eventos-100%25%20local-2ea44f?style=flat-square" />
  <img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-blue?style=flat-square" />
</p>

**Seu agente de IA trabalha. Você acompanha pelo canto do olho, numa máquina de pachinko com as regras da Expansão de Domínio do Hakari.**

O Zasatsu Bakuto (坐殺博徒, *Idle Death Gamble*) é uma pequena máquina de pachinko que fica no canto da tela e joga sozinha enquanto o Claude Code trabalha. Cada ferramenta que o agente usa gira os rolos, rodar os testes vira リーチ, testes verdes podem dar o 大当たり, e quando o agente precisa de você a máquina avisa com o nome da conversa. Você para de encarar o terminal e também não esquece mais de voltar.

<table>
  <tr>
    <td align="center" width="20%"><h3>1/239</h3><sub>chance de jackpot a cada ferramenta, como na folha de regras</sub></td>
    <td align="center" width="20%"><h3>4:11</h3><sub>de rodada quando os testes verdes dão o 大当たり</sub></td>
    <td align="center" width="20%"><h3>30+</h3><sub>executores de teste reconhecidos, no Bash e no PowerShell</sub></td>
    <td align="center" width="20%"><h3>0</h3><sub>eventos do agente saindo do seu PC: tudo em 127.0.0.1</sub></td>
    <td align="center" width="20%"><h3>147</h3><sub>testes rodando no Linux, Windows e macOS</sub></td>
  </tr>
</table>

> **Quer ver antes de instalar?** O [site do projeto](https://8323rr4.github.io/zasatsu-bakuto/) roda a máquina de verdade no navegador, tocando a mesma sessão do `ryoiki demo`.

## O que ele faz por você

* **Mostra o que o agente está fazendo, sem você olhar o terminal.** Editar arquivo fecha as portas de シャッター, ler ou rodar comando lança uma bola de reserva, falhar é um golpe e refazer o que falhou desfaz o dano: ×2, ×3, ×4. A linha da conversa diz os arquivos e linhas mudados, o commit, o push ou o PR, os subagentes e, no fim, a última frase do agente.
* **Avisa quando os testes passam ou quebram, sem depender da sorte.** Rodar os testes (`npm test`, `pytest`, `go test`, `cargo test`, `dotnet test`, `mvn`, `gradle` e dezenas de outros) vira リーチ. Teste verde pode dar o jackpot de 4:11; teste vermelho é ハズレ. O resultado real fica sempre na linha (**✓ 12**, **✗ 1/12**) com o nome do teste que quebrou, e um verde que perde o sorteio diz **"Errou, mas os testes passaram"**. Quando um pipe esconde o resultado (`npm test | tail`), a máquina lê o texto; se não der para saber, diz que não sabe.
* **Mostra build, lint e checagem de tipos.** `npm run build`, `tsc`, `eslint`, `cargo clippy`, `go vet` e parecidos deixam **build ✓**, **lint ✗** ou **tsc ✓** na linha.
* **Diz na hora que o agente precisa de você, e por quê.** Permissão, pergunta, plano pronto, limite de uso, erro e Esc são coisas diferentes na tela. A faixa **あなたの番** mostra o que o agente quer fazer, fica por cima até do jackpot e só some quando você responde (se você aprovar um comando longo no próprio terminal, ela some quando ele termina: o Claude Code não avisa antes). Dá para receber também uma notificação do sistema e um aviso de fim de turno.
* **Deixa você agir dali mesmo.** Um clique abre a conversa no app do Claude ou traz a janela do terminal para a frente (Windows e macOS). Se você ligar **Responder permissões na máquina**, ela mostra o pedido inteiro com **Permitir** e **Negar**. Atalhos: **Ctrl+Alt+Z** mostra ou esconde, **Ctrl+Alt+X** vai para quem espera você.
* **Avisa quando um agente pode ter travado.** Conversa trabalhando sem nenhum evento há 5 minutos fica laranja: **sem sinal há N min: comando longo ou travado?** (com notificação do sistema se a máquina estiver discreta ou escondida). Depois de 15 minutos sem nada, a linha para de dizer que está trabalhando. Cada linha mostra também há quanto tempo o turno está rodando (⏱ 4m).
* **Acompanha todas as conversas ao mesmo tempo.** Cada conversa em andamento ganha uma linha com o projeto, o nome, o que está fazendo e a última ação. Quem espera você vem primeiro. A lista cresce e diminui sozinha.
* **Mostra quanto do seu plano você já usou.** Dois gráficos de pizza na máquina: a sessão de 5 horas e a semana, com o tempo que falta para renovar. Cada conversa mostra quanto da janela de contexto já está em uso (**ctx 82%**, vermelho a partir de 80%).
* **Conta o seu dia e a sua semana.** Testes verdes e vermelhos, consertos, commits e **quanto tempo os agentes ficaram esperando você** aparecem na máquina; um clique abre a página de dados, com os últimos 14 dias, os últimos jackpots e as metas. O `ryoiki status` diz o mesmo no terminal. A contagem acontece enquanto o domínio está aberto.
* **Tem metas que valem a pena.** São 15, por trabalho que deu certo: o que quebrou e foi consertado, commit com os testes verdes, dias com testes verdes (sem precisar ser seguidos). Nenhuma premia gastar mais, e descansar não custa nada.
* **Não atrapalha.** O overlay deixa o clique passar e nunca bloqueia nem atrasa o agente (a única exceção é responder permissões na máquina, que vem desligado). Tem **modo discreto** (pequeno, sem som, translúcido) e **silêncio por um tempo**, que acaba sozinho.
* **É fiel ao mangá.** As regras vêm da folha de regras do CR私鉄純愛列車 que o Hakari mostra no capítulo 183 e das lutas dos capítulos 182 a 190. O japonês fica sempre na tela, com tradução embaixo em português ou inglês.

## Como fica na prática

> **Você:** corrige os testes do checkout
>
> **Claude:** lê os arquivos, edita dois deles e roda `npm test`.
>
> **A máquina:** portas fechando, bolas de reserva acendendo, リーチ!!, 華金終電リーチ ★★★… **大当たり.** O domínio quebra, a fanfarra toca e um contador de 4:11 desce na tela. Do outro lado, a linha da conversa `docs` fica azul: **あなたの番, esperando você.**

Você soube que os testes passaram e que outra conversa precisava de você sem abrir nenhuma janela.

| O que aparece na máquina | O que significa |
|---|---|
| Rolos girando, portas de シャッター, bolas de reserva 保留 | O agente está trabalhando |
| **リーチ** | O agente está rodando seus testes agora |
| **大当たり** | Os testes passaram e o sorteio deu certo |
| **ハズレ** | Os testes falharam, ou passaram e o sorteio não deu (o letreiro diz qual) |
| **✓ 12 / ✗ 1/12** na linha | O resultado real dos últimos testes daquela conversa |
| **build ✓ / lint ✗ / tsc ✓** na linha | O último build, lint ou checagem de tipos |
| **ctx 82%** na linha | Quanto da janela de contexto da conversa está em uso |
| Linha laranja, **sem sinal há N min** | O agente está num comando longo ou travou |
| **×2 / ×3 / ×4** | O agente refez o que tinha falhado |
| **あなたの番 · nome** | O agente está esperando você; a faixa diz o motivo e o que ele quer fazer |
| **呪力切れ** / **術式不発** | Parou no limite de uso / por erro da API ou conta desconectada |
| O domínio fecha | Todas as conversas terminaram a vez |
| Dois gráficos de pizza: Sessão e Semana | Quanto do seu plano já foi usado (vem do Claude Code no terminal) |

## Comece em 3 passos

Você precisa do [Node.js](https://nodejs.org) 22.12 ou mais novo e do [Claude Code](https://claude.com/claude-code).

### 1. Instale

```bash
npm install -g https://github.com/8323rr4/zasatsu-bakuto/archive/refs/heads/main.tar.gz
```

Cria o comando `ryoiki`. Para atualizar, rode de novo. Se preferir o código: `git clone`, `npm install` e `npm link`.

### 2. Ligue no Claude Code

```bash
ryoiki install
```

Adiciona os hooks e a linha de status em `~/.claude/settings.json` e guarda um backup. Se você já tinha uma linha de status, ela continua aparecendo igual; o Zasatsu só lê o uso do plano por trás dela e devolve a sua no `ryoiki uninstall`. Para ligar só num projeto, use `ryoiki install --settings .claude/settings.json`. Os eventos ligados dependem da sua versão do Claude Code, para uma versão antiga não abrir com aviso de evento desconhecido.

### 3. Abra o domínio

```bash
ryoiki tenkai
```

**領域展開.** Na primeira vez ele baixa o Electron (uns 110 MB). A máquina aparece no canto da tela e um ícone surge na bandeja. Abra uma conversa nova no Claude Code e trabalhe normalmente: a máquina acorda no seu primeiro prompt. Para ver tudo funcionando antes, rode `ryoiki demo`.

| Comando | No mangá | O que faz |
|---|---|---|
| `ryoiki tenkai` | **領域展開** Expansão de Domínio | Abre o domínio: overlay e ícone na bandeja |
| `ryoiki kaijo` | **領域解除** Desfazer o domínio | Fecha o domínio |
| `ryoiki install` | | Liga os hooks do Claude Code (só os deste projeto) |
| `ryoiki doctor` | | Acha o que está errado, conserta e abre o domínio |
| `ryoiki demo` | | Toca uma sessão de exemplo |
| `ryoiki guide` | **遊び方** Como jogar | Abre o guia com glossário |
| `ryoiki settings` | | Abre as configurações |
| `ryoiki data` | **データ** Dados | Abre a semana, os últimos jackpots e as metas |
| `ryoiki status` | | Diz se o domínio está aberto, se falta algo, e resume o dia |
| `ryoiki serve` | | Só o servidor, para o OBS |
| `ryoiki uninstall` | | Tira os hooks e a abertura com o Windows (`--all` apaga também seus dados) |

Os comandos falam português ou inglês, conforme o computador.

## Para ir além

### Configurações

Clique com o botão direito no ícone da bandeja → **Configurações…** (ou dois cliques nele), ou rode `ryoiki settings`. As mudanças valem na hora e ficam salvas em `~/.zasatsu-bakuto/config.json`. O placar e o modo da máquina ficam em `~/.zasatsu-bakuto/machine.json`.

* **Modo discreto:** máquina mini, sem som, nada em tela cheia e um pouco transparente. Desligou, tudo volta como estava.
* **Máquinas:** **Uma para todas** (padrão), em que toda conversa gira a mesma máquina e o placar fica salvo, ou **Uma por conversa**, em que cada conversa tem a sua e a tela segue a última em que você escreveu.
* **Linhas de conversa:** uma linha por conversa em andamento, até 1, 2 ou 3, ou **Ilimitado** (padrão), que cresce até a borda da tela e mostra "mais N conversas" no que não couber.
* **Quando chamar você:** notificação do sistema só com a máquina discreta ou escondida (padrão) ou sempre; aviso de fim de turno para turnos longos (padrão), todos ou nenhum; silêncio por 30 minutos, 1 ou 2 horas; e **Responder permissões na máquina**.
* **Responder permissões na máquina** (desligado por padrão): o hook de permissão espera seu clique por até 30 segundos e depois o Claude Code pergunta como sempre. Só aparece quando o pedido cabe inteiro na tela. Ligar muda só o hook de permissão deste projeto em `settings.json`.
* **Atalhos, tela e início:** Ctrl+Alt+Z e Ctrl+Alt+X, em qual monitor a máquina fica (bandeja) e abrir com o Windows.
* **Na tela:** formato (**Normal**, **Compacto** ou **Mini**), tamanho, canto, opacidade, **sempre na frente** das outras janelas (ligado por padrão: fica acima das janelas e volta para a frente sozinha se outra cobrir, mas nunca por cima da barra de tarefas, do menu Iniciar ou dos ícones da bandeja) e escurecer quando parada.
* **O que aparece:** Expansão de Domínio e jackpot em tela cheia, só na máquina ou desligados; movimento; e cada parte da máquina.
* **Som:** silenciar tudo, volume, sons da máquina, locutor japonês e música.
* **Idioma:** o japonês fica na tela, com tradução embaixo em português ou inglês, conforme o computador, ou só japonês.

O menu da bandeja tem os atalhos mais usados na mesma ordem.

### Uso do plano

A linha de status do Claude Code recebe o uso do seu plano, e a máquina mostra em dois gráficos de pizza: **Sessão (5 h)** e **Semana**, com quanto já foi usado e quando renova. A cor vai de verde para dourado (60%) e vermelho (85%). Só aparece em planos com limite (Pro, Max, Team); com chave de API, a linha fica escondida. **Esses números vêm da linha de status, que o Claude Code do terminal roda e o app desktop não.** O `ryoiki status` diz quando a linha de status foi chamada pela última vez. Para esconder, desligue **Uso do plano** em Configurações → O que aparece.

### Som e movimento

Os sons são os de um salão de pachinko, criados do zero para este projeto: o **キュイン** subindo num efeito dourado ou arco-íris, a fanfarra do jackpot, a batida da porta de シャッター. Nada é gravação de máquina real nem da obra. Cada modo tem o seu som (sinos no 確変), e os 4:11 tocam uma **música inteira composta para este projeto**, que termina junto com a rodada e abaixa depois de meio minuto. O que se repete recua: quanto mais giros no último minuto, mais baixos eles ficam, e a batida de um リーチ longo some aos poucos. O **locutor japonês** anuncia リーチ!, 大当たり! e 確定! com uma voz japonesa instalada no computador (no Windows: Configurações → Hora e idioma → Fala → Adicionar vozes → Japonês).

A **Expansão de Domínio inteligente** (padrão) abre em tela cheia na primeira vez e depois de 10 minutos parado; nas outras vezes, só na máquina. Se o sistema pede menos movimento, os efeitos ficam na máquina e nada treme ou pisca forte.

### Suas artes e músicas

O app não traz imagens nem músicas da obra. Se você tem arquivos que quer usar, coloque em `~/.zasatsu-bakuto/custom/` (ou defina `ZASATSU_CUSTOM_DIR`). Eles ficam só na sua máquina, e você é responsável por ter os direitos sobre eles.

<details>
<summary><strong>Nomes dos arquivos</strong></summary>

Vale `.png .jpg .webp .gif` para imagens e `.mp3 .ogg .wav .m4a` para áudio.

| Nome do arquivo | Usado para |
|---|---|
| `round.mp3` | Toca no lugar da música do app, do jackpot até o fim da rodada de 4:11 (e repete se for mais curto) |
| `intro.png` | Arte de fundo atrás do 坐殺博徒 |
| `jackpot.png` | Arte na tela do jackpot |
| `reel-1.png` … `reel-7.png` | Arte de cada número dos rolos |
| `expand`, `riichi`, `kyuin`, `door`, `ball`, `consec`, `kakutei`, `jackpot`, `miss`, `heal`, `shatter`, `rewind` | Troca o som embutido daquele evento |

</details>

### Para quem faz live

Rode `ryoiki serve` e adicione `http://127.0.0.1:4111/` como browser source no OBS, com fundo transparente.

<details>
<summary><strong>Opções da browser source</strong></summary>

| Opção | O que faz |
|---|---|
| `?pos=br\|bl\|tr\|tl` | Canto (padrão `br`) |
| `?scale=1.5` | Tamanho |
| `?layout=normal\|compact\|mini` | Formato |
| `?lines=0\|1\|2\|3\|all` | Linhas de conversa |
| `?intro=full\|compact\|off`, `?jackpot=full\|compact\|off` | Sobrescrevem as configurações para essa source |
| `?opacity=0.8` | Opacidade |
| `?lang=pt\|en\|ja` | Idioma da tradução |
| `?mute` | Sem som |
| `?preview` | Fundo escuro e botão de demo, para testar num navegador comum |

</details>

### Outras IAs

O Claude Code vem pronto, mas a máquina não depende dele: ela escuta uma API local, e **qualquer agente que consiga fazer uma requisição HTTP quando algo acontece** pode jogar. Codex CLI, Gemini CLI, Cursor, GitHub Copilot e Aider ainda não têm adaptador pronto, mas dá para ligar qualquer um deles pela API se a ferramenta tiver hooks, scripts de evento ou notificações.

<details>
<summary><strong>Como ligar outra IA</strong></summary>

Mande um JSON por `POST` para `http://127.0.0.1:4111/event` a cada evento do agente, no formato dos hooks do Claude Code:

| `hook_event_name` | Quando mandar | Na máquina |
|---|---|---|
| `UserPromptSubmit` | Você mandou um pedido ao agente | Abre a Expansão de Domínio |
| `PreToolUse` | O agente vai usar uma ferramenta | Gira; comando de teste entra em リーチ |
| `PostToolUse` | A ferramenta terminou | Efeito de aviso; se for teste, o resultado decide |
| `PostToolUseFailure` | A ferramenta falhou | 疑似連 (×2, ×3, ×4) |
| `PermissionRequest` ou `Notification` | O agente precisa de você | あなたの番 |
| `Stop` | O agente terminou a vez | O domínio fecha |

Campos usados: `session_id`, `cwd` (nome do projeto), `prompt` (título), `tool_name`, `tool_input.command` e `tool_response.stdout` (resumos como `12 passed` ou `1 failed`).

```bash
curl -X POST http://127.0.0.1:4111/event -H "Content-Type: application/json" \
  -d '{"hook_event_name":"PostToolUse","session_id":"meu-agente","cwd":"/projetos/app","tool_name":"Bash","tool_input":{"command":"npm test"},"tool_response":{"stdout":"12 passed"}}'
```

```powershell
$evento = @{ hook_event_name = 'Notification'; session_id = 'meu-agente'; cwd = 'C:\projetos\app' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4111/event -ContentType 'application/json' -Body $evento
```

Um adaptador é só um script que traduz os eventos da sua IA para esse JSON. Se fizer um, abra um pull request.

</details>

## As regras do domínio

Os eventos do agente são a luta. Cada regra vem da folha de regras que o Hakari mostra no capítulo 183 (*CR私鉄純愛列車*) ou das lutas dos capítulos 182 a 190.

| Regra do domínio (fonte) | O que dispara |
|---|---|
| **領域展開**, o acerto garantido transfere as regras (cap. 182, 187) | Você manda um prompt, ou o agente age sem domínio aberto |
| Cada giro sorteia o jackpot em **約1/239** (folha de regras) | Cada ferramenta que termina |
| Avisos 予告演出: portas de **シャッター** e bolas **保留玉** (folha de regras) | Edit/Write abrem as portas; as outras ferramentas, as bolas |
| **疑似連** refaz a sequência e desfaz o dano, ×2, ×3, ×4, e falha muito fora do 確変 (cap. 187) | O agente refaz o que tinha falhado |
| Cores **緑 < 赤 < 金**; **虹色 ou o ×4 confirmam o jackpot** (folha de regras) | A cor de cada efeito |
| **リーチ** só depois de um efeito, com 4 cenários: 交通系IC ★☆☆, 座席争奪 ★★☆, うっかり特快 ★★☆, 華金終電 ★★★ (folha de regras, cap. 183) | Testes, build ou checagem rodando, uma prévia que evolui, ou um sorteio de 1/239 ganho |
| チャンスアップ: 夢背景, 天ノ川カットイン, 群予告 (folha de regras) | Durante a リーチ, mais quando vai dar certo |
| **ハズレ** volta o cenário ao começo (cap. 183) | Testes vermelhos, ou cenário que falha. Se o jackpot já estava **確定**, fica para o próximo verde |
| **大当たり**: o domínio some e vêm **4:11** de energia amaldiçoada infinita, a duração de *Admiring You*, com técnica reversa automática (cap. 186 a 189) | Testes verdes com cenário vencedor |
| Trinca ímpar → **確変** até o próximo jackpot; par → **時短** por 70 ou 30 giros; **確変突入率 約75%**; às vezes **潜伏確変** (folha de regras, cap. 187, 189) | Todo jackpot; o selo do modo mostra a chance da vez |
| **連チャン**: jackpots seguidos sem voltar à chance normal | Conta entre um turno e outro: parar de trabalhar não zera |
| **領域解除** | Todas as conversas terminam a vez sem jackpot |

<details>
<summary><strong>Onde as fontes não dizem nada</strong></summary>

* Os números 3 (Yume, 夢) e 4 (Hiro, 空) trazem os personagens do capítulo 183; os outros números ficam com o resto do elenco de *Private Pure Love Train*.
* A probabilidade aumentada é 1/24; o 疑似連 falha metade das vezes fora dela (10% dentro); o 潜伏確変 vem em 25% dos jackpots pares. O mangá não dá esses números.
* A folha de regras diz "4回目", e o pachinko conta o 疑似連 a partir do ×2, então a máquina confirma no ×4.
* A história do Seat Struggle Riichi nunca foi mostrada, então a cena é inventada. O desenho e as falas curtas das outras três também são nossos; do mangá vem o que acontece em cada uma.
* A expansão de domínio do Hakari ainda não foi animada (até dezembro de 2026): ritmo, cores e sons são interpretação deste projeto a partir do mangá.
* Quanto cada cor de prévia evolui para リーチ (3%, 12%, 40%) é decisão nossa; o mangá só diz que é preciso uma ou mais prévias.
* Ligar eventos do agente a eventos da luta (testes = リーチ, falhas = 疑似連) é escolha deste projeto.
* O resultado dos testes vem do próprio hook: Bash que falha é vermelho, e resumos como `12 passed`, `1 failed` ou `test result: ok` decidem o resto.

</details>

## Como funciona por dentro

<img width="100%" alt="Como funciona por dentro: o hook avisa, o evento vira sinal, a máquina decide e o giro aparece na tela" src="assets/zasatsu-dominio.svg" />

| Peça | O que faz |
|---|---|
| **`ryoiki`** (`bin/ryoiki.js`) | A linha de comando: `tenkai`, `kaijo`, `install`, `demo`, `guide`, `settings`, `status`, `serve` |
| **Hook** (`src/hook.js`) | Repassa cada evento do Claude Code e sai na hora, sempre com código 0. Só espera se você ligar a resposta de permissões na máquina |
| **Classificador** (`src/classify.js`) | Transforma o evento bruto num sinal (`tool-done`, `test-start`, `attention`…) e lê o resultado dos testes |
| **Jogo** (`src/game.js`) | As regras do Hakari: sorteio de 1/239, efeitos, リーチ, jackpot, 確変 e 時短 |
| **Máquinas** (`src/machine.js`, `src/each.js`) | Uma máquina para todas as conversas, ou uma por conversa |
| **Leitura** (`src/commands.js`, `src/results.js`, `src/reading.js`) | Entende a linha de comando, o resultado de testes e builds, o erro, o commit e a última frase |
| **Conversas** (`src/sessions.js`, `src/links.js`, `src/terminal.js`) | As linhas de conversa (estado, tempo de turno, silêncio, últimos resultados, contexto) e o link de cada uma para o app do Claude |
| **Dia e metas** (`src/daily.js`, `src/feats.js`) | Turnos, testes, consertos e tempo esperando você, por dia, e as metas (`GET /stats`) |
| **Servidor** (`src/server.js`) | Recebe os eventos, guarda o placar e transmite tudo para as telas |
| **Overlay** (`public/`) | A máquina na tela, em HTML, CSS e JS puros, com o guia e as configurações; `public/lines.js` monta os selos de resultado real |
| **Desktop** (`src/electron-main.js`) | A janela transparente que deixa o clique passar, e o ícone na bandeja |

Nada sai do seu PC: tudo roda em `127.0.0.1`, sem telemetria nem conta. O servidor recusa páginas de outros sites e nomes de host que não sejam `127.0.0.1` ou `localhost`, então um site não consegue ler o que a máquina mostra. As fontes vêm junto, então nem a tela chama a internet; só a primeira abertura baixa o Electron. Na pasta `~/.zasatsu-bakuto` ficam suas configurações, o placar, as metas e os totais por dia (cinco semanas): números, sem o texto das conversas. Para os links, o app lê só o ID de cada conversa nos arquivos do app do Claude; para o contexto em uso, só a contagem de tokens no fim do arquivo da própria conversa. Para trazer um terminal à frente, guarda na memória o número do processo da janela.

Para conferir a instalação a qualquer momento:

```bash
ryoiki doctor
```

## Estrutura do repositório

```
zasatsu-bakuto/
├── bin/ryoiki.js          # Linha de comando
├── src/                   # Hook, classificador, jogo, máquinas, servidor e app desktop
├── public/                # Overlay, guia, dados, configurações, fontes e ícone
├── scripts/               # Gera o ícone e a máquina do site
├── assets/                # Animações do README
├── docs/                  # Site do projeto (GitHub Pages), ícone e prompt das animações
└── test/                  # Suíte de testes (node:test)
```

## Desenvolvimento

```bash
npm install
npm test            # node:test, sem dependências extras
npm run serve       # depois abra http://127.0.0.1:4111/?preview
npm start           # overlay Electron
npm run icon        # gera o ícone de novo a partir de public/icon-render.js
npm run fonts       # refaz as fontes embutidas depois de mudar textos em japonês
npm run page        # copia o overlay de public/ para a máquina do site (docs/maquina/)
```

Para investigar um som que tocou quando não devia, rode com `ZASATSU_SOUND_LOG=1`: cada som vai para `~/.zasatsu-bakuto/sound-log.json`. O CI roda os testes no Linux, no Windows e no macOS. As mudanças de cada versão estão no [CHANGELOG](CHANGELOG.md).

## Próximos passos

* Pacotes de tema: rolos, sons e tela do jackpot trocáveis
* Adaptadores para Codex CLI, Gemini CLI, Cursor e Aider
* Pacote no npm, para instalar pelo nome

## Créditos

**Criador:** Tiago Cardoso Bezerra | [8323rr4](https://github.com/8323rr4)

Batizado em homenagem à Expansão de Domínio de Kinji Hakari em Jujutsu Kaisen, o feiticeiro que transformou uma máquina de pachinko em técnica de combate e confia a vitória à sorte.

## Agradecimentos

* Minha esposa **Júlia** e meus filhos **Arthur** e **Aurora**, o porto seguro onde encontro paz, inspiração e a leveza de que preciso todos os dias.
* **Bruna Cardoso Bezerra** | [brunacbezerra](https://github.com/brunacbezerra), por me ensinar tudo o que sei sobre o Claude Code.
* **Você**, por usar o Zasatsu Bakuto!

## Aviso

Projeto de fã, sem vínculo com Jujutsu Kaisen, Gege Akutami, Shueisha ou MAPPA, nem com a Anthropic (Claude e Claude Code são marcas da Anthropic). Não inclui nenhuma arte ou música oficial: as cenas, o ícone e a música foram feitos para este projeto, assim como os sons (`npm run sounds` gera todos de novo, a partir de `scripts/sounds/`). As fontes Dela Gothic One e Yuji Boku têm licença aberta (OFL, em `public/fonts/OFL.txt`). Arquivos que você adicionar à pasta `custom` ficam só na sua máquina, e você é responsável por ter os direitos sobre eles.

## Licença

MIT License, veja [LICENSE](LICENSE) para detalhes.

---

<p align="center"><strong>Zasatsu Bakuto</strong>, seu agente trabalha. você joga.</p>

```
                  ▒███░
                 ▒█████   ▒██▒                                        ░▒
                 ▒█████  █████▒                                     ░▒▒▒▒▒
                 █████▒ ▒█████░                                    ░▒▒▒▒▒▒▒
                 █████▒ ██████                               ▒    ░▒▒▒▒▒▒▒▒▒
           ░███▒▒█████  █████▒                             ▒██░   ░▒▒▒▒▒▒▒▒░
           █████▒█████ ▒█████                            ░█████    ░░▒▒▒▒░░
           ██████████▒ █████▒ ░                        ░████████
          ░██████████▒▒█████░                         ███████████▒░
          ▒██████████▒▒█████       ░░░░ ░           ▒█████████████████░
          █████▒█████▒██████ ░ ░          ░     ░  █████████████████▒░
          █████░█████▒█████▒ ░  ▒▒███████░ ░  ░░  ███████▒▒███████▒
          █████▒█████▒█████▒ ░ ▒██████████ ░░░░ ▒██████████▒▒████░
          █████▒█████▒█████░  ▒███████████  ░  ▒█████▒██████▒▒█░
          ▒████▒█████▒█████  ▒█████░ ▒███▒  ░▒████████▒████████░
          ░████▒█████▒█████ ▒█████░  ▒██░▒███████████▒██████████
           ████▒███████▒███▒█████░  ░█▒ ████████▒▒██████████████
           ▒█████▒▒███▒▒██▒█▒███░ ░██ ▒██████▒▒▒░█████████▒░████
           ██████▒████▒██▒▒▒███▒ ██▒ ██████▒ ░█████▒███▒▒█▒▒████
          ▒███████████████▒▒██▒▒██▒ ██████░  ████▒█▒█▒█▒██▒█████
          █████████████████████████ ████▒ ░ ████▒████▒████▒█████
          ░███████████████████████▒  ░░  ░ ▒████▒████▒████▒█████
           ██████████▒████████▒▒░  ░░  ░░ ░████▒█████▒████▒█████
          ▒███████████▒██▒░░      ░  ░ ░  █████▒████▒█████▒████▒
          ██████████▒▒▒▒               ░ ▒████▒▒████▒█████▒████░
         ░██████████████ ░            ░ ░█████░█████▒████▒█████
         ▒█████████████░                █████▒▒██████████▒█████
         ██████████████                ▒█████ █████▒█████▒████▒
        ░█████████████▒                █████░▒█████▒█████▒████
        ▒█▒░   ░░▒████░                ▒███▒ █████▒██████ ▒▒▒░
                    ██                   ░  ░█████▒█████░
           ░░░░░░                           ██████▒█████
         ░▒▒▒▒▒▒▒░                          ▒████▒ ▒██▒
         ▒▒▒▒▒▒▒▒▒░                          ░▒▒
        ░▒▒▒▒▒▒▒▒▒░
        ▒▒▒▒▒▒▒▒▒▒
           ▒▒▒▒▒▒░
```
