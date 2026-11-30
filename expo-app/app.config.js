// Réglages privés de publication (compte et projet Expo) : fichier local, jamais envoyé sur GitHub.
// Seulement pour publier : en développement, changer de projet ferait changer Expo Go de stockage (parties introuvables).
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  if (!process.env.VALNEIGE_PUBLIER) return config;
  try {
    const own = JSON.parse(fs.readFileSync(path.join(__dirname, 'eas.local.json'), 'utf8'));
    return { ...config, ...own, extra: { ...config.extra, ...own.extra } };
  } catch { return config; }
};
