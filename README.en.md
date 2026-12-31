<a href="https://8323rr4.github.io/zasatsu-bakuto/"><img width="100%" alt="Zasatsu Bakuto: the agent works, the domain opens, the machine spins with every tool and green tests hit the jackpot" src="assets/zasatsu-banner.svg" /></a>

<p align="center">
  <a href="https://8323rr4.github.io/zasatsu-bakuto/"><strong>Project site</strong></a> ·
  <a href="https://8323rr4.github.io/zasatsu-bakuto/#maquina"><strong>See the machine live</strong></a> ·
  <a href="#get-started-in-3-steps"><strong>Install</strong></a> ·
  <a href="#the-rules-of-the-domain"><strong>Rules</strong></a>
</p>

<p align="center">
  <a href="README.md">Português</a> · <strong>English</strong>
</p>

<p align="center">
  <a href="https://github.com/8323rr4/zasatsu-bakuto/actions/workflows/test.yml"><img alt="test" src="https://github.com/8323rr4/zasatsu-bakuto/actions/workflows/test.yml/badge.svg" /></a>
  <img alt="Version 0.3.0" src="https://img.shields.io/badge/version-0.3.0-ffd23f?style=flat-square" />
  <img alt="Node.js 22+" src="https://img.shields.io/badge/node.js-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" />
  <img alt="Electron" src="https://img.shields.io/badge/electron-45-47848F?style=flat-square&logo=electron&logoColor=white" />
  <img alt="Uses Claude Code hooks" src="https://img.shields.io/badge/Claude%20Code-hooks-D97757?style=flat-square" />
  <img alt="100% local events" src="https://img.shields.io/badge/events-100%25%20local-2ea44f?style=flat-square" />
  <img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" />
</p>

**Your AI agent works. You follow along from the corner of your eye, on a pachinko machine with the rules of Hakari's Domain Expansion.**

Zasatsu Bakuto (坐殺博徒, *Idle Death Gamble*) is a small pachinko machine that sits in the corner of your screen and plays by itself while Claude Code works. Every tool the agent uses spins the reels, running the tests becomes a リーチ, green tests can hit the 大当たり, and when the agent needs you the machine tells you, with the conversation's name. You stop staring at the terminal, and you stop forgetting to come back.

<table>
  <tr>
    <td align="center" width="20%"><h3>1/239</h3><sub>jackpot odds on every tool call, as on the rule sheet</sub></td>
    <td align="center" width="20%"><h3>4:11</h3><sub>round when green tests hit the 大当たり</sub></td>
    <td align="center" width="20%"><h3>30+</h3><sub>test runners recognized, in Bash and PowerShell</sub></td>
    <td align="center" width="20%"><h3>0</h3><sub>agent events leaving your PC: everything on 127.0.0.1</sub></td>
    <td align="center" width="20%"><h3>147</h3><sub>tests running on Linux, Windows and macOS</sub></td>
  </tr>
</table>

> **Want to see it before installing?** The [project site](https://8323rr4.github.io/zasatsu-bakuto/) runs the real machine in your browser, playing the same session as `ryoiki demo`. The site is in Portuguese.

## What it does for you

* **Shows what the agent is doing, without you watching the terminal.** Editing a file closes the シャッター doors, reading or running a command throws a reserve ball, a failure is a blow, and doing again what failed undoes the damage: ×2, ×3, ×4. The conversation line tells the files and lines changed, the commit, push or PR, the subagents and, at the end, the agent's last sentence.
* **Tells you when tests pass or break, without leaving it to luck.** Running the tests (`npm test`, `pytest`, `go test`, `cargo test`, `dotnet test`, `mvn`, `gradle` and dozens more) becomes a リーチ. Green tests can hit the 4:11 jackpot; red tests are a ハズレ. The real result always stays on the line (**✓ 12**, **✗ 1/12**) with the name of the test that broke, and green tests that lose the draw say **"Miss, but the tests passed"**. When a pipe hides the result (`npm test | tail`), the machine reads the text; when nobody can tell, it says so.
* **Shows builds, linters and type checks.** `npm run build`, `tsc`, `eslint`, `cargo clippy`, `go vet` and the like leave **build ✓**, **lint ✗** or **tsc ✓** on the line.
* **Tells you at once that the agent needs you, and why.** Permission, question, plan ready, usage limit, error and Esc are different things on screen. The **あなたの番** bar shows what the agent wants to do, stays above even the jackpot and only goes when you answer (approve a long command in the terminal itself and it goes when that command ends: Claude Code does not say so sooner). A system notification and an end-of-turn notice are there too if you want them.
* **Lets you act from there.** A click opens the conversation in the Claude app or brings its terminal window forward (Windows and macOS). If you switch on **Answer permissions on the machine**, it shows the whole request with **Allow** and **Deny**. Shortcuts: **Ctrl+Alt+Z** shows or hides it, **Ctrl+Alt+X** goes to whoever waits for you.
* **Warns when an agent may be stuck.** A conversation working with no event for 5 minutes turns orange: **silent for N min: long command or stuck?** (with a system notification if the machine is discreet or hidden). After 15 minutes with nothing, the line stops saying it is working. Each line also shows how long its turn has run (⏱ 4m).
* **Follows every conversation at once.** Each conversation in progress gets a line with its project, name, what it is doing and its last action. Whoever waits for you comes first. The list grows and shrinks by itself.
* **Shows how much of your plan you have used.** Two pies on the machine: the 5-hour session and the week, with the time left until each resets. Each conversation shows how much of its context window is in use (**ctx 82%**, red from 80%).
* **Counts your day and your week.** Green and red tests, fixes, commits and **how long the agents sat waiting for you** show on the machine; a click opens the data page, with the last 14 days, the last jackpots and the goals. `ryoiki status` says the same in the terminal. Counting happens while the domain is open.
* **Has goals worth having.** There are 15, for work that came out right: what broke and was fixed, commits with the tests green, days with green tests (not in a row). None rewards using more, and resting costs nothing.
* **Stays out of your way.** The overlay lets clicks through and never blocks or slows the agent (the one exception is answering permissions on the machine, which is off by default). It has a **discreet mode** (small, silent, translucent) and a **quiet for a while** that ends by itself.
* **Is faithful to the manga.** The rules come from the CR私鉄純愛列車 rule sheet Hakari shows in chapter 183 and the fights in chapters 182 to 190. Japanese always stays on screen, with a translation underneath in English or Portuguese.

## What it looks like

> **You:** fix the checkout tests
>
> **Claude:** reads the files, edits two of them and runs `npm test`.
>
> **The machine:** doors closing, reserve balls lighting up, リーチ!!, 華金終電リーチ ★★★… **大当たり.** The domain shatters, the fanfare plays and a 4:11 countdown runs on screen. Meanwhile the `docs` conversation's line turns blue: **あなたの番, waiting for you.**

You knew the tests passed and that another conversation needed you, without opening a single window.

| On the machine | It means |
|---|---|
| Spinning reels, シャッター doors, 保留 reserve balls | The agent is working |
| **リーチ** | The agent is running your tests right now |
| **大当たり** | The tests passed and the draw won |
| **ハズレ** | The tests failed, or passed and lost the draw (the banner says which) |
| **✓ 12 / ✗ 1/12** on a line | The real result of that conversation's last tests |
| **build ✓ / lint ✗ / tsc ✓** on a line | The last build, lint or type check |
| **ctx 82%** on a line | How much of the conversation's context window is in use |
| Orange line, **silent for N min** | The agent is in a long command, or stuck |
| **×2 / ×3 / ×4** | The agent did again what had failed |
| **あなたの番 · name** | The agent is waiting for you; the bar says why and what it wants to do |
| **呪力切れ** / **術式不発** | Stopped at the usage limit / by an API error or a signed-out account |
| The domain closes | Every conversation finished its turn |
| Two pies: Session and Week | How much of your plan is used (comes from Claude Code in a terminal) |

## Get started in 3 steps

You need [Node.js](https://nodejs.org) 22.12 or newer and [Claude Code](https://claude.com/claude-code).

### 1. Install

```bash
npm install -g https://github.com/8323rr4/zasatsu-bakuto/archive/refs/heads/main.tar.gz
```

This creates the `ryoiki` command. Run it again to update. If you would rather have the source: `git clone`, `npm install` and `npm link`.

### 2. Connect it to Claude Code

```bash
ryoiki install
```

Adds the hooks and the status line to `~/.claude/settings.json` and keeps a backup. If you already had a status line, it keeps showing as before; Zasatsu only reads the plan usage behind it and gives yours back on `ryoiki uninstall`. To connect a single project instead, use `ryoiki install --settings .claude/settings.json`. Which events are connected depends on your Claude Code version, so an older one does not open with a warning about unknown events.

### 3. Open the domain

```bash
ryoiki tenkai
```

**領域展開.** The first time, it downloads Electron (about 110 MB). The machine appears in the corner of the screen and an icon shows up in the tray. Start a new Claude Code conversation and work as usual: the machine wakes up on your first prompt. To see everything working first, run `ryoiki demo`.

| Command | In the manga | What it does |
|---|---|---|
| `ryoiki tenkai` | **領域展開** Domain Expansion | Opens the domain: overlay and tray icon |
| `ryoiki kaijo` | **領域解除** Dispelling the domain | Closes the domain |
| `ryoiki install` | | Adds the Claude Code hooks (only this project's) |
| `ryoiki doctor` | | Finds what is wrong, repairs it and opens the domain |
| `ryoiki demo` | | Plays a scripted session |
| `ryoiki guide` | **遊び方** How to play | Opens the guide and glossary |
| `ryoiki settings` | | Opens the settings |
| `ryoiki data` | **データ** Data | Opens the week, the last jackpots and the goals |
| `ryoiki status` | | Tells you whether the domain is open, whether anything is missing, and sums up the day |
| `ryoiki serve` | | Server only, for OBS |
| `ryoiki uninstall` | | Removes the hooks and the Windows start-up entry (`--all` deletes your data too) |

The commands speak English or Portuguese, following your computer.

## Going further

### Settings

Right-click the tray icon → **Settings…** (or double-click it), or run `ryoiki settings`. Changes apply right away and are saved in `~/.zasatsu-bakuto/config.json`. The machine's totals and mode are kept in `~/.zasatsu-bakuto/machine.json`.

* **Discreet mode:** mini machine, no sound, nothing full screen, a little translucent. Switch it off and everything comes back as it was.
* **Machines:** **One for all** (default), where every conversation spins the same machine and the totals are saved, or **One per conversation**, where each has its own and the screen follows the one you last wrote to.
* **Conversation lines:** one line per conversation in progress, up to 1, 2 or 3, or **Unlimited** (default), which grows up to the edge of the screen and shows "N more conversations" for the rest.
* **When to call you:** system notifications only while the machine is discreet or hidden (default) or always; an end-of-turn notice for long turns (default), every turn or none; quiet for 30 minutes, 1 or 2 hours; and **Answer permissions on the machine**.
* **Answer permissions on the machine** (off by default): the permission hook waits for your click for up to 30 seconds, then Claude Code asks as usual. It only shows when the request fits whole on screen. Switching it on changes only this project's permission hook in `settings.json`.
* **Shortcuts, screen and start-up:** Ctrl+Alt+Z and Ctrl+Alt+X, which monitor the machine is on (tray) and opening with Windows.
* **On screen:** layout (**Normal**, **Compact** or **Mini**), size, corner, opacity, **always on top** of other windows (on by default: it stays above windows and comes back to the front if one covers it, but never over the taskbar, the Start menu or the tray icons) and dimming when idle.
* **What appears:** Domain Expansion and jackpot full screen, on the machine only or off; motion; and each part of the machine.
* **Sound:** mute everything, volume, machine sounds, Japanese announcer and music.
* **Language:** Japanese stays on screen, with a translation underneath in English or Portuguese, following your computer, or Japanese only.

The tray menu has the most used shortcuts in the same order.

### Plan usage

Claude Code's status line receives your plan usage, and the machine shows it as two pies: **Session (5 h)** and **Week**, with how much is used and when it resets. The colour goes from green to gold (60%) and red (85%). It only shows on plans with limits (Pro, Max, Team); with an API key the row stays hidden. **These numbers come from the status line, which Claude Code in a terminal runs and the desktop app does not.** `ryoiki status` tells you when the status line last ran. To hide it, switch off **Plan usage** in Settings → What appears.

### Sound and motion

The sounds are those of a pachinko parlour, made from scratch for this project: the rising **キュイン** on a gold or rainbow effect, the jackpot fanfare, the clank of the シャッター door. Nothing is a recording of a real machine or of the series. Each mode sounds different (bells in 確変), and the 4:11 round plays **a whole song composed for this project**, which ends with the round and drops to the background after half a minute. What repeats steps back: the more spins in the last minute, the softer they are, and the heartbeat of a long リーチ fades away. The **Japanese announcer** calls out リーチ!, 大当たり! and 確定! with a Japanese voice installed on the computer (on Windows: Settings → Time & language → Speech → Add voices → Japanese).

The **smart Domain Expansion** (default) opens full screen the first time and after 10 quiet minutes; otherwise it plays on the machine. If your system asks for less motion, effects stay on the machine and nothing shakes or flashes hard.

### Your own art and music

The app ships no images or music from the series. If you own files you want to use, put them in `~/.zasatsu-bakuto/custom/` (or set `ZASATSU_CUSTOM_DIR`). They stay on your machine, and you are responsible for having the rights to them.

<details>
<summary><strong>File names</strong></summary>

Any of `.png .jpg .webp .gif` for images and `.mp3 .ogg .wav .m4a` for audio.

| File name | Used for |
|---|---|
| `round.mp3` | Plays instead of the app's music, from the jackpot until the 4:11 round ends (and repeats if shorter) |
| `intro.png` | Background art behind 坐殺博徒 |
| `jackpot.png` | Art on the jackpot screen |
| `reel-1.png` … `reel-7.png` | Art on each reel number |
| `expand`, `riichi`, `kyuin`, `door`, `ball`, `consec`, `kakutei`, `jackpot`, `miss`, `heal`, `shatter`, `rewind` | Replace the built-in sound for that event |

</details>

### Streaming

Run `ryoiki serve` and add `http://127.0.0.1:4111/` as a browser source in OBS, with a transparent background.

<details>
<summary><strong>Browser source options</strong></summary>

| Option | What it does |
|---|---|
| `?pos=br\|bl\|tr\|tl` | Corner (default `br`) |
| `?scale=1.5` | Size |
| `?layout=normal\|compact\|mini` | Layout |
| `?lines=0\|1\|2\|3\|all` | Conversation lines |
| `?intro=full\|compact\|off`, `?jackpot=full\|compact\|off` | Override the settings for this source |
| `?opacity=0.8` | Opacity |
| `?lang=pt\|en\|ja` | Translation language |
| `?mute` | No sound |
| `?preview` | Dark background and a demo button, for trying it in a normal browser |

</details>

### Other AIs

Claude Code works out of the box, but the machine does not depend on it: it listens to a local API, and **any agent that can make an HTTP request when something happens** can play. Codex CLI, Gemini CLI, Cursor, GitHub Copilot and Aider have no ready-made adapter yet, but you can connect any of them through the API if the tool has hooks, event scripts or notifications.

<details>
<summary><strong>How to connect another AI</strong></summary>

`POST` a JSON body to `http://127.0.0.1:4111/event` for each agent event, shaped like Claude Code's hooks:

| `hook_event_name` | When to send it | On the machine |
|---|---|---|
| `UserPromptSubmit` | You sent the agent a request | Opens the Domain Expansion |
| `PreToolUse` | The agent is about to use a tool | Spins; a test command starts a リーチ |
| `PostToolUse` | The tool finished | A notice effect; for tests, the result decides |
| `PostToolUseFailure` | The tool failed | 疑似連 (×2, ×3, ×4) |
| `PermissionRequest` or `Notification` | The agent needs you | あなたの番 |
| `Stop` | The agent finished its turn | The domain closes |

Fields read: `session_id`, `cwd` (project name), `prompt` (title), `tool_name`, `tool_input.command` and `tool_response.stdout` (summaries such as `12 passed` or `1 failed`).

```bash
curl -X POST http://127.0.0.1:4111/event -H "Content-Type: application/json" \
  -d '{"hook_event_name":"PostToolUse","session_id":"my-agent","cwd":"/projects/app","tool_name":"Bash","tool_input":{"command":"npm test"},"tool_response":{"stdout":"12 passed"}}'
```

```powershell
$payload = @{ hook_event_name = 'Notification'; session_id = 'my-agent'; cwd = 'C:\projects\app' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4111/event -ContentType 'application/json' -Body $payload
```

An adapter is just a script that turns your AI's events into this JSON. If you write one, open a pull request.

</details>

## The rules of the domain

The agent's events are the fight. Each rule comes from the rule sheet Hakari shows in chapter 183 (*CR私鉄純愛列車*) or from the fights in chapters 182 to 190.

| Domain rule (source) | What triggers it |
|---|---|
| **領域展開**, the sure-hit effect transfers the rules (ch. 182, 187) | You send a prompt, or the agent acts while no domain is open |
| Every spin draws the jackpot at **約1/239** (rule sheet) | Every finished tool call |
| Notice effects 予告演出: **シャッター** doors and **保留玉** balls (rule sheet) | Edit/Write open the doors; other tools, the balls |
| **疑似連** redoes the sequence and undoes the damage, ×2, ×3, ×4, and often fails outside 確変 (ch. 187) | The agent does again what had failed |
| Colours **緑 < 赤 < 金**; **虹色 or ×4 confirm the jackpot** (rule sheet) | The colour of each effect |
| **リーチ** only after an effect, with 4 scenarios: 交通系IC ★☆☆, 座席争奪 ★★☆, うっかり特快 ★★☆, 華金終電 ★★★ (rule sheet, ch. 183) | Tests, a build or a check running, a notice that develops, or a won 1/239 draw |
| チャンスアップ: 夢背景, 天ノ川カットイン, 群予告 (rule sheet) | During the リーチ, more often when it will hit |
| **ハズレ** sends the stage back to the start (ch. 183) | Red tests, or a scenario that fails. If the jackpot was already **確定**, it waits for the next green |
| **大当たり**: the domain disappears for **4:11** of unlimited cursed energy, the length of *Admiring You*, with automatic reverse cursed technique (ch. 186 to 189) | Green tests with a winning scenario |
| Odd triple → **確変** until the next jackpot; even → **時短** for 70 or 30 spins; **確変突入率 約75%**; sometimes **潜伏確変** (rule sheet, ch. 187, 189) | Every jackpot; the mode badge shows the current odds |
| **連チャン**: jackpots in a row without going back to normal odds | Counts from one turn to the next: stopping work does not reset it |
| **領域解除** | Every conversation ends its turn without a jackpot |

<details>
<summary><strong>Where the sources are silent</strong></summary>

* Numbers 3 (Yume, 夢) and 4 (Hiro, 空) carry the characters from chapter 183; the other numbers get the rest of the *Private Pure Love Train* cast.
* Increased probability is 1/24; a 疑似連 fails half the time outside it (10% inside); 潜伏確変 follows 25% of even jackpots. The manga gives no numbers for these.
* The rule sheet says "4回目", and pachinko counts 疑似連 from ×2, so the machine confirms at ×4.
* Seat Struggle Riichi's story was never shown, so its scene is made up. The drawings and short lines of the other three are ours too; what happens in each comes from the manga.
* Hakari's Domain Expansion has not been animated yet (as of December 2026): rhythm, colours and sounds are this project's reading of the manga.
* How often each colour of notice develops into a リーチ (3%, 12%, 40%) is our choice; the manga only says one or more notices are needed.
* Mapping agent events to fight events (tests = リーチ, failures = 疑似連) is this project's own choice.
* Test results come from the hook itself: a failed Bash call is red, and summaries such as `12 passed`, `1 failed` or `test result: ok` decide the rest.

</details>

## How it works inside

<img width="100%" alt="How it works inside: the hook tells, the event becomes a signal, the machine decides and the spin shows on screen" src="assets/zasatsu-dominio.svg" />

| Piece | What it does |
|---|---|
| **`ryoiki`** (`bin/ryoiki.js`) | The command line: `tenkai`, `kaijo`, `install`, `demo`, `guide`, `settings`, `status`, `serve` |
| **Hook** (`src/hook.js`) | Forwards every Claude Code event and leaves at once, always with exit code 0. It only waits if you switch on answering permissions on the machine |
| **Classifier** (`src/classify.js`) | Turns the raw event into a signal (`tool-done`, `test-start`, `attention`…) and reads test results |
| **Game** (`src/game.js`) | Hakari's rules: the 1/239 draw, effects, リーチ, jackpot, 確変 and 時短 |
| **Machines** (`src/machine.js`, `src/each.js`) | One machine for every conversation, or one per conversation |
| **Reading** (`src/commands.js`, `src/results.js`, `src/reading.js`) | Understands the command line, test and build results, the error, the commit and the last sentence |
| **Conversations** (`src/sessions.js`, `src/links.js`, `src/terminal.js`) | The conversation lines (state, turn time, silence, last results, context) and each one's link to the Claude app |
| **Day and goals** (`src/daily.js`, `src/feats.js`) | Turns, tests, fixes and time waiting for you, per day, and the goals (`GET /stats`) |
| **Server** (`src/server.js`) | Takes the events in, keeps the totals and streams everything to the screens |
| **Overlay** (`public/`) | The machine on screen, in plain HTML, CSS and JS, plus the guide and settings; `public/lines.js` builds the real-result chips |
| **Desktop** (`src/electron-main.js`) | The transparent window that lets clicks through, and the tray icon |

Nothing leaves your computer: everything runs on `127.0.0.1`, with no telemetry and no account. The server refuses pages from other sites and host names other than `127.0.0.1` or `localhost`, so a website cannot read what the machine shows. The fonts are included, so not even the screen calls the internet; only the first opening downloads Electron. The `~/.zasatsu-bakuto` folder holds your settings, the totals, the goals and the numbers of each day (five weeks): counts, never the text of your conversations. For the links, the app reads only each conversation's id from the Claude app's files; for the context in use, only the token count at the end of the conversation's own file. To bring a terminal forward, it keeps the window's process number in memory.

To check your setup at any time:

```bash
ryoiki doctor
```

## Repository layout

```
zasatsu-bakuto/
├── bin/ryoiki.js          # Command line
├── src/                   # Hook, classifier, game, machines, server and desktop app
├── public/                # Overlay, guide, data, settings, fonts and icon
├── scripts/               # Renders the icon and the machine on the site
├── assets/                # README animations
├── docs/                  # Project site (GitHub Pages), README icon and the animation prompt
└── test/                  # Test suite (node:test)
```

## Develop

```bash
npm install
npm test            # node:test, no extra dependencies
npm run serve       # then open http://127.0.0.1:4111/?preview
npm start           # Electron overlay
npm run icon        # renders the icon again from public/icon-render.js
npm run fonts       # rebuilds the bundled fonts after changing Japanese text
npm run page        # copies the overlay from public/ into the site's machine (docs/maquina/)
```

To track down a sound that played when it should not, run with `ZASATSU_SOUND_LOG=1`: every sound goes to `~/.zasatsu-bakuto/sound-log.json`. CI runs the tests on Linux, Windows and macOS. What changed in each version is in the [CHANGELOG](CHANGELOG.md).

## Roadmap

* Theme packs: swappable reels, sounds and jackpot screen
* Adapters for Codex CLI, Gemini CLI, Cursor and Aider
* An npm package, to install it by name

## Credits

**Creator:** Tiago Cardoso Bezerra | [8323rr4](https://github.com/8323rr4)

Named after Kinji Hakari's Domain Expansion in Jujutsu Kaisen, the sorcerer who turned a pachinko machine into a fighting technique and trusts his victory to luck.

## Thanks

* My wife **Júlia** and my children **Arthur** and **Aurora**, the safe harbour where I find peace, inspiration and the lightness I need every day.
* **Bruna Cardoso Bezerra** | [brunacbezerra](https://github.com/brunacbezerra), for teaching me everything I know about Claude Code.
* **You**, for using Zasatsu Bakuto!

## Notice

Fan project, not affiliated with Jujutsu Kaisen, Gege Akutami, Shueisha or MAPPA, nor with Anthropic (Claude and Claude Code are trademarks of Anthropic). It ships no official art or music: the scenes, the icon and the music were made for this project, and so were the sounds (`npm run sounds` renders them all again from `scripts/sounds/`). The fonts Dela Gothic One and Yuji Boku have an open licence (OFL, in `public/fonts/OFL.txt`). Files you add to the `custom` folder stay on your machine, and you are responsible for having the rights to them.

## License

MIT License, see [LICENSE](LICENSE) for details.

---

<p align="center"><strong>Zasatsu Bakuto</strong>, your agent works. you gamble.</p>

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
