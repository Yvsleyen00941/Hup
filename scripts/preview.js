// Records the guy, frame by frame (30 fps), as PNGs; ffmpeg turns them into a video.
//   electron scripts/preview.js <outdir> [close|leave]                 a made-up desktop
//   electron scripts/preview.js <outdir> close --real=<case.json>      a real screen: a screenshot as the desktop,
//     and the geometry computed by the app's own code from the window bounds, tab index and count in the case file:
//     { "bg": "shot.png", "display": { "w": 1512, "h": 982, "workY": 33 },
//       "info": { "kind": "safari", "title": "...", "index": 3, "count": 3, "bounds": { "x":..,"y":..,"w":..,"h":.. } } }
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const out = path.resolve(args[0] || 'preview-out');
const variant = args[1] || 'close';
const realArg = (process.argv.find((a) => a.startsWith('--real=')) || '').slice(7);
const FPS = 30;
const EVERY = Number((process.argv.find((a) => a.startsWith('--every=')) || '=1').split('=')[1]) || 1; // save every Nth frame
const JPG = process.argv.includes('--jpg'); // much faster to write than PNG at full screen size
const SCALE = Number((process.argv.find((a) => a.startsWith('--scale=')) || '=1').split('=')[1]) || 1; // 2 = retina frames
const phases = [];

function realCase() {
  if (!realArg) return null;
  const file = path.resolve(realArg);
  const c = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { geometry } = require('../src/main/geometry');
  const est = c.info.kind === 'safari' || c.info.kind === 'chromium' ? require('../src/main/browser-mac').closeButton(c.info) : null;
  const display = { bounds: { x: 0, y: 0, width: c.display.w, height: c.display.h }, workArea: { y: c.display.workY } };
  const theme = { fill: '#ffffff', fill2: '#f3f3f5', crack: 'rgba(34,34,42,0.85)', glint: 'rgba(255,255,255,0.95)', text: '#2c2c30' };
  const geo = geometry(c.info, display, est, theme);
  const bg = 'data:image/png;base64,' + fs.readFileSync(path.resolve(path.dirname(file), c.bg)).toString('base64');
  console.log('geometry', JSON.stringify(geo));
  return { W: c.display.w, H: c.display.h, geo, bg };
}

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  const real = realCase();
  const W = real ? real.W : 1280, H = real ? real.H : 800;
  const win = new BrowserWindow({
    width: W * SCALE, height: H * SCALE, show: false, useContentSize: true, enableLargerThanScreen: true,
    webPreferences: { offscreen: true, contextIsolation: true, sandbox: false, zoomFactor: SCALE },
  });
  win.webContents.setFrameRate(60);
  await win.loadFile(path.join(__dirname, '..', 'src', 'overlay', 'index.html'), { search: 'preview=1' });
  await new Promise((r) => setTimeout(r, 300));
  const exec = (js) => win.webContents.executeJavaScript(js);
  await exec(`window.__previewStart(${JSON.stringify(variant)}, ${real ? JSON.stringify({ geo: real.geo, bg: real.bg }) : 'null'})`);
  let n = 0, phase = '';
  while (n < FPS * 30) {
    phase = await exec(`window.__step(${1 / FPS})`);
    if (variant === 'leave' && n === Math.round(FPS * 4.5)) await exec('window.__leave()');
    if (n % EVERY === 0) {
      await new Promise((r) => setTimeout(r, 8));
      const img = await win.webContents.capturePage();
      const name = `f${String(n).padStart(4, '0')}`;
      if (EVERY > 1 || JPG) fs.writeFileSync(path.join(out, name + '.jpg'), img.toJPEG(90));
      else fs.writeFileSync(path.join(out, name + '.png'), img.toPNG());
      phases.push(name + ' ' + phase);
    }
    n++;
    if (phase === 'done') break;
  }
  fs.writeFileSync(path.join(out, 'phases.txt'), phases.join('\n'));
  console.log('frames', n, 'last phase', phase);
  app.exit(0); // quit() can hang with an offscreen window
});
