// Renders the tray icons and the app icon: node_modules/.bin/electron scripts/icons.js
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadFile(path.join(__dirname, 'icons.html'));
  for (let i = 0; i < 50 && !(await win.webContents.executeJavaScript('!!window.__ready')); i++) await new Promise((r) => setTimeout(r, 100));
  const icons = await win.webContents.executeJavaScript('window.__icons()');
  const out = path.join(__dirname, '..', 'assets');
  const save = (name, url) => fs.writeFileSync(path.join(out, name), Buffer.from(url.split(',')[1], 'base64'));
  save('trayTemplate.png', icons.trayTemplate); save('trayTemplate@2x.png', icons.trayTemplate2x);
  save('tray-win.png', icons.trayWin); save('tray-win@2x.png', icons.trayWin2x);
  save('icon.png', icons.icon);
  console.log('icons written');
  app.exit(0);
});
