// Progression commune à toutes les stations : talents, stations possédées, revenus passifs.
import { storeSave } from './native.js';

export const META_KEY = 'valneige.meta.v1';
export const meta = { v: 1, current: 'valneige', owned: ['valneige'], points: 0, talents: {}, stats: {}, wallet: null, eco: 0, savedAt: 0 };

export function loadMeta() {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) || 'null');
    if (m?.v === 1) { Object.assign(meta, m); seen = m.savedAt || 0; }
  } catch { /* première partie */ }
}
const sid = Math.random().toString(36).slice(2);
let seen = 0;
export function saveMeta() {
  // un autre onglet a écrit depuis : on n'écrase pas ses talents
  try {
    const o = JSON.parse(localStorage.getItem(META_KEY) || 'null');
    if (o?.sid && o.sid !== sid && (o.savedAt || 0) > seen) return;
  } catch { /* rien */ }
  meta.sid = sid;
  seen = meta.savedAt = Date.now();
  storeSave(META_KEY, JSON.stringify(meta));
}
export const saveKey = (id) => (id === 'valneige' ? 'valneige.save.v1' : `valneige.save.v1.${id}`);

// ─────────────── Arbre de compétences ───────────────
// Quatre pistes descendent du sommet. x, y : place dans l'arbre (360 × 800) · req : [talent, rang]
export const BRANCHES = {
  eco: { name: 'Finances', color: '#2fd06b' },
  accueil: { name: 'Accueil', color: '#3d9bff' },
  mont: { name: 'Montagne', color: '#ff5252' },
  gloire: { name: 'Gloire', color: '#ffc02e' },
};
export const TALENTS = {
  nego: { icon: '💶', name: 'Négociateur', branch: 'top', x: 180, y: 92, max: 15, txt: (r) => `Recettes +${r * 4} %` },

  archi: { icon: '📐', name: 'Architecte', branch: 'eco', x: 51, y: 228, req: ['nego', 1], max: 10, txt: (r) => `Travaux -${r * 3} %` },
  econome: { icon: '🧾', name: 'Économe', branch: 'eco', x: 58, y: 352, req: ['archi', 1], max: 10, txt: (r) => `Entretien -${r * 4} %` },
  chef: { icon: '👨‍🍳', name: 'Grand chef', branch: 'eco', x: 47, y: 476, req: ['econome', 2], max: 10, txt: (r) => `Restauration +${r * 6} %` },
  nuit: { icon: '🌙', name: 'Gérant de nuit', branch: 'eco', x: 62, y: 600, req: ['chef', 2], max: 8, txt: (r) => `Absence et autres stations +${r * 30} %` },

  accueil: { icon: '🤗', name: 'Accueil', branch: 'accueil', x: 134, y: 240, req: ['nego', 1], max: 10, txt: (r) => `Humeur des visiteurs +${(r * 1.2).toFixed(1).replace('.', ',')}` },
  charme: { icon: '🪙', name: 'Charme', branch: 'accueil', x: 146, y: 364, req: ['accueil', 1], max: 10, txt: (r) => `Pourboires +${r * 25} %` },
  majordome: { icon: '🤵', name: 'Majordome', branch: 'accueil', x: 132, y: 488, req: ['charme', 2], max: 1, txt: () => 'Ramasse les pourboires tout seul' },
  hote: { icon: '🏨', name: 'Hôtelier', branch: 'accueil', x: 146, y: 612, req: ['majordome', 1], max: 10, txt: (r) => `Hébergement +${r * 6} %` },

  mecano: { icon: '⚙️', name: 'Mécano', branch: 'mont', x: 226, y: 240, req: ['nego', 1], max: 8, txt: (r) => `Remontées +${r * 4} % plus rapides` },
  place: { icon: '🧭', name: 'Grand domaine', branch: 'mont', x: 214, y: 364, req: ['mecano', 1], max: 10, txt: (r) => `+${r * 10} skieurs au maximum` },
  nivo: { icon: '❄️', name: 'Nivologue', branch: 'mont', x: 228, y: 488, req: ['place', 2], max: 5, txt: (r) => (r >= 5 ? 'Avalanches purgées automatiquement' : `Risque d’avalanche -${r * 14} %`) },
  yeti: { icon: '🦍', name: 'Dompteur', branch: 'mont', x: 214, y: 612, req: ['nivo', 1], max: 5, txt: (r) => `Prime du Yéti +${r * 60} %` },

  renom: { icon: '📣', name: 'Renommée', branch: 'gloire', x: 309, y: 228, req: ['nego', 1], max: 15, txt: (r) => `Arrivées +${r * 5} %` },
  savoir: { icon: '🎓', name: 'Savoir', branch: 'gloire', x: 302, y: 352, req: ['renom', 1], max: 10, txt: (r) => `Expérience +${r * 7} %` },
  champion: { icon: '🥇', name: 'Champion', branch: 'gloire', x: 313, y: 476, req: ['savoir', 2], max: 10, txt: (r) => `Gains à ski +${r * 25} %` },
  fievre: { icon: '⚡', name: 'Fièvre de l’or', branch: 'gloire', x: 298, y: 600, req: ['champion', 2], max: 5, txt: (r) => `Bonus ×2 : durée +${r * 25} %` },

  legende: { icon: '👑', name: 'Légende des neiges', branch: 'end', x: 180, y: 728, any: ['nuit', 'hote', 'yeti', 'fievre'], need: 2, max: 3, cost: 5, txt: (r) => `Toutes les recettes +${r * 20} %` },
};
export const talent = (id) => meta.talents[id] || 0;
export const talentCost = (id) => TALENTS[id].cost || 1 + Math.floor(talent(id) / 5);
/** un talent déjà appris reste ouvert, même si l'arbre a changé */
export function talentOpen(id) {
  const t = TALENTS[id];
  if (talent(id) > 0) return true;
  if (t.any) return t.any.filter((k) => talent(k) > 0).length >= t.need;
  return !t.req || talent(t.req[0]) >= t.req[1];
}
export function talentNeed(id) {
  const t = TALENTS[id];
  if (t.any) return `atteindre le bas de ${t.need} pistes`;
  return `${TALENTS[t.req[0]].name} rang ${t.req[1]}`;
}
export function buyTalent(id) {
  const c = talentCost(id);
  if (!talentOpen(id) || talent(id) >= TALENTS[id].max || meta.points < c) return false;
  meta.points -= c;
  meta.talents[id] = talent(id) + 1;
  saveMeta();
  return true;
}
