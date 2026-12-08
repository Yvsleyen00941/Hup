'use strict';
// Where he stands (the "ledge"), the tab he hammers on, and the spot he aims for, in overlay-local points.
// Pure: main.js and scripts/preview.js both use it, so a recording shows exactly what the real overlay does.

/**
 * @param info    front tab: { kind, title, bounds:{x,y,w,h}, fakeTarget?, toolbar? }
 * @param display Electron display: { bounds:{x,y}, workArea:{y} }
 * @param est     the browser's tab estimate { tabLeft, tabRight, top, h } (null when info.fakeTarget is set)
 * @param theme   colours of the browser's tabs
 */
function geometry(info, display, est, theme) {
  const b = info.bounds, d = display.bounds;
  if (info.fakeTarget) {
    const f = info.fakeTarget;
    est = { tabLeft: f.x - 60, tabRight: f.x + 60, top: f.y - 14, h: 28 };
  }
  const roomAbove = b.y - display.workArea.y;
  // Room above the window: he stands on its top edge. Window at the top of the screen: he stands on the page instead.
  const onTop = roomAbove >= 84;
  const ledgeY = onTop ? b.y : info.toolbar ? b.y + info.toolbar : est.pageTop || b.y + 86;
  const x0 = Math.max(b.x + 8, est.tabLeft), x1 = Math.min(b.x + b.w - 8, est.tabRight);
  return {
    ledge: { x0: b.x - d.x + 14, x1: b.x + b.w - d.x - 14, y: ledgeY - d.y },
    target: { x: (x0 + x1) / 2 - d.x, y: est.top + est.h / 2 - d.y },
    tab: { x0: x0 - d.x, x1: x1 - d.x, top: est.top - d.y, h: est.h },
    theme,
    title: info.title || '', kind: info.kind,
    scale: onTop ? 1.15 : 0.85,
  };
}

module.exports = { geometry };
