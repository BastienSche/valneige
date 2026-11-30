// Sons synthétisés (aucun fichier) — démarre au premier toucher (contrainte iOS).
import { haptic } from './native.js';

let ctx = null;
let master = null;
let wind = null;
let enabled = true;
let music = true;
let musicGain = null;
let mode = 'calm';
let lastCoin = 0;

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  // se mélange à la musique du joueur et respecte le bouton silencieux
  if (navigator.audioSession) { try { navigator.audioSession.type = 'ambient'; } catch { /* ancien iOS */ } }
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.5 : 0;
  master.connect(ctx.destination);
  // vent d'ambiance
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + (Math.random() * 2 - 1) * 0.06) / 1.02;
    d[i] = last * 2.2;
  }
  // raccord de boucle
  for (let i = 0; i < 4000; i++) d[len - 4000 + i] = d[len - 4000 + i] * (1 - i / 4000) + d[i] * (i / 4000);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 420;
  f.Q.value = 0.6;
  wind = ctx.createGain();
  wind.gain.value = 0.008;
  src.connect(f).connect(wind).connect(master);
  src.start();
  musicGain = ctx.createGain();
  musicGain.gain.value = music ? 0.55 : 0;
  musicGain.connect(master);
  startMusic();
  return true;
}

export function unlockAudio() {
  if (!ensure()) return;
  // « interrupted » : état propre à iOS après un appel ou Siri
  if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
}

export function pauseAudio() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
export function resumeAudio() { if (ctx && ctx.state !== 'closed') ctx.resume().catch(() => {}); }

export function setSound(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.5 : 0;
}

export function setWind(v) {
  if (wind) wind.gain.setTargetAtTime(v * 0.14, ctx.currentTime, 0.8);
}

function tone(freq, t0, dur, { type = 'sine', vol = 0.2, to = null, out = master } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export function sfx(name, n = 0) {
  haptic(name);
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  if (name === 'coin') {
    if (t - lastCoin < 0.14) return;
    lastCoin = t;
    tone(1180, t, 0.09, { vol: 0.035 });
    tone(1570, t + 0.06, 0.14, { vol: 0.03 });
  } else if (name === 'coin2') {
    const f = 880 * Math.pow(2, [0, 2, 4, 7, 9, 12][n % 6] / 12);
    tone(f, t, 0.07, { type: 'square', vol: 0.045 });
    tone(f * 1.5, t + 0.05, 0.16, { type: 'square', vol: 0.04 });
  } else if (name === 'gate') {
    const f = 523 * Math.pow(2, Math.min(12, n) / 12);
    tone(f, t, 0.1, { type: 'triangle', vol: 0.16 });
    tone(f * 1.26, t + 0.06, 0.16, { type: 'triangle', vol: 0.14 });
  } else if (name === 'tick') tone(440, t, 0.14, { type: 'square', vol: 0.09 });
  else if (name === 'go') [523, 784, 1047].forEach((f) => tone(f, t, 0.5, { type: 'square', vol: 0.07 }));
  else if (name === 'boost') tone(180, t, 0.55, { type: 'sawtooth', vol: 0.09, to: 980 });
  else if (name === 'jump') tone(300, t, 0.2, { type: 'triangle', vol: 0.16, to: 760 });
  else if (name === 'land') { tone(150, t, 0.14, { vol: 0.2, to: 60 }); noise(t, 0.16, 0.12, 900); }
  else if (name === 'hit') { tone(170, t, 0.16, { type: 'square', vol: 0.1, to: 70 }); noise(t, 0.2, 0.16, 1400); }
  else if (name === 'crash') { tone(240, t, 0.5, { type: 'sawtooth', vol: 0.12, to: 48 }); noise(t, 0.5, 0.25, 800); }
  else if (name === 'hover') tone(700, t, 0.03, { type: 'sine', vol: 0.025 });
  else if (name === 'roar') { tone(130, t, 0.9, { type: 'sawtooth', vol: 0.2, to: 58 }); tone(95, t + 0.05, 1.0, { type: 'square', vol: 0.08, to: 50 }); }
  else if (name === 'quake') { noise(t, 5.2, 0.3, 190); noise(t + 0.3, 4.4, 0.12, 700); tone(46, t, 5, { type: 'sawtooth', vol: 0.16, to: 30 }); [0.9, 1.8, 2.8, 3.7].forEach((d) => tone(70, t + d, 0.8, { vol: 0.2, to: 28 })); }
  else if (name === 'chop') [0, 0.16, 0.32].forEach((d) => { noise(t + d, 0.09, 0.16, 2400); tone(210, t + d, 0.1, { type: 'square', vol: 0.09, to: 90 }); });
  else if (name === 'timber') { noise(t, 0.32, 0.1, 620); tone(120, t, 0.22, { vol: 0.14, to: 46 }); }
  else if (name === 'boom') { noise(t, 0.7, 0.16, 500); tone(90, t, 0.5, { vol: 0.2, to: 38 }); }
  else if (name === 'level') [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.11, 0.4, { type: 'square', vol: 0.075 }));
  else if (name === 'click') tone(520, t, 0.06, { type: 'triangle', vol: 0.09 });
  else if (name === 'build') {
    tone(120, t, 0.3, { type: 'square', vol: 0.1, to: 55 });
    [523, 659, 784, 1047].forEach((f, i) => tone(f, t + 0.18 + i * 0.09, 0.28, { type: 'triangle', vol: 0.14 }));
  } else if (name === 'error') tone(220, t, 0.2, { type: 'sawtooth', vol: 0.06, to: 140 });
  else if (name === 'win') [659, 784, 988, 1319].forEach((f, i) => tone(f, t + i * 0.1, 0.35, { type: 'triangle', vol: 0.13 }));
  else if (name === 'day') [392, 523, 659].forEach((f, i) => tone(f, t + i * 0.16, 0.5, { vol: 0.1 }));
}

function noise(t0, dur, vol, freq) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ctx.createBufferSource();
  src.buffer = b;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

// ───────── musique générative (aucun fichier) ─────────
const NOTE = (n) => 261.63 * Math.pow(2, n / 12);
const CHORDS = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12], [0, 4, 7], [4, 7, 11], [5, 9, 12], [7, 11, 14]];
const TUNE = [12, null, 16, 14, 12, null, 9, null, 11, null, 14, 12, 11, null, 7, null, 12, null, 16, 19, 16, null, 14, 12, 14, null, 12, 11, 12, null, null, null];
let step = 0;
let nextT = 0;
let timer = null;

function startMusic() {
  if (timer) return;
  nextT = ctx.currentTime + 0.1;
  timer = setInterval(() => {
    if (!ctx || ctx.state !== 'running' || !music || !enabled) { nextT = ctx ? ctx.currentTime + 0.1 : 0; return; }
    if (nextT < ctx.currentTime - 0.5) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.25) {
      playStep(step, nextT);
      nextT += 60 / (mode === 'ski' ? 152 : 104) / 2;
      step++;
    }
  }, 70);
}

function playStep(n, t) {
  const bar = Math.floor(n / 8) % CHORDS.length;
  const k = n % 8;
  const ch = CHORDS[bar];
  const ski = mode === 'ski';
  // basse
  if (k === 0 || k === 4 || (ski && k % 2 === 0)) tone(NOTE(ch[0] - 24 + (k === 4 ? 7 : 0)), t, 0.3, { type: 'triangle', vol: ski ? 0.16 : 0.12, out: musicGain });
  // arpège façon boîte à musique
  tone(NOTE(ch[(k * 2) % 3] + (k % 4 === 3 ? 12 : 0)), t, 0.35, { type: 'sine', vol: ski ? 0.05 : 0.045, out: musicGain });
  // mélodie, une phrase sur deux
  const m = TUNE[n % TUNE.length];
  if (m !== null && Math.floor(n / 64) % 2 === (ski ? 0 : 1)) tone(NOTE(m), t, 0.32, { type: ski ? 'square' : 'triangle', vol: ski ? 0.035 : 0.06, out: musicGain });
  // rythme
  if (ski) {
    if (k === 0 || k === 4) tone(130, t, 0.16, { vol: 0.24, to: 42, out: musicGain });
    if (k === 2 || k === 6) noise(t, 0.1, 0.05, 5000);
  } else if (k % 2 === 1) tone(5200, t, 0.03, { type: 'sine', vol: 0.006, out: musicGain });
}

export function setMusic(on) {
  music = on;
  if (musicGain) musicGain.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.2);
}

export function setMusicMode(m) {
  mode = m;
}
