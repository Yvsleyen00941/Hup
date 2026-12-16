'use strict';
// Hup: a little guy who notices you doomscrolling, tells you to get back to studying,
// and if you don't, walks over to the tab's close button and stomps on it.
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, powerMonitor, nativeTheme, shell } = require('electron');
const path = require('path');
const store = require('./store');
const sites = require('./sites');
const geo = require('./geometry');

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';
const DEV = process.argv.includes('--dev');
const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, '..', 'assets');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
if (isMac && app.dock) app.dock.hide();

const browser = isMac ? require('./browser-mac') : isWin ? require('./browser-win') : null;
const log = (...a) => { if (DEV) console.log('[hup]', ...a); };
// For measuring: --snap=<dir> saves what the overlay draws at each step of a show.
const SNAP = (process.argv.find((a) => a.startsWith('--snap=')) || '').split('=')[1] || '';

// For testing without real social sites: --test-host=example.com makes that host count too.
const testHost = (process.argv.find((a) => a.startsWith('--test-host=')) || '').split('=')[1];
if (testHost) sites.SITES.push({ id: 'test', name: 'Test: ' + testHost, hosts: [testHost], title: null });
const watched = () => (testHost ? [...store.get('sites'), 'test'] : store.get('sites'));

// ------------------------------------------------------------------ words
const WORDS = {
  en: {
    scold: ['Hup! Back to studying.', 'Hey! Exams, remember?', 'Caught you scrolling.', 'Nope. Not now.'],
    countdown: 'Closing it in {n}…', cheer: 'Nice. Keep going!', brag: 'There. Back to work!',
    failed: 'It won’t break… you close it?', demoBrag: 'Like that. Now study!', demoScold: 'Hi! I’m Hup.',
    study: 'Study mode', pause: 'Take a 10-minute break', pausedUntil: 'On a break until {t}', endPause: 'End the break',
    sites: 'Sites he watches', grace: 'He shows up after', countdownMenu: 'He closes it after', seconds: '{n} seconds',
    sound: 'Sounds', login: 'Open at login', tryNow: 'Show him to me', closed: 'Tabs closed so far: {n}',
    needAccess: 'Let Hup see your browser tabs…', quit: 'Quit Hup', coffee: 'Buy me a coffee…',
  },
  nl: {
    scold: ['Hup! Verder studeren.', 'Hé! De examens, weet je nog?', 'Betrapt aan het scrollen.', 'Nee. Niet nu.'],
    countdown: 'Ik sluit hem over {n}…', cheer: 'Goed zo. Doe zo verder!', brag: 'Zo. Aan de slag!',
    failed: 'Hij wil niet breken… doe jij hem dicht?', demoBrag: 'Zo dus. Nu studeren!', demoScold: 'Hoi! Ik ben Hup.',
    study: 'Studiemodus', pause: 'Neem 10 minuten pauze', pausedUntil: 'Pauze tot {t}', endPause: 'Pauze stoppen',
    sites: 'Sites die hij in de gaten houdt', grace: 'Hij komt na', countdownMenu: 'Hij sluit na', seconds: '{n} seconden',
    sound: 'Geluid', login: 'Openen bij inloggen', tryNow: 'Laat hem eens zien', closed: 'Tabs gesloten: {n}',
    needAccess: 'Laat Hup je browsertabs zien…', quit: 'Hup afsluiten', coffee: 'Trakteer me op een koffie…',
  },
};
let T = WORDS.en;
function pickLanguage() {
  const forced = (process.argv.find((a) => a.startsWith('--lang=')) || '').split('=')[1];
  const sys = forced || (app.getPreferredSystemLanguages ? app.getPreferredSystemLanguages()[0] : '') || app.getLocale();
  T = String(sys).toLowerCase().startsWith('nl') ? WORDS.nl : WORDS.en;
}

// ------------------------------------------------------------------ overlay windows (one per display, made on demand)
const overlays = new Map(); // displayId -> { win, ready, queue: [] }

function overlayFor(display) {
  let o = overlays.get(display.id);
  if (o && !o.win.isDestroyed()) return o;
  const b = display.bounds;
  const win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, show: false, frame: false, transparent: true,
    backgroundColor: '#00000000', hasShadow: false, resizable: false, movable: false, minimizable: false,
    maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true,
    enableLargerThanScreen: true, roundedCorners: false,
    ...(isMac ? { type: 'panel' } : { type: 'toolbar' }),
    webPreferences: {
      preload: path.join(ROOT, 'preload', 'overlay.js'), contextIsolation: true, nodeIntegration: false,
      sandbox: false, backgroundThrottling: false, spellcheck: false,
    },
  });
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  if (isMac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.loadFile(path.join(ROOT, 'overlay', 'index.html'));
  if (DEV) win.webContents.on('console-message', (e) => console.log('[overlay]', e.message));
  o = { win, ready: false, queue: [], display };
  win.on('closed', () => overlays.delete(display.id));
  overlays.set(display.id, o);
  return o;
}

function send(o, channel, data) {
  if (!o || o.win.isDestroyed()) return;
  if (!o.ready) { o.queue.push([channel, data]); return; }
  o.win.webContents.send('hup:' + channel, data);
}

function originFor(display) {
  // The cursor comes from the native module: points on Mac, physical pixels on Windows.
  const native = require('../native/index.js');
  if (native.physical && isWin) {
    const p = screen.dipToScreenRect(null, display.bounds);
    return { x: p.x, y: p.y, s: p.width / display.bounds.width };
  }
  return { x: display.bounds.x, y: display.bounds.y, s: 1 };
}

// ------------------------------------------------------------------ geometry
// Where he stands (the "ledge"), the tab row he hammers on, and the spot he aims for, in overlay-local points.
// The tab's position is an estimate (no Accessibility access needed): he lands on it and breaks it,
// so being a few points off doesn't matter the way it did when he had to hit the close button.
function theme(kind) {
  const dark = nativeTheme.shouldUseDarkColors;
  const darkCracks = { crack: 'rgba(8,8,10,0.9)', glint: 'rgba(255,255,255,0.28)', text: '#e8e8ea' };
  const lightCracks = { crack: 'rgba(34,34,42,0.85)', glint: 'rgba(255,255,255,0.95)', text: '#2c2c30' };
  if (kind === 'safari') return dark ? { fill: '#3a3a3c', fill2: '#333335', ...darkCracks } : { fill: '#ffffff', fill2: '#f3f3f5', ...lightCracks };
  return dark ? { fill: '#35363a', fill2: '#303134', ...darkCracks } : { fill: '#ffffff', fill2: '#f1f3f4', ...lightCracks };
}

function geometry(info, display) {
  return geo.geometry(info, display, info.fakeTarget ? null : browser.closeButton(info), theme(info.kind));
}

function displayFor(bounds) {
  return screen.getDisplayMatching({ x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.w), height: Math.round(bounds.h) });
}

// ------------------------------------------------------------------ the watcher
let active = null;   // the show that is running: { info, site, overlay, stomped, demo }
let pending = null;  // { key, since }
let cooldownUntil = 0;
let busy = false;
let timer = null;
let scoldsShown = 0;

function excludePids() { return [process.pid]; }
function paused() { return store.get('breakUntil') > Date.now(); }

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(tick, active ? 350 : 1000);
}

async function tick() {
  if (busy) return schedule();
  busy = true;
  try { await step(); } catch (e) { log('tick error', e && e.message); }
  busy = false;
  schedule();
}

async function step() {
  const now = Date.now();
  if (!browser) return;
  if (!store.get('enabled') || paused()) {
    pending = null;
    if (active && !active.stomped && !active.left) { active.left = true; send(active.overlay, 'left'); }
    return;
  }
  if (powerMonitor.getSystemIdleState(120) === 'locked') return;

  const info = await browser.frontTab(excludePids());
  const site = info ? sites.match(info, watched()) : null;

  if (active) {
    if (active.stomped || active.left || active.demo) return;
    if (!site || info.browser !== active.info.browser) {
      log('left', info && info.url);
      active.left = true;
      send(active.overlay, 'left');
      return;
    }
    const a = active.info.bounds, c = info.bounds;
    if (a.x !== c.x || a.y !== c.y || a.w !== c.w || a.h !== c.h || info.index !== active.info.index || info.count !== active.info.count) {
      active.info = info;
      const g = geometry(info, active.overlay.display);
      send(active.overlay, 'update', g);
    }
    return;
  }

  if (!site) { pending = null; return; }
  if (now < cooldownUntil) return;
  const key = info.browser + '|' + site.id;
  if (!pending || pending.key !== key) { pending = { key, since: now }; log('spotted', site.id, 'waiting'); return; }
  if (now - pending.since >= store.get('graceSec') * 1000) startShow(info, site);
}

function startShow(info, site, demo = false) {
  const display = displayFor(info.bounds);
  const overlay = overlayFor(display);
  const g = geometry(info, display);
  const scold = demo ? T.demoScold : (scoldsShown === 0 ? T.scold[0] : T.scold[Math.floor(Math.random() * T.scold.length)]);
  scoldsShown++;
  active = { info, site, overlay, stomped: false, left: false, demo };
  pending = null;
  log('show', site && site.id, JSON.stringify(g));
  log('info', JSON.stringify({ browser: info.browser, kind: info.kind, index: info.index, count: info.count, bounds: info.bounds, title: info.title }));
  const b = display.bounds;
  overlay.win.setBounds(b);
  overlay.win.showInactive();
  send(overlay, 'origin', originFor(display));
  send(overlay, 'start', {
    ...g,
    countdown: demo ? 3.2 : store.get('countdownSec'),
    sound: store.get('sound'),
    snap: !!SNAP,
    text: { scold, countdown: T.countdown, cheer: T.cheer, brag: demo ? T.demoBrag : T.brag, failed: T.failed },
  });
}

async function onStomp() {
  if (!active || active.stomped) return;
  active.stomped = true;
  let ok = true;
  if (!active.demo) {
    const info = await browser.frontTab(excludePids());
    const site = info ? sites.match(info, watched()) : null;
    if (site && info.browser === active.info.browser) {
      ok = await browser.closeTab(info, site.hosts);
      if (ok) store.set('closedCount', (store.get('closedCount') || 0) + 1);
      updateTrayMenu();
    }
  }
  log('stomp', ok);
  send(active.overlay, 'stomp-result', ok);
}

function onDone() {
  log('done');
  if (active) {
    const o = active.overlay;
    setTimeout(() => { if (!active && o.win && !o.win.isDestroyed()) o.win.hide(); }, 60);
  }
  active = null;
  pending = null;
  cooldownUntil = Date.now() + 3000;
}

async function demo() {
  if (active) return;
  let info = browser ? await browser.frontTab(excludePids()) : null;
  if (!info) {
    // No browser in front: use whatever window is, with the x near its top right.
    const w = browser && browser.frontWindow(excludePids());
    if (!w) return;
    // He stomps the window's own close button instead: top left on a Mac, top right on Windows.
    const fakeTarget = isMac ? { x: w.x + 20, y: w.y + 18 } : { x: w.x + w.w - 23, y: w.y + 15 };
    info = { browser: w.owner, kind: 'other', index: 1, count: 1, bounds: { x: w.x, y: w.y, w: w.w, h: w.h }, fakeTarget, toolbar: 52 };
  }
  startShow(info, null, true);
}

// ------------------------------------------------------------------ tray
let tray = null;

function trayImage() {
  if (isMac) {
    const img = nativeImage.createFromPath(path.join(ASSETS, 'trayTemplate.png'));
    img.setTemplateImage(true);
    return img;
  }
  return nativeImage.createFromPath(path.join(ASSETS, 'tray-win.png'));
}

function timeLabel(ms) {
  const d = new Date(ms);
  return d.toLocaleTimeString(T === WORDS.nl ? 'nl-BE' : undefined, { hour: '2-digit', minute: '2-digit' });
}

function set(key, value) { store.set(key, value); updateTrayMenu(); }

function updateTrayMenu() {
  if (!tray) return;
  const enabledSites = new Set(store.get('sites'));
  const secs = (key, options) => options.map((n) => ({
    label: T.seconds.replace('{n}', n), type: 'radio', checked: store.get(key) === n, click: () => set(key, n),
  }));
  const denied = browser && browser.denied ? browser.denied() : [];
  const menu = Menu.buildFromTemplate([
    { label: T.study, type: 'checkbox', checked: store.get('enabled'), click: (i) => set('enabled', i.checked) },
    paused()
      ? { label: T.endPause + '  (' + T.pausedUntil.replace('{t}', timeLabel(store.get('breakUntil'))) + ')', click: () => set('breakUntil', 0) }
      : { label: T.pause, enabled: store.get('enabled'), click: () => { set('breakUntil', Date.now() + 10 * 60 * 1000); setTimeout(updateTrayMenu, 10 * 60 * 1000 + 500); } },
    { type: 'separator' },
    ...(denied.length ? [{ label: T.needAccess, click: openAutomationSettings }, { type: 'separator' }] : []),
    {
      label: T.sites,
      submenu: sites.SITES.map((s) => ({
        label: s.name, type: 'checkbox', checked: enabledSites.has(s.id),
        click: (i) => {
          const next = new Set(store.get('sites'));
          if (i.checked) next.add(s.id); else next.delete(s.id);
          set('sites', [...next]);
        },
      })),
    },
    { label: T.grace, submenu: secs('graceSec', [5, 10, 30, 60]) },
    { label: T.countdownMenu, submenu: secs('countdownSec', [5, 10, 20]) },
    { label: T.sound, type: 'checkbox', checked: store.get('sound'), click: (i) => set('sound', i.checked) },
    { label: T.login, type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (i) => { app.setLoginItemSettings({ openAtLogin: i.checked }); updateTrayMenu(); } },
    { type: 'separator' },
    { label: T.tryNow, click: () => setTimeout(demo, 250) },
    { label: T.closed.replace('{n}', store.get('closedCount') || 0), enabled: false },
    { type: 'separator' },
    { label: T.coffee, click: () => shell.openExternal('https://yorben.me/coffee/') },
    { label: T.quit, click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

function openAutomationSettings() {
  shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Automation');
}

// ------------------------------------------------------------------ start
app.whenReady().then(() => {
  pickLanguage();
  tray = new Tray(trayImage());
  tray.setToolTip('Hup');
  updateTrayMenu();
  if (isWin) tray.on('click', () => tray.popUpContextMenu());

  ipcMain.on('hup:ready', (e) => {
    for (const o of overlays.values()) {
      if (o.win.webContents !== e.sender) continue;
      o.ready = true;
      const q = o.queue; o.queue = [];
      for (const [c, d] of q) o.win.webContents.send('hup:' + c, d);
    }
  });
  ipcMain.on('hup:stomp', onStomp);
  ipcMain.on('hup:done', onDone);
  if (SNAP) {
    require('fs').mkdirSync(SNAP, { recursive: true });
    ipcMain.on('hup:snap', (_e, name, url) => {
      if (typeof name !== 'string' || !/^[\w-]+$/.test(name) || typeof url !== 'string') return;
      require('fs').writeFileSync(path.join(SNAP, name + '.png'), Buffer.from(url.split(',')[1] || '', 'base64'));
    });
  }

  screen.on('display-removed', (_e, d) => { const o = overlays.get(d.id); if (o) o.win.destroy(); });
  screen.on('display-metrics-changed', (_e, d) => { const o = overlays.get(d.id); if (o && !o.win.isDestroyed()) { o.display = d; o.win.setBounds(d.bounds); } });

  if (process.argv.includes('--demo')) setTimeout(demo, 1200);
  tick();
});

app.on('window-all-closed', (e) => e.preventDefault());
