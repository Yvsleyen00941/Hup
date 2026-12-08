// A made-up desktop with a browser on a doomscroll tab, only used to preview and record the guy.
const font = (w, s) => `${w} ${s}px "SF Pro Text", "Segoe UI", system-ui, sans-serif`;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Preview {
  constructor(W, H) {
    this.W = W; this.H = H;
    const w = Math.round(W * 0.72), h = Math.round(H * 0.66);
    this.win = { x: Math.round((W - w) / 2), y: Math.round(H * 0.2), w, h };
    this.tabs = [
      { title: 'Chapter 4 · Thermodynamics', kind: 'doc' },
      { title: 'Biology summary.pdf', kind: 'pdf' },
      { title: 'For You · endless feed', kind: 'feed' },
    ];
    this.active = 2;
    this.closing = null; // { t }
    this.t = 0;
    this.text = {
      scold: 'Hup! Back to studying.',
      countdown: 'Closing it in {n}…',
      cheer: 'Nice. Keep going!',
      brag: 'There. Back to work!',
      failed: 'It won’t close… you do it?',
    };
  }

  tabRects() {
    const { x, y } = this.win;
    const out = [];
    let tx = x + 84;
    for (let i = 0; i < this.tabs.length; i++) {
      let tw = 220;
      if (this.closing && this.closing.i === i) tw *= Math.max(0, 1 - this.closing.t / 0.18);
      out.push({ x: tx, y: y + 8, w: tw, h: 32 });
      tx += tw + 2;
    }
    return out;
  }

  geometry() {
    if (this.real) return this.real.geo;
    const r = this.tabRects()[this.active];
    return {
      ledge: { x0: this.win.x + 14, x1: this.win.x + this.win.w - 14, y: this.win.y },
      target: { x: r.x + r.w * 0.5, y: r.y + r.h / 2 },
      tab: { x0: r.x, x1: r.x + r.w, top: r.y, h: r.h + 6 },
      theme: { fill: '#ffffff' },
      title: this.tabs[this.active].title, kind: 'chromium',
    };
  }

  /** Replay a real screen: the screenshot is the desktop, the geometry comes from main's own code. */
  useScreenshot(url, geo) {
    this.real = { geo, img: new Image(), closed: false };
    this.real.img.src = url;
    return this.real.img.decode();
  }

  closeTab() {
    if (this.real) { this.real.closed = true; return; }
    this.closing = { i: this.active, t: 0 };
  }

  draw(ctx, dt) {
    this.t += dt;
    if (this.real) {
      ctx.drawImage(this.real.img, 0, 0, this.W, this.H);
      return;
    }
    if (this.closing) {
      this.closing.t += dt;
      if (this.closing.t > 0.18) { this.tabs.splice(this.closing.i, 1); this.active = 1; this.closing = null; }
    }
    const { W, H } = this;
    // wallpaper
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#9fb6d8'); g.addColorStop(0.55, '#d9c3d6'); g.addColorStop(1, '#f2c9a8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(W * 0.82, H * 0.18, H * 0.22, 0, Math.PI * 2); ctx.fill();
    // menu bar
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, 0, W, 26);
    ctx.fillStyle = '#1c1c1e'; ctx.font = font(600, 13); ctx.textBaseline = 'middle';
    ctx.fillText('Browser    File    Edit    View    History', 18, 13);

    const { x, y, w, h } = this.win;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
    rr(ctx, x, y, w, h, 12); ctx.fillStyle = '#e4e7ee'; ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, x, y, w, h, 12); ctx.clip();
    // traffic lights
    [['#ff5f57', 0], ['#febc2e', 1], ['#28c840', 2]].forEach(([c, i]) => {
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 20 + i * 20, y + 24, 6, 0, Math.PI * 2); ctx.fill();
    });
    // tabs
    const rects = this.tabRects();
    rects.forEach((r, i) => {
      if (r.w < 8) return;
      const on = i === this.active;
      rr(ctx, r.x, r.y, r.w, r.h + (on ? 6 : 0), 9);
      ctx.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,0.0)'; ctx.fill();
      if (!on && i !== this.active - 1) { ctx.fillStyle = '#b9bfcb'; ctx.fillRect(r.x + r.w, r.y + 9, 1, 14); }
      ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w - 30, r.h); ctx.clip();
      const tab = this.tabs[i];
      // favicon
      ctx.fillStyle = tab.kind === 'feed' ? '#111' : tab.kind === 'pdf' ? '#e5483b' : '#3b82f6';
      rr(ctx, r.x + 12, r.y + 9, 14, 14, 4); ctx.fill();
      if (tab.kind === 'feed') { ctx.fillStyle = '#ff3d6e'; ctx.beginPath(); ctx.arc(r.x + 19, r.y + 16, 3.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#2c2c30'; ctx.font = font(500, 12.5);
      ctx.fillText(tab.title, r.x + 33, r.y + 16.5);
      ctx.restore();
      // close x
      const cx = r.x + r.w - 17, cy = r.y + r.h / 2;
      ctx.strokeStyle = '#5b5f69'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 4, cy - 4); ctx.lineTo(cx + 4, cy + 4); ctx.moveTo(cx + 4, cy - 4); ctx.lineTo(cx - 4, cy + 4); ctx.stroke();
    });
    // toolbar
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y + 44, w, 40);
    rr(ctx, x + 120, y + 51, w - 240, 26, 13); ctx.fillStyle = '#eef0f4'; ctx.fill();
    const tab = this.tabs[this.active];
    ctx.fillStyle = '#55595f'; ctx.font = font(500, 13);
    const url = tab.kind === 'feed' ? 'scroll.example/for-you' : tab.kind === 'pdf' ? 'Biology summary.pdf' : 'docs.example/chapter-4';
    ctx.textAlign = 'center'; ctx.fillText(url, x + w / 2, y + 64); ctx.textAlign = 'left';
    ctx.fillStyle = '#d7dbe3'; ctx.fillRect(x, y + 84, w, 1);
    // page
    const py = y + 85, ph = h - 85;
    if (tab.kind === 'feed') {
      ctx.fillStyle = '#0f0f12'; ctx.fillRect(x, py, w, ph);
      const cw = Math.min(300, ph * 0.62), chh = ph - 40;
      const cx = x + w / 2 - cw / 2, cy = py + 20;
      const scroll = (this.t * 0.9) % 1;
      ctx.save(); rr(ctx, cx, cy, cw, chh, 14); ctx.clip();
      for (let k = -1; k < 2; k++) {
        const yy = cy + (k + 1 - scroll) * chh - chh;
        const gg = ctx.createLinearGradient(cx, yy, cx + cw, yy + chh);
        const hues = [[255, 94, 135], [80, 200, 220], [255, 190, 90]];
        const c = hues[(k + 3 + Math.floor(this.t * 0.9)) % 3];
        gg.addColorStop(0, `rgb(${c[0]},${c[1]},${c[2]})`); gg.addColorStop(1, '#2a2440');
        ctx.fillStyle = gg; ctx.fillRect(cx, yy, cw, chh);
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = font(700, 14);
        ctx.fillText('@someone · 0:07', cx + 14, yy + chh - 46);
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(cx + 14, yy + chh - 30, cw * 0.6, 8);
      }
      ctx.restore();
      ['♥', '💬', '↗'].forEach((s, i) => {
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = font(600, 20);
        ctx.fillText(s, cx + cw + 18, cy + chh * 0.45 + i * 46);
      });
    } else {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x, py, w, ph);
      ctx.fillStyle = '#1c1c1e'; ctx.font = font(700, 22);
      ctx.fillText(tab.kind === 'pdf' ? 'Photosynthesis' : 'Chapter 4 · Thermodynamics', x + 70, py + 50);
      ctx.fillStyle = '#c9ccd3';
      for (let i = 0; i < 9; i++) ctx.fillRect(x + 70, py + 85 + i * 22, (w - 140) * (i % 3 === 2 ? 0.6 : 0.95), 9);
      ctx.fillStyle = '#ffe58a'; ctx.globalAlpha = 0.55; ctx.fillRect(x + 70, py + 125, (w - 140) * 0.55, 12); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}
