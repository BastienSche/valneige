// Partitions : une musique originale par monde. Les notes sont des degrés de la gamme du monde.
// Mélodie : une case par croche ; nombre = note, « . » = tenue, « - » = silence. Quatre mesures par thème.
const T = (s) => s.replace(/\|/g, ' ').trim().split(/\s+/).map((x) => (x === '.' ? '.' : x === '-' ? '-' : +x));

export const SONGS = {
  valneige: {
    title: 'Premier téléski', bpm: 100, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], lead: 'accord', arp: 'box', low: 'bass', cut: 800,
    A: { ch: [0, 4, 5, 3], tune: T('4 . 2 4 7 . 6 5 | 4 . 4 3 2 . 1 . | 5 . 4 5 7 . 5 4 | 3 . 5 4 3 2 1 .') },
    B: { ch: [3, 0, 1, 4], tune: T('7 . 5 3 5 . 7 . | 9 . 7 4 2 . 4 . | 8 . 7 6 5 . 3 . | 4 . 6 8 6 . 4 .') },
    drums: { kick: 'x...x...', sleigh: '..x...x.', shaker: '.x.x.x.x' },
  },
  combe: {
    title: 'Sous les sapins géants', bpm: 82, root: 62, scale: [0, 2, 3, 5, 7, 9, 10], lead: 'flute', arp: 'harp', low: 'bass', cut: 560,
    A: { ch: [0, 6, 3, 0], tune: T('0 . . 2 4 . . . | 6 . 4 . 3 . . . | 5 . . 4 3 . 2 . | 1 . 0 . . . - -') },
    B: { ch: [3, 6, 2, 0], tune: T('7 . . 6 7 . 8 . | 6 . . 4 . . . . | 4 . 5 4 2 . . . | 1 . 2 . 0 . . .') },
    drums: { wood: 'x..x..x.', tom: 'x.......' },
  },
  dunes: {
    title: 'La caravane des neiges d’or', bpm: 98, root: 64, scale: [0, 1, 4, 5, 7, 8, 10], lead: 'oud', arp: 'pluck', low: 'bass', cut: 620, drone: true,
    A: { ch: [0, 1, 0, 6], tune: T('0 1 2 . 1 0 . . | 1 2 3 . 2 1 . . | 4 . 3 2 1 2 0 . | 1 0 -1 . 0 . . .') },
    B: { ch: [0, 5, 1, 0], tune: T('4 5 4 3 2 . 3 . | 5 . 4 3 2 . . . | 7 . 5 4 3 2 1 . | 1 2 1 0 0 . . .') },
    drums: { doum: 'x...x...', tak: '..x..xx.', shaker: 'x.x.x.x.' },
  },
  nordlys: {
    title: 'Le fjord s’allume', bpm: 70, root: 57, scale: [0, 2, 3, 5, 7, 8, 10], lead: 'fiddle', arp: 'bell', low: 'bass', cut: 520, up: 12,
    A: { ch: [0, 5, 2, 6], tune: T('4 . . . 7 . . 6 | 5 . . . 4 . . . | 4 . . 6 9 . . . | 8 . . . 6 . . .') },
    B: { ch: [3, 0, 5, 6], tune: T('7 . . . 9 . 8 7 | 7 . . . 4 . . . | 5 . . 7 9 . . . | 8 . . . . . - -') },
    drums: { tom: 'x.....x.', sleigh: '....x...' },
  },
  sucre: {
    title: 'Polka guimauve', bpm: 128, root: 65, scale: [0, 2, 4, 5, 7, 9, 11], lead: 'toy', arp: 'pluck', low: 'bass', cut: 900, swing: 0.16,
    A: { ch: [0, 3, 4, 0], tune: T('0 2 4 2 7 . 4 . | 5 4 3 5 7 . - . | 6 4 6 8 6 . 4 . | 7 . 4 2 0 . - .') },
    B: { ch: [5, 1, 4, 0], tune: T('9 . 7 9 7 5 . . | 8 . 5 8 7 5 3 . | 4 6 8 6 4 . 6 . | 7 4 7 . 7 . - .') },
    drums: { kick: 'x...x...', clap: '..x...x.', hat: '.x.x.x.x' },
  },
  brasier: {
    title: 'La montagne gronde', bpm: 90, root: 60, scale: [0, 2, 3, 5, 7, 8, 11], lead: 'brass', arp: 'pluck', low: 'bass', cut: 480, drone: true, down: 12,
    A: { ch: [0, 5, 3, 4], tune: T('0 . . 0 2 . 1 . | 5 . . 4 3 . . . | 3 . 5 . 4 . 3 . | 4 . . 6 4 . . .') },
    B: { ch: [0, 0, 5, 4], tune: T('7 . . 6 7 . . . | 4 . . 3 2 . . . | 5 . 7 . 6 . 5 . | 4 . . . . . - -') },
    drums: { tom: 'x..x..x.', kick: 'x.......', snare: '....x...' },
  },
  titan: {
    title: 'Le chemin des drapeaux', bpm: 78, root: 62, scale: [0, 2, 4, 7, 9], lead: 'flute', arp: 'harp', low: 'bass', cut: 600, gong: true,
    A: { ch: [0, 3, 4, 0], tune: T('3 . 4 . 5 . . . | 7 . 5 . 4 . 3 . | 5 . 4 3 2 . . . | 3 . . . . . - -') },
    B: { ch: [1, 3, 0, 4], tune: T('7 . . 8 9 . . . | 8 . 7 . 5 . . . | 7 . 5 4 3 . 4 . | 5 . . . . . - -') },
    drums: { wood: 'x.....x.', tom: 'x...x...' },
  },
  lune: {
    title: 'Pas légers', bpm: 66, root: 55, scale: [0, 2, 4, 6, 7, 9, 11], lead: 'bell', arp: 'synth', low: 'bass', cut: 460, up: 12,
    A: { ch: [0, 1, 0, 4], tune: T('4 . . . 3 . . . | 8 . . . . . . . | 6 . . 5 4 . . . | 2 . . . . . - -') },
    B: { ch: [5, 1, 2, 0], tune: T('7 . . . 9 . . . | 8 . . . 6 . . . | 4 . 6 . 8 . . . | 7 . . . . . - -') },
    drums: { kick: 'x.......', hat: '...x...x' },
  },
};

/** forme d'un passage : on respire entre deux, la musique ne tourne jamais en rond sans pause */
export const FORM = ['intro', 'A', 'A', 'B', 'break', 'A', 'B', 'A', 'outro', 'silence'];
