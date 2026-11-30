// BOUTONS DE TEST, À RETIRER : argent illimité et niveau illimité.
// Pour les enlever : supprimer ce fichier et les lignes marquées « triche » dans game.js, advisor.js, util.js et ui/hud.js
// (niveau(S) redevient S.level).
export const INFINI = 9e15; // affiché « ∞ € » par fmtMoney

/** à chaque image : l'argent reste plein tant que le bouton est activé */
export function tricheTick(S) { if (S.triche) S.money = INFINI; }

export function tricheOn(S) { return !!S.triche; }

/** active (en gardant l'argent réel de côté) ou coupe (en le rendant) */
export function tricheToggle(game) {
  const S = game.state;
  if (S.triche) {
    S.money = S.triche.avant;
    delete S.triche;
  } else {
    game.backupNow('avant argent illimité');
    S.triche = { avant: S.money };
    S.money = INFINI;
  }
  game.save();
}

// ───── niveau illimité : le vrai niveau et l'expérience ne sont jamais modifiés ─────
export const NIVEAU = 99;
/** niveau pris en compte pour les déblocages, les limites et les niveaux d'or */
export const niveau = (S) => (S.tricheNiv ? NIVEAU : S.level);
export function tricheNiveau(game) {
  const S = game.state;
  if (S.tricheNiv) delete S.tricheNiv; else S.tricheNiv = true;
  if (S.speed === 4 && !game.can('speed4')) S.speed = 2;
  game.refreshMarkers();
  game.save();
}
