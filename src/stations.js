// Les stations du monde. Chacune remplace le relief, les remontées, les pistes et les massifs. À appliquer avant de construire le monde.
// L'argent est commun à toutes. D'un monde à l'autre :
//   mult   pouvoir d'achat des clients (recettes et entretien)
//   hard   coût des travaux par rapport aux recettes : coût total = mult × hard
//   crowd  clients : arrivées, places, lits, parkings
//   demand exigence : points de satisfaction en moins
//   grand  hauteur des bâtiments · danger avalanches et volcan · cost prix d'achat de la station
import { fmtMoney } from './util.js';
import { BUILDINGS, DISTRICTS, PLOTS, LIFTS, SLOPES, MASSIFS, LIFT_KITS, OBJECTIVES, ECON, TERRAIN, THEME, OPTIONAL_LIFT, UNLOCK, WEATHERS } from './config.js';

export const STATIONS = {
  valneige: {
    name: 'Valneige', icon: '🏔️', mult: 1, hard: 1, crowd: 1, demand: 0, grand: 1, danger: 1, stars: 'Vallée familiale', color: '#3f8fe0',
    desc: 'Ta première station. Une vallée douce, idéale pour apprendre le métier.',
  },
  combe: {
    name: 'Combe Noire', icon: '🌲', mult: 4, hard: 1.6, crowd: 1.15, demand: 2, grand: 1.08, danger: 1.7, stars: 'Forêt enchantée', color: '#2f8f6b', cost: 250000,
    desc: 'Une forêt géante où brillent des champignons la nuit. Couloirs raides, avalanches et loups.',
    tall: 1.3,
    terrain: { seed: 917, rise: 122, peaks: [[18, -246, 84, 64, 138], [-122, -188, 70, 60, 84], [132, -146, 64, 56, 72]], side: 165, back: 150, rough: 1.25 },
    tops: { teleski: [-96, -42], telesiege: [116, -112], telecabine: [-84, -172], telepherique: [18, -232], second: [60, -78] },
    theme: { snow: '#f6faf8', shade: '#d5e6e0', warm: '#fdfbef', rocks: ['#5d6660', '#4e5852', '#6b746d', '#454e49'], pines: ['#1a3d2c', '#24543a', '#1f4a3f', '#2c6350'], trees: 1.25, steep: -0.09, sky: '#6fa79a', skyK: 0.3, weather: { sun: 3, cloud: 3, snow: 3.4, fog: 0.6 },
      world: 'combe', tree: 'giant', far: ['#dfeee8', '#8fb3a6', '#54786c'], road: ['#a9936f', '#6a5538'], event: 'wolves', air: { colors: ['#c8ff6a', '#8dffcf', '#fff39a'], vy: 0.6, size: 1.1, night: true, glow: true },
      mat: { wood: '#6b4a2f', woodDark: '#3b2a1c', woodLight: '#a07c4c', cream: '#d8d2b4', roof: '#2f4a3a', roofSlate: '#33473f', roofGreen: '#24503a' } },
    lifts: ['Téléski des Biches', 'Télésiège du Cerf', 'Télécabine de la Combe', 'Téléphérique du Pic Noir', 'Télésiège de la Cascade'],
    slopes: ['Les Biches', 'Snowpark Sauvage', 'Le Cerf', 'La Louve', 'Grande Combe', 'Le Ravin', 'Le Couloir du Diable', 'La Noire de Minuit', 'La Cascade', 'Le Saut du Loup'],
    massifs: ['Les Cornes', 'Le Vieux Loup', 'Le Cirque de Glace', 'La Dent Noire'],
  },
  dunes: {
    name: 'Dunes d’Or', icon: '🏜️', mult: 10, hard: 1.85, crowd: 1.3, demand: 3, grand: 1.14, danger: 1.2, stars: 'Ski sur sable', color: '#e0a63a', cost: 1.2e6,
    desc: 'Ici on skie sur le sable ! Pyramides, oasis et caravanes sous un soleil de plomb.',
    tall: 1.25,
    terrain: { seed: 5512, rise: 118, peaks: [[14, -240, 96, 74, 122], [-124, -186, 80, 70, 78], [130, -150, 76, 66, 70], [-40, -100, 50, 44, 24]], side: 120, back: 120, rough: 0.75, soft: 0.25, waves: 3.2 },
    tops: { teleski: [-94, -40], telesiege: [114, -108], telecabine: [-88, -168], telepherique: [16, -226], second: [62, -80] },
    theme: { snow: '#f2d9a2', shade: '#dcb876', warm: '#ffe8b5', rocks: ['#b5794a', '#9c643a', '#c58a56', '#875431'], pines: ['#3f8f46', '#57a85a', '#4a8f3f', '#6bb25a'], trees: 0.3, steep: -0.2, sky: '#ffcf7a', skyK: 0.3, weather: { sun: 5, cloud: 1.6, snow: 1.6, fog: 0.3 },
      world: 'dunes', tree: 'palm', tip: '#f6e2b4', far: ['#f3dcae', '#d9ad6b', '#b07f45'], packed: '#f6e3b6', run: '#ffe9bd', road: ['#c9a06a', '#8a6236'], flake: '#f0cf8a', event: 'caravan', air: { colors: ['#ffe2a0', '#f2c877'], vy: -0.4, wind: 6, size: 0.8 }, snowName: ['Tempête de sable', '🌪️'],
      mat: { wood: '#c98f55', woodDark: '#8a5a30', woodLight: '#e6c088', cream: '#f2dfb5', roof: '#b5532a', roofSlate: '#2f7f8f', roofGreen: '#2f8f7a', snow: '#f0d59a', white: '#fbf1da' } },
    lifts: ['Téléski du Fennec', 'Télésiège du Scarabée', 'Télécabine du Sphinx', 'Téléphérique du Pharaon', 'Télésiège de l’Oasis'],
    slopes: ['Le Fennec', 'Snowpark Mirage', 'Le Scarabée', 'La Dune Bleue', 'Sphinx', 'La Grande Barkhane', 'Le Pharaon', 'Le Simoun', 'L’Oasis', 'La Vallée des Rois'],
    massifs: ['Les Colosses', 'Le Roi de Sable', 'Le Lac Asséché', 'La Corne du Désert'],
  },
  nordlys: {
    name: 'Nordlys', icon: '🌌', mult: 24, hard: 2.1, crowd: 1.45, demand: 4, grand: 1.2, danger: 2.2, stars: 'Nuit polaire et aurores', color: '#19c3a6', cost: 4e6,
    desc: 'Un fjord au bout du monde : mer glacée, icebergs, drakkar et aurores boréales. Les jours sont courts.',
    tall: 1.5,
    terrain: { seed: 3301, rise: 130, peaks: [[-62, -234, 74, 60, 160], [92, -214, 72, 60, 138], [-168, -132, 58, 54, 74], [168, -112, 58, 54, 66]], side: 150, back: 165, rough: 1.1, sea: true },
    tops: { teleski: [-92, -38], telesiege: [128, -104], telecabine: [84, -200], telepherique: [-58, -224], second: [-140, -112] },
    theme: { snow: '#f0f6ff', shade: '#c6dbf5', warm: '#e9f3ff', rocks: ['#5b6b86', '#4c5b76', '#6a7a95', '#435169'], pines: ['#28485a', '#35606f', '#2c5264', '#3f6d7c'], trees: 0.55, steep: -0.12, sky: '#3b63b8', skyK: 0.2, aurora: 1, polar: 1.45, weather: { sun: 3, cloud: 2, snow: 4, fog: 0.5 },
      world: 'nordlys', sea: '#1f5f8f', tip: '#e6f6ff', far: ['#eaf6ff', '#9dbbe0', '#5f7fb0'], road: ['#cfdcea', '#8fa3bd'], event: 'whales', air: { colors: ['#ffffff', '#bfe9ff'], vy: -1.2, wind: 3, size: 0.8 },
      mat: { wood: '#b3322a', woodDark: '#5a1c19', woodLight: '#e2c9a0', cream: '#f2e8d8', roof: '#27405c', roofSlate: '#1f3550', roofGreen: '#2d5a6b' } },
    lifts: ['Téléski du Renne', 'Télésiège de l’Ours Blanc', 'Télécabine Boréale', 'Téléphérique de l’Aurore', 'Télésiège du Fjord'],
    slopes: ['Le Renne', 'Snowpark Polaire', 'L’Ours Blanc', 'Le Harfang', 'Boréale', 'La Banquise', 'L’Aurore', 'Le Mur de Glace', 'Le Fjord', 'La Chute Blanche'],
    massifs: ['Les Sentinelles', 'Le Géant des Glaces', 'L’Œil Bleu', 'Le Trône de Givre'],
  },
  sucre: {
    name: 'Royaume Sucré', icon: '🍭', mult: 55, hard: 2.35, crowd: 1.6, demand: 5, grand: 1.25, danger: 1.5, stars: 'Tout est en bonbon', color: '#ff7fbf', cost: 9e6,
    desc: 'Neige rose, sucettes géantes, donuts et rivière de chocolat. On dirait un rêve d’enfant.',
    tall: 1.4,
    terrain: { seed: 8181, rise: 124, peaks: [[0, -238, 92, 70, 134], [-122, -184, 76, 66, 92], [126, -152, 72, 62, 82], [44, -112, 44, 40, 26]], side: 140, back: 140, rough: 0.8, soft: 0.45, sea: true },
    tops: { teleski: [-94, -40], telesiege: [114, -108], telecabine: [-90, -170], telepherique: [4, -224], second: [64, -82] },
    theme: { snow: '#ffe2f1', shade: '#ffc2de', warm: '#fff3d9', rocks: ['#7a4a30', '#643a25', '#8c593c', '#55301e'], pines: ['#ff7fbf', '#b08cff', '#5fd6c9', '#ffb14a'], trees: 0.7, steep: -0.12, sky: '#ff9fd0', skyK: 0.5, weather: { sun: 4, cloud: 2, snow: 3, fog: 0.4 },
      world: 'sucre', tree: 'candy', tip: '#fff0f8', sea: '#5c331f', far: ['#ffd9ec', '#e8a6d6', '#b57fc9'], packed: '#fff0f8', run: '#fff4fa', road: ['#c9895a', '#8a5330'], flake: '#ffd1ea', event: 'candy', air: { colors: ['#ff8ec7', '#8fe0ff', '#fff3b0', '#c7a6ff'], vy: -2, wind: 1.5, size: 1.1 }, snowName: ['Sucre glace', '🍬'],
      mat: { wood: '#b5713f', woodDark: '#7a4526', woodLight: '#e0a66a', cream: '#ffe6c9', roof: '#ff6fae', roofSlate: '#9a7be0', roofGreen: '#4fc9b0', snow: '#fff0f8', stone: '#d99a6b' } },
    lifts: ['Téléski Guimauve', 'Télésiège Berlingot', 'Télécabine Caramel', 'Téléphérique Praline', 'Télésiège Réglisse'],
    slopes: ['Guimauve', 'Snowpark Dragée', 'Berlingot', 'La Barbe à Papa', 'Caramel', 'La Meringue', 'Le Mur de Nougat', 'La Réglisse', 'Praline', 'Le Grand Croquant'],
    massifs: ['Les Cupcakes', 'Le Géant Meringué', 'Le Glacier Vanille', 'La Pièce Montée'],
  },
  brasier: {
    name: 'Mont Brasier', icon: '🌋', mult: 120, hard: 2.6, crowd: 1.75, demand: 6, grand: 1.3, danger: 3, stars: 'Volcan actif', color: '#ff5a2e', cost: 28e6,
    desc: 'Skier sur un volcan ! La lave gronde, le sol tremble, et les pistes frôlent le cratère.',
    tall: 1.6,
    terrain: { seed: 7707, rise: 112, peaks: [[6, -222, 120, 92, 215], [6, -232, 26, 22, -95], [-156, -150, 58, 52, 62], [164, -140, 58, 52, 62]], side: 150, back: 120, rough: 1.15 },
    tops: { teleski: [-96, -40], telesiege: [108, -104], telecabine: [-96, -168], telepherique: [44, -196], second: [66, -66] },
    theme: { snow: '#a3948f', shade: '#7f716f', warm: '#c2a594', rocks: ['#3b3034', '#2f272b', '#483a3d', '#262024'], pines: ['#3b4a34', '#4c5c40', '#36452f', '#55664a'], trees: 0.6, sky: '#d9785a', skyK: 0.42, veins: true, run: '#e9dfda', flake: '#8f8481', snowName: ['Pluie de cendres', '🌋'], lava: [6, -232], steep: -0.05, weather: { sun: 4, cloud: 3, snow: 1.6, fog: 0.6 },
      world: 'brasier', nightK: 1.1, tree: 'dead', tip: '#b5a7a2', far: ['#6a5558', '#4a3b40', '#2c2327'], packed: '#9d8f8b', road: ['#584c50', '#2f282c'], air: { colors: ['#ff7a2a', '#ffb347', '#ff4a1a'], vy: 5, wind: 2, size: 1.1, glow: true },
      mat: { wood: '#4a3436', woodDark: '#2a1d1f', woodLight: '#8a5a44', cream: '#c9b8a8', roof: '#a3231a', roofSlate: '#3a2a2c', roofGreen: '#6b1f1a', stone: '#4a4146', snow: '#b3a5a0', white: '#e8ddd6' } },
    lifts: ['Téléski des Braises', 'Télésiège des Cendres', 'Télécabine du Feu', 'Téléphérique du Cratère', 'Télésiège de Soufre'],
    slopes: ['Les Braises', 'Snowpark Magma', 'La Cendrée', 'La Fournaise', 'Feu Follet', 'La Coulée Rouge', 'Le Cratère', 'La Gueule Ardente', 'Le Soufre', 'L’Éruption'],
    massifs: ['Les Cônes Jumeaux', 'Le Fils du Feu', 'Le Glacier Fumant', 'La Couronne de Lave'],
  },
  titan: {
    name: 'Toit du Monde', icon: '👑', mult: 260, hard: 2.85, crowd: 1.9, demand: 7, grand: 1.36, danger: 4, stars: 'Le plus grand domaine', color: '#b07cff', cost: 60e6,
    desc: 'Temples dorés, cerisiers en fleurs et drapeaux de prière au-dessus d’une mer de nuages.',
    tall: 1.9,
    terrain: { seed: 12012, rise: 165, peaks: [[2, -240, 88, 66, 230], [-128, -186, 72, 62, 130], [136, -158, 68, 60, 118], [-40, -120, 46, 40, 34]], side: 230, back: 210, rough: 1.5, sea: true },
    tops: { teleski: [-96, -36], telesiege: [118, -116], telecabine: [-104, -172], telepherique: [4, -222], second: [70, -86] },
    theme: { snow: '#fbfaff', shade: '#d9d3f2', warm: '#fff3e4', rocks: ['#6c6480', '#5a536d', '#7b7391', '#4b455c'], pines: ['#2b4a3a', '#3a6049', '#315241', '#467056'], trees: 0.8, sky: '#7b6be0', skyK: 0.22, steep: -0.15, weather: { sun: 3.4, cloud: 2, snow: 3.4, fog: 0.5 },
      world: 'titan', tree: 'cherry', sea: '#f4f1ff', far: ['#f6f1ff', '#b9a9e0', '#7d6bb5'], road: ['#e6cfa3', '#a3763f'], event: 'monks', air: { colors: ['#ffb7d9', '#ff9cc9', '#ffe1ef'], vy: -1.6, wind: 2.5, size: 1.3 },
      mat: { wood: '#a3271f', woodDark: '#5c1512', woodLight: '#e0b15a', cream: '#f6ead2', roof: '#c9921f', roofSlate: '#7a1f1c', roofGreen: '#2f6b5a' } },
    lifts: ['Téléski du Yak', 'Télésiège des Moines', 'Télécabine des Nuages', 'Téléphérique du Ciel', 'Télésiège du Temple'],
    slopes: ['Le Yak', 'Snowpark Céleste', 'Les Moines', 'Le Tigre', 'Les Nuages', 'La Muraille', 'La Porte du Ciel', 'La Mort Blanche', 'Le Temple', 'Le Grand Vide'],
    massifs: ['Les Gardiens', 'Le Titan', 'La Mer de Glace', 'La Pointe du Ciel'],
  },
  lune: {
    name: 'Lune d’Argent', icon: '🌙', mult: 560, hard: 3.1, crowd: 2, demand: 8, grand: 1.42, danger: 4, stars: 'Ski en faible pesanteur', color: '#8fa6d8', cost: 130e6,
    desc: 'La première station de ski lunaire : ciel noir, cratères, fusée, et des sauts interminables.',
    tall: 1.7,
    terrain: { seed: 1969, rise: 135, peaks: [[8, -240, 80, 62, 170], [-118, -182, 70, 60, 96], [128, -150, 66, 58, 92], [-30, -110, 40, 38, 26]], side: 190, back: 170, rough: 0.9, soft: 0.8, craters: [[-60, -70, 26, 12], [70, -120, 34, 16], [10, -150, 22, 10], [-140, -90, 30, 13], [150, -60, 28, 12], [-200, 60, 40, 14], [215, 90, 44, 16], [-120, 260, 46, 12], [90, 280, 52, 14]] },
    tops: { teleski: [-96, -40], telesiege: [116, -110], telecabine: [-92, -170], telepherique: [10, -226], second: [64, -84] },
    theme: { snow: '#d7dbe4', shade: '#aeb6c6', warm: '#e9ebf1', rocks: ['#7d8493', '#676e7e', '#8e95a3', '#585f6e'], pines: ['#39d6ff', '#7ff0ff', '#a06bff', '#c9a3ff'], trees: 0.4, steep: -0.1, sky: '#10142a', skyK: 0.3, weather: { sun: 5, cloud: 0.6, snow: 1.8, fog: 0.2 },
      world: 'lune', tree: 'crystal', space: 0.94, planet: ['#2f7fe0', '#3fa85c', '#e0c98a', [-800, 560, -960]], gravity: 0.38, far: ['#c3c9d6', '#8b93a6', '#59607a'], packed: '#c9cedb', run: '#eef1f8', road: ['#8f98ab', '#4d5568'], flake: '#cfe6ff', event: 'meteor', air: { colors: ['#ffffff', '#9fe8ff', '#d7c4ff'], vy: 0.5, size: 0.7, glow: true }, snowName: ['Poussière d’étoiles', '✨'],
      mat: { wood: '#e6eaf2', woodDark: '#7d889c', woodLight: '#c4ccda', cream: '#f5f7fb', roof: '#3a5fa8', roofSlate: '#2b3a5c', roofGreen: '#2f8fa8', snow: '#dfe4ee' } },
    lifts: ['Téléski du Rover', 'Télésiège d’Apollo', 'Télécabine Orbitale', 'Ascenseur Spatial', 'Télésiège des Cratères'],
    slopes: ['Le Rover', 'Snowpark Zéro G', 'Apollo', 'La Sérénité', 'Orbite', 'La Face Cachée', 'Le Grand Cratère', 'Le Vide', 'L’Éclipse', 'Le Saut de l’Ange'],
    massifs: ['Les Jumelles', 'Le Mont Copernic', 'La Mer d’Argent', 'Le Pic du Néant'],
  },
};
export const ORDER = Object.keys(STATIONS);

// bâtiments que l'on ne trouve que dans un monde : plus grands, plus chers, plus rentables (montants de base, avant multiplication)
const SIGNATURE = {
  combe: {
    lodge: { model: 'residence', scale: 1.28, name: 'Grand Lodge des Bois', icon: '🪵', kind: 'lodging', cat: 'lodging', desc: 'Un immense chalet en rondins : des dizaines de chambres sous les sapins.', cost: 26000, upgrade: [17000, 38000, 80000, 160000], appeal: [12, 16, 22, 29, 38], upkeep: [130, 180, 250, 340, 450], capacity: [34, 50, 68, 90, 116], price: [78, 96, 120, 148, 184], unlock: 3, limit: [1, 5, 0, 4] },
    halle: { model: 'boutique', scale: 1.55, name: 'La Grande Halle', icon: '🏬', kind: 'shop', cat: 'fun', desc: 'Un marché couvert de montagne : on y passe, on y dépense.', cost: 14000, upgrade: [9000, 21000, 46000, 95000], appeal: [8, 11, 15, 20, 27], upkeep: [70, 100, 140, 190, 260], time: [9, 9, 8.5, 8, 7.5], price: [30, 37, 46, 57, 70], sat: 8, unlock: 4, limit: [1, 6, 0, 3] },
  },
  dunes: {
    riad: { model: 'residence', scale: 1.25, name: 'Riad de l’Oasis', icon: '🕌', kind: 'lodging', cat: 'lodging', desc: 'Cours fraîches et fontaines : l’hôtel le plus doux du désert.', cost: 34000, upgrade: [22000, 48500, 100500, 202500], appeal: [15, 20, 26, 34, 46], upkeep: [162, 220, 300, 410, 540], capacity: [38, 56, 76, 100, 128], price: [94, 116, 144, 178, 220], unlock: 3, limit: [1, 5, 0, 3] },
    souk: { model: 'boutique', scale: 1.55, name: 'Grand Souk', icon: '🏺', kind: 'shop', cat: 'fun', desc: 'Épices, tapis et trésors : on marchande, on craque.', cost: 20000, upgrade: [13500, 30000, 63500, 129000], appeal: [10, 13, 18, 24, 32], upkeep: [92, 130, 176, 240, 320], time: [9, 9, 8.5, 8, 7.5], price: [38, 48, 58, 74, 90], sat: 10, unlock: 4, limit: [1, 6, 0, 3] },
  },
  sucre: {
    patisserie: { model: 'gastro', scale: 1.3, name: 'Pâtisserie Royale', icon: '🍰', kind: 'food', cat: 'food', desc: 'Gâteaux hauts comme des tours. Personne ne résiste.', cost: 30000, upgrade: [19500, 42500, 87500, 175000], appeal: [12, 16, 22, 28, 36], upkeep: [110, 150, 200, 280, 380], time: [22, 22, 23, 24, 24], price: [44, 52, 66, 80, 98], hunger: 95, sat: 18, unlock: 3, limit: [1, 5, 0, 3] },
    chateau: { model: 'palace', scale: 1.15, name: 'Château de Sucre', icon: '🏰', kind: 'lodging', cat: 'lodging', desc: 'Dormir dans une pièce montée, entre deux tours de meringue.', cost: 60000, upgrade: [39000, 84000, 172000, 344000], appeal: [18, 24, 32, 44, 56], upkeep: [210, 290, 390, 530, 700], capacity: [44, 64, 86, 112, 142], price: [116, 144, 176, 220, 270], unlock: 4, limit: [1, 6, 0, 3] },
  },
  lune: {
    dome: { model: 'hotel', scale: 1.22, name: 'Base Horizon', icon: '🛰️', kind: 'lodging', cat: 'lodging', desc: 'Chambres pressurisées avec vue sur la Terre.', cost: 46000, upgrade: [29500, 62500, 125500, 251000], appeal: [18, 24, 32, 42, 54], upkeep: [182, 250, 340, 460, 610], capacity: [70, 102, 138, 180, 226], price: [106, 130, 162, 200, 250], unlock: 3, limit: [1, 5, 0, 3] },
    arena: { model: 'club', scale: 1.35, name: 'Arène Zéro G', icon: '🪐', kind: 'fun', cat: 'fun', desc: 'On danse, on vole, on recommence.', cost: 32000, upgrade: [20500, 45000, 92000, 184500], appeal: [14, 19, 24, 32, 42], upkeep: [116, 162, 220, 300, 400], time: [26, 26, 26, 26, 26], price: [38, 46, 58, 70, 88], sat: 18, unlock: 4, limit: [1, 6, 0, 3] },
  },
  nordlys: {
    glacehotel: { model: 'hotel', scale: 1.2, name: 'Hôtel de Glace', icon: '❄️', kind: 'lodging', cat: 'lodging', desc: 'Dormir sous la glace et les aurores : une nuit que l’on paie cher.', cost: 40000, upgrade: [25500, 54500, 110000, 220000], appeal: [16, 22, 28, 36, 48], upkeep: [174, 240, 330, 440, 590], capacity: [44, 64, 86, 112, 142], price: [112, 140, 174, 210, 260], unlock: 3, limit: [1, 5, 0, 3] },
    aurorium: { model: 'cinema', scale: 1.35, name: 'Dôme des Aurores', icon: '🌌', kind: 'fun', cat: 'fun', desc: 'Un spectacle de lumières boréales, même par mauvais temps.', cost: 24000, upgrade: [16000, 35500, 72500, 145500], appeal: [11, 14, 19, 26, 32], upkeep: [102, 138, 190, 250, 340], time: [28, 28, 28, 28, 28], price: [20, 24, 30, 38, 46], sat: 14, unlock: 4, limit: [1, 6, 0, 3] },
  },
  brasier: {
    thermes: { model: 'spa', scale: 1.35, name: 'Thermes du Volcan', icon: '🌋', kind: 'spa', cat: 'fun', desc: 'Des bassins chauffés par la lave : le rendez-vous des fortunés.', cost: 26000, upgrade: [16500, 36500, 74500, 148500], appeal: [12, 17, 22, 28, 38], upkeep: [118, 164, 220, 300, 400], time: [28, 28, 30, 31, 32], price: [30, 36, 46, 56, 70], sat: 16, unlock: 3, limit: [1, 5, 0, 3] },
    forge: { model: 'gastro', scale: 1.3, name: 'La Table du Cratère', icon: '🔥', kind: 'food', cat: 'food', desc: 'On y cuisine à la pierre de lave, devant le cratère.', cost: 34000, upgrade: [22000, 48000, 98000, 196000], appeal: [13, 17, 22, 28, 38], upkeep: [120, 164, 220, 300, 400], time: [26, 26, 27, 28, 28], price: [50, 62, 74, 92, 112], hunger: 95, sat: 18, unlock: 4, limit: [1, 6, 0, 3] },
  },
  titan: {
    celeste: { model: 'palace', scale: 1.2, name: 'Palace Céleste', icon: '🏯', kind: 'lodging', cat: 'lodging', desc: 'Le plus haut palace de la planète, réservé aux légendes.', cost: 40000, upgrade: [24500, 54000, 107500, 215500], appeal: [16, 20, 28, 36, 46], upkeep: [154, 220, 290, 400, 520], capacity: [64, 92, 124, 160, 200], price: [98, 120, 148, 184, 230], unlock: 3, limit: [1, 5, 0, 3] },
    megamall: { model: 'boutique', scale: 1.75, name: 'Galerie des Nuages', icon: '🛒', kind: 'shop', cat: 'fun', desc: 'Les plus grandes marques du monde, au-dessus des nuages.', cost: 28000, upgrade: [18500, 40000, 81000, 161500], appeal: [12, 16, 22, 28, 36], upkeep: [104, 142, 194, 260, 350], time: [9, 9, 8.5, 8, 7.5], price: [38, 46, 58, 72, 88], sat: 14, unlock: 4, limit: [1, 6, 0, 3] },
  },
};
export const signatureOf = (id) => Object.values(SIGNATURE[id] || {});

const nice = (n) => {
  if (n < 100) return Math.round(n);
  const p = Math.pow(10, Math.floor(Math.log10(n)) - 2);
  return Math.round(n / p) * p;
};

export function applyStation(id) {
  const st = STATIONS[id] || STATIONS.valneige;
  Object.assign(ECON, { id, mult: st.mult, hard: st.hard, crowd: st.crowd, demand: st.demand, grand: st.grand, danger: st.danger, name: st.name });
  if (id === 'valneige') return st;
  const c = st.mult * st.hard, m = st.mult;
  const list = (a, k) => a && a.map((x) => nice(x * k));
  Object.assign(TERRAIN, st.terrain);
  Object.assign(THEME, st.theme);
  if (st.theme.snowName) Object.assign(WEATHERS.snow, { label: st.theme.snowName[0], icon: st.theme.snowName[1] });
  for (const k in SIGNATURE[id] || {}) {
    const b = { ...SIGNATURE[id][k], own: id };
    if (BUILDINGS[b.model].slots) b.slots = BUILDINGS[b.model].slots;
    if (BUILDINGS[b.model].time) b.time ||= BUILDINGS[b.model].time;
    BUILDINGS[k] = b;
    UNLOCK.plot[k] = b.unlock;
  }
  // plus de monde : plus de places partout
  const more = (a) => a && a.map((x) => Math.round(x * st.crowd));
  for (const k in BUILDINGS) {
    const b = BUILDINGS[k];
    if (b.capacity) b.capacity = more(b.capacity);
    Object.assign(b, { cost: nice(b.cost * c), upgrade: list(b.upgrade, c), upkeep: list(b.upkeep, m), ...(b.price ? { price: list(b.price, m) } : {}) });
  }
  for (const k in DISTRICTS) DISTRICTS[k].cost = nice(DISTRICTS[k].cost * c);
  for (const k in LIFT_KITS) Object.assign(LIFT_KITS[k], { base: LIFT_KITS[k].base * c, perUnit: LIFT_KITS[k].perUnit * c, upkeep: list(LIFT_KITS[k].upkeep, m) });
  // objectifs propres au monde : ses deux bâtiments uniques, puis leur synergie
  const at = OBJECTIVES.findIndex((o) => o.id === 'telesiege') + 1;
  OBJECTIVES.splice(at, 0, ...Object.entries(SIGNATURE[id] || {}).map(([k, b]) => ({ id: 'sig_' + k, text: `Construire : ${b.name} ${b.icon}`, reward: b.cost * 0.2 })));
  OBJECTIVES.push({ id: 'monde', text: `Synergie de ${st.name} : 1 étoile ✨`, reward: 8000 }, { id: 'monde3', text: `Synergie de ${st.name} : 3 étoiles ✨`, reward: 40000 });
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
