// Progression commune à toutes les stations : talents, stations possédées, revenus passifs.
import { storeSave } from './native.js';

export const META_KEY = 'valneige.meta.v1';
export const meta = { v: 1, current: 'valneige', owned: ['valneige'], points: 0, talents: {}, stats: {}, savedAt: 0 };

export function loadMeta() {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) || 'null');
    if (m?.v === 1) Object.assign(meta, m);
  } catch { /* première partie */ }
}
export function saveMeta() {
  meta.savedAt = Date.now();
  storeSave(META_KEY, JSON.stringify(meta));
}
export const saveKey = (id) => (id === 'valneige' ? 'valneige.save.v1' : `valneige.save.v1.${id}`);

// ─────────────── Talents ───────────────
export const TALENTS = {
  nego: { icon: '💶', name: 'Négociateur', max: 15, txt: (r) => `Recettes +${r * 4} %` },
  archi: { icon: '📐', name: 'Architecte', max: 10, txt: (r) => `Constructions et améliorations -${r * 3} %` },
  econome: { icon: '🧾', name: 'Économe', max: 10, txt: (r) => `Entretien -${r * 4} %` },
  renom: { icon: '📣', name: 'Renommée', max: 15, txt: (r) => `Arrivées +${r * 5} %` },
  accueil: { icon: '🤗', name: 'Accueil', max: 10, txt: (r) => `Humeur des visiteurs +${r * 1.2} pts` },
  place: { icon: '🧭', name: 'Grand domaine', max: 10, txt: (r) => `+${r * 10} skieurs au maximum` },
  mecano: { icon: '⚙️', name: 'Mécano', max: 8, txt: (r) => `Remontées +${r * 4} % plus rapides` },
  charme: { icon: '🪙', name: 'Charme', max: 10, txt: (r) => `Pourboires +${r * 25} %` },
  majordome: { icon: '🤵', name: 'Majordome', max: 1, txt: () => 'Ramasse les pourboires tout seul' },
  nivo: { icon: '❄️', name: 'Nivologue', max: 5, txt: (r) => (r >= 5 ? 'Avalanches purgées automatiquement' : `Risque d’avalanche -${r * 14} %`) },
  nuit: { icon: '🌙', name: 'Gérant de nuit', max: 8, txt: (r) => `Revenus d’absence et autres stations +${r * 30} %` },
  champion: { icon: '🥇', name: 'Champion', max: 10, txt: (r) => `Gains à ski +${r * 25} %` },
  savoir: { icon: '🎓', name: 'Savoir', max: 10, txt: (r) => `Expérience +${r * 7} %` },
};
export const talent = (id) => meta.talents[id] || 0;
export const talentCost = (id) => 1 + Math.floor(talent(id) / 5);
export function buyTalent(id) {
  const c = talentCost(id);
  if (talent(id) >= TALENTS[id].max || meta.points < c) return false;
  meta.points -= c;
  meta.talents[id] = talent(id) + 1;
  saveMeta();
  return true;
}
