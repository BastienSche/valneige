// Terre-pleins des monuments, au bord de la vallée : [x, z, rayon]. Le relief s'y aplanit.
const COMMON = [[-194, 102, 15], [198, 122, 15], [-200, 184, 16], [204, 196, 16], [-178, 236, 13], [180, 238, 13], [-180, 146, 9], [186, 158, 9]];
export const FLATS = {
  combe: COMMON,
  dunes: [[-240, 150, 40], [-206, 226, 26], [242, 178, 34], [206, 240, 20], [-184, 100, 9], [176, 112, 16], [190, 206, 14]],
  nordlys: COMMON, sucre: COMMON, brasier: COMMON, titan: COMMON, lune: COMMON,
};
/** sur le terre-plein d'un monument : ni arbre ni rocher */
export const onFlat = (world, x, z) => (FLATS[world] || []).some((f) => Math.hypot(x - f[0], z - f[1]) < f[2] + 2);
