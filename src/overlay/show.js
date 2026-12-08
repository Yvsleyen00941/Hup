// One appearance of the little guy, as a small state machine driven by update(dt).
// Geometry is in overlay-local px. `ledge` is where he stands (the browser window's top edge, or the top of
// the page when the window touches the top of the screen). `tab` is the doomscroll tab's row and its rough
// horizontal extent; `target` is the spot on it he hammers. He doesn't need to hit the close button:
// he cracks the tab, it shatters, and main closes the real tab under the pieces.
import { drawGuy } from './guy.js';
import { sfx } from './sfx.js';

const ease = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// Arm angles for the mallet (0 = hanging down, pi/2 = forward, pi = straight up).
const ARM_REST = 1.0;           // mallet head down in front of him, touching the tab
const ARM_UP = Math.PI + 0.8;   // raised over his head, a little behind
const ARM_SHOULDER = Math.PI + 1.1;
const REACH = 43;               // where the mallet lands, in guy units in front of his feet
const BREAK_W = 150;           // how wide a piece of tab he breaks out, in guy units
const DEFAULT_THEME = { fill: '#ffffff', fill2: '#f1f2f5', text: '#2c2c30', edge: 'rgba(0,0,0,0.14)', crack: 'rgba(34,34,42,0.85)', glint: 'rgba(255,255,255,0.95)' };

export class Show {
  /**
   * opts: { ledge: {x0, x1, y}, target: {x, y}, tab: {x0, x1, top, h}, theme: {fill, fill2, text, crack, glint},
   *         kind: 'safari' | 'chromium',
   *         countdown: seconds, text: {...}, scale, view: {w, h}, sound }
   * events: onStomp() -> called once, at the last blow (main closes the tab now; the pieces burst out once it's gone), onDone()
   */
  constructor(opts, events) {
    this.o = opts;
    this.ev = events;
    this.scale = opts.scale || 1.15;
    this.text = opts.text;
    this.sound = opts.sound !== false;
    this.t = 0;          // time in current phase
    this.total = 0;
    this.phase = 'rise';
    this.particles = [];
    this.bubble = null;  // { text, born }
    this.blinkAt = 1.2;
    this.tassel = 0; this.tasselV = 0;
    this.lastX = 0;
    this.look = { x: 0, y: 0 };
    this.cursor = null;
    this.result = null;  // 'closed' | 'failed'

    const { ledge, target } = opts;
    // Peek in a little away from the tab, on the side with more room, so he has to walk over.
    const room = (ledge.x1 - target.x) > (target.x - ledge.x0) ? 1 : -1;
    this.x = clamp(target.x + room * 150 * this.scale, ledge.x0 + 30, ledge.x1 - 30);
    if (Math.abs(this.x - target.x) < 60) this.x = clamp(target.x - room * 150, ledge.x0 + 30, ledge.x1 - 30);
    this.y = ledge.y + 62 * this.scale;
    this.face = target.x < this.x ? -1 : 1;
    this.lastX = this.x;
    this.g = { walk: 0, walkAmt: 0, bob: 0, squash: 1, armF: 0, armB: 0, wag: 0, brows: 'neutral', mouth: 'flat', blink: 0, shadow: 0, point: false, hammer: 0, lean: 0 };
    this.clip = true; // hide whatever is below the ledge (he is "behind" the window)
    this.tab = opts.tab || { x0: target.x - 110, x1: target.x + 110, top: target.y - 15, h: 30 };
    this.theme = { ...DEFAULT_THEME, ...(opts.theme || {}) };
    this.rnd = rng(Math.floor(Math.random() * 4294967295));
    this.hits = 0;          // blows landed
    this.crack = null;      // { P, rect, rays, ring } once the first blow lands; coordinates relative to P
    this.crackLevel = 0; this.crackPrev = 0; this.crackGrow = 1; this.crackAlpha = 1;
    this.shards = [];
    this.final = false; this.leftEarly = false; this.after = null;
    if (this.sound) sfx('peek');
  }

  // --- inputs from main ---
  setGeometry(ledge, target, tab) {
    const dx = ledge.x0 - this.o.ledge.x0, dy = ledge.y - this.o.ledge.y;
    this.o.ledge = ledge;
    const busy = this.crack || ['jump', 'land', 'tool', 'whack', 'hold', 'fall'].includes(this.phase);
    if (!busy) { this.o.target = target; if (tab) this.tab = tab; }
    else {
      // Mid-hammering: keep his aim, just ride along with the window.
      this.o.target = { x: this.o.target.x + dx, y: this.o.target.y + dy };
      this.tab = { ...this.tab, x0: this.tab.x0 + dx, x1: this.tab.x1 + dx, top: this.tab.top + dy };
      if (this.crack) { this.crack.P.x += dx; this.crack.P.y += dy; }
      if (this.landY != null) this.landY += dy;
    }
    if (this.standX != null) this.standX += dx;
    this.x += dx; this.y += dy;
  }
  userLeft() {
    if (['rise', 'peek', 'pop', 'scold', 'walk', 'crouch'].includes(this.phase)) this.go('cheer');
    else if (!this.final) this.leftEarly = true; // he climbs down first, then cheers
  }
  stompResult(ok) { this.result = ok ? 'closed' : 'failed'; }
  setCursor(c) { this.cursor = c; }

  say(text) { this.bubble = text ? { text, born: this.total } : null; }
  go(phase) {
    this.phase = phase;
    this.t = 0;
    const T = this.text;
    const S = this.scale;
    if (phase === 'scold') { this.say(T.scold); }
    if (phase === 'walk') {
      this.say(null);
      const { ledge, target } = this.o;
      const dir = Math.sign(target.x - this.x) || this.face;
      this.face = dir;
      // stand so that the mallet comes down on the target
      this.standX = clamp(target.x - dir * REACH * S, ledge.x0 + 16, ledge.x1 - 16);
    }
    if (phase === 'cheer') { this.say(T.cheer); if (this.sound) sfx('yay'); }
    if (phase === 'brag') { this.say(T.brag); }
    if (phase === 'fail') { this.say(T.failed); if (this.sound) sfx('clang'); }
    if (phase === 'exit') { this.say(null); }
    if (phase === 'jump') {
      this.jumpFrom = { x: this.x, y: this.y };
      this.landY = this.tab.top + this.tab.h * 0.62;
      if (this.sound) sfx('jump');
    }
    if (phase === 'tool' && this.sound) sfx('poof');
    if (phase === 'hop') { this.jumpFrom = { x: this.x, y: this.y }; if (this.sound) sfx('hop'); }
    if (phase === 'whack') { this.hitDone = false; this.armFrom = this.g.armF; }
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    this.total += dt;
    const { ledge, target } = this.o;
    const S = this.scale;
    const g = this.g;
    g.wag = 0; g.point = false;
    if (this.crackGrow < 1) this.crackGrow = Math.min(1, this.crackGrow + dt / 0.09);
    if (this.fading) this.crackAlpha = Math.max(0, this.crackAlpha - dt / 0.45);
    const climbDown = () => { this.fading = true; this.after = 'cheer'; this.go('hop'); };

    switch (this.phase) {
      case 'rise': { // only cap and eyes come up over the edge
        const k = ease.out(clamp(this.t / 0.5, 0, 1));
        this.y = ledge.y + lerp(62, 34, k) * S;
        g.brows = 'neutral'; g.mouth = 'o';
        if (this.t >= 0.5) this.go('peek');
        break;
      }
      case 'peek': { // look left, look right
        this.y = ledge.y + 34 * S;
        const k = this.t / 1.0;
        this.look.x = k < 0.35 ? -1 : k < 0.7 ? 1 : 0.4 * this.face;
        this.look.y = 0.5;
        if (this.t >= 1.0) { this.go('pop'); if (this.sound) sfx('pop'); }
        break;
      }
      case 'pop': {
        const k = clamp(this.t / 0.42, 0, 1);
        const up = Math.sin(k * Math.PI) * 26;
        this.y = ledge.y + lerp(34 * S, 0, ease.out(k)) - up * S;
        g.squash = k < 1 ? lerp(1.15, 1, k) : 1;
        g.shadow = k;
        if (k >= 1) { this.clip = false; this.y = ledge.y; g.squash = 0.86; this.go('scold'); }
        break;
      }
      case 'scold': {
        this.y = ledge.y;
        g.squash = lerp(g.squash, 1, 0.2);
        g.brows = 'stern'; g.mouth = Math.sin(this.total * 9) > 0.2 && this.t < 1.2 ? 'open' : 'flat';
        g.armF = -2.5; g.wag = Math.sin(this.total * 10) * 0.35; g.point = true;
        g.armB = 0.2;
        g.shadow = 1;
        const left = Math.ceil(this.o.countdown - this.t);
        if (this.t > 2.4) this.say(this.text.countdown.replace('{n}', String(Math.max(1, left))));
        if (this.t >= this.o.countdown) this.go('walk');
        break;
      }
      case 'walk': {
        const dx = this.standX - this.x;
        if (Math.abs(dx) > 0.5) this.face = dx < 0 ? -1 : 1;
        const speed = 190 * S;
        const step = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
        this.x += step;
        this.y = ledge.y;
        g.walk += dt * 15; g.walkAmt = 1;
        g.bob = Math.abs(Math.sin(g.walk)) * 2.2;
        g.armF = Math.sin(g.walk) * 0.5; g.armB = -Math.sin(g.walk) * 0.5;
        g.brows = 'stern'; g.mouth = 'flat';
        if (Math.abs(this.standX - this.x) < 1) {
          this.x = this.standX;
          this.face = Math.sign(target.x - this.x) || this.face; // turn to the spot he'll hit
          this.go('crouch');
        }
        break;
      }
      case 'crouch': {
        g.walkAmt = lerp(g.walkAmt, 0, 0.4); g.bob = 0;
        g.squash = lerp(1, 0.72, ease.out(clamp(this.t / 0.16, 0, 1)));
        g.armF = -0.6; g.armB = -0.6; g.mouth = 'flat';
        if (this.t >= 0.2) this.go('jump');
        break;
      }
      case 'jump': { // up off the ledge, then down onto the tab
        const up = 0.3, down = 0.2;
        const peakY = Math.min(this.jumpFrom.y, this.landY) - (14 + Math.abs(this.landY - this.jumpFrom.y) * 0.25) * S;
        g.walkAmt = 0;
        if (this.t < up) {
          const k = ease.out(this.t / up);
          this.y = lerp(this.jumpFrom.y, peakY, k);
          g.squash = lerp(1.25, 1.05, k);
          g.armF = 2.6; g.armB = -2.6; g.mouth = 'grin'; g.brows = 'stern';
        } else {
          const k = clamp((this.t - up) / down, 0, 1);
          this.y = lerp(peakY, this.landY, k * k);
          g.squash = 1.15;
          g.armF = 2.9; g.armB = -2.9;
          if (k >= 1) {
            this.y = this.landY; g.squash = 0.7;
            this.puff(this.x, this.landY, 8);
            if (this.sound) sfx('hop');
            this.go('land');
          }
        }
        g.shadow = 0;
        break;
      }
      case 'land': { // he looks down at the tab under his feet
        this.y = this.landY;
        g.squash = lerp(g.squash, 1, 0.2);
        g.armF = lerp(g.armF, 0.3, 0.2); g.armB = lerp(g.armB, 0.1, 0.2);
        g.brows = 'stern'; g.mouth = 'flat';
        if (this.leftEarly) { climbDown(); break; }
        if (this.t >= 0.22) this.go('tool');
        break;
      }
      case 'tool': { // a mallet, from nowhere
        this.y = this.landY;
        const k = clamp(this.t / 0.3, 0, 1);
        g.hammer = ease.back(k);
        g.armF = lerp(0.3, ARM_REST, ease.out(k));
        g.mouth = 'grin'; g.brows = 'stern';
        if (this.t < dt * 1.5) this.sparkle(this.x + 30 * S * this.face, this.y - 25 * S);
        if (this.leftEarly) { climbDown(); break; }
        if (this.t >= 0.4) this.go('whack');
        break;
      }
      case 'whack': {
        const last = this.hits === 2;
        const W = last ? 0.42 : 0.26, ST = 0.07, H = last ? 0 : 0.17;
        this.y = this.landY;
        g.brows = 'stern'; g.mouth = last ? 'grin' : 'flat';
        g.armB = -0.4;
        if (this.t < W) { // wind up over his head
          if (this.leftEarly) { climbDown(); break; }
          const k = ease.out(this.t / W);
          g.armF = lerp(this.armFrom, ARM_UP, k);
          g.lean = lerp(0, -0.16, k);
          g.squash = lerp(1, last ? 1.1 : 1.05, k);
          if (last) this.y = this.landY - Math.sin(k * Math.PI / 2) * 5 * S;
        } else if (this.t < W + ST) { // and down
          const k = (this.t - W) / ST;
          g.armF = lerp(ARM_UP, ARM_REST, k * k);
          g.lean = lerp(-0.16, 0.18, k);
          g.squash = lerp(1.05, 0.95, k);
        } else {
          if (!this.hitDone) {
            this.hitDone = true;
            g.armF = ARM_REST; g.squash = 0.84;
            this.impact(last);
            if (last) { this.go('hold'); break; }
          }
          const r = this.t - W - ST;
          g.armF = ARM_REST - Math.sin(r * 30) * Math.exp(-r * 14) * 0.25; // small bounce off the tab
          g.lean = lerp(g.lean, 0.06, 0.25);
          g.squash = lerp(g.squash, 1, 0.25);
          if (r >= H) { this.hits++; this.go('whack'); }
        }
        break;
      }
      case 'hold': { // the cracks spread; main is closing the real tab under the piece we drew
        this.y = this.landY;
        g.armF = ARM_REST; g.lean = lerp(g.lean, 0.08, 0.2); g.squash = lerp(g.squash, 1, 0.2);
        g.mouth = 'grin'; g.brows = 'happy';
        if (this.result === 'closed') { this.shatter(); this.go('fall'); }
        else if (this.result === 'failed' || this.t > 2.5) { this.result = 'failed'; this.fading = true; this.go('fail'); }
        break;
      }
      case 'fall': { // nothing under his feet any more
        const hang = 0.3;
        g.armF = lerp(g.armF, 2.5, 0.2); g.armB = lerp(g.armB, -2.5, 0.2);
        g.brows = 'worried'; g.mouth = 'o'; g.lean = lerp(g.lean, 0, 0.2);
        if (this.t < hang) { this.y = this.landY; break; }
        if (ledge.y > this.landY + 2) { // the page is below: drop onto it
          this.vy = (this.vy || 0) + 2300 * dt;
          this.y += this.vy * dt;
          g.squash = 1.12;
          if (this.y >= ledge.y) {
            this.y = ledge.y; this.vy = 0; g.squash = 0.72; g.shadow = 1;
            this.puff(this.x, ledge.y, 8);
            if (this.sound) sfx('stomp');
            this.go('brag');
          }
        } else { this.after = 'brag'; this.go('hop'); } // the window edge is above: hop back up
        break;
      }
      case 'brag': { // mallet over the shoulder
        this.y = ledge.y;
        g.squash = lerp(g.squash, 1, 0.2); g.shadow = 1; g.lean = lerp(g.lean, -0.05, 0.2);
        g.armF = lerp(g.armF, ARM_SHOULDER, 0.18); g.armB = lerp(g.armB, 0.5, 0.2);
        g.brows = 'happy'; g.mouth = 'smile';
        if (this.t > 1.7) g.hammer = Math.max(0, 1 - (this.t - 1.7) / 0.2);
        if (this.t > 1.7 && this.t - dt <= 1.7) { this.sparkle(this.x - 20 * S * this.face, this.y - 55 * S); if (this.sound) sfx('poof'); }
        if (this.t > 2.0) this.go('exit');
        break;
      }
      case 'fail': { // the tab didn't close
        this.y = this.landY;
        g.armF = lerp(g.armF, ARM_REST, 0.2); g.lean = lerp(g.lean, 0, 0.2);
        g.brows = 'worried'; g.mouth = 'o';
        if (this.t > 1.9) { this.after = 'exit'; this.go('hop'); }
        break;
      }
      case 'hop': { // back onto the ledge
        const d = 0.45;
        const k = clamp(this.t / d, 0, 1);
        this.y = lerp(this.jumpFrom.y, ledge.y, k) - Math.sin(k * Math.PI) * 40 * S;
        g.armF = lerp(g.armF, 2.4, 0.2); g.armB = -2.4; g.squash = 1.08; g.lean = 0;
        if (this.after !== 'brag') g.hammer = Math.max(0, g.hammer - dt / 0.25);
        if (k >= 1) { this.y = ledge.y; g.squash = 0.85; g.shadow = 1; const next = this.after || 'exit'; this.after = null; this.go(next); }
        break;
      }
      case 'cheer': {
        this.y = (this.clip ? this.y : ledge.y) - Math.max(0, Math.sin(this.t * 9)) * 9 * S;
        if (this.clip) { this.clip = false; this.y = ledge.y; }
        g.armF = -2.8 + Math.sin(this.t * 9) * 0.2; g.armB = -2.8 - Math.sin(this.t * 9) * 0.2;
        g.brows = 'happy'; g.mouth = 'grin'; g.walkAmt = 0; g.shadow = 1;
        g.hammer = Math.max(0, g.hammer - dt / 0.25);
        if (this.t > 1.8) { this.y = ledge.y; this.go('exit'); }
        break;
      }
      case 'exit': { // sink back behind the window edge
        this.clip = true;
        const k = ease.inOut(clamp(this.t / 0.5, 0, 1));
        this.y = ledge.y + k * 70 * S;
        g.armF = lerp(g.armF, 0, 0.2); g.armB = lerp(g.armB, 0, 0.2);
        g.squash = lerp(g.squash, 1, 0.2);
        g.hammer = Math.max(0, g.hammer - dt / 0.2);
        g.shadow = 1 - k;
        if (this.t > 0.6) { this.phase = 'done'; if (this.ev.onDone) this.ev.onDone(); }
        break;
      }
      default: break;
    }

    // Eyes follow the cursor while he scolds; otherwise look where he goes, or down at the tab.
    if (this.phase === 'scold' && this.cursor) {
      const dx = this.cursor.x - this.x, dy = this.cursor.y - (this.y - 40 * S);
      const d = Math.hypot(dx, dy) || 1;
      this.look.x = lerp(this.look.x, dx / d, 0.2);
      this.look.y = lerp(this.look.y, dy / d, 0.2);
    } else if (this.phase !== 'peek') {
      const down = ['jump', 'land', 'tool', 'whack', 'hold', 'fall'].includes(this.phase);
      this.look.x = lerp(this.look.x, this.face * 0.6, 0.15);
      this.look.y = lerp(this.look.y, down ? 0.95 : 0.2, 0.15);
    }

    // Blink now and then
    if (this.total > this.blinkAt) { g.blink = 1; if (this.total > this.blinkAt + 0.12) { g.blink = 0; this.blinkAt = this.total + 2 + Math.random() * 2.5; } }

    // Tassel swings with horizontal motion
    const vx = (this.x - this.lastX) / dt;
    this.lastX = this.x;
    this.tasselV += (-this.tassel * 60 - this.tasselV * 6 - vx * 0.02) * dt;
    this.tassel = clamp(this.tassel + this.tasselV * dt, -1.1, 1.1);

    // Particles and shards
    for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g ?? 420) * dt; p.vx *= 0.97; }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const sh of this.shards) { sh.life -= dt; sh.ox += sh.vx * dt; sh.oy += sh.vy * dt; sh.vy += 1700 * dt; sh.vx *= 0.99; sh.rot += sh.w * dt; }
    this.shards = this.shards.filter((sh) => sh.life > 0 && sh.c.y + sh.oy < this.o.view.h + 80);
  }

  // --- effects ---
  burst(x, y) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const v = 120 + Math.random() * 160;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.45 + Math.random() * 0.3, max: 0.75, star: i % 3 === 0 });
    }
    this.ring = { x, y, born: this.total };
  }
  puff(x, y, n) { // landing dust
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      this.particles.push({ x: x + side * 8, y, vx: side * (40 + Math.random() * 70), vy: -20 - Math.random() * 40, g: 60, life: 0.35 + Math.random() * 0.2, max: 0.55, color: 'rgba(255,255,255,0.9)', r: 2.2 });
    }
  }
  sparkle(x, y) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.particles.push({ x, y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, g: 0, life: 0.3, max: 0.3, star: true, r: 2.4 });
    }
  }

  /**
   * Where the mallet lands, and how the piece of tab around it breaks: a row of jagged columns,
   * most split once across, like a cracked tile. Coordinates are relative to the impact point P.
   */
  makeCrack() {
    const S = this.scale, tab = this.tab, rnd = this.rnd;
    const P = {
      x: clamp(this.x + REACH * S * this.face, tab.x0 + 8, tab.x1 - 8),
      y: clamp(this.y + 1.5 * S, tab.top + 6, tab.top + tab.h - 5),
    };
    const half = BREAK_W * S / 2;
    const rect = { x0: Math.max(tab.x0, P.x - half) - P.x, x1: Math.min(tab.x1, P.x + half) - P.x, y0: tab.top - P.y, y1: tab.top + tab.h - P.y };
    const W = rect.x1 - rect.x0, H = rect.y1 - rect.y0;
    const cols = Math.max(3, Math.round(W / (26 * S)));
    const cw = W / cols;
    const xt = [], xb = [], xm = [], ym = [];
    for (let k = 0; k <= cols; k++) {
      const base = rect.x0 + k * cw, edge = k === 0 || k === cols;
      xt.push(edge ? base : base + (rnd() - 0.5) * cw * 0.7);
      xb.push(edge ? base : base + (rnd() - 0.5) * cw * 0.7);
      xm.push(edge ? base : (xt[k] + xb[k]) / 2 + (rnd() - 0.5) * cw * 0.35);
      ym.push(rect.y0 + H * (0.32 + rnd() * 0.36));
    }
    const pieces = [], cuts = [];
    for (let k = 0; k < cols; k++) {
      const TL = { x: xt[k], y: rect.y0 }, TR = { x: xt[k + 1], y: rect.y0 };
      const ML = { x: xm[k], y: ym[k] }, MR = { x: xm[k + 1], y: ym[k + 1] };
      const BL = { x: xb[k], y: rect.y1 }, BR = { x: xb[k + 1], y: rect.y1 };
      if (rnd() < 0.78) {
        pieces.push([TL, TR, MR, ML], [ML, MR, BR, BL]);
        cuts.push([ML, MR]);
      } else pieces.push([TL, TR, MR, BR, BL, ML]);
      if (k > 0) cuts.push([TL, ML], [ML, BL]);
    }
    // a few short cracks straight out of the dent
    const rays = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + (rnd() - 0.5) * 0.6, len = 9 + rnd() * 14;
      const mid = { x: Math.cos(a + (rnd() - 0.5) * 0.5) * len * 0.55, y: Math.sin(a + (rnd() - 0.5) * 0.5) * len * 0.55 };
      rays.push([{ x: 0, y: 0 }, mid, { x: Math.cos(a) * len, y: Math.sin(a) * len }]);
    }
    this.crack = { P, rect, pieces, cuts, rays };
  }

  impact(last) {
    if (!this.crack) this.makeCrack();
    const { P } = this.crack;
    this.crackPrev = this.crackLevel;
    this.crackLevel = Math.min(3, this.crackLevel + 1);
    this.crackGrow = 0;
    if (this.sound) sfx('whack');
    for (let i = 0; i < (last ? 12 : 6); i++) { // chips
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const v = 90 + Math.random() * 150;
      this.particles.push({ x: P.x, y: P.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.25, max: 0.6, color: this.theme.fill, r: 1.8 + Math.random() * 1.6, ink: true });
    }
    this.ring = { x: P.x, y: P.y, born: this.total };
    if (last) {
      this.final = true;
      if (this.ev.onStomp) this.ev.onStomp();
    }
  }

  shatter() {
    const { P, pieces } = this.crack;
    const rnd = this.rnd;
    for (const poly of pieces) {
      let cx = 0, cy = 0;
      for (const p of poly) { cx += p.x; cy += p.y; }
      cx /= poly.length; cy /= poly.length;
      const near = 1 / (1 + Math.abs(cx) / 70); // pieces next to the blow fly harder
      this.shards.push({
        c: { x: P.x + cx, y: P.y + cy },
        pts: poly.map((p) => ({ x: P.x + p.x, y: P.y + p.y })), // where they were, absolute
        ox: 0, oy: 0,
        vx: cx * (0.9 + rnd() * 1.1) + Math.sign(cx || 1) * (30 + rnd() * 90) * near,
        vy: -(70 + rnd() * 160) * (0.6 + near) + cy * 2,
        w: (rnd() - 0.5) * 10, rot: 0,
        life: 1.3 + rnd() * 0.5, max: 0.4,
      });
    }
    for (let i = 0; i < 10; i++) { // crumbs
      const a = -Math.PI / 2 + (rnd() - 0.5) * 2.8, v = 80 + rnd() * 200;
      this.particles.push({ x: P.x + (rnd() - 0.5) * 30, y: P.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + rnd() * 0.4, max: 0.8, color: this.theme.fill, r: 1.4 + rnd() * 1.4, ink: true });
    }
    this.crackLevel = 0;
    if (this.sound) sfx('shatter');
  }

  // --- drawing ---
  /** Tab material for the pieces: its fill with a soft top light, around height y. No title: its real place is a guess. */
  drawTabFace(ctx, y) {
    const tab = this.tab, th = this.theme;
    const grad = ctx.createLinearGradient(0, tab.top, 0, tab.top + tab.h);
    grad.addColorStop(0, th.fill); grad.addColorStop(1, th.fill2 || th.fill);
    ctx.fillStyle = grad;
    ctx.fillRect(tab.x0 - 400, tab.top - 40, tab.x1 - tab.x0 + 800, tab.h + 80);
  }

  drawCracks(ctx) {
    const c = this.crack;
    if (!c || this.crackLevel === 0 || this.crackAlpha <= 0) return;
    const { P, rect, cuts, rays } = c;
    const th = this.theme;
    ctx.save();
    ctx.globalAlpha = this.crackAlpha;
    ctx.translate(P.x, P.y);
    ctx.beginPath(); ctx.rect(rect.x0, rect.y0, rect.x1 - rect.x0, rect.y1 - rect.y0); ctx.clip();
    // cracks spread out from the blow: each hit reveals more of the pattern
    const radii = [0, 20, 58, 420];
    const R = lerp(radii[this.crackPrev], radii[this.crackLevel], ease.out(this.crackGrow));
    ctx.beginPath(); ctx.arc(0, 0, Math.max(0.1, R), 0, Math.PI * 2); ctx.clip();
    const path = new Path2D();
    for (const [a, b] of cuts) { path.moveTo(a.x, a.y); path.lineTo(b.x, b.y); }
    for (const r of rays) { path.moveTo(r[0].x, r[0].y); for (let i = 1; i < r.length; i++) path.lineTo(r[i].x, r[i].y); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.save(); ctx.translate(0.7, 0.9); ctx.strokeStyle = th.glint; ctx.lineWidth = 1.3; ctx.stroke(path); ctx.restore();
    ctx.strokeStyle = th.crack; ctx.lineWidth = 1.4; ctx.stroke(path);
    const lv = this.crackLevel;
    ctx.fillStyle = th.crack;
    ctx.beginPath(); ctx.ellipse(0, 0, 2.4 + lv * 0.7, 1.5 + lv * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawShards(ctx) {
    const th = this.theme;
    for (const sh of this.shards) {
      ctx.save();
      ctx.globalAlpha = clamp(sh.life / sh.max, 0, 1);
      ctx.translate(sh.c.x + sh.ox, sh.c.y + sh.oy);
      ctx.rotate(sh.rot);
      ctx.translate(-sh.c.x, -sh.c.y);
      const path = new Path2D();
      path.moveTo(sh.pts[0].x, sh.pts[0].y);
      for (let i = 1; i < sh.pts.length; i++) path.lineTo(sh.pts[i].x, sh.pts[i].y);
      path.closePath();
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
      ctx.fillStyle = th.fill; ctx.fill(path);
      ctx.restore();
      ctx.save(); ctx.clip(path); this.drawTabFace(ctx, sh.c.y); ctx.restore();
      ctx.strokeStyle = th.crack; ctx.lineWidth = 1.1; ctx.globalAlpha *= 0.75; ctx.stroke(path);
      ctx.restore();
    }
  }

  draw(ctx) {
    const { ledge } = this.o;
    const S = this.scale;

    this.drawCracks(ctx);

    // impact ring
    if (this.ring) {
      const k = (this.total - this.ring.born) / 0.3;
      if (k < 1) {
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 * (1 - k) + 0.8;
        ctx.beginPath(); ctx.ellipse(this.ring.x, this.ring.y, 6 + k * 30 * S, 3 + k * 10 * S, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    this.drawShards(ctx);

    ctx.save();
    if (this.clip) { ctx.beginPath(); ctx.rect(0, 0, this.o.view.w, ledge.y); ctx.clip(); }
    drawGuy(ctx, { ...this.g, x: this.x, y: this.y, scale: S, face: this.face, look: this.look, tassel: this.tassel });
    ctx.restore();

    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color || (p.star ? '#f4b731' : '#ffffff');
      ctx.strokeStyle = '#2a1e1b'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r || (p.star ? 3.2 : 2.4), 0, Math.PI * 2); ctx.fill();
      if (!p.color || p.ink) ctx.stroke();
      ctx.restore();
    }

    if (this.bubble) this.drawBubble(ctx);
  }

  drawBubble(ctx) {
    const S = this.scale;
    const text = this.bubble.text;
    const age = this.total - this.bubble.born;
    const pop = age < 0.25 ? ease.back(age / 0.25) : 1;
    ctx.save();
    ctx.font = '600 15px "SF Pro Text", "Segoe UI", system-ui, sans-serif';
    const w = Math.ceil(ctx.measureText(text).width) + 26;
    const h = 34;
    const headY = this.y - 62 * S;
    const side = this.x > this.o.view.w - w - 60 ? -1 : 1;
    let bx = this.x + side * 22 * S - (side < 0 ? w : 0);
    bx = clamp(bx, 8, this.o.view.w - w - 8);
    let by = headY - h - 8;
    if (by < 6) by = headY + 70 * S; // no room above: put it below
    const ax = clamp(this.x + side * 10 * S, bx + 14, bx + w - 14);
    ctx.translate(ax, by + h);
    ctx.scale(pop, pop);
    ctx.translate(-ax, -(by + h));
    ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2a1e1b'; ctx.lineWidth = 2;
    ctx.beginPath();
    const r = 13;
    ctx.moveTo(bx + r, by);
    ctx.arcTo(bx + w, by, bx + w, by + h, r);
    ctx.arcTo(bx + w, by + h, bx, by + h, r);
    ctx.lineTo(ax + 6, by + h);
    ctx.lineTo(ax - side * 4, by + h + 9);
    ctx.lineTo(ax - 6, by + h);
    ctx.arcTo(bx, by + h, bx, by, r);
    ctx.arcTo(bx, by, bx + w, by, r);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
    ctx.fillStyle = '#1c1c1e';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + 13, by + h / 2 + 1);
    ctx.restore();
  }
}
