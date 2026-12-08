'use strict';
// macOS: what's in the front browser tab, and closing it. Uses Apple Events (JXA through osascript):
// the first time, macOS asks once per browser whether Hup may control it.
const { execFile } = require('child_process');
const native = require('../native/index.js');

// Bundle id -> scripting name. Chromium browsers share Chrome's dictionary; Safari has its own.
const CHROMIUM = {
  'com.google.Chrome': 'Google Chrome', 'com.google.Chrome.beta': 'Google Chrome Beta', 'com.brave.Browser': 'Brave Browser',
  'com.microsoft.edgemac': 'Microsoft Edge', 'com.vivaldi.Vivaldi': 'Vivaldi', 'company.thebrowser.Browser': 'Arc',
  'org.chromium.Chromium': 'Chromium', 'com.operasoftware.Opera': 'Opera',
};
const SAFARI = { 'com.apple.Safari': 'Safari', 'com.apple.SafariTechnologyPreview': 'Safari Technology Preview' };

function jxa(script, timeout = 1500) {
  return new Promise((resolve) => {
    execFile('osascript', ['-l', 'JavaScript', '-e', script], { timeout }, (err, stdout, stderr) => {
      if (err) return resolve({ error: (stderr || err.message || '').trim() });
      try { resolve(JSON.parse(stdout)); } catch { resolve({ error: 'parse' }); }
    });
  });
}

/** The app with the keyboard, and its frontmost window. Needs no permission. */
function frontWindow(excludePids) {
  try {
    const fa = native.frontApp ? native.frontApp() : null;
    const list = native.listWindows(excludePids);
    if (!fa) return list[0] || null;
    if (excludePids && excludePids.includes(fa.pid)) return null;
    const w = list.find((x) => x.pid === fa.pid);
    return w ? { ...w, bundle: fa.bundle, app: fa.name } : null;
  } catch { return null; }
}

function infoScript(app, kind) {
  const A = JSON.stringify(app);
  if (kind === 'safari') return `
    const b = Application(${A}); const w = b.windows[0]; const t = w.currentTab();
    JSON.stringify({ url: t.url(), title: t.name(), index: t.index(), count: w.tabs.length, bounds: w.bounds() });`;
  return `
    const b = Application(${A}); const w = b.windows[0]; const t = w.activeTab();
    JSON.stringify({ url: t.url(), title: t.title(), index: w.activeTabIndex(), count: w.tabs.length, bounds: w.bounds(), mode: w.mode() });`;
}

let denied = new Set();
const allowed = new Set(); // browsers we've talked to; until then macOS may be showing its permission prompt

/** Returns { browser, kind, url, title, index, count, bounds:{x,y,w,h} } for the front tab, or null. */
async function frontTab(excludePids) {
  const fw = frontWindow(excludePids);
  if (!fw) return null;
  const app = CHROMIUM[fw.bundle] || SAFARI[fw.bundle];
  if (!app) return null;
  const kind = SAFARI[fw.bundle] ? 'safari' : 'chromium';
  // First contact can sit on macOS's "Hup wants to control…" prompt: give the person time to answer it.
  const r = await jxa(infoScript(app, kind), allowed.has(app) ? 1500 : 120000);
  if (r.error) {
    if (/-1743|not allowed|Not authorised|Not authorized/i.test(r.error)) denied.add(app);
    return null;
  }
  denied.delete(app); allowed.add(app);
  const b = r.bounds || {};
  return { browser: app, kind, url: r.url || '', title: r.title || '', index: r.index, count: r.count, incognito: r.mode === 'incognito',
    bounds: { x: b.x, y: b.y, w: b.width, h: b.height } };
}

/** Close the front tab, but only if it still shows a host we matched (never close the wrong tab). */
async function closeTab(info, hosts) {
  const A = JSON.stringify(info.browser);
  const H = JSON.stringify(hosts);
  const getTab = info.kind === 'safari' ? 'w.currentTab()' : 'w.activeTab()';
  const r = await jxa(`
    const b = Application(${A}); const w = b.windows[0]; const t = ${getTab};
    const host = (t.url().match(/^[a-z]+:\\/\\/([^/:]+)/i) || [])[1] || '';
    const ok = ${H}.some(h => host === h || host.endsWith('.' + h));
    if (ok) t.close();
    JSON.stringify({ ok });`, 2500);
  return !!(r && r.ok);
}

/**
 * Where the front tab sits, in global points: its row (top, h) and its left/right, plus where the page starts.
 * Estimated from the window, the tab index and the tab count (no Accessibility access needed).
 */
function closeButton(info) {
  const { x, y, w } = info.bounds;
  const n = Math.max(1, info.count || 1), i = Math.min(n, Math.max(1, info.index || 1));
  if (info.kind === 'safari') return safariTab(x, y, w, n, i);
  // Chromium: tabs start after the traffic lights, 240 wide at most, overlapping a little.
  const start = x + 78, end = x + w - 96;
  const step = Math.min(240 - 18, (end - start) / n);
  const tabLeft = start + (i - 1) * step;
  const tabW = step + 18;
  return { tabLeft, tabRight: tabLeft + tabW, top: y + 6, h: 35, pageTop: y + 86 };
}

/**
 * Safari (macOS 26, separate tab bar), measured: toolbar 52 high, then the tab bar, 30 high, from 10 in on the left
 * to 10 in on the right. Pinned tabs come first, about 35 wide each, and the other tabs share the rest equally.
 * Safari counts pinned tabs in its tab list without saying which ones they are, so try every possible number of
 * pinned tabs and keep the stretch of the bar that is our tab in all of them. With a single tab Safari hides the
 * tab bar: then the title sits in the address field, and that is what he breaks.
 */
function safariTab(x, y, w, n, i) {
  if (n === 1) return { tabLeft: x + w * 0.3, tabRight: x + w * 0.7, top: y + 12, h: 28, pageTop: y + 52 };
  const right = x + w - 10, PIN = 35;
  const span = (p) => {
    const start = x + 10 + p * PIN, tw = (right - start) / (n - p);
    return [start + (i - p - 1) * tw, start + (i - p) * tw];
  };
  let [a, b] = span(0);
  for (let p = 1; p < Math.min(i, 4); p++) {
    const [c, d] = span(p);
    if (Math.min(b, d) - Math.max(a, c) < 40) break; // no common stretch any more: go with fewer pinned tabs
    a = Math.max(a, c); b = Math.min(b, d);
  }
  return { tabLeft: a, tabRight: b, top: y + 52, h: 30, pageTop: y + 82 };
}

module.exports = { frontTab, closeTab, closeButton, frontWindow, denied: () => [...denied] };
