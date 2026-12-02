// BOUTONS DE TEST, À RETIRER : argent, niveau, mondes, faux paiements, fausses pubs.
// Pour les enlever : supprimer ce fichier et les lignes marquées « triche » dans game.js, advisor.js, util.js, saves.js, shop/ et ui/
// (niveau(S) redevient S.level).
import { meta, saveMeta } from './meta.js';
import { STORE } from './edition.js';

export const INFINI = 9e15; // affiché « ∞ € » par fmtMoney
/** à chaque image : l'argent reste plein tant que le bouton est activé */
export function tricheTick(S) { if (meta.triche && !STORE) S.money = INFINI; }
export const tricheOn = () => !STORE && !!meta.triche;
/** active (en gardant l'argent réel de côté) ou coupe (en le rendant) */
export function tricheToggle(game) {
  const S = game.state;
  if (meta.triche) {
    S.money = meta.triche.avant;
    meta.triche = undefined;
  } else {
    game.backupNow('avant argent illimité');
    meta.triche = { avant: S.money };
    S.money = INFINI;
  }
  saveMeta();
  game.save();
}

// ───── niveau illimité : le vrai niveau et l'expérience ne sont jamais modifiés ─────
export const NIVEAU = 99;
export const tricheNivOn = () => !STORE && !!meta.tricheNiv;
/** niveau pris en compte pour les déblocages, les limites et les niveaux d'or */
export const niveau = (S) => (tricheNivOn() ? NIVEAU : S.level);
export function tricheNiveau(game) {
  meta.tricheNiv = meta.tricheNiv ? undefined : true;
  if (game.state.speed === 4 && !game.can('speed4')) game.state.speed = 2;
  game.refreshMarkers();
  saveMeta();
  game.save();
}

// ───── accès à tous les mondes ─────
export const tricheMondesOn = () => !STORE && !!meta.tricheMondes;
export function tricheMondes() {
  meta.tricheMondes = meta.tricheMondes ? undefined : true;
  saveMeta();
}

/** l'onglet de test est caché sur l'adresse publique (sauf ?test, ou si un bouton est resté activé) */
export const testVisible = () => !STORE && ((!import.meta.env.VITE_PUBLIC && !location.hostname.endsWith('.github.io')) || /[?&]test\b/.test(location.search) || tricheOn() || tricheNivOn() || tricheMondesOn());

// ───── paiements et pubs simulés : actifs d'office là où l'onglet de test est visible ─────
export const fauxPaiement = () => testVisible() && meta.fauxPay !== false;
export const faussesPubs = () => testVisible() && meta.faussesPubs !== false;
export function basculeFaux(k) { meta[k] = meta[k] === false ? undefined : false; saveMeta(); }
