// Journal des anomalies : les 30 dernières, lisibles dans Réglages → 🩺 Journal (pour corriger un bug vu sur le téléphone).
import { post } from './native.js';

const KEY = 'valneige.journal';
const seen = new Set();

export function readJournal() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}

/** note une anomalie (une seule fois par partie ouverte) */
export function note(what, err) {
  if (seen.has(what) || seen.size > 40) return;
  seen.add(what);
  const at = String((err || new Error()).stack || '').split('\n').slice(0, 5).map((l) => l.trim().replace(/https?:\/\/[^/]+\//g, '')).join(' | ').slice(0, 400);
  console.warn('[journal]', what, at);
  try { localStorage.setItem(KEY, JSON.stringify([...readJournal(), { t: Date.now(), what: String(what).slice(0, 200), at }].slice(-30))); } catch { /* stockage plein */ }
  post('log', { what, at });
}

window.addEventListener('error', (e) => { if (e.message) note('Erreur : ' + e.message, e.error); });
window.addEventListener('unhandledrejection', (e) => note('Promesse : ' + (e.reason?.message || e.reason), e.reason));
