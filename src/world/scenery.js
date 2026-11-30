// Ce qui rend chaque monde unique : palette des bâtiments, végétation, monuments, mer, astres.
import * as THREE from 'three';
import { THEME, TERRAIN } from '../config.js';
import { mulberry32 } from '../util.js';
import { heightAt } from './terrain.js';
import { Builder, ColorBuilder } from './builder.js';
import { MAT } from './materials.js';
import { FLATS } from './landmarks.js';

const PI = Math.PI;

/** couleurs des bâtiments du monde (matériaux partagés) */
export function applyPalette() {
  for (const k in THEME.mat || {}) MAT[k]?.color.set(THEME.mat[k]);
}

// ───────────────── végétation ─────────────────
/** arbre du monde ; far : version de loin, une vingtaine de triangles */
export function treeGeometry(variant, light, far = false) {
  const cb = new ColorBuilder(), P = THEME.pines, tip = THEME.tip || '#f2f6fb';
  const a = variant ? P[2] : P[0], b = variant ? P[3] : P[1], sg = light ? 5 : 7;
  const cone = (r, h, y, c, n = sg, ry = 0) => cb.add(new THREE.ConeGeometry(r, h, n, 1, light || far), c, { y, ry });
  const ball = (r, x, y, z, c, sy = 1) => cb.add(new THREE.IcosahedronGeometry(r, 0), c, { x, y, z, sy });
  switch (THEME.tree) {
    case 'giant': {
      if (far) { cb.cyl(0.4, 0.6, 4, 4, '#3a2a1c', 0, 2, 0); cone(3, 7, 6.5, a, 5); cone(2, 5, 10.5, b, 5); break; }
      cb.cyl(0.38, 0.7, 4.2, 6, '#3a2a1c', 0, 2.1, 0);
      for (let i = 0; i < (variant ? 5 : 4); i++) cone(3.2 * (1 - i * 0.17), 3.6, 4.6 + i * 2, i % 2 ? b : a, sg, i * 0.5);
      break;
    }
    case 'palm':
      if (variant) { // cactus
        cb.cyl(0.42, 0.48, 3.4, far ? 5 : 7, a, 0, 1.7, 0);
        if (!far) ball(0.42, 0, 3.4, 0, a);
        for (const [s, y, h] of [[1, 1.5, 1.5], [-1, 2, 1.1]]) { cb.cyl(0.24, 0.24, 0.9, 5, b, s * 0.6, y, 0, 0, 0, PI / 2); cb.cyl(0.24, 0.26, h, 5, b, s * 1, y + h / 2, 0); }
      } else {
        cb.cyl(0.2, 0.3, 2.4, 5, '#8a6236', 0.05, 1.2, 0, 0, 0, -0.08);
        cb.cyl(0.16, 0.21, 2.4, 5, '#8a6236', 0.36, 3.5, 0, 0, 0, -0.18);
        const n = far ? 4 : 7;
        for (let k = 0; k < n; k++) { const t = (k / n) * 6.28; cb.add(new THREE.ConeGeometry(0.5, 2.8, 3, 1, true), k % 2 ? b : a, { x: 0.56 + Math.sin(t) * 1.2, y: 4.55, z: Math.cos(t) * 1.2, ry: t, rx: 1.95 }); }
      }
      break;
    case 'dead':
      if (variant) for (const [x, z, h] of [[0, 0, 3], [0.8, 0.3, 2.1], [-0.6, 0.6, 1.6]]) { cb.cyl(0.46, 0.5, h, 6, '#2b2529', x, h / 2, z); if (!far) cb.cyl(0.4, 0.4, 0.1, 6, '#ff6a2a', x, h + 0.02, z); }
      else {
        cb.cyl(0.1, 0.34, 4.8, far ? 4 : 6, '#2a2022', 0, 2.4, 0);
        for (let k = 0; k < (far ? 2 : 5); k++) { const t = k * 2.2; cb.add(new THREE.CylinderGeometry(0.03, 0.11, 1.9, 4), '#3a2b2c', { x: Math.sin(t) * 0.7, y: 2.4 + k * 0.5, z: Math.cos(t) * 0.7, ry: t, rx: 0.95 }); }
      }
      break;
    case 'candy':
      if (variant) {
        const n = far ? 3 : 7;
        for (let k = 0; k < n; k++) cb.cyl(0.3, 0.3, 3.8 / n, far ? 5 : 7, k % 2 ? '#ffffff' : '#ff3b5c', 0, (3.8 / n) * (k + 0.5), 0);
        cb.add(new THREE.TorusGeometry(0.75, 0.29, far ? 4 : 6, far ? 4 : 9, PI), '#ff3b5c', { x: 0.75, y: 3.8 });
      } else {
        cb.cyl(0.13, 0.13, 3.2, 5, '#fff4e6', 0, 1.6, 0);
        for (const [r, t, c] of far ? [[1.35, 0.4, a]] : [[1.4, 0.4, a], [0.95, 0.46, '#ffffff'], [0.5, 0.52, b]]) cb.cyl(r, r, t, far ? 8 : 12, c, 0, 4.2, 0, PI / 2);
      }
      break;
    case 'cherry':
      if (variant) { if (far) { cone(2, 6, 4, a, 5); break; } cb.cyl(0.2, 0.3, 1.4, 5, '#5a3a22', 0, 0.7, 0); for (let i = 0; i < 3; i++) { cone(2.1 * (1 - i * 0.22), 2.5, 2.2 + i * 1.5, i % 2 ? b : a, sg, i); cone(1.4 * (1 - i * 0.22), 1, 3 + i * 1.5, tip); } } else {
        cb.cyl(0.18, 0.34, 2.6, 5, '#4a3326', 0, 1.3, 0);
        if (far) { ball(2.1, 0, 4, 0, '#ffa9d2', 0.8); break; }
        ball(1.7, 0, 4.1, 0, '#ff9cc9', 0.85); ball(1.25, 1.2, 3.5, 0.3, '#ffb7d9', 0.85); ball(1.2, -1.05, 3.6, -0.4, '#ffd3e8', 0.85);
      }
      break;
    case 'crystal': {
      const L = variant ? [[0, 0, 4.4, 0.8, 0], [0.9, 0.2, 2.6, 0.5, 0.35], [-0.7, 0.5, 2.1, 0.45, -0.4]] : [[0, 0, 3, 0.65, 0.1], [-0.7, -0.2, 2.2, 0.45, -0.35], [0.6, 0.5, 1.7, 0.4, 0.4], [0.2, -0.8, 1.4, 0.35, 0.2]];
      L.slice(0, far ? 2 : 4).forEach(([x, z, h, r, t], k) => cb.add(new THREE.OctahedronGeometry(1, 0), k % 2 ? b : a, { x, y: h * 0.42, z, sx: r, sy: h / 2, sz: r, rz: t }));
      break;
    }
    default: {
      if (far) { const r = variant ? 1.9 : 2.3, H = variant ? 6.2 : 5.9; cone(r, H * 0.62, 1 + H * 0.31, a, 5); cone(r * 0.68, H * 0.5, 1 + H * 0.66, b, 5, 0.5); cone(r * 0.46, H * 0.24, 1 + H * 0.84, tip, 4); break; }
      cb.cyl(0.18, 0.26, 1.4, 5, '#5a3a22', 0, 0.7, 0);
      const layers = variant && !light ? 4 : 3;
      for (let i = 0; i < layers; i++) {
        const r = (variant ? 1.9 : 2.3) * (1 - i * 0.22), h = (variant ? 2.4 : 2.7) * (1 - i * 0.1), y = 1 + i * (variant ? 1.45 : 1.6);
        cone(r, h, y + h / 2, i % 2 ? b : a, sg, i * 0.6);
        cb.add(new THREE.ConeGeometry(r * 0.72, h * 0.42, sg, 1, true), tip, { y: y + h * 0.8, ry: i * 0.6 + 0.3 });
      }
    }
  }
  return cb.build();
}

// ───────────────── monuments ─────────────────
const cache = {};
const M = (hex, glow = 0) => (cache[hex + glow] ||= new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, flatShading: true, ...(glow ? { emissive: hex, emissiveIntensity: glow } : {}) }));
/** bords de la vallée, hors du domaine skiable */
const SIDES = [[-196, 70], [-188, 112], [-190, 160], [-206, 205], [198, 112], [190, 158], [204, 205], [-176, 236], [176, 240], [-228, 130], [226, 140]];

/** point le plus bas sous une emprise : rien ne flotte */
const low = (x, z, r) => { let y = heightAt(x, z); for (let k = 0; k < 8; k++) y = Math.min(y, heightAt(x + Math.sin(k * 0.785) * r, z + Math.cos(k * 0.785) * r)); return y; };
/** point au hasard dans un terre-plein */
const inFlat = (k, r, m = 0) => { const F = FLATS[THEME.world], [x, z, R] = F[k % F.length], t = r() * 6.28, d = Math.sqrt(r()) * Math.max(0, R - m); return [x + Math.sin(t) * d, z + Math.cos(t) * d]; };

const BUILD = {
  combe(b, r) {
    // champignons lumineux, cercle de pierres levées, tours de guet
    for (let k = 0; k < 34; k++) {
      const [sx, sz] = SIDES[k % SIDES.length], x = sx + (r() - 0.5) * 34, z = sz + (r() - 0.5) * 34, h = 1.5 + r() * 4.5, y = low(x, z, h * 0.16), c = ['#59ffc4', '#8d7bff', '#4fc3ff'][k % 3];
      b.cyl(h * 0.11, h * 0.16, h, 6, M('#d9d3c0'), x, y + h / 2, z);
      b.dome(h * 0.55, M(c, 0.75), x, y + h * 0.9, z, 8);
    }
    for (let k = 0; k < 9; k++) { const t = (k / 9) * 6.28, x = -194 + Math.sin(t) * 12, z = 102 + Math.cos(t) * 12, y = heightAt(x, z), h = 6 + r() * 4; b.box(2.2, h, 1.4, M('#57615b'), x, y + h / 2 - 0.5, z, t, (r() - 0.5) * 0.2); }
    for (const [x, z] of [[198, 122], [-200, 184]]) { const y = heightAt(x, z); for (const u of [-2, 2]) for (const v of [-2, 2]) b.box(0.4, 13, 0.4, MAT.woodDark, x + u, y + 6.5, z + v); b.box(6, 0.5, 6, MAT.wood, x, y + 12, z); b.box(4.6, 3, 4.6, MAT.woodDark, x, y + 13.8, z); b.cone(4.4, 3.4, 4, MAT.roofGreen, x, y + 17, z, PI / 4); b.sphere(0.6, MAT.fire, x, y + 13.6, z + 2.5); }
  },
  dunes(b, r) {
    const py = (x, z, s, c) => b.add(new THREE.ConeGeometry(s, s * 1.15, 4, 1), M(c), { x, y: low(x, z, s * 0.9) + s * 0.575 - 1, z, ry: PI / 4 });
    py(-240, 150, 50, '#d9a860'); py(-206, 226, 31, '#e2b670'); py(242, 178, 42, '#d3a058'); py(206, 240, 23, '#e2b670');
    for (const [x, z] of [[-184, 94], [-184, 108], [164, 100], [164, 124]]) { const y = low(x, z, 2); b.box(3.4, 1.2, 3.4, M('#c99b5c'), x, y + 0.6, z); b.cyl(0.8, 1.3, 13, 4, M('#e6c07a'), x, y + 7.4, z, 0, PI / 4); b.cone(0.95, 1.6, 4, MAT.gold, x, y + 14.6, z, PI / 4); }
    // oasis
    const ox = 176, oz = 112, oy = heightAt(ox, oz);
    b.cyl(13, 13, 0.3, 18, MAT.water, ox, oy + 0.2, oz); b.cyl(15, 16, 0.25, 18, M('#8fbf6a'), ox, oy + 0.08, oz);
    for (let k = 0; k < 8; k++) { const t = k * 0.8, x = ox + Math.sin(t) * 15, z = oz + Math.cos(t) * 15; b.cyl(0.18, 0.3, 5, 5, M('#8a6236'), x, oy + 2.5, z); for (let j = 0; j < 6; j++) b.add(new THREE.ConeGeometry(0.5, 2.8, 3), M(j % 2 ? '#4c9a4e' : '#3d8443'), { x: x + Math.sin(j) * 1.2, y: oy + 5, z: z + Math.cos(j) * 1.2, ry: j, rx: 1.95 }); }
    // tentes et sphinx
    for (let k = 0; k < 6; k++) { const x = -176 + (k % 3) * 9, z = 150 + Math.floor(k / 3) * 12, y = low(x, z, 3); b.cone(3.4, 4.4, 4, M(['#d8443a', '#2f6fd6', '#f2c230'][k % 3]), x, y + 1.6, z, 0.3); }
    const sx = 190, sz = 206, sy = low(sx, sz, 8), S = M('#d9b070'); b.box(9, 6, 20, S, sx, sy + 3, sz); b.box(6, 7, 6, S, sx, sy + 9, sz + 9); b.box(8, 7, 3, M('#c48f3f'), sx, sy + 9, sz + 6.5); for (const u of [-3, 3]) b.box(2.4, 2.4, 9, S, sx + u, sy + 1.2, sz + 13);
  },
  nordlys(b, r) {
    const ice = M('#bfe6ff'), deep = M('#7fc4f0');
    for (let k = 0; k < 20; k++) { const x = (r() - 0.5) * 520, z = 312 + r() * 120, s = 5 + r() * 16; b.add(new THREE.DodecahedronGeometry(s, 0), k % 3 ? ice : MAT.snow, { x, y: -3 + s * 0.2, z, sy: 0.5 + r() * 0.8, ry: r() * 6 }); }
    for (const [x, z] of [[-194, 102], [198, 122], [-200, 184]]) { const y = heightAt(x, z); b.add(new THREE.TorusGeometry(11, 2.6, 5, 10, PI), ice, { x, y: y - 1, z, ry: 0.6 }); }
    for (let k = 0; k < 7; k++) { const x = [194, 205, 214, 198, 210, 180, 184][k], z = [188, 186, 196, 204, 207, 232, 244][k], y = low(x, z, 4); b.dome(4, MAT.snow, x, y, z, 9); b.box(2, 2, 2.6, MAT.snow, x, y + 1, z + 4); b.box(1.2, 1.4, 0.2, MAT.dark, x, y + 0.8, z + 5.3); }
    for (let k = 0; k < 12; k++) { const [sx, sz] = SIDES[k % SIDES.length], x = sx + (r() - 0.5) * 26, z = sz + (r() - 0.5) * 26, h = 5 + r() * 9, y = low(x, z, h * 0.2); b.add(new THREE.OctahedronGeometry(1, 0), k % 2 ? deep : ice, { x, y: y + h * 0.4, z, sx: h * 0.22, sy: h * 0.6, sz: h * 0.22, rz: (r() - 0.5) * 0.5 }); }
    // drakkar
    const bx = -30, bz = 330; b.box(26, 3, 7, MAT.woodDark, bx, -2, bz); b.box(0.5, 18, 0.5, MAT.wood, bx, 8, bz); b.box(0.3, 9, 13, MAT.red, bx, 10, bz); for (const s of [-1, 1]) b.cone(1.6, 8, 5, MAT.woodDark, bx + s * 13, 2, bz); for (let k = 0; k < 7; k++) for (const s of [-1, 1]) b.cyl(1, 1, 0.3, 8, k % 2 ? MAT.yellow : MAT.red, bx - 9 + k * 3, -1, bz + s * 3.7, PI / 2);
  },
  sucre(b, r) {
    const ic = ['#ff8ec7', '#8fe0ff', '#fff3b0', '#c7a6ff', '#9ff0c0'];
    for (let k = 0; k < 18; k++) { const [sx, sz] = SIDES[k % SIDES.length], x = sx + (r() - 0.5) * 30, z = sz + (r() - 0.5) * 30, s = 3 + r() * 6, y = low(x, z, s * 0.8); b.dome(s, M(ic[k % 5]), x, y - 0.5, z, 10); }
    for (const [x, z, s, t] of [[-194, 102, 9, 0.5], [198, 122, 11, -0.6], [-200, 184, 13, 0.9], [204, 196, 9, 0.2]]) { const y = low(x, z, s * 0.6) + s * 1.1; b.add(new THREE.TorusGeometry(s, s * 0.42, 8, 18), M('#c98a4b'), { x, y, z, ry: t }); b.add(new THREE.TorusGeometry(s, s * 0.34, 8, 18), M(ic[Math.round(s) % 5]), { x: x + Math.sin(t) * s * 0.16, y, z: z + Math.cos(t) * s * 0.16, ry: t, sx: 1.04, sy: 1.04 }); }
    for (const [x, z] of [[-172, 84], [-172, 150], [186, 148], [186, 210]]) for (const s of [0, 12]) { const y = low(x, z + s, 1.2); for (let k = 0; k < 10; k++) b.cyl(1, 1, 1.6, 8, k % 2 ? MAT.white : M('#ff3b5c'), x, y + 0.8 + k * 1.6, z + s); b.add(new THREE.TorusGeometry(2.6, 0.98, 7, 10, PI), M('#ff3b5c'), { x, y: y + 16, z: z + s + 2.6, ry: PI / 2 }); }
    for (let k = 0; k < 5; k++) { const x = [-188, -174, -184, 174, 188][k], z = [232, 238, 246, 232, 240][k], y = low(x, z, 5); b.box(8, 6, 8, M('#a9683a'), x, y + 3, z); b.cone(7.4, 5, 4, M('#fff0f6'), x, y + 8.5, z, PI / 4); b.box(1.8, 3, 0.3, M('#6b3a22'), x, y + 1.5, z + 4.1); for (const u of [-2.6, 2.6]) b.cyl(0.7, 0.7, 0.3, 8, M(ic[k]), x + u, y + 4, z + 4.1, PI / 2); }
  },
  brasier(b, r) {
    for (let k = 0; k < 16; k++) { const s = 2.5 + r() * 4, [x, z] = inFlat(k, r, s), y = heightAt(x, z); b.cyl(s, s, 0.5, 10, MAT.lava, x, y + 0.2, z); b.cyl(s + 1.2, s + 2, 0.4, 10, M('#241c1f'), x, y + 0.05, z); }
    for (let k = 0; k < 46; k++) { const [sx, sz] = SIDES[k % SIDES.length], x = sx + (r() - 0.5) * 40, z = sz + (r() - 0.5) * 40, h = 2 + r() * 10, y = low(x, z, 1.2); b.cyl(1.1, 1.2, h, 6, M(k % 3 ? '#2e272b' : '#3d3337'), x, y + h / 2 - 0.6, z); }
    // squelette de dragon
    const X = -200, Z = 184, Y = heightAt(X, Z), bone = M('#e8dcc4');
    for (let k = 0; k < 8; k++) b.add(new THREE.TorusGeometry(8 - Math.abs(k - 3) * 0.9, 0.6, 5, 10, PI), bone, { x: X, y: Y - 1, z: Z - 18 + k * 4.2 });
    b.box(1.2, 1.2, 34, bone, X, Y + 7, Z - 3); b.sphere(4, bone, X, Y + 5, Z + 17, 1, 0.8, 1.5); for (const s of [-1, 1]) b.cone(0.9, 5, 5, bone, X + s * 2.4, Y + 9, Z + 15);
    // coulée de lave sur le flanc
    for (let k = 0; k < 26; k++) { const z = 60 + k * 6, x = 206 + Math.sin(k * 0.7) * 9; b.add(new THREE.IcosahedronGeometry(1, 0), MAT.lava, { x, y: heightAt(x, z) - 0.3, z, sx: 5, sy: 1.5, sz: 4.6, ry: k }); }
  },
  titan(b, r) {
    const red = M('#b3322a'), gold = MAT.gold, wall = M('#f3e6d0');
    const pagoda = (x, z, n, s) => { let y = low(x, z, 7 * s) - 0.5; const hi = heightAt(x, z) + 1.5 - y; b.box(13 * s, hi, 13 * s, MAT.stone, x, y + hi / 2, z); y += hi; for (let k = 0; k < n; k++) { const w = (9 - k * 1.5) * s; b.box(w, 3.4 * s, w, k % 2 ? wall : red, x, y + 1.7 * s, z); b.cone(w * 0.98, 2 * s, 4, M('#7a1f1c'), x, y + 4.2 * s, z, PI / 4); y += 4.2 * s; } b.cone(0.8 * s, 5 * s, 6, gold, x, y + 2.4 * s, z); };
    pagoda(-194, 102, 4, 1.1); pagoda(198, 122, 5, 1.2); pagoda(-200, 184, 3, 1); pagoda(204, 196, 4, 1); pagoda(-178, 236, 3, 0.8);
    for (const [x, z] of [[-180, 72], [186, 158], [-180, 146]]) { const y = low(x, z, 4); b.box(7, 2, 7, MAT.white, x, y + 1, z); b.dome(3.6, MAT.white, x, y + 2, z, 12); b.box(2, 1.4, 2, gold, x, y + 6, z); b.cone(1.1, 5, 8, gold, x, y + 9, z); }
    // drapeaux de prière
    const col = [MAT.blue, MAT.white, MAT.red, MAT.green, MAT.yellow];
    for (const [x0, z0, x1, z1] of [[-180, 72, -194, 102], [-180, 146, -200, 184], [186, 158, 198, 122], [186, 158, 204, 196], [-106, 48, -60, 45], [60, 45, 110, 48]]) {
      const y0 = heightAt(x0, z0) + 9, y1 = heightAt(x1, z1) + 9, n = 18;
      for (const [x, z, y] of [[x0, z0, y0], [x1, z1, y1]]) b.cyl(0.12, 0.16, 9.4, 5, MAT.woodDark, x, y - 4.6, z);
      for (let k = 1; k < n; k++) { const t = k / n; b.box(1.1, 1, 0.06, col[k % 5], x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(t * PI) * 3.4, z0 + (z1 - z0) * t, Math.atan2(x1 - x0, z1 - z0) + PI / 2); }
    }
    // mer de nuages
    for (let k = 0; k < 60; k++) b.sphere(16 + r() * 22, M('#ffffff'), (r() - 0.5) * 760, -14 + r() * 8, 300 + r() * 150, 1.6, 0.35, 1.2);
  },
  lune(b, r) {
    const gl = M('#9fe8ff', 0.35), wh = M('#eef1f6'), gr = M('#9aa3b2');
    for (const [x, z, s] of [[-194, 102, 9], [-180, 146, 5], [198, 122, 10], [186, 158, 5.5], [-200, 184, 8]]) { const y = low(x, z, s); b.dome(s, gl, x, y, z, 12); b.cyl(s * 1.05, s * 1.1, 1.2, 14, wh, x, y + 0.5, z); b.box(3, 3, 4, wh, x, y + 1.5, z + s); }
    // fusée
    const X = 204, Z = 196, Y = heightAt(X, Z); b.cyl(3, 3.6, 22, 12, wh, X, Y + 15, Z); b.cone(3, 9, 12, M('#e8433a'), X, Y + 30.5, Z); for (let k = 0; k < 4; k++) { const t = (k * PI) / 2; b.box(0.6, 9, 5, M('#e8433a'), X + Math.sin(t) * 4.4, Y + 6, Z + Math.cos(t) * 4.4, t); } b.cyl(1.4, 2.4, 4, 10, gr, X, Y + 2, Z); for (let k = 0; k < 3; k++) b.cyl(0.9, 0.9, 0.3, 10, gl, X, Y + 13 + k * 4.5, Z + 3.1, PI / 2);
    // antennes, panneaux, drapeau, rover
    for (const [x, z] of [[-206, 190], [-184, 240], [182, 232]]) { const y = low(x, z, 0.6); b.cyl(0.3, 0.5, 6, 6, gr, x, y + 3, z); b.add(new THREE.ConeGeometry(5, 2.4, 14, 1, true), wh, { x, y: y + 8, z, rx: -2.2 }); b.sphere(0.5, MAT.red, x, y + 9.4, z + 1.6); }
    for (let k = 0; k < 10; k++) { const x = -190 + (k % 5) * 6, z = 230 + Math.floor(k / 5) * 7, y = low(x, z, 2); b.box(5.4, 0.2, 3.4, M('#23407a'), x, y + 2, z, 0, 0.5); b.cyl(0.15, 0.15, 2, 5, gr, x, y + 1, z); }
    const rx = 176, rz = 108, ry = heightAt(rx, rz); b.box(6, 2, 4, wh, rx, ry + 2, rz); for (const u of [-2, 2]) for (const v of [-2.2, 2.2]) b.cyl(1, 1, 0.8, 9, MAT.dark, rx + u, ry + 1, rz + v, PI / 2); b.dome(1.6, gl, rx, ry + 3, rz, 8);
  },
};

export class Scenery {
  constructor(scene) {
    this.scene = scene;
    this.spin = [];
    const rnd = mulberry32(99);
    const b = new Builder();
    if (THEME.world && BUILD[THEME.world]) {
      BUILD[THEME.world](b, rnd);
      const g = b.build({ shadow: true });
      scene.add(g);
    }
    // mer, chocolat, nuages…
    if (TERRAIN.sea) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3000, 1500).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: THEME.sea || '#2f7fb8', roughness: 0.25, metalness: 0.1, flatShading: true }));
      m.position.set(0, -4, 262 + 750);
      scene.add(m);
    }
    // planète dans le ciel
    if (THEME.planet) {
      const g = new THREE.IcosahedronGeometry(150, 3), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), v = new THREE.Vector3();
      for (let i = 0; i < p.count; i += 3) {
        v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
        const n = Math.sin(v.x * 5 + 1) * Math.sin(v.y * 6 + 2) + Math.sin(v.z * 7) * 0.6;
        c.set(Math.abs(v.y) > 0.86 ? '#ffffff' : n > 0.42 ? THEME.planet[1] : n > 0.3 ? THEME.planet[2] : THEME.planet[0]);
        for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
      m.position.set(...(THEME.planet[3] || [-520, 520, -1150]));
      scene.add(m);
      this.spin.push(m);
    }
  }

  update(dt) { for (const m of this.spin) m.rotation.y += dt * 0.02; }
}
