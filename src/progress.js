// Campagnes de publicité et défis du jour.
import { pick } from './util.js';

export const CAMPAIGNS = {
  flyer: { icon: '📰', name: 'Affiches', days: 1, mul: 1.3, price: 35, desc: '+30 % d’arrivées aujourd’hui' },
  radio: { icon: '📻', name: 'Radio', days: 2, mul: 1.4, price: 110, desc: '+40 % d’arrivées pendant 2 jours' },
  star: { icon: '🤳', name: 'Influenceur', days: 1, mul: 2, price: 220, desc: 'Arrivées doublées aujourd’hui' },
  tv: { icon: '📺', name: 'Spot TV', days: 4, mul: 1.7, price: 520, desc: '+70 % d’arrivées pendant 4 jours' },
};

// un défi compare un compteur du jour à une cible
const POOL = [
  { id: 'visit', icon: '🧑‍🤝‍🧑', txt: (n) => `Accueillir ${n} visiteurs`, make: (g) => Math.max(15, Math.round((g.state.totals.bestVisitors * 0.7 || 20) / 5) * 5), val: (g) => g.state.today.visitors },
  { id: 'cash', icon: '💰', money: true, txt: (n, f) => `Encaisser ${f(n)}`, make: (g) => Math.max(200 * g.mult, Math.round(Math.max(g.state.totals.bestProfit, 0) * 0.75)), val: (g) => Object.entries(g.state.today.revenue).filter(([k]) => k !== 'bonus' && k !== 'filiales').reduce((a, [, b]) => a + b, 0) },
  { id: 'tips', icon: '🪙', txt: (n) => `Ramasser ${n} pourboires`, make: () => pick([6, 8, 10]), val: (g) => g.state.today.q?.tips || 0 },
  { id: 'ski', icon: '🎮', txt: (n) => `Skier ${n} descente${n > 1 ? 's' : ''}`, make: () => pick([1, 2, 3]), val: (g) => g.state.today.q?.ski || 0 },
  { id: 'up', icon: '⬆️', txt: (n) => `Faire ${n} améliorations`, make: () => pick([2, 3, 4]), val: (g) => g.state.today.q?.up || 0 },
  { id: 'gift', icon: '🎁', txt: (n) => `Ouvrir ${n} cadeau${n > 1 ? 'x' : ''}`, make: () => pick([1, 2, 3]), val: (g) => g.state.today.q?.gift || 0 },
  { id: 'rides', icon: '⛷️', txt: (n) => `${n} descentes de skieurs`, make: (g) => Math.max(20, Math.round((g.state.totals.bestRides || 30) * 0.7)), val: (g) => Object.values(g.world.slopes).reduce((a, s) => a + (s.ridesToday || 0), 0) },
  { id: 'build', icon: '🏗️', txt: (n) => `Construire ${n} nouveauté${n > 1 ? 's' : ''}`, make: () => pick([1, 2]), val: (g) => g.state.today.q?.built || 0 },
];
export const questDef = (id) => POOL.find((p) => p.id === id);

export function newQuests(g) {
  const pool = [...POOL].sort(() => Math.random() - 0.5).slice(0, 3);
  return pool.map((p) => ({ id: p.id, n: p.make(g), done: false }));
}
