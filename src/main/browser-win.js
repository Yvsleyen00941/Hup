'use strict';
// Windows: what's in the front browser window, and closing its tab. Browsers on Windows don't
// expose the URL to other apps, but the window title holds the page title ("TikTok - Make Your Day - Google Chrome"),
// which is enough to recognise the sites. Closing = Ctrl+W sent to that same window while it is in front.
// Untested on real hardware at the time of writing: built from the Win32 docs.
const koffi = require('koffi');
const { screen } = require('electron');

const user32 = koffi.load('user32.dll');
const kernel32 = koffi.load('kernel32.dll');
const dwmapi = koffi.load('dwmapi.dll');

const RECT = koffi.struct('HUP_RECT', { left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t' });
const HWND = koffi.pointer('HUP_HWND', koffi.opaque());
const GetForegroundWindow = user32.func('GetForegroundWindow', HWND, []);
const GetWindowTextW = user32.func('GetWindowTextW', 'int32_t', [HWND, 'void *', 'int32_t']);
const GetWindowThreadProcessId = user32.func('GetWindowThreadProcessId', 'uint32_t', [HWND, koffi.out(koffi.pointer('uint32_t'))]);
const IsZoomed = user32.func('IsZoomed', 'int32_t', [HWND]);
const keybd_event = user32.func('keybd_event', 'void', ['uint8_t', 'uint8_t', 'uint32_t', 'uintptr_t']);
const DwmGetWindowAttributeRect = dwmapi.func('DwmGetWindowAttribute', 'int32_t', [HWND, 'uint32_t', koffi.out(koffi.pointer(RECT)), 'uint32_t']);
const OpenProcess = kernel32.func('OpenProcess', 'void *', ['uint32_t', 'int32_t', 'uint32_t']);
const CloseHandle = kernel32.func('CloseHandle', 'int32_t', ['void *']);
const QueryFullProcessImageNameW = kernel32.func('QueryFullProcessImageNameW', 'int32_t', ['void *', 'uint32_t', 'void *', koffi.inout(koffi.pointer('uint32_t'))]);

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const DWMWA_EXTENDED_FRAME_BOUNDS = 9;
const VK_CONTROL = 0x11, VK_W = 0x57, KEYEVENTF_KEYUP = 0x2;

const BROWSERS = {
  'chrome.exe': 'Google Chrome', 'msedge.exe': 'Microsoft Edge', 'brave.exe': 'Brave', 'firefox.exe': 'Firefox',
  'opera.exe': 'Opera', 'vivaldi.exe': 'Vivaldi', 'arc.exe': 'Arc', 'chromium.exe': 'Chromium', 'zen.exe': 'Zen',
};

const textBuf = Buffer.alloc(1024);
const nameBuf = Buffer.alloc(1040);
const pidOut = [0];
const rect = {};

function exeName(pid) {
  const h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
  if (!h) return '';
  try {
    const len = [520];
    if (!QueryFullProcessImageNameW(h, 0, nameBuf, len)) return '';
    return nameBuf.toString('utf16le', 0, len[0] * 2).split('\\').pop().toLowerCase();
  } finally { CloseHandle(h); }
}

function frontWindow(excludePids) {
  const h = GetForegroundWindow();
  if (!h) return null;
  GetWindowThreadProcessId(h, pidOut);
  if (excludePids && excludePids.includes(pidOut[0])) return null;
  if (DwmGetWindowAttributeRect(h, DWMWA_EXTENDED_FRAME_BOUNDS, rect, 16) !== 0) return null;
  // physical pixels -> DIP, the space Electron's screen and our overlay use
  const d = screen.screenToDipRect(null, { x: rect.left, y: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top });
  const n = GetWindowTextW(h, textBuf, 511);
  return { hwnd: h, id: Number(koffi.address(h)), pid: pidOut[0], exe: exeName(pidOut[0]), title: n > 0 ? textBuf.toString('utf16le', 0, n * 2) : '',
    x: d.x, y: d.y, w: d.width, h: d.height, owner: '', maximized: !!IsZoomed(h) };
}

async function frontTab(excludePids) {
  const fw = frontWindow(excludePids);
  if (!fw || !BROWSERS[fw.exe]) return null;
  // "Page title - Google Chrome" -> "Page title"
  const title = fw.title.replace(/\s+[-—–]\s+(Google Chrome|Microsoft​? Edge|Microsoft Edge|Brave|Mozilla Firefox|Opera|Vivaldi|Chromium|Zen Browser)$/i, '').replace(/ and \d+ more pages?$/i, '');
  return { browser: BROWSERS[fw.exe], kind: fw.exe === 'firefox.exe' || fw.exe === 'zen.exe' ? 'firefox' : 'chromium', url: '', title,
    hwndId: fw.id, index: null, count: null, maximized: fw.maximized,
    bounds: { x: fw.x, y: fw.y, w: fw.w, h: fw.h } };
}

/** Ctrl+W to the same window, only if it is still in front and still showing a site we matched. */
async function closeTab(info, _hosts, titleTest) {
  const fw = frontWindow([process.pid]);
  if (!fw || fw.id !== info.hwndId) return false;
  if (titleTest && !titleTest(fw.title)) return false;
  keybd_event(VK_CONTROL, 0, 0, 0);
  keybd_event(VK_W, 0, 0, 0);
  keybd_event(VK_W, 0, KEYEVENTF_KEYUP, 0);
  keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, 0);
  return true;
}

/**
 * Windows doesn't tell us which tab is active without UI Automation, so he aims at the left part of the tab strip
 * where the first tabs sit. Close buttons on Windows are on the right of each tab.
 */
function closeButton(info) {
  const { x, y, w } = info.bounds;
  const top = info.maximized ? y + 8 : y;
  const tabW = Math.min(240, Math.max(120, (w - 200) / 4));
  const tabLeft = x + 12;
  return { x: tabLeft + tabW - 22, y: top + 20, tabLeft, tabRight: tabLeft + tabW, top: top + 4, h: 32 };
}

module.exports = { frontTab, closeTab, closeButton, frontWindow, denied: () => [] };
