// Tiny synthesized sound effects (no audio files). Quiet on purpose.
let ac = null;
let muted = false;
export function setMuted(m) { muted = m; }

function ctx() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  return ac;
}

function tone(type, f0, f1, dur, vol, when = 0) {
  const a = ctx();
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol, cutoff, when = 0) {
  const a = ctx();
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = cutoff;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + when);
}

export function sfx(name) {
  if (muted) return;
  try {
    if (name === 'peek') tone('sine', 520, 760, 0.12, 0.08);
    else if (name === 'pop') { tone('triangle', 300, 900, 0.14, 0.12); }
    else if (name === 'jump') tone('square', 220, 660, 0.18, 0.05);
    else if (name === 'hop') tone('triangle', 400, 800, 0.15, 0.08);
    else if (name === 'stomp') { tone('sine', 140, 50, 0.22, 0.35); noise(0.18, 0.25, 900); }
    else if (name === 'poof') tone('triangle', 500, 1300, 0.12, 0.08);
    else if (name === 'whack') { tone('sine', 240, 80, 0.14, 0.3); noise(0.07, 0.22, 2600); noise(0.04, 0.08, 7000, 0.01); }
    else if (name === 'shatter') {
      tone('sine', 180, 60, 0.2, 0.3); noise(0.32, 0.28, 7500);
      for (let i = 0; i < 7; i++) { const f = 2200 + Math.random() * 2600; tone('triangle', f, f * 0.85, 0.07, 0.035, 0.03 + i * 0.045); }
    }
    else if (name === 'clang') { tone('square', 700, 520, 0.25, 0.05); tone('sine', 1400, 1100, 0.3, 0.04); }
    else if (name === 'yay') { tone('triangle', 660, 660, 0.1, 0.08); tone('triangle', 880, 880, 0.14, 0.08, 0.1); }
  } catch { /* audio not available */ }
}
