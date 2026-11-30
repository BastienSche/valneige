// Publicités. Deux formats seulement : la vidéo contre récompense (choisie par le joueur)
// et une pause pub rare entre deux journées (jamais pour qui a acheté quelque chose).
import { bank, payer, useAd, adsLeft } from './bank.js';
import { faussesPubs } from '../triche.js'; // triche

let real = null, fake = null;
/** régie réelle : { rewarded(place) → booléen « vue en entier », interstitial() } */
export const setAdProvider = (p) => { real = p; };
export const setFakeAd = (f) => { fake = f; };
export const adMode = () => (real ? 'vrai' : faussesPubs() && fake ? 'simulé' : 'aucun');
/** les bonus vidéo sont proposés : régie branchée, ou pass « sans pub » (bonus sans regarder) */
export const canReward = (id) => adsLeft(id) > 0 && (bank.noads || adMode() !== 'aucun');

let busy = false;
/** montre une vidéo ; vrai si la récompense est due */
export async function rewarded(id) {
  if (busy || !canReward(id)) return false;
  busy = true;
  try {
    const ok = bank.noads ? true : await (real ? real.rewarded(id) : fake('rewarded'));
    if (ok) useAd(id);
    return !!ok;
  } catch { return false; } finally { busy = false; }
}

let last = Date.now();
/** pause pub entre deux journées : pas avant le jour 6, une tous les 4 jours et jamais à moins de 6 minutes d'écart */
export async function betweenDays(day) {
  if (payer() || adMode() === 'aucun' || busy || day < 6 || day % 4 || Date.now() - last < 6 * 60e3) return false;
  last = Date.now();
  busy = true;
  try { await (real ? real.interstitial() : fake('interstitial')); return true; } catch { return false; } finally { busy = false; }
}
