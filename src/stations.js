// Les stations du monde. Chacune remplace le relief, les remontées, les pistes et les massifs,
// et multiplie tous les montants. À appliquer avant de construire le monde.
import { fmtMoney } from './util.js';
import { BUILDINGS, DISTRICTS, PLOTS, LIFTS, SLOPES, MASSIFS, LIFT_KITS, OBJECTIVES, ECON, TERRAIN, THEME, OPTIONAL_LIFT } from './config.js';

export const STATIONS = {
  valneige: {
    name: 'Valneige', icon: '🏔️', mult: 1, hard: 1, danger: 1, stars: 'Vallée familiale', color: '#3f8fe0',
    desc: 'Ta première station. Une vallée douce, idéale pour apprendre le métier.',
  },
  combe: {
    name: 'Combe Noire', icon: '🌲', mult: 12, hard: 1.15, danger: 1.7, stars: 'Forêts et couloirs raides', color: '#2f8f6b', cost: 400000,
    desc: 'Des sapins à perte de vue et des couloirs qui ne pardonnent pas. Les avalanches sont fréquentes.',
    tall: 1.3,
    terrain: { seed: 917, rise: 122, peaks: [[18, -246, 84, 64, 138], [-122, -188, 70, 60, 84], [132, -146, 64, 56, 72]], side: 165, back: 150, rough: 1.25 },
    tops: { teleski: [-96, -42], telesiege: [116, -112], telecabine: [-84, -172], telepherique: [18, -232], second: [60, -78] },
    theme: { snow: '#f6faf8', shade: '#d5e6e0', warm: '#fdfbef', rocks: ['#5d6660', '#4e5852', '#6b746d', '#454e49'], pines: ['#1a3d2c', '#24543a', '#1f4a3f', '#2c6350'], trees: 1.5, steep: -0.09, sky: '#9fb9b0', skyK: 0.22, weather: { sun: 3, cloud: 3, snow: 3.4, fog: 1.4 } },
    lifts: ['Téléski des Biches', 'Télésiège du Cerf', 'Télécabine de la Combe', 'Téléphérique du Pic Noir', 'Télésiège de la Cascade'],
    slopes: ['Les Biches', 'Snowpark Sauvage', 'Le Cerf', 'La Louve', 'Grande Combe', 'Le Ravin', 'Le Couloir du Diable', 'La Noire de Minuit', 'La Cascade', 'Le Saut du Loup'],
    massifs: ['Les Cornes', 'Le Vieux Loup', 'Le Cirque de Glace', 'La Dent Noire'],
  },
  nordlys: {
    name: 'Nordlys', icon: '🌌', mult: 150, hard: 1.3, danger: 2.2, stars: 'Nuit polaire et aurores', color: '#19c3a6', cost: 6e6,
    desc: 'Tout au nord, les jours sont courts et les aurores boréales dansent sur des faces gelées.',
    tall: 1.5,
    terrain: { seed: 3301, rise: 130, peaks: [[-62, -234, 74, 60, 160], [92, -214, 72, 60, 138], [-168, -132, 58, 54, 74], [168, -112, 58, 54, 66]], side: 150, back: 165, rough: 1.1 },
    tops: { teleski: [-92, -38], telesiege: [128, -104], telecabine: [84, -200], telepherique: [-58, -224], second: [-140, -112] },
    theme: { snow: '#f0f6ff', shade: '#c6dbf5', warm: '#e9f3ff', rocks: ['#5b6b86', '#4c5b76', '#6a7a95', '#435169'], pines: ['#28485a', '#35606f', '#2c5264', '#3f6d7c'], trees: 0.55, steep: -0.12, sky: '#3b63b8', skyK: 0.2, aurora: 1, polar: 1.45, weather: { sun: 3, cloud: 2, snow: 4, fog: 1 } },
    lifts: ['Téléski du Renne', 'Télésiège de l’Ours Blanc', 'Télécabine Boréale', 'Téléphérique de l’Aurore', 'Télésiège du Fjord'],
    slopes: ['Le Renne', 'Snowpark Polaire', 'L’Ours Blanc', 'Le Harfang', 'Boréale', 'La Banquise', 'L’Aurore', 'Le Mur de Glace', 'Le Fjord', 'La Chute Blanche'],
    massifs: ['Les Sentinelles', 'Le Géant des Glaces', 'L’Œil Bleu', 'Le Trône de Givre'],
  },
  brasier: {
    name: 'Mont Brasier', icon: '🌋', mult: 2000, hard: 1.45, danger: 3, stars: 'Volcan actif', color: '#ff5a2e', cost: 120e6,
    desc: 'Skier sur un volcan ! La lave gronde, le sol tremble, et les pistes frôlent le cratère.',
    tall: 1.6,
    terrain: { seed: 7707, rise: 112, peaks: [[6, -222, 120, 92, 215], [6, -232, 26, 22, -95], [-156, -150, 58, 52, 62], [164, -140, 58, 52, 62]], side: 150, back: 120, rough: 1.15 },
    tops: { teleski: [-96, -40], telesiege: [108, -104], telecabine: [-96, -168], telepherique: [44, -196], second: [66, -66] },
    theme: { snow: '#fdf6f2', shade: '#e3d3d0', warm: '#ffeadf', rocks: ['#3b3034', '#2f272b', '#483a3d', '#262024'], pines: ['#3b4a34', '#4c5c40', '#36452f', '#55664a'], trees: 0.6, sky: '#d9785a', skyK: 0.3, lava: [6, -232], steep: -0.05, weather: { sun: 4, cloud: 3, snow: 1.6, fog: 1.4 } },
    lifts: ['Téléski des Braises', 'Télésiège des Cendres', 'Télécabine du Feu', 'Téléphérique du Cratère', 'Télésiège de Soufre'],
    slopes: ['Les Braises', 'Snowpark Magma', 'La Cendrée', 'La Fournaise', 'Feu Follet', 'La Coulée Rouge', 'Le Cratère', 'La Gueule Ardente', 'Le Soufre', 'L’Éruption'],
    massifs: ['Les Cônes Jumeaux', 'Le Fils du Feu', 'Le Glacier Fumant', 'La Couronne de Lave'],
  },
  titan: {
    name: 'Toit du Monde', icon: '👑', mult: 30000, hard: 1.6, danger: 4, stars: 'Le plus grand domaine', color: '#b07cff', cost: 3e9,
    desc: 'Les plus hautes montagnes de la planète. Seules les légendes ouvrent une station ici.',
    tall: 1.9,
    terrain: { seed: 12012, rise: 165, peaks: [[2, -240, 88, 66, 230], [-128, -186, 72, 62, 130], [136, -158, 68, 60, 118], [-40, -120, 46, 40, 34]], side: 230, back: 210, rough: 1.5 },
    tops: { teleski: [-96, -36], telesiege: [118, -116], telecabine: [-104, -172], telepherique: [4, -222], second: [70, -86] },
    theme: { snow: '#fbfaff', shade: '#d9d3f2', warm: '#fff3e4', rocks: ['#6c6480', '#5a536d', '#7b7391', '#4b455c'], pines: ['#2b4a3a', '#3a6049', '#315241', '#467056'], trees: 0.8, sky: '#7b6be0', skyK: 0.22, steep: -0.15, weather: { sun: 3.4, cloud: 2, snow: 3.4, fog: 1 } },
    lifts: ['Téléski du Yak', 'Télésiège des Moines', 'Télécabine des Nuages', 'Téléphérique du Ciel', 'Télésiège du Temple'],
    slopes: ['Le Yak', 'Snowpark Céleste', 'Les Moines', 'Le Tigre', 'Les Nuages', 'La Muraille', 'La Porte du Ciel', 'La Mort Blanche', 'Le Temple', 'Le Grand Vide'],
    massifs: ['Les Gardiens', 'Le Titan', 'La Mer de Glace', 'La Pointe du Ciel'],
  },
};
export const ORDER = Object.keys(STATIONS);

const nice = (n) => {
  if (n < 100) return Math.round(n);
  const p = Math.pow(10, Math.floor(Math.log10(n)) - 2);
  return Math.round(n / p) * p;
};

export function applyStation(id) {
  const st = STATIONS[id] || STATIONS.valneige;
  Object.assign(ECON, { id, mult: st.mult, hard: st.hard, danger: st.danger, name: st.name });
  if (id === 'valneige') return st;
  const c = st.mult * st.hard, m = st.mult;
  const list = (a, k) => a && a.map((x) => nice(x * k));
  Object.assign(TERRAIN, st.terrain);
  Object.assign(THEME, st.theme);
  for (const k in BUILDINGS) {
    const b = BUILDINGS[k];
    Object.assign(b, { cost: nice(b.cost * c), upgrade: list(b.upgrade, c), upkeep: list(b.upkeep, m), ...(b.price ? { price: list(b.price, m) } : {}) });
  }
  for (const k in DISTRICTS) DISTRICTS[k].cost = nice(DISTRICTS[k].cost * c);
  for (const k in LIFT_KITS) Object.assign(LIFT_KITS[k], { base: LIFT_KITS[k].base * c, perUnit: LIFT_KITS[k].perUnit * c, upkeep: list(LIFT_KITS[k].upkeep, m) });
  for (const o of OBJECTIVES) {
    o.reward = nice(o.reward * m);
    if (o.id === 'day3k') o.text = `Gagner ${fmtMoney(3000 * m)} en une journée`;
    if (o.id === 'geant') o.text = `Faire surgir ${st.massifs[1]} 🏔️`;
    if (o.id === 'dragon') o.text = `Conquérir ${st.massifs[3]} 👑`;
  }
  // remontées
  LIFTS.telesiege2 = { ...OPTIONAL_LIFT };
  const tops = { teleski: st.tops.teleski, telesiege: st.tops.telesiege, telecabine: st.tops.telecabine, telepherique: st.tops.telepherique, telesiege2: st.tops.second };
  Object.keys(LIFTS).forEach((k, i) => {
    const l = LIFTS[k];
    Object.assign(l, { name: st.lifts[i], top: tops[k], cost: nice(l.cost * c), upgrade: list(l.upgrade, c), upkeep: list(l.upkeep, m) });
  });
  // pistes : tracées automatiquement sur le nouveau relief
  SLOPES.x1 = { diff: 'red', lift: 'telesiege2', bundled: true, cost: 0, width: 12, upgrade: [2500, 6000, 13000, 28000] };
  SLOPES.x2 = { diff: 'black', lift: 'telesiege2', cost: 6000, width: 10, upgrade: [4000, 9000, 20000, 42000] };
  const grade = [0.28, 0.34, 0.42, 0.6, 0.42, 0.6, 0.95, 1.3, 0.58, 0.9];
  Object.keys(SLOPES).forEach((k, i) => {
    const s = SLOPES[k];
    Object.assign(s, { name: st.slopes[i], grade: grade[i], auto: true, pts: null, cost: nice(s.cost * c), upgrade: list(s.upgrade, c) });
  });
  // restaurants d'altitude : près du sommet de leur remontée
  for (const p of PLOTS) if (p.mountain) [p.x, p.z] = [tops[p.mountain][0] + (p.mountain === 'telecabine' ? 26 : 12), tops[p.mountain][1] - (p.mountain === 'telecabine' ? 8 : 20)];
  Object.keys(MASSIFS).forEach((k, i) => {
    const M = MASSIFS[k];
    Object.assign(M, { name: st.massifs[i], cost: nice(M.cost * c), peaks: M.peaks.map(([x, z, sx, sz, a, e]) => [x, z, sx * 1.05, sz * 1.05, a * st.tall, e]), treeline: M.treeline * st.tall * 0.9, view: M.view.map((v, j) => (j === 1 ? v * st.tall * 0.95 : v)) });
    if (M.hub) Object.assign(M, { liftName: 'Téléphérique · ' + st.massifs[i], runName: 'La Voie · ' + st.massifs[i], refugeName: 'Refuge · ' + st.massifs[i] });
  });
  return st;
}
