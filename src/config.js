// ─────────────────────────────────────────────────────────────
//  Valneige — données de jeu (bâtiments, remontées, pistes)
// ─────────────────────────────────────────────────────────────

export const STREET_Z = 70; // rue principale du village
export const NORTH_Z = 52; // rangée nord (côté front de neige)
export const SOUTH_Z = 90; // rangée sud
export const SNOW_Z = 41; // entrée du front de neige
export const GAPS_X = [-82.5, -57.5, -32.5, -7.5, 17.5, 42.5, 67.5, 96];
export const ROAD_END_X = 460;
export const BUS_STOP = { x: 140, z: 76 };
export const BASE_CAPACITY = 30; // visiteurs simultanés sans parking

// Horaires (minutes depuis minuit)
export const T_ARRIVE = 8 * 60; // premiers visiteurs
export const T_OPEN = 8 * 60 + 30; // ouverture des remontées
export const T_LAST_ARRIVAL = 15 * 60 + 30;
export const T_CLOSE = 17 * 60; // fermeture des remontées
export const T_END = 19 * 60; // fin de journée -> bilan
export const T_MORNING = 7 * 60 + 40;
export const SEC_PER_MIN_DAY = 0.5; // secondes de simu par minute de jeu (journée)
export const SEC_PER_MIN_NIGHT = 0.018; // nuit en accéléré

export const START_MONEY = 1200;
export const START_TICKET = 18;

// Propres à la station jouée (voir stations.js)
export const ECON = { id: 'valneige', mult: 1, hard: 1, crowd: 1, demand: 0, grand: 1, danger: 1, name: 'Valneige' };
export const TERRAIN = { seed: 4242, rise: 95, peaks: [[5, -242, 80, 62, 95], [-110, -190, 70, 60, 58], [125, -132, 62, 55, 36]], side: 140, back: 120, rough: 1 };
export const THEME = {
  snow: '#fbfdff', shade: '#dfeaf7', warm: '#fff9f0', rocks: ['#7f828c', '#6d717c', '#8d8f97', '#62666f'], pines: ['#24503a', '#2f6146', '#2c5a3e', '#3a6e4c'],
  trees: 1, sky: '#ffffff', skyK: 0, aurora: 0, polar: 1, lava: null, steep: 0, weather: { sun: 4, cloud: 2.6, snow: 2.4, fog: 0.8 },
  far: ['#eef3fa', '#b9c6d8', '#93a3bb'], // montagnes lointaines
  // propres aux autres mondes : world, tree, tip, mat, packed, run, road, flake, air, sea, space, planet, gravity, event, snowName
};

export const DIFF = {
  green: { label: 'Verte', color: '#2fa84f', speed: 6.2, appeal: 10 },
  blue: { label: 'Bleue', color: '#2f6fd6', speed: 8, appeal: 14 },
  red: { label: 'Rouge', color: '#d63b3b', speed: 10.5, appeal: 17 },
  black: { label: 'Noire', color: '#1d1f24', speed: 12.5, appeal: 21 },
  extreme: { label: 'Extrême', color: '#8a1fd1', speed: 14.5, appeal: 30 },
  park: { label: 'Snowpark', color: '#f08a24', speed: 8.5, appeal: 15 },
};

// plaisir selon niveau (débutant, intermédiaire, expert)
export const FUN = {
  green: [1.0, 0.55, 0.3],
  blue: [0.7, 1.0, 0.65],
  red: [0.2, 0.9, 1.0],
  black: [0.0, 0.4, 1.25],
  extreme: [-0.2, 0.15, 1.55],
  park: [0.25, 0.9, 1.15],
};
export const SKILL_LABEL = ['Débutant', 'Intermédiaire', 'Expert'];

// ─────────────── Bâtiments ───────────────
export const BUILDINGS = {
  billetterie: {
    name: 'Billetterie', icon: '🎟️', kind: 'ticket',
    desc: 'Vend les forfaits. Plus de guichets = moins d’attente à l’arrivée.',
    cost: 0, upgrade: [300, 1000, 3000, 8000],
    appeal: [2, 3, 5, 7, 10], upkeep: [10, 20, 35, 50, 80],
    slots: [1, 2, 3, 4, 6], time: [2.6, 2.3, 2, 1.8, 1.5],
  },
  bar: {
    name: 'Bar Le Flocon', icon: '🍺', kind: 'food',
    desc: 'Chocolat chaud et vin chaud en terrasse. Calme la faim, met de bonne humeur.',
    cost: 0, upgrade: [350, 1100, 3200, 9000],
    appeal: [3, 5, 7, 10, 14], upkeep: [10, 20, 30, 50, 80],
    slots: [3, 5, 8, 11, 14], time: [12, 12, 13, 14, 15], price: [5, 6, 7, 9, 11], hunger: 40, sat: 4,
  },
  toilettes: {
    name: 'Toilettes', icon: '🚻', kind: 'toilet',
    desc: 'Indispensable ! Sans toilettes, tes skieurs deviennent grincheux.',
    cost: 0, upgrade: [250, 800, 2200, 6000],
    appeal: [1, 2, 3, 4, 5], upkeep: [5, 10, 15, 25, 35],
    slots: [2, 3, 5, 7, 10], time: [6, 5.5, 5, 4.5, 4], sat: 3,
  },
  location: {
    name: 'Location de skis', icon: '🎿', kind: 'rental',
    desc: 'Beaucoup de visiteurs viennent sans matériel. Ils paieront pour en louer.',
    cost: 900, upgrade: [900, 2500, 6000, 14000],
    appeal: [3, 4, 6, 8, 10], upkeep: [15, 25, 40, 60, 90],
    slots: [2, 3, 4, 5, 7], time: [8, 7, 6, 5.5, 5], price: [12, 14, 17, 20, 24], sat: 3,
  },
  restaurant: {
    name: 'Restaurant La Marmite', icon: '🍲', kind: 'food',
    desc: 'Fondues et tartiflettes. Gros repas, grosse addition.',
    cost: 4000, req: { lift: 'telesiege' }, upgrade: [3000, 8000, 18000, 40000],
    appeal: [6, 8, 11, 15, 20], upkeep: [40, 60, 90, 130, 180],
    slots: [6, 10, 14, 18, 24], time: [22, 22, 24, 25, 26], price: [16, 19, 23, 27, 33], hunger: 85, sat: 7,
  },
  ecole: {
    name: 'École de ski', icon: '🧑‍🏫', kind: 'school',
    desc: 'Les débutants prennent des cours, progressent et adorent ta station.',
    cost: 2500, upgrade: [2000, 5000, 12000, 28000],
    appeal: [4, 6, 8, 11, 14], upkeep: [30, 45, 65, 90, 120],
    slots: [4, 6, 8, 10, 13], time: [28, 27, 26, 24, 22], price: [28, 33, 38, 45, 55], sat: 9,
  },
  secours: {
    name: 'Poste de secours', icon: '⛑️', kind: 'passive',
    desc: 'Les pisteurs secourent les chutes plus vite. Rassure les familles.',
    cost: 1800, upgrade: [1500, 4000, 9000, 20000],
    appeal: [4, 6, 8, 10, 13], upkeep: [25, 35, 50, 70, 95],
  },
  chalet: {
    name: 'Chalet', icon: '🏡', kind: 'lodging',
    desc: 'Hébergement. Des skieurs dorment sur place, paient la nuit et reviennent le lendemain.',
    cost: 1500, upgrade: [1200, 3000, 7000, 15000],
    appeal: [2, 3, 4, 5, 7], upkeep: [10, 15, 20, 30, 40],
    capacity: [6, 8, 10, 13, 16], price: [40, 55, 70, 90, 115],
  },
  hotel: {
    name: 'Grand Hôtel', icon: '🏨', kind: 'lodging',
    desc: 'Le palace de la station : beaucoup de chambres et une clientèle aisée.',
    cost: 25000, req: { lift: 'telecabine' }, upgrade: [15000, 35000, 70000, 140000],
    appeal: [10, 14, 18, 24, 30], upkeep: [150, 220, 320, 450, 600],
    capacity: [24, 36, 50, 66, 85], price: [90, 110, 135, 165, 210],
  },
  spa: {
    name: 'Spa & Bains chauds', icon: '♨️', kind: 'spa',
    desc: 'Bains fumants après le ski. Les skieurs ressortent ravis.',
    cost: 15000, req: { lift: 'telesiege' }, upgrade: [10000, 25000, 50000, 100000],
    appeal: [8, 11, 14, 18, 24], upkeep: [100, 150, 220, 300, 400],
    slots: [6, 9, 12, 16, 20], time: [30, 30, 32, 34, 36], price: [22, 26, 31, 37, 45], sat: 10,
  },
  parking: {
    name: 'Parking', icon: '🅿️', kind: 'parking',
    desc: 'Augmente le nombre de visiteurs que la station peut accueillir en même temps.',
    cost: 1200, upgrade: [1500, 4000, 9000, 20000],
    appeal: [1, 2, 3, 4, 5], upkeep: [5, 10, 15, 20, 30],
    capacity: [40, 80, 125, 175, 230],
  },
  restoAlt: {
    name: 'Le Belvédère', icon: '🏔️', kind: 'food', mountain: true,
    desc: 'Restaurant d’altitude en haut de la télécabine. Vue imprenable, prix élevés.',
    cost: 12000, req: { lift: 'telecabine' }, upgrade: [9000, 20000, 45000, 90000],
    appeal: [10, 13, 17, 22, 28], upkeep: [80, 110, 150, 200, 260],
    slots: [8, 12, 16, 20, 26], time: [22, 22, 23, 24, 25], price: [22, 26, 31, 37, 44], hunger: 85, sat: 10,
  },
  refuge: {
    name: 'Refuge', icon: '🛖', kind: 'food', mountain: true, model: 'restoAlt',
    desc: 'Restaurant du plateau d’altitude. Les skieurs y mangent sans redescendre au village.',
    cost: 18000, upgrade: [12000, 28000, 60000, 120000],
    appeal: [12, 16, 20, 26, 33], upkeep: [90, 120, 160, 215, 280],
    slots: [8, 12, 16, 20, 26], time: [20, 20, 21, 22, 23], price: [24, 28, 34, 40, 48], hunger: 85, sat: 11,
  },
  igloo: {
    name: 'Igloo Bar', icon: '🧊', kind: 'food', mountain: true,
    desc: 'Un bar de glace au sommet du télésiège. Ambiance garantie.',
    cost: 5000, req: { lift: 'telesiege' }, upgrade: [4000, 10000, 22000, 45000],
    appeal: [6, 8, 11, 14, 18], upkeep: [30, 45, 65, 90, 120],
    slots: [4, 6, 9, 12, 15], time: [12, 12, 13, 14, 15], price: [7, 8, 10, 12, 14], hunger: 35, sat: 6,
  },
};

Object.assign(BUILDINGS, {
  auberge: {
    name: 'Auberge', icon: '🛏️', kind: 'lodging', cat: 'lodging', desc: 'Dortoirs bon marché : beaucoup de lits, petit prix.',
    cost: 3200, upgrade: [2400, 6000, 14000, 30000], appeal: [2, 3, 4, 6, 8], upkeep: [18, 26, 36, 50, 68], capacity: [12, 16, 21, 27, 35], price: [26, 32, 40, 50, 62],
  },
  residence: {
    name: 'Résidence', icon: '🏢', kind: 'lodging', cat: 'lodging', desc: 'Appartements avec balcon, parfaits pour les familles.',
    cost: 12000, req: { lift: 'telesiege' }, upgrade: [8000, 19000, 42000, 85000], appeal: [5, 7, 10, 13, 17], upkeep: [60, 85, 120, 165, 220], capacity: [18, 26, 36, 48, 62], price: [58, 72, 90, 112, 140],
  },
  palace: {
    name: 'Palace', icon: '👑', kind: 'lodging', cat: 'lodging', desc: 'Le luxe absolu : tours, tapis rouge et clientèle fortunée.',
    cost: 140000, req: { lift: 'telepherique' }, upgrade: [90000, 200000, 400000, 800000], appeal: [24, 32, 42, 54, 70], upkeep: [500, 700, 950, 1300, 1700], capacity: [30, 44, 60, 80, 100], price: [190, 240, 300, 370, 460],
  },
  creperie: {
    name: 'Crêperie', icon: '🥞', kind: 'food', cat: 'food', desc: 'Petite faim, petit prix, service éclair.',
    cost: 700, upgrade: [600, 1600, 4200, 10000], appeal: [2, 3, 4, 6, 8], upkeep: [8, 14, 22, 34, 52], slots: [3, 4, 6, 8, 10], time: [7, 7, 7, 6.5, 6], price: [4, 5, 6, 7, 9], hunger: 30, sat: 3,
  },
  gastro: {
    name: 'La Table étoilée', icon: '⭐', kind: 'food', cat: 'food', desc: 'Haute cuisine de montagne. Une addition qui se remarque.',
    cost: 45000, req: { lift: 'telecabine' }, upgrade: [30000, 70000, 150000, 320000], appeal: [12, 16, 21, 27, 35], upkeep: [160, 220, 300, 400, 530], slots: [4, 6, 8, 11, 14], time: [28, 28, 29, 30, 30], price: [48, 58, 70, 85, 104], hunger: 95, sat: 15,
  },
  boutique: {
    name: 'Boutique', icon: '🛍️', kind: 'shop', cat: 'fun', desc: 'Bonnets, peluches et souvenirs. On ne repart jamais les mains vides.',
    cost: 2200, upgrade: [1800, 4600, 11000, 25000], appeal: [3, 4, 6, 8, 11], upkeep: [16, 24, 36, 52, 74], slots: [3, 4, 6, 8, 10], time: [9, 9, 8.5, 8, 7.5], price: [14, 17, 21, 26, 32], sat: 4,
  },
  patinoire: {
    name: 'Patinoire', icon: '⛸️', kind: 'fun', cat: 'fun', desc: 'Glisse et rigolade en plein air, au cœur du village.',
    cost: 8000, upgrade: [6000, 14000, 32000, 70000], appeal: [6, 8, 11, 15, 20], upkeep: [45, 65, 95, 135, 190], slots: [5, 8, 11, 14, 18], time: [24, 24, 24, 24, 24], price: [9, 11, 14, 17, 21], sat: 8,
  },
  cinema: {
    name: 'Cinéma', icon: '🎬', kind: 'fun', cat: 'fun', desc: 'Pour les soirs et les jours de tempête.',
    cost: 16000, req: { lift: 'telesiege' }, upgrade: [11000, 26000, 56000, 120000], appeal: [7, 10, 13, 17, 23], upkeep: [80, 115, 160, 220, 300], slots: [10, 14, 19, 25, 32], time: [30, 30, 30, 30, 30], price: [12, 14, 17, 21, 26], sat: 8,
  },
  club: {
    name: 'Yéti Club', icon: '🪩', kind: 'fun', cat: 'fun', night: true, desc: 'La boîte de nuit de la station. Ouvre après 15 h, ambiance garantie.',
    cost: 28000, req: { lift: 'telecabine' }, upgrade: [18000, 42000, 90000, 190000], appeal: [9, 12, 16, 21, 28], upkeep: [120, 170, 240, 330, 450], slots: [10, 15, 21, 28, 36], time: [28, 28, 28, 28, 28], price: [18, 22, 27, 33, 41], sat: 12,
  },
  garderie: {
    name: 'Garderie', icon: '🧸', kind: 'passive', cat: 'service', desc: 'Les parents skient tranquilles : toute la station est de meilleure humeur.',
    cost: 4500, upgrade: [3500, 9000, 20000, 45000], appeal: [4, 6, 8, 11, 15], upkeep: [30, 45, 65, 92, 130], mood: 1.4,
  },
  office: {
    name: 'Office de tourisme', icon: 'ℹ️', kind: 'passive', cat: 'service', desc: 'Fait connaître la station : davantage de visiteurs chaque jour.',
    cost: 6000, upgrade: [4500, 11000, 25000, 55000], appeal: [3, 5, 7, 10, 13], upkeep: [35, 50, 72, 100, 140], arrivals: 0.04,
  },
  clinique: {
    name: 'Clinique', icon: '🏥', kind: 'passive', cat: 'service', desc: 'Soigne vite et bien : les chutes ne gâchent plus la journée.',
    cost: 20000, req: { lift: 'telesiege' }, upgrade: [14000, 32000, 70000, 150000], appeal: [5, 7, 10, 13, 18], upkeep: [90, 130, 180, 250, 340], heal: 0.09,
  },
  dBonhomme: { name: 'Bonhomme de neige', icon: '⛄', kind: 'deco', cat: 'deco', desc: 'Un sourire dans la rue.', cost: 80, appeal: [0.5], upkeep: [0] },
  dBanc: { name: 'Banc et lanterne', icon: '🪑', kind: 'deco', cat: 'deco', desc: 'Une pause bien méritée.', cost: 120, appeal: [0.7], upkeep: [0] },
  dSapin: { name: 'Sapin décoré', icon: '🎄', kind: 'deco', cat: 'deco', desc: 'Il brille toute la nuit.', cost: 300, appeal: [1.2], upkeep: [0] },
  dFontaine: { name: 'Fontaine', icon: '⛲', kind: 'deco', cat: 'deco', desc: 'Le rendez-vous des amoureux.', cost: 2500, appeal: [3], upkeep: [2] },
  dArche: { name: 'Arche lumineuse', icon: '🌈', kind: 'deco', cat: 'deco', desc: 'Une entrée spectaculaire.', cost: 4000, appeal: [4], upkeep: [3] },
  dKiosque: { name: 'Kiosque à musique', icon: '🎶', kind: 'deco', cat: 'deco', desc: 'Concerts au coin de la rue.', cost: 7000, appeal: [6], upkeep: [5] },
  dStatue: { name: 'Statue du champion', icon: '🗿', kind: 'deco', cat: 'deco', desc: 'En or, rien que ça.', cost: 15000, appeal: [9], upkeep: [0] },
  dTour: { name: 'Tour de l’horloge', icon: '🕰️', kind: 'deco', cat: 'deco', desc: 'Le monument de la station.', cost: 40000, appeal: [16], upkeep: [10] },
});
export const CATS = { service: '🎟️ Services', food: '🍽️ Restauration', lodging: '🛏️ Hébergement', fun: '🎳 Loisirs et commerces', deco: '✨ Décoration' };
for (const [k, c] of Object.entries({ billetterie: 'service', toilettes: 'service', location: 'service', ecole: 'service', secours: 'service', parking: 'service', bar: 'food', restaurant: 'food', chalet: 'lodging', hotel: 'lodging', spa: 'fun' })) BUILDINGS[k].cat = c;

// niveau de station qui débloque chaque chose (1 : dès le début)
export const UNLOCK = {
  plot: {
    ecole: 2, chalet: 2, dSapin: 2, secours: 3, creperie: 3, auberge: 4, restaurant: 4, boutique: 5, garderie: 5, restoAlt: 5, dFontaine: 5, office: 6, residence: 6, spa: 6, igloo: 6,
    hotel: 7, patinoire: 7, dArche: 7, cinema: 8, gastro: 8, dKiosque: 8, clinique: 9, club: 10, dStatue: 10, palace: 11, dTour: 14,
  },
  lift: { teleski: 1, telesiege: 2, telecabine: 5, telepherique: 8 }, // remontées prévues, par type
  slope: { green: 1, blue: 2, red: 3, park: 4, black: 6, extreme: 9 }, // pistes prévues, par difficulté
  massif: { epaules: 5, geant: 8, glacier: 12, dragon: 16 },
  kit: { teleski: 2, telesiege: 4, telecabine: 7 }, // remontées que l'on installe soi-même
  style: { slalom: 4, moguls: 5, park: 6, night: 7 }, // styles de pistes tracées
  tool: { draw: 2, axe: 3, speed4: 3 },
};
export const UNLOCK_TOOL = { draw: ['✏️', 'Tracer ses pistes et remontées'], axe: ['🪓', 'Couper la forêt'], speed4: ['⏩', 'Vitesse ×4'] };

// emprise au sol à la taille maximale [x0, x1, z0, z1] (entrée vers +z) : un bâtiment qui s'améliore ne déborde jamais sur ses voisins
export const FOOT = {
  billetterie: [-9, 9, -5, 9], bar: [-10, 8, -5.5, 11.2], toilettes: [-6.5, 7, -3.5, 4], location: [-9, 9, -5.5, 6], restaurant: [-10, 10, -6.5, 11.2], ecole: [-10, 10, -6, 8.5], secours: [-9, 6.5, -6, 5.5],
  chalet: [-8, 8.5, -6, 7.5], hotel: [-17, 15, -7.5, 12], spa: [-8.5, 11, -5, 14], parking: [-18, 18, -13, 13],
  auberge: [-8, 9.5, -6, 6.5], residence: [-10, 10, -6, 8.5], palace: [-18, 18, -7.5, 14.5], creperie: [-5.5, 5.5, -3.5, 8], gastro: [-9, 9, -6, 9.5], boutique: [-7.5, 7.5, -4.5, 5.5],
  patinoire: [-12.5, 12.5, -12.5, 13], cinema: [-9.5, 9.5, -6, 8], club: [-9, 9, -6, 8], garderie: [-10.5, 11, -4.5, 5], office: [-9, 9, -4.5, 5], clinique: [-8.5, 11.5, -5, 5],
  dBonhomme: [-1.5, 1.5, -1.5, 1.5], dBanc: [-2, 2.5, -1.5, 1.5], dSapin: [-2.2, 2.2, -2.2, 2.2], dFontaine: [-3.6, 3.6, -3.6, 3.6], dArche: [-5, 6.5, -1.2, 1.2], dKiosque: [-4, 4, -4, 4], dStatue: [-2, 2, -2, 2], dTour: [-2.5, 2.5, -2.5, 2.5],
  refuge: [-13, 13, -6.5, 13], restoAlt: [-13, 13, -6.5, 13], igloo: [-11, 12, -6, 9],
};
/** emprise tournée, relative au centre : [x0, x1, z0, z1] */
const _fb = new Map();
export function footBox(type, rot = 0) {
  const key = type + Math.round((rot * 2) / Math.PI);
  const hit = _fb.get(key);
  if (hit) return hit;
  const def = BUILDINGS[type], [a, b, c, d] = (FOOT[type] || FOOT[def?.model] || [-5, 5, -4.5, 4.5]).map((v) => v * (def?.scale || 1));
  const C = Math.round(Math.cos(rot)), S = Math.round(Math.sin(rot));
  const p = [[a, c], [b, c], [a, d], [b, d]].map(([x, z]) => [x * C + z * S, -x * S + z * C]);
  const out = [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))];
  _fb.set(key, out);
  return out;
}
// ruelles piétonnes entre les rues
export const ALLEYS = [-57, 16, 96];
export const TOWN = [[-106, 45, 118, 108], [114, 82, 162, 118]];
// quartiers des anciennes parties (on agrandit désormais en coupant la forêt) : rects [x0, z0, x1, z1], streets [x0, z0, x1, z1]
export const DISTRICTS = {
  sud: { name: 'Quartier Sud', icon: '🏘️', cost: 6000, appeal: 5, rects: [[-106, 108, 120, 153]], streets: [[-100, 130, 116, 130], [16, 76, 16, 130], [-57, 76, -57, 130], [96, 76, 96, 130]], desc: 'Une seconde rue derrière le village : deux rangées de terrains.', view: [0, 130] },
  ouest: { name: 'Quartier des Mélèzes', icon: '🌲', cost: 18000, appeal: 8, req: 'sud', rects: [[-164, 45, -106, 153]], streets: [[-160, 70, -100, 70], [-160, 130, -100, 130], [-132, 70, -132, 130]], desc: 'Un coin tranquille à l’ouest, idéal pour les chalets.', view: [-134, 100] },
  coteau: { name: 'Le Coteau', icon: '🌄', cost: 60000, appeal: 14, req: 'ouest', rects: [[-108, 153, 122, 216]], streets: [[-104, 182, 118, 182], [16, 130, 16, 182]], desc: 'Les hauteurs ensoleillées face aux pistes. Le quartier chic !', view: [6, 180] },
};

// Emplacements constructibles. face: +1 = porte vers +z, -1 = porte vers -z
export const PLOTS = [
  { id: 'billetterie', type: 'billetterie', x: 80, z: NORTH_Z, face: 1, start: true },
  { id: 'location', type: 'location', x: 55, z: NORTH_Z, face: 1 },
  { id: 'bar', type: 'bar', x: 30, z: NORTH_Z, face: 1, start: true },
  { id: 'restaurant', type: 'restaurant', x: 5, z: NORTH_Z, face: 1 },
  { id: 'ecole', type: 'ecole', x: -20, z: NORTH_Z, face: 1 },
  { id: 'toilettes', type: 'toilettes', x: -45, z: NORTH_Z, face: 1, start: true },
  { id: 'secours', type: 'secours', x: -70, z: NORTH_Z, face: 1 },
  { id: 'chalet1', type: 'chalet', x: 76, z: SOUTH_Z, face: -1 },
  { id: 'chalet2', type: 'chalet', x: 52, z: SOUTH_Z, face: -1 },
  { id: 'chalet3', type: 'chalet', x: 28, z: SOUTH_Z, face: -1 },
  { id: 'chalet4', type: 'chalet', x: 4, z: SOUTH_Z, face: -1 },
  { id: 'hotel', type: 'hotel', x: -32, z: SOUTH_Z + 5, face: -1 },
  { id: 'spa', type: 'spa', x: -77, z: SOUTH_Z + 2, face: -1 },
  { id: 'parking', type: 'parking', x: 132, z: 100, face: -1 },
  { id: 'restoAlt', type: 'restoAlt', x: -50, z: -184, face: 1, mountain: 'telecabine' },
  { id: 'igloo', type: 'igloo', x: 110, z: -122, face: 1, mountain: 'telesiege' },
];

// ─────────────── Remontées ───────────────
export const LIFT_TYPES = {
  teleski: {
    label: 'Téléski', speed: [3, 3.4, 3.8, 4.2, 4.7], spacing: [9, 8.2, 7.5, 7, 6.5], seats: [1, 1, 2, 2, 2],
    towerSpacing: 22, towerH: 5.5, stationH: 4.6, gauge: 1.7, clearance: 4,
  },
  telesiege: {
    label: 'Télésiège', speed: [4.2, 4.8, 5.4, 6, 6.8], spacing: [13, 12, 11, 10, 9.5], seats: [4, 4, 6, 6, 6],
    towerSpacing: 30, towerH: 10, stationH: 6, gauge: 3.2, clearance: 7,
  },
  telecabine: {
    label: 'Télécabine', speed: [6, 6.6, 7.2, 8, 8.8], spacing: [20, 18, 16, 15, 14], seats: [8, 8, 10, 10, 12],
    towerSpacing: 40, towerH: 14, stationH: 7.5, gauge: 3, clearance: 9,
  },
  telepherique: {
    label: 'Téléphérique', speed: [10, 11, 12, 13, 14], capacity: [30, 45, 60, 80, 100], dwell: [9, 8, 7, 6.5, 6],
    towerSpacing: 0, towerH: 30, stationH: 7.4, gauge: 3.6, clearance: 16,
  },
};

export const LIFTS = {
  teleski: {
    name: 'Téléski des Marmottes', type: 'teleski', icon: '⛷️',
    desc: 'Petit téléski pour les débutants. Lent, une perche à la fois.',
    base: [-60, 30], top: [-100, -40], cost: 0, start: true, slopes: ['marmottes', 'snowpark'],
    upgrade: [600, 1800, 5000, 12000], appeal: [3, 4, 5, 6, 8], upkeep: [40, 55, 75, 100, 130], color: '#f2c230',
  },
  telesiege: {
    name: 'Télésiège des Crêtes', type: 'telesiege', icon: '🪑',
    desc: 'Télésiège 4 places vers les crêtes. Débloque les pistes bleue et rouge de l’est.',
    base: [70, 26], top: [100, -100], cost: 4000, slopes: ['chamois', 'lynx'],
    upgrade: [3000, 8000, 18000, 40000], appeal: [8, 10, 13, 16, 20], upkeep: [120, 160, 210, 270, 340], color: '#d8443a',
  },
  telecabine: {
    name: 'Télécabine du Grand Bec', type: 'telecabine', icon: '🚠',
    desc: 'Cabines 8 places jusqu’à 150 m. Grand domaine, grandes pistes.',
    base: [-25, 24], top: [-75, -170], cost: 16000, req: { lift: 'telesiege' }, slopes: ['edelweiss', 'aigle'],
    upgrade: [10000, 25000, 55000, 110000], appeal: [14, 17, 21, 26, 32], upkeep: [300, 380, 480, 600, 750], color: '#2f6fd6',
  },
  telepherique: {
    name: 'Téléphérique de la Pointe', type: 'telepherique', icon: '🚡',
    desc: 'Le géant : il monte au sommet. Pistes noires mythiques pour les experts.',
    base: [20, 18], top: [5, -228], cost: 55000, req: { lift: 'telecabine' }, slopes: ['couloir', 'facenord'],
    upgrade: [35000, 80000, 160000, 300000], appeal: [24, 29, 35, 42, 50], upkeep: [800, 1000, 1250, 1550, 1900], color: '#e8473a',
  },
};

// ─────────────── Pistes ───────────────
export const SLOPE_LEVELS = ['Ouverture', 'Damage quotidien', 'Canons à neige', 'Balisage pro', 'Piste de compétition'];
export const SLOPE_QUALITY = [1, 1.15, 1.3, 1.45, 1.62];
export const MAX_LEVEL = 40;
/** valeur d'un tableau de niveaux, prolongée au-delà du niveau 5 (niveaux d'or) */
export const gx = (arr, level, r = 1.12) => (!arr ? undefined : level <= 5 ? arr[Math.max(1, level) - 1] : Math.round(arr[arr.length - 1] * Math.pow(r, level - 5)));
export const slopeQ = (level) => (level <= 5 ? SLOPE_QUALITY[level - 1] : 1.62 + 0.06 * (level - 5));
export const goldCost = (up, level) => (level < 5 ? up[level - 1] : up[3] * Math.pow(1.55, level - 4));

// télésiège supplémentaire des stations suivantes
export const OPTIONAL_LIFT = {
  name: '', type: 'telesiege', icon: '🪑', desc: 'Un second télésiège, vers des pentes plus sérieuses.', base: [112, 26], top: [60, -80], cost: 9000, req: { lift: 'telesiege' }, slopes: ['x1', 'x2'],
  upgrade: [4500, 11000, 24000, 52000], appeal: [9, 11, 14, 18, 22], upkeep: [130, 175, 230, 300, 380], color: '#b05cf0',
};

export const SLOPES = {
  marmottes: {
    name: 'Les Marmottes', diff: 'green', lift: 'teleski', cost: 0, start: true, width: 13,
    upgrade: [400, 1200, 3500, 8000],
    pts: [[-103, -32], [-118, -16], [-104, 2], [-112, 18], [-92, 38]],
  },
  snowpark: {
    name: 'Snowpark Freestyle', diff: 'park', lift: 'teleski', cost: 2500, width: 14,
    upgrade: [1500, 4000, 9000, 18000],
    pts: [[-93, -36], [-72, -26], [-60, -10], [-50, 12], [-45, 38]],
  },
  chamois: {
    name: 'Le Chamois', diff: 'blue', lift: 'telesiege', bundled: true, cost: 0, width: 13,
    upgrade: [1500, 4000, 9000, 20000],
    pts: [[104, -93], [125, -70], [118, -40], [135, -10], [120, 15], [100, 38]],
  },
  lynx: {
    name: 'Le Lynx', diff: 'red', lift: 'telesiege', cost: 3500, width: 11,
    upgrade: [2000, 5000, 11000, 24000],
    pts: [[95, -93], [72, -74], [58, -45], [52, -12], [48, 38]],
  },
  edelweiss: {
    name: 'Edelweiss', diff: 'blue', lift: 'telecabine', bundled: true, cost: 0, width: 13,
    upgrade: [4000, 10000, 22000, 45000],
    pts: [[-70, -162], [-45, -150], [-40, -120], [-25, -95], [-30, -65], [-15, -35], [-18, -5], [-10, 40]],
  },
  aigle: {
    name: "L'Aigle", diff: 'red', lift: 'telecabine', cost: 9000, width: 11,
    upgrade: [5000, 12000, 26000, 55000],
    pts: [[-80, -164], [-115, -140], [-125, -100], [-145, -60], [-150, -20], [-135, 15], [-115, 38]],
  },
  couloir: {
    name: 'Le Couloir', diff: 'black', lift: 'telepherique', bundled: true, cost: 0, width: 10,
    upgrade: [12000, 28000, 60000, 120000],
    pts: [[12, -218], [45, -200], [62, -168], [50, -132], [38, -100], [30, -62], [32, -25], [36, 10], [32, 40]],
  },
  facenord: {
    name: 'La Face Nord', diff: 'black', lift: 'telepherique', cost: 22000, width: 10,
    upgrade: [14000, 32000, 70000, 140000],
    pts: [[0, -218], [-15, -195], [-5, -165], [-15, -135], [-2, -105], [-6, -75], [2, -45], [-2, -15], [6, 40]],
  },
};

// ─────────────── Tracé libre ───────────────
export const MAX_SLOPES = 40;
export const MAX_LIFTS = 14;
export const STYLES = {
  classic: { label: 'Classique', icon: '⛷️', desc: 'Piste damée, pour tous', mul: 1, appeal: 0 },
  slalom: { label: 'Slalom', icon: '🚩', desc: 'Portes rouges et bleues', mul: 1.25, appeal: 4 },
  moguls: { label: 'Bosses', icon: '🫧', desc: 'Champ de bosses', mul: 1.2, appeal: 4 },
  park: { label: 'Freestyle', icon: '🤸', desc: 'Tremplins et figures', mul: 1.5, appeal: 6 },
  night: { label: 'Nocturne', icon: '💡', desc: 'Éclairée de guirlandes', mul: 1.35, appeal: 5 },
};
export const PISTE_NAMES = ['Le Renard', 'La Combe Folle', 'Le Grand Mur', 'Les Lutins', 'La Balade', 'Le Tétras', 'Les Trois Sapins', 'La Foudre', 'Le Toboggan', 'La Voie Lactée', 'Le Bouquetin', 'Les Choucas', 'La Diagonale', 'Le Mammouth', 'La Marmotte Folle', 'Le Vertige', 'La Crémaillère', 'Les Cristaux', 'Le Loup Blanc', 'La Tartiflette', 'Le Génépi', 'Les Aiguilles', 'La Glissade', 'Le Petit Bois', 'La Tornade', 'L’Avalanche', 'Le Flocon Bleu', 'La Pente Douce', 'Le Dahu', 'Les Edelweiss', 'La Cabane', 'Le Ravin', 'La Comète', 'Le Serpentin', 'La Bergerie', 'Le Chamallow'];
export const LIFT_NAMES = ['du Dahu', 'des Choucas', 'de la Combe', 'du Torrent', 'des Mélèzes', 'du Glacier', 'de l’Alpage', 'des Cimes', 'du Belvédère', 'de la Forêt'];
export const LIFT_KITS = {
  teleski: { label: 'Téléski', icon: '⛷️', max: 130, base: 700, perUnit: 12, appeal: [3, 4, 5, 6, 8], upkeep: [40, 55, 75, 100, 130], color: '#f2c230' },
  telesiege: { label: 'Télésiège', icon: '🪑', max: 220, base: 2200, perUnit: 24, appeal: [8, 10, 13, 16, 20], upkeep: [120, 160, 210, 270, 340], color: '#2bb3a8' },
  telecabine: { label: 'Télécabine', icon: '🚠', max: 360, base: 6500, perUnit: 48, appeal: [14, 17, 21, 26, 32], upkeep: [300, 380, 480, 600, 750], color: '#e86aa6' },
};

/** difficulté d'un tracé d'après sa pente moyenne */
export function diffOf(drop, flatLen) {
  const g = drop / Math.max(1, flatLen);
  return g < 0.3 ? 'green' : g < 0.47 ? 'blue' : g < 0.62 ? 'red' : g < 0.8 ? 'black' : 'extreme';
}

// ─────────────── Massifs à acheter (dans l'ordre) ───────────────
// peaks: [x, z, rayonX, rayonZ, hauteur, exposant] · mask: [x0, x1, z0, z1, fondu] · areas: zones où l'on peut tracer
export const MASSIFS = {
  epaules: {
    name: 'Les Grandes Épaules', icon: '⛰️', cost: 15000, req: { lift: 'telesiege' }, appeal: 12, skiers: 20, slopes: 8, lifts: 3, view: [0, 60, -110, 470],
    desc: 'Agrandis ta montagne : deux sommets poussent de chaque côté, à gauche et à droite.',
    peaks: [[-268, -150, 62, 88, 78, 1.7], [276, -140, 62, 88, 82, 1.7], [-250, -60, 50, 50, 18, 2], [258, -50, 50, 50, 18, 2]],
    rough: [10, 14], mask: [-430, 430, -290, 10, 50], inner: [205, 245], areas: [[-345, 345, -285, 40]], treeline: 175,
  },
  geant: {
    name: 'Le Géant Blanc', icon: '🏔️', cost: 60000, req: { massif: 'epaules' }, appeal: 30, skiers: 35, slopes: 10, lifts: 4, view: [-240, 300, -500, 400],
    desc: 'Un colosse de neige surgit derrière ta montagne, avec son plateau d’altitude, son téléphérique et une piste géante jusqu’au village.',
    peaks: [[-250, -640, 118, 120, 285, 1.5], [-345, -560, 70, 70, 90, 1.7], [-165, -720, 70, 80, 90, 1.7]],
    rough: [15, 15], mask: [-450, -40, -860, -330, 70], areas: [[-425, -60, -800, -285], [-345, -60, -300, 40]], treeline: 330,
    hub: [-235, -405], base: [-158, 14], liftName: 'Téléphérique du Géant', color: '#8e5cf0', runName: 'La Voie du Géant', refuge: [-268, -396], refugeName: 'Refuge du Géant',
  },
  glacier: {
    name: 'Le Glacier d’Argent', icon: '🧊', cost: 150000, req: { massif: 'geant' }, appeal: 45, skiers: 45, slopes: 10, lifts: 4, view: [250, 310, -510, 400],
    desc: 'Un glacier bleu étincelant, skiable par tous les temps. Les visiteurs viennent de loin pour lui.',
    peaks: [[262, -650, 125, 125, 300, 1.6], [360, -570, 70, 75, 95, 1.7], [170, -730, 75, 80, 100, 1.7], [110, -590, 70, 70, 70, 2]],
    rough: [15, 12], mask: [40, 450, -870, -330, 70], areas: [[60, 425, -800, -285], [60, 345, -300, 40]], treeline: 300, tint: 'ice',
    hub: [240, -410], base: [176, 14], liftName: 'Téléphérique du Glacier', color: '#19b5d8', runName: 'La Coulée d’Argent', refuge: [206, -400], refugeName: 'Refuge du Glacier',
  },
  dragon: {
    name: 'La Dent du Dragon', icon: '🐲', cost: 400000, req: { massif: 'glacier' }, appeal: 80, skiers: 60, slopes: 12, lifts: 4, view: [10, 420, -800, 420],
    desc: 'Le toit du monde. Une dent de roche noire plus haute que tout, pour les légendes du ski.',
    peaks: [[0, -930, 105, 100, 430, 1.25], [-90, -880, 50, 55, 120, 1.4], [95, -890, 50, 55, 130, 1.4], [10, -715, 75, 90, 175, 2]],
    rough: [16, 32], mask: [-300, 300, -1110, -560, 60], areas: [[-230, 230, -1050, -600], [0, 425, -800, -285]], treeline: 0, tint: 'dragon',
    hub: [10, -690], base: [214, -430], from: 'lglacier', to: 'lglacier', liftName: 'Téléphérique du Dragon', color: '#e8433a', runName: 'Le Souffle du Dragon', refuge: [-22, -684], refugeName: 'Refuge du Dragon',
  },
};

// ─────────────── Niveaux de station ───────────────
export const RANKS = ['Hameau perdu', 'Petit village', 'Village de neige', 'Station familiale', 'Station animée', 'Station réputée', 'Grande station', 'Domaine d’élite', 'Reine des Alpes', 'Légende des neiges'];
export const xpFor = (level) => Math.round(90 * Math.pow(level, 1.55));

// ─────────────── Objectifs ───────────────
export const OBJECTIVES = [
  { id: 'v20', text: 'Accueillir 20 visiteurs', reward: 400 },
  { id: 'ski1', text: 'Skier toi-même une piste 🎮', reward: 500 },
  { id: 'bar2', text: 'Améliorer le bar au niveau 2', reward: 500 },
  { id: 'rental', text: 'Ouvrir la location de skis', reward: 700 },
  { id: 'chalet', text: 'Construire un chalet', reward: 900 },
  { id: 'draw1', text: 'Tracer ta première piste ✏️', reward: 900 },
  { id: 'rating3', text: 'Atteindre une note de 3★', reward: 1000 },
  { id: 'telesiege', text: 'Construire le télésiège', reward: 2000 },
  { id: 'park', text: 'Ouvrir le snowpark', reward: 1500 },
  { id: 'day3k', text: 'Gagner 3 000 € en une journée', reward: 2500 },
  { id: 'gold1', text: 'Gagner une médaille d’or 🥇', reward: 2500 },
  { id: 'v100', text: '100 visiteurs en une journée', reward: 4000 },
  { id: 'telecabine', text: 'Construire la télécabine', reward: 6000 },
  { id: 'yeti', text: 'Chasser le Yéti', reward: 3000 },
  { id: 'slopes8', text: 'Avoir 8 pistes ouvertes', reward: 8000 },
  { id: 'restoAlt', text: 'Ouvrir le restaurant d’altitude', reward: 6000 },
  { id: 'rating4', text: 'Atteindre une note de 4★', reward: 9000 },
  { id: 'hotel', text: 'Construire le Grand Hôtel', reward: 15000 },
  { id: 'epaules', text: 'Agrandir la montagne ⛰️', reward: 6000 },
  { id: 'telepherique', text: 'Construire le téléphérique', reward: 30000 },
  { id: 'geant', text: 'Faire surgir le Géant Blanc 🏔️', reward: 25000 },
  { id: 'slopes16', text: 'Avoir 16 pistes ouvertes', reward: 40000 },
  { id: 'v300', text: '300 visiteurs en une journée', reward: 60000 },
  { id: 'rating47', text: 'Station de légende : 4,7★', reward: 150000 },
  { id: 'dragon', text: 'Réveiller la Dent du Dragon 🐲', reward: 200000 },
];

export const WEATHERS = {
  sun: { label: 'Grand soleil', icon: '☀️', arrivals: 1.15 },
  cloud: { label: 'Nuageux', icon: '⛅', arrivals: 1.0 },
  snow: { label: 'Chute de neige', icon: '🌨️', arrivals: 0.85 },
  fog: { label: 'Brouillard', icon: '🌫️', arrivals: 0.75 },
};

export const lv = (arr, level) => (arr ? arr[Math.min(arr.length, Math.max(1, level)) - 1] : undefined);
