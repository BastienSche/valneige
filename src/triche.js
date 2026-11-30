// BOUTON DE TEST, À RETIRER : argent illimité.
// Pour l'enlever : supprimer ce fichier et les lignes marquées « triche » dans game.js, util.js et ui/hud.js.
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
