// Réglages privés de publication (compte et projet Expo) : fichier local, jamais envoyé sur GitHub.
// Seulement pour publier : en développement, changer de projet ferait changer Expo Go de stockage (parties introuvables).
//   VALNEIGE_PUBLIER : mise à jour pour Expo Go (canal « public »)
//   VALNEIGE_MAGASIN : application des magasins, sans mise à jour à distance (aucune donnée ne sort du téléphone)
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const store = !!process.env.VALNEIGE_MAGASIN;
  if (!process.env.VALNEIGE_PUBLIER && !store) return config;
  let own = {};
  try { own = JSON.parse(fs.readFileSync(path.join(__dirname, 'eas.local.json'), 'utf8')); } catch { /* réglages absents */ }
  const out = { ...config, ...own, extra: { ...config.extra, ...own.extra } };
  if (store) {
    out.updates = { enabled: false, checkAutomatically: 'NEVER' };
    delete out.runtimeVersion;
  }
  return out;
};
