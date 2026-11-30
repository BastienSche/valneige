// Tout ce qui se vend : ouvriers, monnaie, coups de pouce, et les produits payés en vrai argent.
// Les prix en euros sont ceux affichés tant que le magasin (App Store, Google Play) n'a pas donné les siens.

/** ouvriers : gem = prix en gemmes · sku = achat direct */
export const WORKERS = {
  lea: { icon: '🧺', name: 'Léa', job: 'Ramasseuse', desc: 'Ramasse les pourboires et ouvre les cadeaux.', gem: 220, unit: 'ramassage', color: '#f2a03c' },
  marcel: { icon: '🧨', name: 'Marcel', job: 'Artificier', desc: 'Sécurise les pistes à risque avant l’ouverture : fini les avalanches.', gem: 250, unit: 'piste sécurisée', color: '#e5533c' },
  bjorn: { icon: '🐾', name: 'Bjorn', job: 'Pisteur de yétis', desc: 'Chasse le yéti dès qu’il se montre et rapporte la prime.', gem: 200, unit: 'yéti chassé', color: '#5aa0d8' },
  nina: { icon: '🚑', name: 'Nina', job: 'Cheffe des secours', desc: 'Les pistes fermées rouvrent trois fois plus vite.', gem: 220, unit: 'piste rouverte', color: '#e0416b' },
  sofia: { icon: '🎟️', name: 'Sofia', job: 'Directrice', desc: 'Règle le prix du forfait au plus juste chaque matin.', gem: 200, unit: 'réglage', color: '#8a5cf0' },
  gaspard: { icon: '🌙', name: 'Gaspard', job: 'Veilleur de nuit', desc: 'En ton absence : recettes doublées, pendant 12 h au lieu de 4.', gem: 350, unit: 'retour', color: '#3d5bd0' },
  rosa: { icon: '👷', name: 'Rosa', job: 'Cheffe de chantier', desc: 'Améliore les bâtiments toute seule, sans jamais vider la caisse.', gem: 450, unit: 'amélioration', color: '#2f9d64' },
};

/** argent du jeu, en jours de bénéfices : toujours utile, dans tous les mondes */
export const MONEY = [
  { id: 'bourse', icon: '👛', name: 'Bourse', days: 1, gem: 40 },
  { id: 'coffre', icon: '🧰', name: 'Coffre', days: 4, gem: 140, tag: '-12 %' },
  { id: 'tresor', icon: '🏦', name: 'Trésor', days: 12, gem: 360, tag: '-25 %' },
];

export const BOOSTS = [
  { id: 'x2', icon: '⚡', name: 'Recettes ×2', desc: 'Pendant 10 minutes.', gem: 25 },
  { id: 'bus', icon: '🚌', name: 'Cars de touristes', desc: '40 skieurs arrivent d’un coup.', gem: 12 },
  { id: 'poudre', icon: '❄️', name: 'Poudreuse demain', desc: 'Il neigera cette nuit.', gem: 12 },
  { id: 'star', icon: '📺', name: 'Passage à la télé', desc: 'Note de la station +0,3.', gem: 30 },
];

/** produits payés en vrai argent : kind « c » consommable, « u » une seule fois, « s » carte de 30 jours */
export const PRODUCTS = {
  gemmes_80: { kind: 'c', icon: '💎', name: '80 gemmes', eur: 0.99, gems: 80 },
  gemmes_450: { kind: 'c', icon: '💎', name: '450 gemmes', eur: 4.99, gems: 450, tag: '+11 %' },
  gemmes_1000: { kind: 'c', icon: '💎', name: '1 000 gemmes', eur: 9.99, gems: 1000, tag: '+24 %', best: true },
  gemmes_2200: { kind: 'c', icon: '💎', name: '2 200 gemmes', eur: 19.99, gems: 2200, tag: '+36 %' },
  gemmes_6000: { kind: 'c', icon: '💎', name: '6 000 gemmes', eur: 49.99, gems: 6000, tag: '+49 %' },
  depart: { kind: 'u', icon: '🎁', name: 'Pack de départ', desc: 'Léa, 200 gemmes et 3 jours de bénéfices.', eur: 2.99, gems: 200, workers: ['lea'], days: 3, tag: 'Une seule fois' },
  equipe: { kind: 'u', icon: '👷', name: 'Équipe au complet', desc: 'Les 7 ouvriers, pour toujours, dans tous les mondes.', eur: 9.99, workers: Object.keys(WORKERS), tag: 'Le plus avantageux', best: true },
  carte: { kind: 's', icon: '🎿', name: 'Carte de saison', desc: '25 gemmes par jour pendant 30 jours. Ne se renouvelle pas.', eur: 4.99, daily: 25, days30: true },
  sanspub: { kind: 'u', icon: '🚫', name: 'Sans pub', desc: 'Plus de pubs entre les jours, et les bonus vidéo sans regarder.', eur: 3.99, noads: true },
};

/** bonus contre une vidéo, par jour réel */
export const REWARDS = {
  gemmes: { icon: '💎', name: '+5 gemmes', desc: 'Une courte vidéo.', max: 4 },
  x2: { icon: '⚡', name: 'Recettes ×2', desc: 'Pendant 4 minutes.', max: 4 },
  essai: { icon: '👷', name: 'Ouvrier à l’essai', desc: 'Un ouvrier au hasard pendant 15 minutes.', max: 2 },
  jour: { icon: '💰', name: '+50 % du bénéfice', desc: 'Dans le bilan du jour.', max: 5, hidden: true },
  retour: { icon: '🌙', name: 'Recettes d’absence ×2', desc: 'Au retour.', max: 3, hidden: true },
};

/** gemmes gagnées en jouant */
export const EARN = { level: 3, objective: 2, combo: 5, gold: 4, star: 10, welcome: 30, daily: [5, 6, 7, 8, 9, 10, 15] };

export const price = (p) => p.label || p.eur.toFixed(2).replace('.', ',') + ' €';
