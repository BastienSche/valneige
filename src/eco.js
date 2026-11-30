// Passage des anciennes parties (montants ×12 à ×30 000 selon la station) à l'économie commune.
import { STATIONS } from './stations.js';

const OLD = { valneige: [1, 1], combe: [12, 1.15], nordlys: [150, 1.3], brasier: [2000, 1.45], titan: [30000, 1.6] };
/** facteur pour les recettes et l'argent */
export const convert = (id, eco) => (eco === 2 || !OLD[id] ? 1 : STATIONS[id].mult / OLD[id][0]);
/** facteur pour les prix des travaux */
export const convertCost = (id, eco) => (eco === 2 || !OLD[id] ? 1 : (STATIONS[id].mult * STATIONS[id].hard) / (OLD[id][0] * OLD[id][1]));
