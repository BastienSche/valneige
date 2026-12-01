// Ambiances : vent, foule, mer, lave… et petits bruits de vie, selon le monde, l'heure et le zoom.
import { noiseBuffer, hz } from './synth.js';

const BED = { nordlys: 'mer', sucre: 'mer', brasier: 'lave', lune: 'vide', dunes: 'sable' };

export function makeAmbience(K, out, world) {
  const { ctx, lp } = K, brown = noiseBuffer(ctx, 4, true), beds = {};
  const loop = (freq, q, type = 'bandpass', rate = 1) => {
    const s = ctx.createBufferSource(), n = lp(freq, q, type), g = ctx.createGain();
    s.buffer = brown;
    s.loop = true;
    s.playbackRate.value = rate;
    g.gain.value = 0;
    s.connect(n).connect(g).connect(out);
    s.start(0, Math.random() * 3);
    return { g, n };
  };
  beds.vent = loop(420, 0.6);
  beds.foule = loop(540, 1.6, 'bandpass', 1.5);
  if (BED[world] === 'mer') beds.mer = loop(520, 0.5, 'lowpass');
  if (BED[world] === 'lave') beds.lave = loop(130, 0.7, 'lowpass', 0.6);
  if (BED[world] === 'vide') beds.vide = loop(90, 4, 'bandpass', 0.5);
  if (BED[world] === 'sable') beds.sable = loop(2400, 0.8, 'bandpass', 1.4);
  const to = (b, v, tc = 0.9) => b && b.g.gain.setTargetAtTime(v, ctx.currentTime, tc);
  let next = 0, ext = 0;

  const chirp = (t, f0, v, pan) => { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { const g = K.amp(t + i * 0.13, 0.01, v, 0.02, 0.09, 0.35, pan, out), o = K.osc('sine', f0, t + i * 0.13, g.end, g); o.frequency.exponentialRampToValueAtTime(f0 * (1.25 + Math.random() * 0.3), t + i * 0.13 + 0.05); o.frequency.exponentialRampToValueAtTime(f0 * 0.9, t + i * 0.13 + 0.11); } };
  const call = (t, f0, f1, d, v, pan, type = 'sine') => { const g = K.amp(t, d * 0.3, v, d * 0.4, 0.4, 0.6, pan, out), o = K.osc(type, f0, t, g.end, g); o.frequency.linearRampToValueAtTime(f1, t + d * 0.4); o.frequency.linearRampToValueAtTime(f0 * 0.82, t + d); };
  const ding = (t, midi, v, d, pan) => { for (const [r, k] of [[1, 1], [2.01, 0.4], [2.8, 0.22]]) { const g = K.amp(t, 0.003, v * k, 0, d, 0.6, pan, out); K.osc('sine', hz(midi) * r, t, g.end, g); } };
  const crack = (t, v, pan) => { const g = K.amp(t, 0.002, v, 0, 0.09 + Math.random() * 0.15, 0.1, pan, out), n = lp(500 + Math.random() * 2500, 1.5, 'bandpass'), s = ctx.createBufferSource(); s.buffer = brown; n.connect(g); s.connect(n); s.start(t, Math.random() * 3, 0.3); };
  const EVENTS = {
    valneige: (t, p, N) => (N ? Math.random() < 0.4 && (call(t, 420, 360, 0.5, 0.018, p), call(t + 0.75, 400, 340, 0.8, 0.016, p)) : Math.random() < 0.75 ? chirp(t, 2300 + Math.random() * 900, 0.012, p) : ding(t, 76, 0.01, 1.6, p)),
    combe: (t, p, N) => (N ? (Math.random() < 0.55 ? (call(t, 420, 350, 0.5, 0.018, p), call(t + 0.8, 390, 330, 0.8, 0.016, p)) : call(t, 210, 520, 2.2, 0.014, p)) : Math.random() < 0.6 ? chirp(t, 1500 + Math.random() * 600, 0.011, p) : K.wood(t, 0.012, 700)),
    dunes: (t, p) => (Math.random() < 0.5 ? [0, 0.14, 0.31].forEach((d, i) => ding(t + d, 88 + [0, 4, 7][i], 0.006, 1.2, p)) : call(t, 180, 150, 0.7, 0.012, p, 'triangle')),
    nordlys: (t, p, N) => (N ? ding(t, 84 + Math.floor(Math.random() * 3) * 4, 0.006, 2.6, p) : Math.random() < 0.6 ? (call(t, 980, 1350, 0.3, 0.009, p, 'triangle'), call(t + 0.42, 1000, 1300, 0.3, 0.008, p, 'triangle')) : call(t, 70, 120, 2.6, 0.03, p)),
    sucre: (t, p) => [0, 0.09, 0.18].forEach((d) => { const g = K.amp(t + d, 0.004, 0.014, 0.01, 0.07, 0.2, p, out), o = K.osc('sine', 500, t + d, g.end, g); o.frequency.exponentialRampToValueAtTime(900 + Math.random() * 700, t + d + 0.06); }),
    brasier: (t, p) => { for (let i = 0; i < 4; i++) crack(t + Math.random() * 0.7, 0.07, p); if (Math.random() < 0.2) call(t, 46, 60, 2.4, 0.07, 0); },
    titan: (t, p, N) => (Math.random() < 0.5 ? ding(t, N ? 62 : 74, 0.012, 3.4, p) : chirp(t, 1800 + Math.random() * 500, 0.009, p)),
    lune: (t, p) => (Math.random() < 0.6 ? [0, 0.12].forEach((d) => { const g = K.amp(t + d, 0.004, 0.007, 0.05, 0.05, 0.4, p, out); K.osc('sine', 1250, t + d, g.end, g); }) : ding(t, 91, 0.005, 2.8, p)),
  };

  return {
    /** s : { high 0–1, near 0–1, people 0–1, night, weather, ext } */
    update(s) {
      const t = ctx.currentTime;
      ext += ((s.ext || 0) - ext) * (s.ext ? 0.4 : 0.75);
      const bad = s.weather === 'snow' ? 1 : s.weather === 'fog' ? 0.3 : 0;
      to(beds.vent, (world === 'lune' ? 0.25 : 1) * (0.009 + s.high * 0.012 + bad * 0.014 + ext * 0.04), ext < 0.02 ? 0.25 : 0.5);
      beds.vent.n.frequency.setTargetAtTime(340 + s.high * 160 + bad * 160 + ext * 420, t, 0.6);
      to(beds.foule, s.night ? 0 : s.people * s.near * (0.008 + Math.random() * 0.014), 0.35); // murmure, pas souffle
      to(beds.mer, (0.015 + 0.011 * Math.sin(t * 0.55)) * (0.5 + s.near * 0.5), 1.6);
      to(beds.lave, 0.018);
      to(beds.vide, 0.032);
      to(beds.sable, 0.004 + bad * 0.012 + 0.003 * Math.sin(t * 0.3), 1.5);
      if (t > next) { const first = !next; next = t + 5 + Math.random() * 11; if (!first && !s.quiet) EVENTS[world]?.(t + 0.05, Math.random() * 1.4 - 0.7, s.night); }
    },
  };
}
