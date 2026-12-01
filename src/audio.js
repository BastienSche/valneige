// Son du jeu : tout est synthétisé, aucun fichier. Démarre au premier toucher (contrainte iOS).
// Trois voies réglables (musique, effets, ambiance) → limiteur → sortie.
import { haptic, mobile } from './native.js';
import { makeKit, hz } from './sound/synth.js';
import { makeMusic } from './sound/music.js';
import { makeAmbience } from './sound/ambience.js';

const LEVEL = [0, 0.4, 0.75, 1.15]; // coupé, bas, moyen, fort
let ctx = null, master = null, bus = {}, kits = {}, song = null, amb = null, tone = null;
let world = 'valneige', vol = { music: 2, fx: 2, amb: 2 }, quiet = 0, mode = 'calm', timer = null, nextT = 0, ext = 0;
let scene = { high: 0, near: 1, people: 0, night: false, weather: 'sun' }, beat = 0, gone = false;
const last = {};

/** assemble les voies dans un contexte (celui du jeu, ou hors ligne pour les mesures) */
export function buildGraph(c, w, light = false) {
  const lim = c.createDynamicsCompressor(), m = c.createGain(), b = {};
  lim.threshold.value = -12; lim.knee.value = 10; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.18;
  m.gain.value = 0.9;
  m.connect(lim).connect(c.destination);
  for (const k of ['music', 'fx', 'amb']) { b[k] = c.createGain(); b[k].connect(m); }
  // la musique passe dans un filtre : elle s'étouffe quand un menu est ouvert
  const f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 18000; f.Q.value = 0.4;
  const mix = c.createGain();
  mix.connect(f).connect(b.music);
  // téléphone : écho plus court, c'est lui qui coûte le plus
  const kit = makeKit(c, mix, (w === 'nordlys' || w === 'lune' || w === 'titan' ? 3.4 : 2.2) * (light ? 0.45 : 1)), fx = makeKit(c, b.fx, light ? 0.6 : 1.3);
  return { master: m, bus: b, mix, filter: f, kit, fx, song: makeMusic(kit, w, 1 + (Date.now() % 97)), amb: makeAmbience(fx, b.amb, w) };
}

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  // se mélange à la musique du joueur et respecte le bouton silencieux
  if (navigator.audioSession) { try { navigator.audioSession.type = 'ambient'; } catch { /* ancien iOS */ } }
  ctx = new AC();
  const g = buildGraph(ctx, world, mobile);
  ({ master, bus, song, amb } = g);
  kits = { music: g.kit, fx: g.fx };
  tone = { f: g.filter, mix: g.mix };
  apply();
  nextT = ctx.currentTime + 0.4;
  timer ||= setInterval(run, 60);
  return true;
}
function apply() { if (ctx) for (const k in bus) bus[k].gain.setTargetAtTime((LEVEL[vol[k]] ?? 0.75) * (k === 'music' ? 0.8 : 1), ctx.currentTime, 0.12); }

const part = (v) => (v > 0 ? Math.min(1, v) : 0); // une valeur folle (NaN) vaut 0
let slow = 0;
function run() {
  if (!ctx || ctx.state !== 'running') { nextT = ctx ? ctx.currentTime + 0.1 : 0; return; }
  if (vol.music) {
    if (nextT < ctx.currentTime - 0.5) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.28) {
      const t = nextT;
      nextT += song.beat();
      song.tick(t);
    }
  } else nextT = ctx.currentTime + 0.1;
  // l'image ne bouge plus (téléphone debout, incident) : le souffle s'arrête avec elle
  const stuck = performance.now() - beat > 1600;
  if (stuck !== gone) { gone = stuck; bus.amb.gain.setTargetAtTime(stuck ? 0 : LEVEL[vol.amb] ?? 0.75, ctx.currentTime, 0.25); if (stuck) ext = 0; }
  if (vol.amb && ++slow % 5 === 0) amb.update({ ...scene, ext, quiet: mode === 'ski' });
}

export function unlockAudio() {
  if (!ensure()) return;
  // « interrupted » : état propre à iOS après un appel ou Siri
  if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
}
export function pauseAudio() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
export function resumeAudio() { if (ctx && ctx.state !== 'closed') ctx.resume().catch(() => {}); }

/** monde joué : choisit la partition (avant le premier toucher) */
export function setWorld(id) { world = id; }
/** volumes 0 à 3 : { music, fx, amb } */
export function setVolumes(v) { vol = { ...vol, ...v }; apply(); }
/** anciens réglages (son et musique oui/non) → volumes */
export function volumesOf(s) {
  if (s.vol) return s.vol;
  return { music: s.sound === false || s.music === false ? 0 : 2, fx: s.sound === false ? 0 : 2, amb: s.sound === false ? 0 : 2 };
}
export const songTitle = () => song?.song.title || '';

/** ce qui se passe : { hour, night, weather, visitors, dist, menu, alert, paused } */
export function setScene(s) {
  beat = performance.now();
  scene = { high: part((s.dist - 130) / 320), near: part(1 - (s.dist - 50) / 190), people: part(s.visitors / 220), night: s.night, weather: s.weather };
  if (!song) return;
  song.mode = mode;
  song.level = s.night ? 0 : s.hour < 9.5 || s.hour > 17.5 ? 1 : s.visitors > 170 ? 3 : 2;
  song.alert = s.alert && mode !== 'ski' ? 1 : 0;
  const t = ctx.currentTime;
  tone.f.frequency.setTargetAtTime(s.menu ? 1500 : s.paused ? 2600 : 18000, t, 0.18);
  tone.mix.gain.setTargetAtTime(s.menu ? 0.72 : 1, t, 0.25);
}
export function setMusicMode(m) {
  if (m === mode) return;
  mode = m;
  if (song) { song.mode = m; song.step = 0; song.section = 0; }
}
/** vent de la vitesse (ski), 0 à 1 */
export function setWind(v) { ext = part(v); }

/** exécute f sans aucun son ni vibration : ce que les ouvriers font tout seuls */
export function hush(f) { quiet++; try { return f(); } finally { quiet--; } }

// ───────── effets ─────────
const MIN = { click: 0.04, hover: 0.07, coin2: 0.05, error: 0.12, build: 0.25, win: 0.35, level: 0.8, timber: 0.06, hit: 0.08, boom: 0.06, open: 0.12 };
const duck = (k, sec) => { if (!tone) return; const g = tone.mix.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.05); g.setTargetAtTime(1, t + sec, 0.5); };
const near = (f, k = 0.03) => f * (1 + (Math.random() * 2 - 1) * k);

/** effets : (kit, instant, n, partition) ; exportés pour les mesures */
export const FX = {
  click: (K, t) => { K.wood(t, 0.1, near(640)); },
  hover: (K, t) => { K.wood(t, 0.02, 1150); },
  open: (K, t) => { K.burst(t, 0.035, 0.14, 1400, 0.7); K.wood(t + 0.03, 0.05, 820); },
  error: (K, t) => { K.tom(t, 0.12, 150); K.tom(t + 0.09, 0.1, 118); },
  coin2: (K, t, n) => { const m = 88 + [0, 2, 4, 7, 9, 12][n % 6]; K.box(hz(m), t, 0.1, 0.07); K.box(hz(m + 7), t + 0.05, 0.1, 0.05); },
  gem: (K, t) => [0, 4, 7, 11, 16].forEach((d, i) => K.bell(hz(84 + d), t + i * 0.055, 0.2, 0.035, i * 0.2 - 0.4)),
  buy: (K, t, n, M) => { K.burst(t, 0.06, 0.1, 3000, 1); M.sting(t + 0.05, [0, 2, 4, 7, 9], 'bell', 0.06, 0.08); },
  build: (K, t, n, M) => { [0, 0.13, 0.26].forEach((d, i) => { K.burst(t + d, 0.1, 0.07, 1900, 1.2, 'bandpass', 0.15); K.tom(t + d, 0.1, 170 - i * 12); }); M.sting(t + 0.36, [0, 2, 4], 'pluck', 0.1, 0.08); },
  win: (K, t, n, M) => M.sting(t, [0, 2, 4, 7], 'box', 0.14, 0.085),
  combo: (K, t, n, M) => { M.sting(t, [0, 4, 2, 7, 4, 9], 'bell', 0.07, 0.075); },
  level: (K, t, n, M) => { M.sting(t, [0, 2, 4, 7], 'brass', 0.07, 0.13, 0); M.sting(t + 0.5, [7, 9, 11, 14], 'bell', 0.07, 0.09, 0); K.clap(t + 0.5, 0.08); K.kick(t + 0.5, 0.2); },
  day: (K, t, n, M) => { M.sting(t, [0, 4, 7], 'bell', 0.08, 0.3, 0); },
  tick: (K, t) => { K.wood(t, 0.16, 760); },
  go: (K, t, n, M) => { M.sting(t, [0, 4, 7, 11], 'brass', 0.06, 0, 0); K.kick(t, 0.25); },
  gate: (K, t, n) => { const m = 72 + Math.min(14, n); K.box(hz(m), t, 0.2, 0.16); K.box(hz(m + 4), t + 0.06, 0.2, 0.12); },
  boost: (K, t) => { const g = K.amp(t, 0.1, 0.07, 0.25, 0.3, 0.2), o = K.osc('sawtooth', 160, t, g.end, g); o.frequency.exponentialRampToValueAtTime(900, t + 0.45); K.burst(t, 0.09, 0.5, 2200, 0.5); },
  jump: (K, t) => { const g = K.amp(t, 0.01, 0.13, 0.06, 0.14, 0.15), o = K.osc('triangle', 300, t, g.end, g); o.frequency.exponentialRampToValueAtTime(740, t + 0.18); K.burst(t, 0.05, 0.12, 3600, 0.8); },
  land: (K, t) => { K.tom(t, 0.24, 62); K.burst(t, 0.1, 0.22, 1100, 0.5, 'lowpass'); },
  hit: (K, t) => { K.tom(t, 0.2, near(110, 0.1)); K.burst(t, 0.12, 0.14, 1500, 0.8); },
  crash: (K, t) => { K.tom(t, 0.22, 70); K.burst(t, 0.22, 0.6, 900, 0.5, 'lowpass', 0.3); K.burst(t + 0.1, 0.1, 0.4, 3000, 0.8); },
  roar: (K, t) => { const g = K.amp(t, 0.12, 0.16, 0.5, 0.6, 0.5), n = K.lp(520, 2); n.connect(g); for (const d of [-14, 0, 17]) { const o = K.osc('sawtooth', 118, t, g.end, n, d); o.frequency.linearRampToValueAtTime(150, t + 0.2); o.frequency.exponentialRampToValueAtTime(58, t + 1); } K.burst(t, 0.1, 0.9, 380, 1, 'bandpass', 0.4); },
  quake: (K, t) => { K.burst(t, 0.26, 1.4, 190, 0.6, 'lowpass', 0.4); for (let i = 0; i < 7; i++) { K.tom(t + i * 0.52 + Math.random() * 0.2, 0.2 - i * 0.02, 46 + Math.random() * 14); K.burst(t + i * 0.5, 0.12, 0.9, 260 + Math.random() * 300, 0.6, 'lowpass', 0.3); } },
  chop: (K, t) => [0, 0.16, 0.32].forEach((d) => { K.burst(t + d, 0.14, 0.07, 2300, 1, 'bandpass', 0.2); K.tom(t + d, 0.1, 190); }),
  timber: (K, t) => { K.burst(t, 0.07, 0.3, 620, 0.6, 'lowpass', 0.2); K.tom(t + 0.05, 0.13, near(60, 0.15)); },
  boom: (K, t) => { K.tom(t, 0.22, near(48, 0.2)); K.burst(t, 0.13, 0.7, near(700, 0.3), 0.5, 'lowpass', 0.4); },
};
const SOFT = { win: 0.6, level: 0.35, combo: 0.6, quake: 0.4, roar: 0.5, buy: 0.5, day: 0.5 };

export function sfx(name, n = 0) {
  if (quiet) return;
  haptic(name);
  if (!ctx || !vol.fx || ctx.state !== 'running' || !FX[name]) return;
  const t = ctx.currentTime;
  if (t - (last[name] ?? -9) < (MIN[name] || 0.03)) return; // jamais deux fois le même son collé
  last[name] = t;
  FX[name](kits.fx, t + 0.005, n, name === 'win' || name === 'level' || name === 'combo' || name === 'buy' || name === 'build' || name === 'day' || name === 'go' ? stingOn(kits.fx) : null);
  if (SOFT[name]) duck(SOFT[name], name === 'level' || name === 'quake' ? 1.6 : 0.6);
}
/** les motifs sont dans la tonalité du morceau, mais joués sur la voie des effets */
let stingKit = null;
function stingOn(K) { stingKit ||= makeMusic(K, world, 5); return stingKit; }
