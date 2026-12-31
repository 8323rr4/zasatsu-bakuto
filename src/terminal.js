'use strict';

// Brings forward the window a terminal conversation lives in. The hook looks,
// once per conversation, for the program that owns the window above it
// (Windows Terminal, a console, VS Code…) and sends its process id here; a
// click on the conversation's line then asks the system to show that window.
// Windows and macOS only: Linux has no common way to do it.

const { execFile } = require('node:child_process');

// Walks up from a process to the first one that has a window of its own.
const FIND_WINDOWS = `
$id = [int]$env:ZASATSU_PID
for ($i = 0; $i -lt 14 -and $id -gt 4; $i++) {
  $g = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($g -and $g.MainWindowHandle -ne 0 -and $g.ProcessName -ne 'explorer') { Write-Output "$id $($g.ProcessName)"; break }
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -Property ParentProcessId -ErrorAction SilentlyContinue
  if (-not $p) { break }
  $id = [int]$p.ParentProcessId
}`;

const FOCUS_WINDOWS = `
$g = Get-Process -Id ([int]$env:ZASATSU_PID) -ErrorAction SilentlyContinue
if (-not $g -or $g.ProcessName -ne $env:ZASATSU_NAME) { exit 3 }
Add-Type -Namespace Z -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int n);'
if ([Z.W]::IsIconic($g.MainWindowHandle)) { [void][Z.W]::ShowWindowAsync($g.MainWindowHandle, 9) }
if (-not (New-Object -ComObject WScript.Shell).AppActivate($g.Id)) { exit 4 }`;

const powershell = (script, env, timeout, done) => execFile(
  'powershell.exe',
  ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
  { env: { ...process.env, ...env }, timeout, windowsHide: true, encoding: 'utf8' },
  done,
);

// { pid, name } of the window's owner, or null.
function findOwner(from = process.pid, { platform = process.platform } = {}) {
  return new Promise((resolve) => {
    if (platform === 'win32') {
      powershell(FIND_WINDOWS, { ZASATSU_PID: String(from) }, 4000, (err, out) => {
        const m = /^(\d+) (.+?)\s*$/m.exec(String(out || ''));
        resolve(m ? { pid: Number(m[1]), name: m[2] } : null);
      });
      return;
    }
    if (platform === 'darwin') {
      execFile('ps', ['-axo', 'pid=,ppid=,comm='], { timeout: 2000, encoding: 'utf8', maxBuffer: 4e6 }, (err, out) => {
        const all = new Map(String(out || '').split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(l)).filter(Boolean).map((m) => [Number(m[1]), { up: Number(m[2]), comm: m[3] }]));
        for (let id = from, i = 0; i < 14 && all.has(id); id = all.get(id).up, i++) {
          const app = /^(\/.+?\.app)\/Contents\/MacOS\//.exec(all.get(id).comm);
          if (app) return resolve({ pid: id, name: app[1] });
        }
        resolve(null);
      });
      return;
    }
    resolve(null);
  });
}

// Shows that window. Answers whether the system did it.
function focusOwner(owner, { platform = process.platform } = {}) {
  return new Promise((resolve) => {
    if (platform === 'win32') return void powershell(FOCUS_WINDOWS, { ZASATSU_PID: String(owner.pid), ZASATSU_NAME: owner.name }, 6000, (err) => resolve(!err));
    if (platform === 'darwin' && /^\/.+\.app$/.test(owner.name)) return void execFile('open', ['-a', owner.name], { timeout: 4000 }, (err) => resolve(!err));
    resolve(false);
  });
}

// Keeps the owner of each terminal conversation.
function createTerminals({ focus = focusOwner } = {}) {
  const owners = new Map();
  return {
    has: (id) => owners.has(id),
    set(id, owner) {
      if (typeof id !== 'string' || !id || !owner || !Number.isInteger(owner.pid) || owner.pid <= 4 || typeof owner.name !== 'string' || !owner.name) return false;
      if (owners.size > 200) owners.delete(owners.keys().next().value);
      owners.set(id, { pid: owner.pid, name: owner.name.slice(0, 300) });
      return true;
    },
    async show(id) {
      const owner = owners.get(id);
      if (!owner) return false;
      const ok = await focus(owner);
      if (!ok) owners.delete(id); // closed since: the next prompt finds it again
      return ok;
    },
  };
}

module.exports = { findOwner, focusOwner, createTerminals };
