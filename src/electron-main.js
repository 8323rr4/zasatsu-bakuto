'use strict';

// Desktop shell: runs the server in-process and shows the overlay in
// a transparent, click-through, always-on-top window over the primary
// display. Everything else (game, visuals) is shared with `ryoiki serve`.

const { app, BrowserWindow, globalShortcut, Menu, Notification, Tray, nativeImage, screen, shell } = require('electron');
const { createDomainServer } = require('./server');
const { AUTOSTART_NAME } = require('./autostart');
const path = require('node:path');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// The same name "ryoiki uninstall" removes (see src/autostart.js).
const LOGIN_ITEM = { name: AUTOSTART_NAME, path: process.execPath, args: [`"${__filename}"`] };

let tray = null;
let win = null;
let domain = null;
let serverPort = null;

// The hand sign icon (public/app-icon.png, made by `npm run icon`), at 1x
// and 2x for crisp tray and window icons.
const ICON_FILE = path.join(__dirname, '..', 'public', 'app-icon.png');
function appIcon(size) {
  const source = nativeImage.createFromPath(ICON_FILE);
  const image = nativeImage.createEmpty();
  for (const scaleFactor of [1, 2]) {
    const n = size * scaleFactor;
    image.addRepresentation({ scaleFactor, buffer: source.resize({ width: n, height: n, quality: 'best' }).toPNG() });
  }
  return image;
}

// The overlay takes clicks only while the pointer is over a conversation
// line with a link. The page renews the request as the pointer moves; if
// renewals stop for any reason (the line vanished, the page hung), the
// overlay lets go by itself after 1 s, so it can never block the screen.
const CLICK_HOLD_MS = 1000;
let releaseTimer = null;
let takingClicks = false;
function takeClicks(over) {
  if (!win || win.isDestroyed()) return;
  clearTimeout(releaseTimer);
  if (over !== takingClicks) win.setIgnoreMouseEvents(!over, { forward: true });
  takingClicks = over;
  if (over) {
    raise();
    releaseTimer = setTimeout(() => takeClicks(false), CLICK_HOLD_MS);
  }
}

function createOverlay(port) {
  // The work area leaves out the taskbar, so the machine never sits on it.
  const { workArea } = chosenDisplay();
  win = new BrowserWindow({
    ...workArea,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: { backgroundThrottling: false },
  });
  lockZoom(win);
  applyOnTop(domain.config().onTop);
  // Click-through, but the page still hears the pointer, so a conversation
  // line can take the click (see onPointer below).
  win.setIgnoreMouseEvents(true, { forward: true });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.on('show', raise);
  win.on('hide', () => takeClicks(false));
  win.on('blur', () => takeClicks(false));
  win.loadURL(`http://127.0.0.1:${port}/`);
  // Taskbar moved, a screen plugged in or out, or the resolution changed.
  for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(event, placeOverlay);
}

// The screens from left to right, and the one the machine is on. If that one
// is unplugged, the machine waits on the main screen.
const displays = () => screen.getAllDisplays().sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
const chosenDisplay = () => displays()[domain.config().display - 1] || screen.getPrimaryDisplay();
function placeOverlay() {
  if (!win || win.isDestroyed()) return;
  const { workArea } = chosenDisplay();
  if (JSON.stringify(win.getBounds()) !== JSON.stringify(workArea)) win.setBounds(workArea);
}

// Ctrl+Alt+Z shows or hides the machine; Ctrl+Alt+X goes to whoever waits for
// you. If another app already took one, that one simply does nothing here.
const SHORTCUTS = { 'Control+Alt+Z': () => toggleOverlay(), 'Control+Alt+X': () => domain.openWaiting() };
let shortcutsOn = false;
function applyShortcuts(on) {
  if (on === shortcutsOn) return;
  shortcutsOn = on;
  for (const [keys, act] of Object.entries(SHORTCUTS)) {
    if (!on) globalShortcut.unregister(keys);
    else if (!globalShortcut.register(keys, act)) console.error(`${keys} is taken by another app`);
  }
}
const toggleOverlay = (show = !win.isVisible()) => (show ? win.showInactive() : win.hide());

// Windows: open the domain at sign-in. Only when you ask for it.
let autostart = null;
function applyAutostart(on) {
  if (process.platform !== 'win32' || on === autostart) return;
  if (autostart === null && !on && !app.getLoginItemSettings(LOGIN_ITEM).openAtLogin) return void (autostart = on);
  autostart = on;
  app.setLoginItemSettings({ ...LOGIN_ITEM, openAtLogin: on });
}

function applySettings(config) {
  applyOnTop(config.onTop);
  placeOverlay();
  applyShortcuts(config.shortcuts !== false);
  applyAutostart(config.autostart === true);
}

// Always on top of other windows, but not of the system's own menus, and
// without fighting other always-on-top apps (desktop pets, for example).
// There is no timer that keeps pushing the overlay up: it is raised when it
// appears, when the game does something worth seeing (the page asks through
// /raise) and when the pointer is over something it can click. A
// click-through window never blocks anyone's clicks, so between those
// moments its place in the stack does not matter. While the pointer is on
// the taskbar (or was a moment ago) it is not raised, so the Start menu and
// the tray stay above it.
const TASKBAR_QUIET_MS = 10000;
let onTop = true;
let lastOnTaskbar = 0;
function pointerOnTaskbar() {
  const point = screen.getCursorScreenPoint();
  const { bounds, workArea } = screen.getDisplayNearestPoint(point);
  const inside = (r) => point.x >= r.x && point.x < r.x + r.width && point.y >= r.y && point.y < r.y + r.height;
  return inside(bounds) && !inside(workArea);
}
// Only remembers when the pointer was on the taskbar; it moves nothing.
setInterval(() => {
  if (pointerOnTaskbar()) lastOnTaskbar = Date.now();
}, 500).unref();

function applyOnTop(on) {
  if (!win || win.isDestroyed()) return;
  onTop = on !== false;
  // 'dock' keeps the overlay above the taskbar's level on Windows, which
  // 'floating' does not; it still never covers the taskbar, which lies
  // outside the overlay's work area.
  win.setAlwaysOnTop(onTop, 'dock');
  if (onTop) raise();
}

function raise() {
  if (!onTop || !win || win.isDestroyed() || !win.isVisible()) return;
  if (pointerOnTaskbar()) lastOnTaskbar = Date.now();
  if (Date.now() - lastOnTaskbar < TASKBAR_QUIET_MS) return;
  win.setAlwaysOnTop(true, 'dock');
  win.moveTop();
}

// Chromium remembers zoom per host, and every window here is 127.0.0.1, so a
// stray Ctrl+wheel (or an old zoom) would blow every page up. Keep them at 100%.
function lockZoom(win) {
  const reset = () => {
    win.webContents.setZoomFactor(1);
    win.webContents.setVisualZoomLevelLimits(1, 1);
  };
  win.webContents.on('did-finish-load', reset);
  win.webContents.on('zoom-changed', reset);
}

// Windows keeps background apps from taking focus, so a window opened from
// the tray would land behind whatever you are using. Bring it to the front.
function bringToFront(win) {
  if (win.isMinimized()) win.restore();
  win.show();
  win.setAlwaysOnTop(true, 'floating');
  win.moveTop();
  app.focus({ steal: true });
  win.focus();
  setTimeout(() => !win.isDestroyed() && win.setAlwaysOnTop(false), 400);
}

// The settings page and the game guide open in their own normal windows.
const windows = {};
function openPage(name, page, title, size) {
  const existing = windows[name];
  if (existing && !existing.isDestroyed()) return bringToFront(existing);
  const win = new BrowserWindow({
    ...size,
    title,
    show: false,
    backgroundColor: '#120c17',
    autoHideMenuBar: true,
    icon: appIcon(32),
  });
  windows[name] = win;
  lockZoom(win);
  win.once('ready-to-show', () => bringToFront(win));
  win.loadURL(`http://127.0.0.1:${serverPort}/${page}`);
  win.on('closed', () => { delete windows[name]; });
}
const openSettings = () => openPage('settings', 'settings.html', 'Idle Death Gamble · Settings', { width: 620, height: 840 });
const openData = () => openPage('data', 'data.html', 'Idle Death Gamble · データ', { width: 780, height: 860 });
const openGuide = () => openPage('guide', 'guide.html', 'Idle Death Gamble · 遊び方', { width: 760, height: 860 });

// Tray menu in the computer's language.
const MENU_TEXT = {
  en: { quiet: 'Quiet for…', quietOn: 'Quiet until', quietOff: 'End the quiet', min30: '30 minutes', h1: '1 hour', h2: '2 hours', morning: 'Until tomorrow, 8:00', display: 'Screen', main: 'Main screen', autostart: 'Open when Windows starts', data: 'Your data and goals', guide: 'How to play (guide)', lines: 'Conversation lines', off: 'Off', all: 'Unlimited', machines: 'Machines', shared: 'One for all', each: 'One per conversation', onTop: 'Always on top', settings: 'Settings…', demo: 'Play demo', discreet: 'Discreet mode', layout: 'Layout', normal: 'Normal', compact: 'Compact', mini: 'Mini', mute: 'Mute', show: 'Show overlay', quit: 'Quit', notify: 'System notifications', today: 'Today', turns: 'turns', waited: 'waited for you' },
  pt: { quiet: 'Silêncio por…', quietOn: 'Silêncio até', quietOff: 'Encerrar o silêncio', min30: '30 minutos', h1: '1 hora', h2: '2 horas', morning: 'Até amanhã, 8:00', display: 'Tela', main: 'Tela principal', autostart: 'Abrir com o Windows', data: 'Seus dados e metas', guide: 'Como jogar (guia)', lines: 'Linhas de conversa', off: 'Desligado', all: 'Ilimitado', machines: 'Máquinas', shared: 'Uma para todas', each: 'Uma por conversa', onTop: 'Sempre na frente', settings: 'Configurações…', demo: 'Tocar a demo', discreet: 'Modo discreto', layout: 'Formato', normal: 'Normal', compact: 'Compacto', mini: 'Mini', mute: 'Silenciar', show: 'Mostrar overlay', quit: 'Sair', notify: 'Notificações do sistema', today: 'Hoje', turns: 'turnos', waited: 'esperando você' },
};

// The day at a glance: turns, tests and how long agents waited for you.
function todayLine(t) {
  const d = domain.stats().today;
  const tests = d.testsGreen + d.testsRed ? ` · ✓${d.testsGreen} ✗${d.testsRed}` : '';
  const wait = d.waits ? ` · ${t.waited} ${Math.round(d.waitMs / 60000)} min` : '';
  return `${t.today}: ${d.turns} ${t.turns}${tests}${wait}`;
}

// Quiet for a while: no sound, no notifications, nothing full screen. The
// machine keeps showing who needs you, and everything comes back by itself.
function quietItem(t, cfg) {
  if (cfg.quietUntil > Date.now()) {
    const until = new Date(cfg.quietUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return { label: `${t.quietOn} ${until}`, submenu: [{ label: t.quietOff, click: () => domain.setConfig({ quietUntil: 0 }) }] };
  }
  const morning = new Date();
  morning.setDate(morning.getDate() + 1);
  morning.setHours(8, 0, 0, 0);
  const item = (label, until) => ({ label, click: () => domain.setConfig({ quietUntil: until() }) });
  return {
    label: t.quiet,
    submenu: [item(t.min30, () => Date.now() + 30 * 60e3), item(t.h1, () => Date.now() + 60 * 60e3), item(t.h2, () => Date.now() + 120 * 60e3), item(t.morning, () => morning.getTime())],
  };
}

function buildMenu() {
  const cfg = domain.config();
  const choice = cfg.translation && MENU_TEXT[cfg.translation] ? cfg.translation : app.getLocale().slice(0, 2);
  const t = MENU_TEXT[choice] || MENU_TEXT.en;
  const layoutItem = (value) => ({
    label: t[value],
    type: 'radio',
    checked: cfg.layout === value,
    click: () => domain.setConfig({ layout: value }),
  });
  // Same order as the settings page: quick switches, then the game, then
  // the machine on screen.
  return Menu.buildFromTemplate([
    { label: '坐殺博徒 · Idle Death Gamble', enabled: false },
    { label: todayLine(t), click: openData },
    { type: 'separator' },
    { label: `データ · ${t.data}`, click: openData },
    { label: `遊び方 · ${t.guide}`, click: openGuide },
    { type: 'separator' },
    { label: t.discreet, type: 'checkbox', checked: cfg.discreet, click: (item) => domain.setConfig({ discreet: item.checked }) },
    { label: t.mute, type: 'checkbox', checked: cfg.muted, click: (item) => domain.setConfig({ muted: item.checked }) },
    quietItem(t, cfg),
    { label: t.onTop, type: 'checkbox', checked: cfg.onTop !== false, click: (item) => domain.setConfig({ onTop: item.checked }) },
    { label: t.notify, type: 'checkbox', checked: cfg.notify !== false, click: (item) => domain.setConfig({ notify: item.checked }) },
    { label: t.show, type: 'checkbox', checked: win.isVisible(), accelerator: 'Control+Alt+Z', registerAccelerator: false, click: (item) => toggleOverlay(item.checked) },
    { type: 'separator' },
    {
      label: t.machines,
      submenu: ['shared', 'each'].map((m) => ({ label: t[m], type: 'radio', checked: cfg.machines === m, click: () => domain.setConfig({ machines: m }) })),
    },
    {
      label: t.lines,
      submenu: [0, 1, 2, 3, 'all'].map((n) => ({ label: n === 'all' ? t.all : n ? String(n) : t.off, type: 'radio', checked: cfg.lines === n, click: () => domain.setConfig({ lines: n }) })),
    },
    { label: t.layout, submenu: ['normal', 'compact', 'mini'].map(layoutItem) },
    ...(displays().length > 1
      ? [{ label: t.display, submenu: [0, ...displays().map((_, i) => i + 1)].map((n) => ({ label: n ? `${n} · ${displays()[n - 1].label || ''}`.replace(/ · $/, '') : t.main, type: 'radio', checked: cfg.display === n, click: () => domain.setConfig({ display: n }) })) }]
      : []),
    ...(process.platform === 'win32' ? [{ label: t.autostart, type: 'checkbox', checked: cfg.autostart, click: (item) => domain.setConfig({ autostart: item.checked }) }] : []),
    { type: 'separator' },
    { label: t.settings, click: openSettings },
    { label: t.demo, click: () => domain.runDemo() },
    { type: 'separator' },
    { label: `領域解除 · ${t.quit}`, click: () => app.quit() },
  ]);
}

// Built fresh each time, so it always matches the current settings.
function showMenu() {
  tray.popUpContextMenu(buildMenu());
}

// An agent needs you, but the machine may not be seen: in discreet mode it
// is small and silent, and it can be hidden from the tray. Then the system
// says it too, at most once in a while per conversation.
const NOTIFY_GAP_MS = 20 * 1000;
const LONG_TURN_MS = 60 * 1000;
const notifiedAt = new Map();
let silentBefore = new Set();
const SILENT_TEXT = { en: 'No event for 5 min: long command or stuck?', pt: 'Sem sinal há 5 min: comando longo ou travado?' };

// Shown notifications are kept until closed: one that is garbage collected
// would no longer answer a click.
const shown = new Set();

// `sessionId`: a click opens that conversation in the Claude app, when it
// has one there (see links.js).
function notify(key, title, body, sessionId) {
  const config = domain && domain.config();
  if (!config || config.notify === false || config.quietUntil > Date.now() || !Notification.isSupported()) return;
  if (config.notifyWhen !== 'always' && !config.discreet && win && !win.isDestroyed() && win.isVisible()) return;
  // The same call again is no news; a different one always is.
  const last = notifiedAt.get(key);
  if (last && last.body === body && Date.now() - last.at < NOTIFY_GAP_MS) return;
  notifiedAt.set(key, { at: Date.now(), body });
  const n = new Notification({ title, body: body || 'Claude Code', icon: ICON_FILE, silent: false });
  shown.add(n);
  n.on('close', () => shown.delete(n));
  n.on('click', () => {
    shown.delete(n);
    if (sessionId) domain.openConversation(sessionId);
  });
  n.show();
}

function notifyIfUnseen(message) {
  // A conversation that just went silent (see sessions.js): maybe stuck.
  if (message.type === 'sessions') {
    const now = new Set(message.list.filter((s) => s.silent).map((s) => s.id));
    const lang = (domain.config().translation in SILENT_TEXT ? domain.config().translation : app.getLocale().slice(0, 2));
    for (const s of message.list) {
      if (s.silent && !silentBefore.has(s.id)) notify(`silent:${s.id}`, `無音 · ${s.label}`, [s.title, SILENT_TEXT[lang] || SILENT_TEXT.en].filter(Boolean).join(' · '), s.id);
    }
    silentBefore = now;
    return;
  }
  // A turn that ended: what the agent said, or why it stopped.
  if (message.type === 'turn-end' && message.who && !message.who.demo && message.how !== 'interrupted') {
    const s = message.line || {};
    const when = domain.config().notifyDone;
    const failed = Boolean(message.how);
    if (!failed && (when === 'off' || (when === 'long' && (message.ranMs || 0) < LONG_TURN_MS))) return;
    const lang = domain.config().translation === 'pt' || (domain.config().translation === 'auto' && app.getLocale().startsWith('pt')) ? 'pt' : 'en';
    const title = failed ? { pt: 'parou', en: 'stopped' }[lang] : { pt: 'terminou', en: 'finished' }[lang];
    notify(`done:${message.who.id}`, `${failed ? '呪力切れ' : 'ターン終了'} · ${message.who.label} ${title}`, [message.who.title, s.asks || s.said].filter(Boolean).join(' · '), message.who.id);
    return;
  }
  // Only real conversations: the demo's "your turn" has no one behind it.
  if ((message.type !== 'attention' && message.type !== 'call') || !message.who || message.who.demo) return;
  const who = message.who;
  notify(who.id || 'agent', who.label ? `あなたの番 · ${who.label}` : 'あなたの番', [who.title, message.detail].filter(Boolean).join(' · '), who.id);
}

// Windows only shows notifications from an app with an id; a copy run from
// the repository has no installer to register one, so it uses its own path.
if (process.platform === 'win32') app.setAppUserModelId(process.execPath);

app.whenReady().then(async () => {
  if (process.platform === 'darwin' && app.dock) app.dock.hide();

  domain = createDomainServer({
    onOpenWindow: (name) => ({ guide: openGuide, data: openData }[name] || openSettings)(),
    onQuit: () => app.quit(),
    onOpenLink: (link) => shell.openExternal(link),
    onPointer: takeClicks,
    onRaise: raise,
    isShown: () => Boolean(win && !win.isDestroyed() && win.isVisible()),
    onBroadcast: (message) => {
      if (message.type === 'config') applySettings(message.config);
      notifyIfUnseen(message);
    },
  });
  let port;
  try {
    port = await domain.listen();
  } catch (err) {
    console.error(err.code === 'EADDRINUSE' ? 'Port busy: is the domain already open?' : err);
    app.quit();
    return;
  }

  serverPort = port;
  createOverlay(port);
  applySettings(domain.config());
  tray = new Tray(appIcon(16));
  tray.setToolTip('Idle Death Gamble');
  tray.on('double-click', openSettings);
  tray.on('right-click', showMenu);
  tray.on('click', showMenu);
});

app.on('window-all-closed', (e) => e.preventDefault());
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('before-quit', () => domain && domain.close());
