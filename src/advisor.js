// Limites par établissement, combos (synergies) et conseils d'achat.
import { BUILDINGS, LIFTS, SLOPES, MASSIFS, DIFF, FUN, T_CLOSE, T_OPEN } from './config.js';
import { clearQuote, freeTiles } from './clear.js';
import { niveau } from './triche.js'; // triche
import { STATIONS, ORDER } from './stations.js';
import { meta } from './meta.js';
import { EARN } from './shop/catalog.js';
import { fmtMoney, fmtShort } from './util.js';

// ─────────────── limites ───────────────
// [au départ, +1 tous les N niveaux de station, +N par tranche de 8 parcelles défrichées (3 tranches), maximum]
const LIMITS = {
  billetterie: [2, 4, 0, 5], toilettes: [2, 3, 1, 8], location: [1, 4, 0, 4], ecole: [1, 6, 0, 3], secours: [1, 6, 0, 3], parking: [2, 4, 1, 7], garderie: [1, 10, 0, 2], office: [1, 12, 0, 2], clinique: [1, 12, 0, 2],
  bar: [1, 5, 1, 5], creperie: [2, 4, 1, 6], restaurant: [1, 5, 1, 5], gastro: [1, 8, 0, 3],
  chalet: [4, 2, 3, 20], auberge: [2, 4, 1, 8], residence: [2, 4, 1, 8], hotel: [1, 6, 1, 5], palace: [1, 10, 0, 3],
  boutique: [2, 4, 1, 7], patinoire: [1, 0, 0, 1], cinema: [1, 12, 0, 2], club: [1, 10, 0, 2], spa: [1, 6, 0, 3],
  dBonhomme: [5, 2, 2, 20], dBanc: [6, 2, 3, 25], dSapin: [6, 2, 3, 25], dFontaine: [2, 4, 1, 6], dArche: [1, 5, 1, 4], dKiosque: [1, 6, 1, 4], dStatue: [1, 6, 1, 4], dTour: [1, 0, 0, 1],
};
/** { n, max, next } : combien on peut en avoir, et comment en débloquer un de plus */
export function limitOf(g, type) {
  const L = LIMITS[type] || BUILDINGS[type].limit;
  if (!L) return { n: 99, max: 99, next: '' };
  const [base, per, dis, max] = L;
  const lvl = niveau(g.state), land = g.land(), d = Math.min(3, Math.floor(land / 8));
  const n = Math.min(max, base + (per ? Math.floor((lvl - 1) / per) : 0) + dis * d);
  let next = '';
  if (n < max) {
    const opt = [];
    if (per) opt.push(`station niveau ${(Math.floor((lvl - 1) / per) + 1) * per + 1}`);
    if (dis && d < 3) { const k = (d + 1) * 8 - land; opt.push(`${k} parcelle${k > 1 ? 's' : ''} défrichée${k > 1 ? 's' : ''}`); }
    next = opt.join(' ou ');
  }
  return { n, max, next };
}
/** niveau de station exigé pour le prochain niveau d'or (0 si libre) */
export const goldGate = (g, level) => (level >= 5 && niveau(g.state) < level ? level : 0);
/** un deuxième exemplaire identique attire moins */
export const copyWeight = (k) => Math.max(0.35, 1 - 0.17 * k);

// ─────────────── combos ───────────────
const lvls = (g, types) => types.reduce((a, t) => a + g.idsOf(t).reduce((x, id) => x + (g.opt('plot', id).closed ? 0 : Math.min(5, g.state.plots[id])), 0), 0);
const slopesOf = (g, f) => Object.keys(g.state.slopes).filter((id) => SLOPES[id] && f(SLOPES[id]) && !g.opt('slope', id).closed).length;
const b = (label, icon, types, need = [1, 4, 9]) => ({ kind: 'b', label, icon, types, need, val: (g) => lvls(g, types) });
const s = (label, icon, f, need = [1, 2, 3], hint = '') => ({ kind: 's', label, icon, need, hint, val: (g) => slopesOf(g, f) });
const l = (label, icon, type, need = [1, 4, 9]) => ({ kind: 'l', label, icon, type, need, val: (g) => Object.keys(g.state.lifts).filter((id) => LIFTS[id]?.type === type).reduce((a, id) => a + Math.min(5, g.state.lifts[id]), 0) });
const n = (kind, label, icon, need, val) => ({ kind, label, icon, need, val });

export const CAT_LABEL = { restauration: 'restauration', forfaits: 'forfaits', hebergement: 'hébergement', loisirs: 'loisirs', commerce: 'boutiques', ecole: 'école', location: 'location', spa: 'spa', arrivals: 'arrivées', lift: 'vitesse des remontées', appeal: 'attractivité', falls: 'chutes en moins' };
export const COMBOS = [
  { id: 'pause', icon: '🍲', name: 'Pause gourmande', cats: ['restauration'], pct: 5, tip: 'On mange mieux quand les toilettes suivent.', parts: [b('Restos', '🍽️', ['restaurant', 'bar', 'creperie', 'gastro'], [1, 5, 12]), b('Toilettes', '🚻', ['toilettes'])] },
  { id: 'arrivee', icon: '🚗', name: 'Arrivée sans stress', cats: ['arrivals'], pct: 4, tip: 'Se garer, s’informer, acheter son forfait.', parts: [b('Parking', '🅿️', ['parking']), b('Billetterie', '🎟️', ['billetterie'], [2, 5, 10]), b('Office', 'ℹ️', ['office'], [1, 3, 5])] },
  { id: 'arc', icon: '🌈', name: 'Pour tous les niveaux', cats: ['forfaits'], pct: 4, tip: 'Chacun trouve une piste à son goût.', parts: [s('Vertes', '🟢', (d) => d.diff === 'green'), s('Bleues', '🔵', (d) => d.diff === 'blue'), s('Rouges', '🔴', (d) => d.diff === 'red'), s('Noires', '⚫', (d) => d.diff === 'black' || d.diff === 'extreme')] },
  { id: 'pas', icon: '🧑‍🏫', name: 'Premiers pas', cats: ['ecole', 'location'], pct: 10, tip: 'Du matériel, un moniteur, une piste verte.', parts: [b('École', '🧑‍🏫', ['ecole']), b('Location', '🎿', ['location']), s('Pistes vertes', '🟢', (d) => d.diff === 'green')] },
  { id: 'cables', icon: '🚠', name: 'Tous les câbles', cats: ['lift'], pct: 4, tip: 'Une remontée de chaque type, bien entretenue.', parts: [l('Téléski', '⛷️', 'teleski'), l('Télésiège', '🪑', 'telesiege'), l('Télécabine', '🚠', 'telecabine'), l('Téléphérique', '🚡', 'telepherique')] },
  { id: 'famille', icon: '🧸', name: 'Vacances en famille', cats: ['hebergement'], pct: 8, tip: 'Les enfants s’amusent, les parents restent dormir.', parts: [b('Garderie', '🧸', ['garderie'], [1, 3, 5]), b('Patinoire', '⛸️', ['patinoire'], [1, 3, 5]), b('Chalets et résidences', '🏡', ['chalet', 'auberge', 'residence'], [2, 8, 20])] },
  { id: 'apres', icon: '🍻', name: 'Après-ski', cats: ['loisirs', 'spa'], pct: 10, tip: 'Bar, bains chauds, puis la piste de danse.', parts: [b('Bar', '🍺', ['bar']), b('Spa', '♨️', ['spa']), b('Yéti Club', '🪩', ['club'], [1, 3, 5])] },
  { id: 'shopping', icon: '🛍️', name: 'Rue commerçante', cats: ['commerce', 'loisirs'], pct: 10, tip: 'Flâner entre les vitrines et le cinéma.', parts: [b('Boutiques', '🛍️', ['boutique']), b('Cinéma', '🎬', ['cinema'], [1, 3, 5]), b('Crêperies', '🥞', ['creperie'])] },
  { id: 'altitude', icon: '⛰️', name: 'Tables d’altitude', cats: ['restauration'], pct: 6, tip: 'Déjeuner au soleil, skis aux pieds.', parts: [b('Igloo', '🧊', ['igloo'], [1, 3, 5]), b('Belvédère et refuges', '🏔️', ['restoAlt', 'refuge'], [1, 5, 10])] },
  { id: 'reseau', icon: '🕸️', name: 'Domaine relié', cats: ['forfaits'], pct: 4, tip: 'Skier toute la journée sans redescendre au village.', parts: [n('lift', 'Remontées en altitude', '🚡', [1, 3, 5], (g) => Object.keys(g.state.lifts).filter((id) => LIFTS[id]?.from || LIFTS[id]?.at).length), n('slope', 'Pistes qui se rejoignent', '🔀', [1, 3, 5], (g) => slopesOf(g, (d) => d.join || d.to))] },
  { id: 'style', icon: '🤸', name: 'Terrain de jeu', cats: ['forfaits'], pct: 3, tip: 'Freestyle, slalom et bosses.', parts: [s('Freestyle', '🤸', (d) => d.style === 'park' || d.diff === 'park', [1, 2, 3], 'Style Freestyle'), s('Slalom', '🚩', (d) => d.style === 'slalom', [1, 2, 3], 'Style Slalom'), s('Bosses', '🫧', (d) => d.style === 'moguls', [1, 2, 3], 'Style Bosses')] },
  { id: 'nuit', icon: '💡', name: 'Nuit blanche', cats: ['loisirs', 'restauration'], pct: 5, tip: 'La station ne dort jamais.', parts: [s('Pistes nocturnes', '💡', (d) => d.style === 'night', [1, 2, 3], 'Style Nocturne'), b('Yéti Club', '🪩', ['club'], [1, 3, 5])] },
  { id: 'secours', icon: '⛑️', name: 'Montagne sûre', cats: ['falls'], pct: 12, tip: 'Les chutes ne gâchent plus la journée.', parts: [b('Secours', '⛑️', ['secours'], [1, 3, 5]), b('Clinique', '🏥', ['clinique'], [1, 3, 5])] },
  { id: 'luxe', icon: '👑', name: 'Vie de palace', cats: ['hebergement', 'restauration'], pct: 8, tip: 'Le grand luxe, de la suite à l’assiette.', parts: [b('Hôtels et palaces', '🏨', ['hotel', 'palace'], [1, 5, 10]), b('Table étoilée', '⭐', ['gastro'], [1, 3, 5]), b('Spa', '♨️', ['spa'])] },
  { id: 'carte', icon: '📸', name: 'Carte postale', cats: ['arrivals'], pct: 3, tip: 'Le village que tout le monde photographie.', parts: [n('deco', 'Décorations', '🎄', [4, 10, 20], (g) => Object.keys(g.state.plots).filter((id) => BUILDINGS[g.world.plots[id].type].kind === 'deco').length), n('monument', 'Monuments', '🗿', [1, 2, 3], (g) => ['dFontaine', 'dArche', 'dKiosque', 'dStatue', 'dTour'].filter((t) => g.idsOf(t).length).length)] },
  { id: 'ville', icon: '🏘️', name: 'Petite ville', cats: ['hebergement', 'commerce'], pct: 5, tip: 'Un village qui grandit, des lits partout.', parts: [n('clear', 'Parcelles défrichées', '🪓', [4, 12, 24], (g) => g.land()), b('Hébergements', '🛏️', ['chalet', 'auberge', 'residence', 'hotel', 'palace'], [6, 20, 45])] },
  { id: 'geants', icon: '🏔️', name: 'Grands espaces', cats: ['appeal'], pct: 4, tip: 'Des massifs entiers à explorer.', parts: [n('massif', 'Massifs', '🏔️', [1, 2, 4], (g) => Object.keys(g.state.massifs).length), n('lift', 'Remontées des massifs', '🚠', [1, 3, 6], (g) => Object.keys(g.state.lifts).filter((id) => LIFTS[id]?.massif || (LIFTS[id]?.from && LIFTS[LIFTS[id].from]?.massif)).length)] },
];

// synergie propre à chaque monde, autour de ses bâtiments uniques
const SIG = [1, 4, 9];
const WORLD_COMBOS = {
  combe: () => ({ icon: '🍄', name: 'Peuple de la forêt', cats: ['hebergement', 'commerce'], pct: 9, tip: 'Le lodge, la halle et des balades de nuit sous les champignons.', parts: [b('Grand Lodge', '🪵', ['lodge'], SIG), b('Grande Halle', '🏬', ['halle'], SIG), s('Pistes nocturnes', '💡', (d) => d.style === 'night', [1, 2, 3], 'Style Nocturne')] }),
  dunes: () => ({ icon: '🐪', name: 'Route des caravanes', cats: ['commerce', 'arrivals'], pct: 8, tip: 'Les caravanes s’arrêtent où l’on dort, où l’on mange et où l’on marchande.', parts: [b('Riad', '🕌', ['riad'], SIG), b('Grand Souk', '🏺', ['souk'], SIG), b('Crêperies', '🥞', ['creperie'], [1, 4, 9])] }),
  nordlys: () => ({ icon: '🌌', name: 'Nuit boréale', cats: ['hebergement', 'loisirs'], pct: 9, tip: 'L’aurore se regarde au chaud, ou skis aux pieds.', parts: [b('Hôtel de Glace', '❄️', ['glacehotel'], SIG), b('Dôme des Aurores', '🌌', ['aurorium'], SIG), s('Pistes nocturnes', '💡', (d) => d.style === 'night', [1, 2, 3], 'Style Nocturne')] }),
  sucre: () => ({ icon: '🍭', name: 'Pays des merveilles', cats: ['restauration', 'hebergement'], pct: 9, tip: 'Un château, des gâteaux et des bonshommes partout.', parts: [b('Pâtisserie Royale', '🍰', ['patisserie'], SIG), b('Château de Sucre', '🏰', ['chateau'], SIG), b('Bonshommes', '⛄', ['dBonhomme'], [2, 5, 9])] }),
  brasier: () => ({ icon: '🌋', name: 'Cœur de lave', cats: ['spa', 'restauration'], pct: 10, tip: 'Frissons au cratère, thermes brûlants, secours tout proches.', parts: [b('Thermes du Volcan', '🌋', ['thermes'], SIG), b('Table du Cratère', '🔥', ['forge'], SIG), b('Secours', '⛑️', ['secours'], [1, 3, 6])] }),
  titan: () => ({ icon: '🏯', name: 'Chemin des sages', cats: ['hebergement', 'commerce', 'appeal'], pct: 8, tip: 'Le luxe céleste, les grandes marques et une table étoilée.', parts: [b('Palace Céleste', '🏯', ['celeste'], SIG), b('Galerie des Nuages', '🛒', ['megamall'], SIG), b('Table étoilée', '⭐', ['gastro'], [1, 4, 9])] }),
  lune: () => ({ icon: '🚀', name: 'Cité lunaire', cats: ['loisirs', 'hebergement', 'forfaits'], pct: 8, tip: 'Une base, une arène et des sauts sans fin.', parts: [b('Base Horizon', '🛰️', ['dome'], SIG), b('Arène Zéro G', '🪐', ['arena'], SIG), s('Freestyle', '🤸', (d) => d.style === 'park' || d.diff === 'park', [1, 2, 3], 'Style Freestyle')] }),
};
/** ajoute la synergie du monde, et range ses bâtiments uniques dans les combos existants */
export function worldCombos(id) {
  if (!WORLD_COMBOS[id] || COMBOS.some((c) => c.id === 'monde')) return;
  COMBOS.unshift({ id: 'monde', ...WORLD_COMBOS[id]() });
  const like = { lodging: 'hotel', food: 'restaurant', shop: 'boutique', spa: 'spa', fun: 'cinema' };
  for (const t in BUILDINGS) if (BUILDINGS[t].own === id) for (const c of COMBOS) if (c.id !== 'monde') for (const p of c.parts) if (p.types?.includes(like[BUILDINGS[t].kind])) p.types.push(t);
}

export const starsOf = (g, c) => Math.min(...c.parts.map((p) => { const v = p.val(g); return p.need.filter((x) => v >= x).length; }));

/** recalcule les combos ; annonce les nouvelles étoiles */
export function refreshCombos(g) {
  const S = g.state;
  const first = !S.combo;
  S.combo ||= {};
  const mul = {};
  g.comboStars = {};
  let changed = false;
  for (const c of COMBOS) {
    const st = starsOf(g, c);
    g.comboStars[c.id] = st;
    for (const k of c.cats) mul[k] = (mul[k] || 0) + (c.pct / 100) * st;
    const old = S.combo[c.id] || 0;
    if (st !== old) changed = true;
    if (st > old) {
      S.combo[c.id] = st;
      if (!first) { g.emit('combo', c, st); if (st === 3 && !(S.comboGem ||= {})[c.id]) { S.comboGem[c.id] = 1; g.gems(EARN.combo, 'Combo complet'); } }
    } else if (st < old) S.combo[c.id] = st;
  }
  g.comboMul = mul;
  return changed;
}

/** ce qu'il faut faire pour faire avancer un élément de combo : { label, cost, act } */
export function stepFor(g, p) {
  const S = g.state;
  if (p.kind === 'b' || p.kind === 'deco' || p.kind === 'monument') {
    const types = p.kind === 'deco' ? ['dSapin', 'dBanc', 'dBonhomme', 'dFontaine'] : p.kind === 'monument' ? ['dFontaine', 'dArche', 'dKiosque', 'dStatue', 'dTour'] : p.types;
    const opts = [];
    for (const t of types) {
      const mtn = BUILDINGS[t].mountain;
      const i = g.typeInfo(t);
      if (mtn) {
        for (const pl of g.mountainPlots(t)) {
          const x = g.info('plot', pl);
          if (!x.level && x.reqOk) opts.push({ label: `＋ ${x.name}`, cost: x.cost, act: { t: 'sel', kind: 'plot', id: pl }, w: 1 });
          else if (x.upCost != null) opts.push({ label: `⬆️ ${x.name}`, cost: x.upCost, act: { t: 'sel', kind: 'plot', id: pl }, w: 1.1 });
        }
        continue;
      }
      if (i.reqOk && !i.full && !(p.kind === 'monument' && i.count)) opts.push({ label: `＋ ${i.name}`, cost: i.cost, act: { t: 'place', type: t }, w: i.count ? 1.3 : 0.75 });
      if (p.kind === 'b') for (const id of g.idsOf(t)) { const x = g.info('plot', id); if (x.upCost != null && x.level < 5) opts.push({ label: `⬆️ ${x.name}`, cost: x.upCost, act: { t: 'sel', kind: 'plot', id }, w: 1 }); }
    }
    opts.sort((a, c) => a.cost * a.w - c.cost * c.w);
    if (opts[0]) return opts[0];
    const later = types.filter((t) => !BUILDINGS[t].mountain).map((t) => g.typeInfo(t)).filter((i) => !i.full && i.unlock > niveau(g.state)).sort((a, c) => a.unlock - c.unlock)[0];
    if (later) return { label: `🔒 Niveau ${later.unlock}`, cost: Infinity, act: { t: 'place', type: later.type } };
    const locked = types.map((t) => BUILDINGS[t]).find((d) => d.req && !g.reqOk(d.req));
    return locked ? { label: `🔒 ${LIFTS[locked.req.lift]?.name || 'Plus tard'}`, cost: Infinity, act: { t: 'tab', tab: 'lift' } } : null;
  }
  if (p.kind === 's' || p.kind === 'slope') {
    const ready = Object.keys(SLOPES).map((id) => g.info('slope', id)).find((i) => !i.level && i.reqOk && !i.def.bundled && p.label.toLowerCase().startsWith(DIFF[i.def.diff].label.toLowerCase().slice(0, 4)));
    if (ready) return { label: `＋ ${ready.name}`, cost: ready.cost, act: { t: 'sel', kind: 'slope', id: ready.id } };
    return { label: '✏️ Tracer', cost: 0, hint: p.hint, act: { t: 'slope' } };
  }
  if (p.kind === 'l') {
    const un = Object.keys(LIFTS).map((id) => g.info('lift', id)).filter((i) => i.def.type === p.type);
    const buy = un.find((i) => !i.level && i.reqOk);
    if (buy) return { label: `＋ ${buy.name}`, cost: buy.cost, act: { t: 'sel', kind: 'lift', id: buy.id } };
    const up = un.filter((i) => i.level && i.level < 5 && i.upCost != null).sort((a, c) => a.upCost - c.upCost)[0];
    if (up) return { label: `⬆️ ${up.name}`, cost: up.upCost, act: { t: 'sel', kind: 'lift', id: up.id } };
    return { label: '🚠 Installer', cost: 0, act: { t: 'lift' } };
  }
  if (p.kind === 'lift') return { label: '🚠 Installer', cost: 0, act: { t: 'lift' } };
  if (p.kind === 'clear') {
    const k = [...freeTiles(g)][0];
    return k ? { label: '🪓 Couper la forêt', cost: clearQuote(g, [k]).cost, act: { t: 'axe' } } : null;
  }
  if (p.kind === 'massif') {
    const k = Object.keys(MASSIFS).map((id) => g.massifInfo(id)).find((i) => !i.level && i.reqOk);
    return k ? { label: `＋ ${k.def.name}`, cost: k.cost, act: { t: p.kind, id: k.id } } : null;
  }
  return null;
}

/** recettes d'un jour moyen par catégorie */
export function dayCats(g) {
  const S = g.state;
  const H = S.catHist || [];
  const out = {};
  if (H.length) for (const d of H) for (const k in d) out[k] = (out[k] || 0) + d[k] / H.length;
  else Object.assign(out, S.today.revenue);
  delete out.bonus;
  delete out.filiales;
  return out;
}
/** gain estimé d'une étoile de combo, en € par jour */
export function comboGain(g, c) {
  const D = dayCats(g);
  const all = Object.values(D).reduce((a, x) => a + x, 0);
  return c.cats.reduce((a, k) => a + (k === 'arrivals' ? all * 0.8 : k === 'appeal' ? all * 0.35 : k === 'lift' ? all * 0.15 : D[k] || 0) * (c.pct / 100), 0);
}

// ─────────────── conseils ───────────────
const MIN = 3;
export function advise(g) {
  const S = g.state, out = [];
  const C = {};
  for (const [k, v] of Object.entries(S.lastComplaints || {})) C[k] = v * 0.4;
  for (const [k, v] of Object.entries(S.today.complaints)) C[k] = (C[k] || 0) + v;
  const D = dayCats(g), rev = Object.values(D).reduce((a, x) => a + x, 0);
  const add = (o) => out.push({ gain: '', cost: 0, ...o });
  // meilleure façon d'avoir plus d'un service : en ajouter un, ou améliorer le moins cher
  const more = (types) => {
    const opts = [];
    for (const t of types) {
      const i = g.typeInfo(t);
      if (!BUILDINGS[t].mountain && i.reqOk && !i.full) opts.push({ icon: i.icon, what: `${i.count ? 'Un autre' : 'Construire'} : ${i.name}`, cost: i.cost, act: { t: 'place', type: t }, key: t, w: i.count ? 1.25 : 0.8 });
      for (const id of g.idsOf(t)) { const x = g.info('plot', id); if (x.upCost != null) opts.push({ icon: x.icon, what: `Améliorer : ${x.name}`, cost: x.upCost, act: { t: 'sel', kind: 'plot', id }, key: t, w: 1 }); }
    }
    for (const o of opts) o.w *= 1 + 0.6 * (S.recent || []).filter((k) => k === o.key).length;
    return opts.sort((a, c) => a.cost * a.w - c.cost * c.w)[0];
  };
  const need = (types, score, why, gain) => { const o = more(types); if (o) add({ icon: o.icon, title: o.what, why, gain, cost: o.cost, act: o.act, key: o.key, score }); };

  // 1. urgences
  const tf = Object.values(g.facilities).filter((f) => f.kind === 'ticket');
  const tw = tf.length ? Math.min(...tf.map((f) => f.estWait)) : 0;
  if (tw > 16 || (C.waitTicket || 0) > MIN) need(['billetterie'], 96, 'La file d’attente est trop longue à la billetterie', 'Plus de forfaits vendus');
  if ((C.toilet || 0) > MIN) need(['toilettes'], 90, `${Math.round(C.toilet)} visiteurs n’ont pas trouvé de toilettes`, 'Meilleure note');
  if ((C.rental || 0) > 1 && !g.best('rental')) need(['location'], 94, 'Des visiteurs repartent faute de skis à louer', 'Nouvelle recette');
  if ((C.food || 0) > MIN || (C.wait || 0) > MIN + 2) need(['creperie', 'bar', 'restaurant', 'gastro'], 86, 'Les visiteurs ont faim ou attendent trop', 'Plus de repas vendus');
  if ((C.safety || 0) > 1) need(['secours', 'clinique'], 84, 'Des skieurs blessés attendent les secours', 'Meilleure note');
  if ((C.lodging || 0) > 1) need(['chalet', 'auberge', 'residence', 'hotel'], 83, 'Il n’y a plus une chambre de libre', 'Nuits vendues');
  const ref = Math.max(S.today.refused, S.lastRefused || 0);
  if (ref > 5) need(['parking', 'chalet', 'residence'], 88, `${ref} visiteurs refusés : la station est pleine`, `≈ +${fmtShort(Math.min(ref, 60) * S.ticketPrice)} / jour`);
  if ((C.queue || 0) > MIN) {
    const w = Object.values(g.world.lifts).filter((x) => x.built).sort((a, c) => c.queueWait - a.queueWait)[0];
    const i = w && g.info('lift', w.id);
    if (i?.upCost != null) add({ icon: i.icon, title: `Améliorer : ${i.name}`, why: 'La plus longue attente aux remontées', gain: 'Skieurs plus heureux', cost: i.upCost, act: { t: 'sel', kind: 'lift', id: w.id }, key: 'lift' + w.id, score: 87 });
    else add({ icon: '🚠', title: 'Installer une remontée', why: 'Trop d’attente partout', gain: 'Skieurs plus heureux', act: { t: 'lift' }, key: 'newlift', score: 80 });
  }
  // trop de pistes pour trop peu de remontées : c'est une remontée qu'il faut
  const nL = Object.keys(S.lifts).length, nS = Object.keys(S.slopes).length;
  const few = nS > nL * 3.5;
  if (few && nS > 5) add({ icon: '🚠', title: 'Installer une remontée', why: `${nS} pistes pour ${nL} remontées seulement`, gain: 'Plus de descentes, moins d’attente', act: { t: 'lift' }, key: 'newlift', score: 83 });
  if ((C.crowd || 0) > MIN && !few) add({ icon: '✏️', title: 'Tracer une nouvelle piste', why: 'Les pistes sont bondées', gain: 'Plus de plaisir', act: { t: 'slope' }, key: 'newslope', score: 82 });
  const ratio = S.ticketPrice / g.fairPrice();
  if (ratio < 0.82 && S.totals.visitors > 10) { const p = Math.round(g.fairPrice() * 0.96); add({ icon: '💶', title: `Forfait à ${fmtMoney(p)}`, why: 'Ton forfait est trop bon marché', gain: `≈ +${fmtShort((p - S.ticketPrice) * Math.max(20, S.history.at(-1)?.visitors || S.today.visitors))} / jour`, act: { t: 'price', v: p }, key: 'price', score: 93 }); }
  if (ratio > 1.18 || (C.price || 0) > 4) { const p = Math.round(g.fairPrice()); if (p < S.ticketPrice) add({ icon: '💶', title: `Forfait à ${fmtMoney(p)}`, why: 'Trop cher : des visiteurs renoncent', gain: 'Plus de monde', act: { t: 'price', v: p }, key: 'price', score: 92 }); }
  for (const id in S.risk) if (S.risk[id] > 0.6 && g.world.slopes[id]?.open) { add({ icon: '❄️', title: `Sécuriser ${SLOPES[id].name}`, why: `Risque d’avalanche : ${Math.round(S.risk[id] * 100)} %`, gain: 'Évite une fermeture', act: { t: 'sel', kind: 'slope', id }, key: 'risk', score: 95 }); break; }
  if (meta.points > 0) add({ icon: '⭐', title: 'Apprendre une compétence', why: `${meta.points} point${meta.points > 1 ? 's' : ''} à dépenser`, gain: 'Bonus permanent', act: { t: 'talents' }, key: 'talent', score: 79 });

  // 2. combos presque finis
  for (const c of COMBOS) {
    const st = g.comboStars?.[c.id] ?? starsOf(g, c);
    if (st >= 3) continue;
    const miss = c.parts.filter((p) => p.val(g) < p.need[st]);
    const steps = miss.map((p) => [p, stepFor(g, p)]).filter((x) => x[1] && x[1].cost < Infinity).sort((a, d) => a[1].cost - d[1].cost);
    if (!steps.length || steps.length < miss.length) continue;
    const [p, o] = steps[0];
    const left = p.need[st] - p.val(g);
    const eur = comboGain(g, c);
    add({ icon: c.icon, title: o.label.replace(/^[＋⬆️✏️🚠🪓 ]+/u, '') || c.name, why: miss.length === 1 && left === 1 ? `Dernier élément du combo ${c.name} ${'★'.repeat(st + 1)}` : `Combo ${c.name} : ${miss.length} élément${miss.length > 1 ? 's' : ''} à compléter`, gain: `+${c.pct} % ${CAT_LABEL[c.cats[0]]}${eur >= 2 ? ` ≈ +${fmtShort(eur)} / jour` : ''}`, cost: o.cost, act: o.act, key: 'combo:' + c.id, combo: true, score: (miss.length === 1 ? 74 : 60) - Math.min(12, left * 1.5) - st * 3 + c.pct * 0.4 });
  }

  // 3. nouveautés et agrandissements
  for (const t in BUILDINGS) {
    const i = g.typeInfo(t);
    if (i.count || !i.reqOk || BUILDINGS[t].mountain || BUILDINGS[t].kind === 'deco' || !BUILDINGS[t].cat) continue;
    add({ icon: i.icon, title: `Construire : ${i.name}`, why: 'Tu n’en as pas encore', gain: i.def.price ? `Nouvelle recette · +${i.def.appeal[0]} attractivité` : `+${i.def.appeal[0]} attractivité`, cost: i.cost, act: { t: 'place', type: t }, key: t, score: 66 });
  }
  for (const id in LIFTS) { const i = g.info('lift', id); if (!i.level && i.reqOk) add({ icon: i.icon, title: i.name, why: 'Ouvre un nouveau secteur', gain: `+${i.def.appeal[0]} attractivité`, cost: i.cost, act: { t: 'sel', kind: 'lift', id }, key: 'lift' + id, score: S.money > i.cost * 1.15 ? 89 : 77 }); }
  for (const id in SLOPES) { const i = g.info('slope', id); if (!i.level && i.reqOk && !i.def.bundled) { add({ icon: i.icon, title: i.name, why: 'Piste prête à ouvrir', gain: `+${DIFF[i.def.diff].appeal} attractivité`, cost: i.cost, act: { t: 'sel', kind: 'slope', id }, key: 'slope', score: 68 }); } }
  const ms = Object.keys(MASSIFS).map((id) => g.massifInfo(id)).find((i) => !i.level && i.reqOk);
  if (ms) add({ icon: ms.icon, title: ms.name, why: 'Agrandis la montagne', gain: `+${ms.def.slopes} pistes · +${ms.def.skiers} skieurs`, cost: ms.cost, act: { t: 'massif', id: ms.id }, key: 'massif', score: S.money > ms.cost * 1.2 ? 88 : 78, goal: true });
  const near = [...freeTiles(g)].slice(0, 4), nb = Object.keys(S.plots).length;
  if (near.length && nb > 10 + g.land() * 1.2) { const q = clearQuote(g, near); add({ icon: '🪓', title: 'Couper la forêt', why: 'Plus de place pour bâtir et des limites plus hautes', gain: `${near.length} parcelles · bois +${fmtShort(q.wood)}`, cost: q.cost, act: { t: 'axe' }, key: 'axe', score: S.money > q.cost * 2 ? 81 : 65, goal: true }); }
  const next = ORDER[ORDER.indexOf(g.station) + 1];
  if (next && !meta.owned.includes(next) && (meta.stats[g.station]?.stars || 0) >= 3) add({ icon: STATIONS[next].icon, title: `Partir pour ${STATIONS[next].name}`, why: 'Tu as tes 3 étoiles !', gain: `Montants ×${STATIONS[next].mult}`, cost: STATIONS[next].cost, act: { t: 'map' }, key: 'station', score: 85, goal: true });
  // 4. améliorations qui se remboursent vite
  let best = null;
  for (const id in S.plots) {
    const i = g.info('plot', id), h = S.hist['plot:' + id];
    if (i.upCost == null || !i.def.price || !h?.length) continue;
    const avg = h.reduce((a, d) => a + d.r, 0) / h.length;
    const d = i.upCost / Math.max(1, avg * 0.28);
    const t = g.world.plots[id].type;
    const w = d * (1 + 0.7 * (S.recent || []).filter((k) => k === t).length);
    if (avg > 5 && (!best || w < best.w)) best = { w, d, i, id, t, avg };
  }
  if (best && best.d < 40) add({ icon: best.i.icon, title: `Améliorer : ${best.i.name}`, why: 'L’amélioration la plus rentable', gain: `Remboursée en ${Math.max(1, Math.ceil(best.d))} jour${best.d > 1 ? 's' : ''} · ≈ +${fmtShort(best.avg * 0.28)} / jour`, cost: best.i.upCost, act: { t: 'sel', kind: 'plot', id: best.id }, key: best.t, score: 72 - Math.min(20, best.d) });
  if (!S.camp && g.sim.count < g.capacity() * 0.55 && S.minutes > T_OPEN && S.minutes < T_CLOSE - 180 && rev > 0) add({ icon: '📣', title: 'Lancer une publicité', why: 'La station n’est pas remplie', gain: '+30 % d’arrivées ou plus', cost: g.campCost('flyer'), act: { t: 'stats' }, key: 'camp', score: 63 });

  // ce qu'on vient d'acheter passe derrière ; ce qui est trop cher aussi
  for (const o of out) {
    const rep = (S.recent || []).filter((k) => k === o.key).length;
    o.ok = S.money >= o.cost;
    o.score -= rep * 9;
    if (!o.ok) o.score = o.score * (o.goal ? 0.62 : 0.5) + Math.min(14, (S.money / o.cost) * 14);
  }
  // rien que l'on ne puisse pas encore faire
  const can = (o) => !((o.act.t === 'slope' || o.act.t === 'lift') && !g.can('draw')) && !(o.act.t === 'axe' && !g.can('axe'));
  for (let k = out.length - 1; k >= 0; k--) if (!can(out[k])) out.splice(k, 1);
  out.sort((a, c) => c.score - a.score);
  const seen = new Set(), pick = [];
  let combos = 0, poor = 0;
  for (const o of out) {
    const k = o.act.type || (o.act.kind ? o.act.kind + (o.act.kind === 'plot' ? g.world.plots[o.act.id]?.type : o.act.id) : o.act.t + (o.act.id || ''));
    if (seen.has(k) || seen.has(o.key)) continue;
    if (o.combo && ++combos > 2) continue;
    if (!o.ok && ++poor > 2) continue;
    seen.add(k);
    seen.add(o.key);
    pick.push(o);
    if (pick.length >= 6) break;
  }
  return pick;
}

/** combos que ferait avancer un type de bâtiment */
export function combosFor(g, type) {
  return COMBOS.filter((c) => { const st = g.comboStars?.[c.id] ?? 0; return st < 3 && c.parts.some((p) => p.kind === 'b' && p.types.includes(type) && p.val(g) < p.need[st]); });
}
export { FUN };
