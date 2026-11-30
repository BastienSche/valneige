// Chef d'orchestre : joue la partition du monde, par couches, selon l'heure, l'affluence et ce qui se passe.
import { hz } from './synth.js';
import { SONGS, FORM } from './songs.js';

const BARS = 8, STEPS = 8; // une section = 8 mesures de 8 croches

export function makeMusic(K, world, seed = 1) {
  const S = SONGS[world] || SONGS.valneige, n = S.scale.length;
  let rs = seed * 7919 + 13;
  const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  const midi = (deg, oct = 0) => S.root + oct + S.scale[((deg % n) + n) % n] + 12 * Math.floor(deg / n);
  const f = (deg, oct = 0) => hz(midi(deg, oct));
  const M = { step: 0, section: 0, mode: 'calm', level: 1, alert: 0, song: S, log: null };

  /** longueur d'une croche, à l'instant présent */
  M.beat = () => 60 / (M.mode === 'ski' ? Math.max(138, S.bpm * 1.28) : M.level === 0 ? S.bpm * 0.9 : S.bpm) / 2;
  const part = () => (M.mode === 'ski' ? ['A', 'B'][M.section % 2] : FORM[M.section % FORM.length]);
  const play = (name, freq, t, d, v, p) => { M.log?.push({ name, freq, t, d, v }); K[name](freq, t, d, v, p); };
  const hit = (name, t, v, x) => { M.log?.push({ name, drum: 1, t, v }); K[name](t, v, x); };

  /** joue la croche courante à l'instant t */
  M.tick = (t) => {
    const ski = M.mode === 'ski', lv = ski ? 3 : M.level, sec = part(), eighth = M.beat();
    const pos = M.step % (BARS * STEPS), bar = Math.floor(pos / STEPS), k = pos % STEPS;
    if (S.swing && k % 2) t += eighth * S.swing;
    M.step++;
    if (M.step % (BARS * STEPS) === 0) M.section++;
    if (sec === 'silence') { if (bar >= 3) { M.section++; M.step = 0; } return; }
    const th = sec === 'B' ? S.B : S.A, again = bar >= 4, deg = th.ch[bar % 4], low = S.down ? -S.down : 0;
    const soft = sec === 'intro' || sec === 'outro' || sec === 'break', fade = sec === 'outro' ? 1 - (bar / BARS) * 0.75 : 1;

    // nappe : un accord par mesure
    if (k === 0 && !ski) K.pad([f(deg, -12 + low), f(deg + 2, -12), f(deg + 4, -12)], t, eighth * 8.4, (lv === 0 ? 0.034 : 0.026) * fade, S.cut * (lv >= 2 ? 1.25 : 1));
    if (S.drone && k === 0 && bar % 2 === 0) K.pad([f(0, -24), f(0, -12)], t, eighth * 16, 0.03 * fade, 260);
    if (S.gong && k === 0 && bar === 0 && sec !== 'break') K.gong(f(0, -24), t, 4, 0.05 * fade);

    // basse
    if (!soft && lv > 0 || ski) {
      const oct = -24 + (S.root < 58 ? 12 : 0);
      if (k === 0) play('bass', f(deg, oct), t, eighth * 2.6, ski ? 0.17 : 0.13);
      else if (k === 4) play('bass', f(deg + (again ? 4 : 2), oct), t, eighth * 1.8, ski ? 0.14 : 0.1);
      else if (ski && k % 2 === 0) play('bass', f(deg, oct), t, eighth, 0.11);
      else if (k === 6 && lv >= 2 && again && bar % 4 === 3) play('bass', f(deg + 1, oct), t, eighth, 0.09);
    }

    // arpège : dessin qui change à chaque section
    const shapes = [[0, 2, 4, 2, 7, 4, 2, 4], [0, 4, 2, 4, 7, 4, 9, 4], [0, 2, 4, 7, 9, 7, 4, 2]], sh = shapes[(M.section + (again ? 1 : 0)) % 3];
    const every = lv === 0 ? 4 : lv === 1 || soft ? 2 : 1;
    if (k % every === 0 && !(lv === 0 && sec === 'outro')) play(S.arp, f(deg + sh[k], S.up || 0), t, eighth, (lv === 0 ? 0.03 : 0.034) * fade * (k % 4 === 0 ? 1.15 : 0.9), (k % 4) * 0.2 - 0.3);

    // mélodie, la reprise est variée
    const sing = ski || (sec !== 'intro' && sec !== 'outro' && (lv > 0 || sec === 'break'));
    if (sing) {
      const i = (bar % 4) * STEPS + k, x = th.tune[i];
      if (typeof x === 'number') {
        let len = 1;
        while (i + len < 32 && th.tune[i + len] === '.') len++;
        let note = x;
        if (again && len >= 2 && rnd() < 0.22) note += rnd() < 0.5 ? 2 : -1; // ornement
        const v = (sec === 'break' ? 0.05 : 0.06) * (ski ? 1.05 : 1), name = ski && S.lead === 'fiddle' ? 'synth' : S.lead;
        play(name, f(note, S.up && name !== 'bell' ? 0 : S.up || 0), t, eighth * len * 0.95, v * (S.lead === 'toy' || S.lead === 'accord' || S.lead === 'brass' ? 0.62 : 1), 0.1);
        if (lv >= 3 && sec === 'B' && len >= 2) play(S.arp, f(note + 2, S.up || 0), t + eighth * 0.02, eighth, 0.026, -0.3);
      }
    }

    // rythme
    const D = S.drums;
    if ((lv >= 2 && !soft) || ski) {
      for (const d in D) if (D[d][k] === 'x') hit(d, t, ({ kick: 0.16, tom: 0.15, doum: 0.17, snare: 0.06, clap: 0.05, tak: 0.06, wood: 0.05 }[d] || 0.035) * (k === 0 ? 1 : 0.85));
      if (lv >= 3 && bar % 4 === 3 && k >= 6) hit('shaker', t, 0.03);
    } else if (lv === 1 && !soft) for (const d of ['shaker', 'sleigh', 'wood', 'hat', 'tak']) if (D[d]?.[k] === 'x') hit(d, t, 0.022);
    if (ski) {
      if (!D.kick && (k === 0 || k === 4)) hit('kick', t, 0.16);
      if (k === 2 || k === 6) hit('snare', t, 0.05);
      hit('hat', t, k % 2 ? 0.022 : 0.012);
    }
    // danger : pulsation sourde et quinte grave
    if (M.alert) { if (k === 0 || k === 3) hit('tom', t, 0.15, 62); if (k === 0) K.pad([hz(midi(0, -24)), hz(midi(0, -24) + 1)], t, eighth * 4, 0.04, 340); }
  };

  /** petit motif dans la tonalité du morceau (réussite, niveau…) */
  M.sting = (t, list, name, v, gap = 0.1, oct = 12) => list.forEach((d, i) => K[name](f(d, oct), t + i * gap, 0.3, v));
  return M;
}
