# Changelog

## 0.3.0

Closer to the manga, and more use while you work.

### Your turn, at once

* A permission request shows the moment it opens, with what the agent wants to do; before, it took about 6 seconds and said only that Claude needed you. It stays on screen, above even the jackpot, until you answer, whatever subagents do meanwhile.
* Permission, question, plan ready, usage limit, API error, signed out and Esc are told apart. A turn that ends with tasks still running says so. "Signed in" and the like no longer call you.
* Answer permissions on the machine (off by default): the whole request with **Allow** and **Deny**. A click on a line opens the conversation in the Claude app or brings its terminal window forward (Windows and macOS).
* System notifications: only while the machine is hidden or always, end of turn after a minute, every turn or never, and quiet for a while. Shortcuts: Ctrl+Alt+Z and Ctrl+Alt+X.

### What really happened

* Results are read from PowerShell too, from many more runners, and through pipes. `npm test | tail` no longer turns red tests green; when nobody can tell, the machine says so.
* The line names the test that broke or the first error, the files and lines changed, the commit, push or pull request, subagents, compaction, the model, and what the agent said at the end. Whoever waits for you comes first.
* The context in use also shows for conversations in the desktop app (Claude Code 2.1.345 or newer).

### Hakari's rules

* 疑似連 is what it is in chapter 187: a failure is damage, and doing it again rewinds the sequence and undoes it.
* A confirmed jackpot is confirmed: red tests only put it off until the next green ones.
* Builds and checks play a リーチ, and notices can develop into one by themselves.
* Each リーチ tells its story in three beats, drawn for this project. The opening starts at the hand sign, the rules arrive as a flood of useless detail, balls hit the machine, and each mode has its own weather and sound.
* Every sound was made again: layered, in stereo, in a room and in one key, instead of single beeps. The reels tap soft notes instead of rattling, and get softer the more they spin.
* The 4:11 round plays a whole song written for this project, which ends with the round (your `round.mp3` still wins).

### The hall's counter

* Spins since the last jackpot, streak, record and one bar per jackpot. 連チャン follows the odds, not your turns: a break no longer resets it.
* The day's real results on the machine, a data page with two weeks and the last jackpots, and 15 goals for work that came out right.

### At home on your computer

* One command to install, `ryoiki doctor` to repair, `ryoiki uninstall --all` to leave nothing behind. The commands speak Portuguese or English.
* Pick the monitor; open with Windows if you want.
* Electron 45, with no known vulnerabilities. The fonts are bundled, so the screen calls nobody. The server also refuses reads from other sites, and a malformed address can no longer bring it down.
* An older Claude Code no longer opens with warnings about events it does not know.
* New icon, drawn for this project.
* Needs Node 22.12 or newer.

After updating, run `ryoiki install` once so the new events are connected.

## 0.2.0

The show no longer hides what you wanted to know.

### Real results, always on screen

* Green tests that lose the draw now say **"Miss, but the tests passed"** instead of a bare ハズレ, and every jackpot or miss carries the real result.
* Each conversation line shows its last tests (**✓ 12**, **✗ 1/12**, **?**), its last build, lint or type check (**build ✓**, **lint ✗**, **tsc ✓**) and, from 50%, how full its context window is (**ctx 82%**). The single line of the Mini layout shows them too.
* Test results are read from .NET, Maven and Gradle as well, the exit code decides first, and a test named "should FAIL gracefully" no longer turns a green run red.
* Words inside quotes or arguments are not commands: `git commit -m "make npm test pass"` no longer starts a riichi.

### Knowing when to look

* Each line shows how long its turn has run (⏱ 4m). A working conversation with no event for 5 minutes turns orange: long command, or stuck? After 15 minutes it stops claiming to work (Esc sends no Stop).
* System notification when an agent needs you, or goes silent, while the machine is discreet or hidden (new **notify** setting, on by default). A click opens the conversation in the Claude app.
* `ryoiki status` and the tray sum up the day: turns, tests, builds, and how long the agents waited for you (waits over 30 minutes count as you being away). Kept in `~/.zasatsu-bakuto/daily.json` for 14 days, served at `GET /stats`.

### Safer and steadier

* The server refuses host names other than `127.0.0.1` and `localhost` (DNS rebinding).
* `machine.json` is written at most once a second and flushed on quit; the sound log is only kept with `ZASATSU_SOUND_LOG=1`.
* `ryoiki install` writes `settings.json` through a temporary file, keeps the backup of the file as it was before Zasatsu Bakuto, and `ryoiki status` says when the hooks are missing or point at a folder that moved.
* The hook cuts huge tool output to its end, so a test log over 5 MB still ends the riichi.
* Windows notifications work from a copy run from the repository.
* The demo fills the lines with its own conversation; the guide matches what the machine does.
* Node 20 or newer; tests run on Linux, Windows and macOS in CI.

## 0.1.0

First release.
