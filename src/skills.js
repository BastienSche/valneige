// Ce que rapporte chaque compétence : gains réels suivis, et estimation pour le rang suivant.
import { ECON, FUN } from './config.js';
import { meta, TALENTS, talent } from './meta.js';
import { fmtMoney, fmtShort } from './util.js';

/** gains réels cumulés dans cette station */
export const gained = (g, id) => g.state.tg?.[id] || 0;
export const gainedToday = (g, id) => g.state.today.tg?.[id] || 0;
export const gainedAll = (g) => Object.entries(g.state.tg || {}).reduce((a, [k, n]) => a + (k === 'savoir' ? 0 : n), 0);

/** recettes d'un jour moyen, par catégorie si possible */
function day(g) {
  const S = g.state;
  const h = S.history.slice(-3);
  const now = Object.entries(S.today.revenue).filter(([k]) => k !== 'bonus' && k !== 'filiales').reduce((a, [, n]) => a + n, 0);
  const rev = h.length ? h.reduce((a, d) => a + d.revenue, 0) / h.length : now;
  const vis = h.length ? h.reduce((a, d) => a + d.visitors, 0) / h.length : S.today.visitors;
  const sum = (f) => Object.keys(S.plots).filter((id) => f(g.world.plots[id].def)).reduce((a, id) => { const x = S.hist['plot:' + id]; return a + (x?.length ? x.reduce((p, d) => p + d.r, 0) / x.length : g.facilities[id]?.today.revenue || 0); }, 0);
  return { rev, vis, food: sum((d) => d.kind === 'food'), bed: sum((d) => d.kind === 'lodging') };
}

/**
 * { est: € de plus par jour au rang suivant (ou null), note: effet concret non chiffrable }
 */
export function estimate(g, id) {
  const r = talent(id), t = TALENTS[id];
  if (r >= t.max) return { est: null, note: '' };
  const d = day(g);
  const step = (base, k) => (base * k) / (1 + k * r);
  switch (id) {
    case 'nego': return { est: step(d.rev, 0.04) };
    case 'legende': return { est: step(d.rev, 0.2) };
    case 'chef': return { est: step(d.food, 0.06) };
    case 'hote': return { est: step(d.bed, 0.06) };
    case 'econome': return { est: (g.upkeep() / (1 - 0.04 * r)) * 0.04 };
    case 'renom': return { est: g.sim.count < g.capacity() * 0.97 ? step(d.rev, 0.05) : 0, note: 'Utile si la station n’est pas pleine' };
    case 'place': return { est: d.vis > 0 && g.state.today.refused > 5 ? (d.rev / d.vis) * 10 : 0, note: 'Utile quand des visiteurs sont refusés' };
    case 'charme': return { est: step(d.rev * 0.07, 0.25), note: 'Si tu ramasses les pourboires' };
    case 'nuit': return { est: (g.passive() * 330) * (0.3 / (1 + 0.3 * r)) || 0, note: 'Hors ligne et autres stations' };
    case 'archi': { const up = Object.keys(g.state.plots).map((k) => g.info('plot', k).upCost).filter((x) => x); const c = up.length ? Math.min(...up) : 0; return { est: null, note: c ? `Sur ta prochaine amélioration : -${fmtShort((c / (1 - 0.03 * r)) * 0.03)}` : 'Sur chaque achat' }; }
    case 'champion': return { est: null, note: `Environ +${fmtShort(g.fairPrice() * 0.055 * 0.25 * 30)} par descente` };
    case 'yeti': return { est: null, note: `+${fmtShort((g.fairPrice() * 26 + 150 * g.mult) * 0.6)} par Yéti chassé` };
    case 'fievre': return { est: null, note: `+11 s à chaque bonus, soit ${fmtShort((d.rev / 330) * 11)} environ` };
    case 'majordome': return { est: d.rev * 0.07 * (1 + 0.25 * talent('charme')) * 0.5, note: 'Pourboires jamais oubliés' };
    case 'accueil': return { est: d.rev * 0.004, note: 'Meilleure note, forfait plus cher' };
    case 'mecano': { const n = Object.values(g.world.lifts).filter((l) => l.built).reduce((a, l) => a + l.throughput(), 0); return { est: null, note: `+${Math.round((n * 0.04) / (1 + 0.04 * r))} skieurs montés par minute` }; }
    case 'nivo': return { est: null, note: 'Pistes noires et extrêmes plus sûres' };
    case 'savoir': return { est: null, note: 'Niveaux plus rapides' };
  }
  return { est: null, note: '' };
}

/** phrase « a rapporté » */
export function gainText(g, id) {
  const n = gained(g, id), t = gainedToday(g, id);
  if (id === 'savoir') return n >= 1 ? `+${Math.round(n)} XP gagnés` : '';
  if (n < 1) return '';
  const verb = id === 'econome' || id === 'archi' ? 'économisés' : 'gagnés';
  return `${fmtMoney(n)} ${verb}${t >= 1 ? ` · ${fmtMoney(t)} aujourd’hui` : ''}`;
}
export { ECON, FUN, meta };
