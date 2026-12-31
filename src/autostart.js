'use strict';

// The sign-in entry of the desktop app on Windows (HKCU, this user only).
// Electron writes it when you switch it on; "ryoiki uninstall" removes it
// without needing Electron.

const { spawnSync } = require('node:child_process');

const AUTOSTART_NAME = 'Zasatsu Bakuto';
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

function removeAutostart({ platform = process.platform, run = spawnSync } = {}) {
  if (platform !== 'win32') return false;
  return run('reg', ['delete', RUN_KEY, '/v', AUTOSTART_NAME, '/f'], { windowsHide: true, stdio: 'ignore' }).status === 0;
}

module.exports = { AUTOSTART_NAME, removeAutostart };
