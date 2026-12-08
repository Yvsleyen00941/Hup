// Overlay renderer: one transparent, click-through window over the display where the browser is.
// Main sends 'start' with geometry; we run the Show and report the stomp and the end.
import { Show } from './show.js';
import { setMuted } from './sfx.js';
import { Preview } from './preview.js';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1;
let show = null;
let last = 0;
const isPreview = location.search.includes('preview');
let preview = null;
let snap = null; // { n, phase, t } when main asked for snapshots (--snap)

function resize() {
  dpr = window.devicePixelRatio || 1;
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
}
window.addEventListener('resize', resize);
resize();

function frame(dt) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (preview) preview.draw(ctx, dt);
  if (show) {
    const s = show;
    if (!isPreview && window.hup) s.setCursor(window.hup.cursor());
    s.update(dt);
    if (show === s) s.draw(ctx); // update() may have finished the show
    if (snap && show === s) {
      snap.t += dt;
      if (s.phase !== snap.phase || snap.t > 0.3) {
        snap.phase = s.phase; snap.t = 0;
        window.hup.snap(String(snap.n++).padStart(3, '0') + '-' + s.phase, canvas.toDataURL('image/png'));
      }
    }
  }
}

function loop(ts) {
  const dt = last ? (ts - last) / 1000 : 1 / 60;
  last = ts;
  frame(dt);
  if (show || preview) requestAnimationFrame(loop);
  else last = 0;
}

function start(opts) {
  setMuted(opts.sound === false);
  snap = opts.snap && window.hup && window.hup.snap ? { n: 0, phase: '', t: 0 } : null;
  show = new Show({ ...opts, view: { w: W, h: H } }, {
    onStomp: () => {
      if (preview) { preview.closeTab(); setTimeout(() => show && show.stompResult(true), 120); }
      else window.hup.stomp();
    },
    onDone: () => {
      show = null;
      if (preview) preview.done = true;
      else window.hup.done();
    },
  });
  if (!last && !isPreview) requestAnimationFrame(loop);
}

if (isPreview) {
  // Deterministic preview for recording: a fake desktop with a browser, stepped frame by frame.
  preview = new Preview(W, H);
  const geo = preview.geometry();
  // real: { geo, bg } replays a real screen (a screenshot as the desktop, geometry computed like main does)
  window.__previewStart = async (variant, real) => {
    if (real) await preview.useScreenshot(real.bg, real.geo);
    const g = real ? real.geo : { ...geo, scale: 1.25 };
    start({ ...g, countdown: 4, sound: false, text: preview.text });
  };
  window.__step = (dt, n = 1) => { for (let i = 0; i < n; i++) frame(dt); return show ? show.phase : 'done'; };
  window.__leave = () => show && show.userLeft();
} else {
  window.hup.on('start', start);
  window.hup.on('update', (g) => show && show.setGeometry(g.ledge, g.target, g.tab));
  window.hup.on('left', () => show && show.userLeft());
  window.hup.on('stomp-result', (ok) => show && show.stompResult(ok));
  window.hup.ready();
}
