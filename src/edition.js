// Version des magasins (App Store, Google Play) : aucun outil de test, et rien de payant
// tant qu'aucun vrai magasin n'est branché (tout se gagne en jouant). Fabriquée par « npm run magasin ».
export const STORE = !!import.meta.env.VITE_STORE;
