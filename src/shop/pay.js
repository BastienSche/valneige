// Paiements. Un seul point d'entrée, buy(sku), quel que soit le magasin.
//   vrai    : l'application (host.pay) ou un module branché avec setPayProvider({ buy, restore, prices })
//   simulé  : boutons de test (Réglages → 🧪 Test), aucun argent n'est débité
//   aucun   : les prix et la page de commande s'affichent, le parcours s'arrête au paiement
import { PRODUCTS, WORKERS } from './catalog.js';
import { fauxPaiement } from '../triche.js'; // triche

let real = null, fake = null;
/** magasin réel : { buy(sku) → { ok, ref, reason }, restore() → [sku], prices() → { sku: '4,99 €' } } */
export function setPayProvider(p) { real = p; p?.prices?.().then((t) => { for (const k in t || {}) if (PRODUCTS[k]) PRODUCTS[k].label = t[k]; }).catch(() => {}); }
/** fenêtre de faux paiement, fournie par l'interface */
export const setFakePay = (f) => { fake = f; };

export const payMode = () => (real ? 'vrai' : fauxPaiement() && fake ? 'simulé' : 'aucun');
export const canPay = () => payMode() !== 'aucun';

/** achat direct d'un ouvrier : même tarif que 1 gemme ≈ 1,3 centime, arrondi à x,99 */
export const workerSku = (id) => 'ouvrier_' + id;
export const workerEur = (id) => Math.max(1.99, Math.round(WORKERS[id].gem * 0.0125) + 0.99 - 1);
export const productOf = (sku) => PRODUCTS[sku] || (WORKERS[sku.replace('ouvrier_', '')] ? { kind: 'u', icon: WORKERS[sku.replace('ouvrier_', '')].icon, name: `${WORKERS[sku.replace('ouvrier_', '')].name}, ${WORKERS[sku.replace('ouvrier_', '')].job.toLowerCase()}`, eur: workerEur(sku.replace('ouvrier_', '')) } : null);

let busy = false;
/** → { ok, ref, reason } ; jamais deux achats à la fois */
export async function buy(sku) {
  if (busy || !productOf(sku)) return { ok: false, reason: 'occupé' };
  const mode = payMode();
  if (mode === 'aucun') return { ok: false, reason: 'indisponible' };
  busy = true;
  try { return await (mode === 'vrai' ? real.buy(sku) : fake(sku, productOf(sku))); } catch (e) { return { ok: false, reason: e?.message || 'erreur' }; } finally { busy = false; }
}
export async function restore() {
  if (!real) return [];
  try { return (await real.restore()) || []; } catch { return []; }
}
