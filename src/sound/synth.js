// Instruments synthétisés (aucun fichier). Un « kit » par contexte audio : celui du jeu, ou un contexte hors ligne pour les tests.
export const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

export function noiseBuffer(ctx, sec = 2, brown = false) {
  const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + w * 0.06) / 1.02; d[i] = last * 2.4; } else d[i] = w;
  }
  const f = Math.min(4000, len >> 2); // raccord de boucle
  for (let i = 0; i < f; i++) d[len - f + i] = d[len - f + i] * (1 - i / f) + d[i] * (i / f);
  return b;
}

/** salle : bruit qui s'éteint, en stéréo */
function impulse(ctx, sec, decay) {
  const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) { const k = 1 - i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.25 + 0.55 * k); d[i] = lp * Math.pow(k, decay); }
  }
  return b;
}

export function makeKit(ctx, out, reverb = 2.4) {
  const white = noiseBuffer(ctx, 1.5);
  const room = ctx.createConvolver(), wet = ctx.createGain();
  room.buffer = impulse(ctx, reverb, 2.6);
  wet.gain.value = 0.55;
  room.connect(wet).connect(out);

  /** enveloppe ; send : part envoyée dans la salle */
  const amp = (t, a, v, hold, rel, send = 0.2, pan = 0, o = out) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setTargetAtTime(0, t + a + hold, rel / 5);
    let end = g;
    if (pan && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = pan; g.connect(end); }
    end.connect(o);
    if (send) { const s = ctx.createGain(); s.gain.value = send; end.connect(s).connect(room); }
    g.end = t + a + hold + rel;
    return g;
  };
  const osc = (type, f, t, end, to, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(end + 0.02);
    return o;
  };
  const lp = (f, q = 0.7, type = 'lowpass') => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const partials = (f, t, v, list, send, pan) => { for (const [r, k, d] of list) { const g = amp(t, 0.004, v * k, 0, d, send, pan); osc('sine', f * r, t, g.end, g); } };
  const burst = (t, v, d, f, q, type = 'bandpass', send = 0.08, pan = 0) => {
    const g = amp(t, 0.002, v, 0, d, send, pan), n = lp(f, q, type), s = ctx.createBufferSource();
    s.buffer = white;
    s.connect(n).connect(g);
    s.start(t, Math.random(), d + 0.1);
  };
  const vib = (o, t, end, depth, rate = 5.2) => { const l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(depth, t + 0.35); l.connect(g).connect(o.frequency); l.start(t); l.stop(end); };

  const K = {
    ctx, out, room, amp, osc, lp, burst,
    // ─── notes : (fréquence, départ, durée, volume, pan) ───
    box: (f, t, d, v, p = 0) => partials(f, t, v, [[1, 1, 0.9], [2, 0.28, 0.5], [4.07, 0.1, 0.22]], 0.35, p),
    harp: (f, t, d, v, p = 0) => { const g = amp(t, 0.004, v, 0.02, 1.1, 0.4, p); osc('triangle', f, t, g.end, g); const h = amp(t, 0.003, v * 0.3, 0, 0.4, 0.3, p); osc('sine', f * 2, t, h.end, h); },
    pluck: (f, t, d, v, p = 0) => { const g = amp(t, 0.004, v, 0.01, 0.42, 0.22, p), n = lp(f * 7); n.frequency.setTargetAtTime(f * 2, t, 0.09); n.connect(g); osc('triangle', f, t, g.end, n); osc('sawtooth', f, t, g.end, n, 5); },
    oud: (f, t, d, v, p = 0) => { const g = amp(t, 0.003, v, 0.02, 0.6, 0.25, p), n = lp(3000, 1.2); n.frequency.setTargetAtTime(500, t, 0.1); n.connect(g); const o = osc('sawtooth', f * 0.985, t, g.end, n); o.frequency.setTargetAtTime(f, t, 0.025); osc('triangle', f * 2.005, t, g.end, n); },
    bell: (f, t, d, v, p = 0) => partials(f, t, v, [[1, 1, 2], [2, 0.5, 1.3], [2.76, 0.32, 0.9], [5.4, 0.14, 0.4]], 0.6, p),
    gong: (f, t, d, v) => partials(f, t, v, [[1, 1, 5], [1.48, 0.6, 4], [1.93, 0.45, 3.2], [2.55, 0.3, 2], [3.61, 0.2, 1.1]], 0.8, 0),
    flute: (f, t, d, v, p = 0) => { const g = amp(t, 0.07, v, Math.max(0.05, d - 0.1), 0.25, 0.45, p), o = osc('sine', f, t, g.end, g); vib(o, t, g.end, f * 0.008); const h = amp(t, 0.06, v * 0.18, Math.max(0.05, d - 0.12), 0.2, 0.3, p); osc('triangle', f * 2, t, h.end, h); burst(t, v * 0.22, 0.12, f * 2, 2, 'bandpass', 0.2, p); },
    accord: (f, t, d, v, p = 0) => { const g = amp(t, 0.045, v, Math.max(0.04, d - 0.06), 0.16, 0.25, p), n = lp(1700); n.connect(g); osc('square', f, t, g.end, n, -9); osc('square', f, t, g.end, n, 9); },
    toy: (f, t, d, v, p = 0) => { const g = amp(t, 0.004, v, Math.min(0.1, d * 0.4), 0.16, 0.16, p), n = lp(2800); n.connect(g); osc('square', f, t, g.end, n); },
    brass: (f, t, d, v, p = 0) => { const g = amp(t, 0.06, v, Math.max(0.06, d - 0.12), 0.3, 0.35, p), n = lp(350, 1); n.frequency.linearRampToValueAtTime(1500, t + 0.14); n.frequency.setTargetAtTime(700, t + 0.2, 0.3); n.connect(g); osc('sawtooth', f, t, g.end, n, -7); osc('sawtooth', f, t, g.end, n, 7); },
    fiddle: (f, t, d, v, p = 0) => { const g = amp(t, 0.14, v, Math.max(0.1, d - 0.2), 0.45, 0.6, p), n = lp(1500); n.connect(g); const o = osc('sawtooth', f, t, g.end, n); vib(o, t, g.end, f * 0.006, 5.6); },
    synth: (f, t, d, v, p = 0) => { const g = amp(t, 0.006, v, 0.03, 0.5, 0.55, p), n = lp(1800, 2); n.frequency.setTargetAtTime(500, t, 0.16); n.connect(g); osc('square', f, t, g.end, n); osc('sine', f / 2, t, g.end, g); },
    bass: (f, t, d, v) => { const g = amp(t, 0.008, v, Math.max(0.05, d * 0.55), 0.22, 0.03); osc('triangle', f, t, g.end, g); const s = amp(t, 0.008, v * 0.7, Math.max(0.05, d * 0.55), 0.22, 0); osc('sine', f, t, s.end, s); },
    /** nappe : tout un accord dans un seul filtre */
    pad: (list, t, d, v, cut = 750) => { const g = amp(t, Math.min(1.1, d * 0.35), v, d * 0.5, 1.8, 0.5), n = lp(cut, 0.5); n.connect(g); for (const f of list) { osc('sawtooth', f, t, g.end, n, -8); osc('triangle', f, t, g.end, n, 7); } },
    // ─── percussions : (départ, volume) ───
    kick: (t, v) => { const g = amp(t, 0.002, v, 0.01, 0.24, 0); const o = osc('sine', 140, t, g.end, g); o.frequency.exponentialRampToValueAtTime(42, t + 0.16); },
    tom: (t, v, f = 110) => { const g = amp(t, 0.002, v, 0.02, 0.4, 0.3); const o = osc('sine', f * 1.7, t, g.end, g); o.frequency.exponentialRampToValueAtTime(f, t + 0.12); },
    snare: (t, v) => { burst(t, v, 0.16, 1900, 0.6, 'bandpass', 0.15); const g = amp(t, 0.002, v * 0.4, 0, 0.12, 0); osc('triangle', 190, t, g.end, g); },
    hat: (t, v, d = 0.05) => burst(t, v, d, 7500, 0.6, 'highpass', 0.03, 0.2),
    shaker: (t, v) => burst(t, v, 0.07, 5200, 0.8, 'bandpass', 0.05, -0.25),
    sleigh: (t, v) => { for (const f of [6200, 7900, 9300]) burst(t, v * 0.5, 0.11, f, 9, 'bandpass', 0.15, 0.3); },
    wood: (t, v, f = 880) => { const g = amp(t, 0.001, v, 0, 0.07, 0.25); osc('sine', f, t, g.end, g); osc('triangle', f * 1.5, t, g.end, g); },
    doum: (t, v) => { const g = amp(t, 0.002, v, 0.02, 0.28, 0.1); const o = osc('sine', 160, t, g.end, g); o.frequency.exponentialRampToValueAtTime(78, t + 0.1); },
    tak: (t, v) => { burst(t, v, 0.06, 2600, 2.5, 'bandpass', 0.12, 0.25); const g = amp(t, 0.001, v * 0.5, 0, 0.05, 0); osc('triangle', 520, t, g.end, g); },
    clap: (t, v) => { for (const k of [0, 0.012, 0.026]) burst(t + k, v * 0.7, 0.09, 1500, 1, 'bandpass', 0.2); },
  };
  return K;
}
