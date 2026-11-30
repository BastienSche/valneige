// Gemmes, ouvriers et achats. Rangés à part de la partie : recommencer une station ou tout effacer n'y touche jamais.
import { storeSave } from '../native.js';
import { WORKERS, PRODUCTS, REWARDS, EARN } from './catalog.js';

export const BANK_KEY = 'valneige.achats.v1';
const fresh = () => ({ v: 1, gems: 0, own: {}, off: {}, trial: {}, done: {}, got: {}, buys: [], noads: 0, season: null, daily: { last: '', n: 0 }, ads: { day: '', n: {} }, gift: 0, savedAt: 0 });
export const bank = fresh();
const subs = [];
export const onBank = (f) => subs.push(f);

export function loadBank() {
  try {
    const b = JSON.parse(localStorage.getItem(BANK_KEY) || 'null');
    if (b?.v === 1) { Object.assign(bank, fresh(), b); if (!Number.isFinite(bank.gems) || bank.gems < 0) bank.gems = 0; }
  } catch { /* première fois */ }
  if (!bank.gift) { bank.gift = 1; bank.gems += EARN.welcome; saveBank(); }
}
export function saveBank() {
  bank.savedAt = Date.now();
  storeSave(BANK_KEY, JSON.stringify(bank));
  for (const f of subs) f();
}
export function addGems(n) { if (Number.isFinite(n) && n > 0) { bank.gems = Math.round(bank.gems + n); saveBank(); } }
export function spendGems(n) {
  if (!(n >= 0) || bank.gems < n) return false;
  bank.gems -= n;
  saveBank();
  return true;
}

// ───────── ouvriers ─────────
export const owns = (id) => !!bank.own[id];
export const trialLeft = (id) => Math.max(0, (bank.trial[id] || 0) - Date.now());
/** l'ouvrier travaille : embauché (ou à l'essai) et pas en pause */
export const works = (id) => (owns(id) || trialLeft(id) > 0) && !bank.off[id];
export function hire(id) { if (WORKERS[id]) { bank.own[id] = 1; delete bank.off[id]; delete bank.trial[id]; saveBank(); } }
export function pauseWorker(id, on) { if (on) bank.off[id] = 1; else delete bank.off[id]; saveBank(); }
export function tryWorker(id, minutes) { bank.trial[id] = Date.now() + minutes * 60e3; delete bank.off[id]; saveBank(); }
/** travail accompli, montré sur la fiche (écrit avec la prochaine sauvegarde) */
export function worked(id, n = 1, money = 0) {
  const d = (bank.done[id] ||= { n: 0, m: 0 });
  d.n += n;
  if (Number.isFinite(money)) d.m += money;
  dirty = true;
}
let dirty = false;
export function flushBank() { if (dirty) { dirty = false; bank.savedAt = Date.now(); storeSave(BANK_KEY, JSON.stringify(bank)); } }

// ───────── achats ─────────
export const bought = (sku) => !!bank.got[sku];
/** donne ce qui a été acheté ; renvoie ce qu'il faut encore donner dans la partie (jours de bénéfices) */
export function grant(sku, ref = '') {
  const p = PRODUCTS[sku] || (WORKERS[sku.replace('ouvrier_', '')] && { workers: [sku.replace('ouvrier_', '')], kind: 'u' });
  if (!p) return null;
  if (ref && bank.buys.some((b) => b.ref === ref)) return null; // déjà livré
  if (p.gems) bank.gems += p.gems;
  for (const w of p.workers || []) { bank.own[w] = 1; delete bank.trial[w]; }
  if (p.noads) bank.noads = 1;
  if (p.days30) bank.season = { until: Math.max(Date.now(), bank.season?.until || 0) + 30 * 864e5, last: bank.season?.last || '' };
  if (p.kind === 'u') bank.got[sku] = 1;
  bank.buys.push({ sku, t: Date.now(), ref });
  if (bank.buys.length > 200) bank.buys.shift();
  saveBank();
  return p;
}
/** plus de pub imposée pour qui a déjà acheté quelque chose */
export const payer = () => bank.noads || bank.buys.length > 0;

// ───────── jour réel : cadeau, carte de saison, vidéos ─────────
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const yesterday = () => { const d = new Date(Date.now() - 864e5); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const giftReady = () => bank.daily.last !== today();
export const giftNext = () => EARN.daily[(bank.daily.last === yesterday() ? bank.daily.n : 0) % EARN.daily.length];
export function takeGift() {
  if (!giftReady()) return 0;
  const n = giftNext();
  bank.daily = { last: today(), n: (bank.daily.last === yesterday() ? bank.daily.n : 0) + 1 };
  bank.gems += n;
  saveBank();
  return n;
}
export const seasonOn = () => (bank.season?.until || 0) > Date.now();
export const seasonDays = () => Math.ceil(((bank.season?.until || 0) - Date.now()) / 864e5);
export const seasonReady = () => seasonOn() && bank.season.last !== today();
export function takeSeason() {
  if (!seasonReady()) return 0;
  bank.season.last = today();
  bank.gems += PRODUCTS.carte.daily;
  saveBank();
  return PRODUCTS.carte.daily;
}
export function adsLeft(id) {
  if (bank.ads.day !== today()) bank.ads = { day: today(), n: {} };
  return Math.max(0, REWARDS[id].max - (bank.ads.n[id] || 0));
}
export function useAd(id) { adsLeft(id); bank.ads.n[id] = (bank.ads.n[id] || 0) + 1; saveBank(); }

/** partie copiée d'un autre appareil : on garde le meilleur des deux */
export function mergeBank(b) {
  if (b?.v !== 1) return;
  bank.gems = Math.max(bank.gems, Number.isFinite(b.gems) ? b.gems : 0);
  for (const w in b.own || {}) if (WORKERS[w]) bank.own[w] = 1;
  for (const s in b.got || {}) if (PRODUCTS[s]) bank.got[s] = 1;
  if (b.noads) bank.noads = 1;
  if ((b.season?.until || 0) > (bank.season?.until || 0)) bank.season = b.season;
  saveBank();
}
