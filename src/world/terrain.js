import * as THREE from 'three';
import { Noise } from '../noise.js';
import { smoothstep, lerp, clamp, easeOutCubic } from '../util.js';
import { FLATS } from './landmarks.js';
import { LIFTS, PLOTS, MASSIFS, TERRAIN, THEME } from '../config.js';

export const SIZE = 900;
export const SEG = 180; // cellules en x
export const CELL = SIZE / SEG;
export const HALF = SIZE / 2;
export const NORTH = -1150; // limite des massifs du nord
const ROWS = (HALF - NORTH) / CELL;
const CORE = (-HALF - NORTH) / CELL; // première rangée de la vallée d'origine
const N = SEG + 1;
const heights = new Float32Array(N * (ROWS + 1));
let first = CORE; // première rangée existante (0 quand le nord est ouvert)
const owned = []; // massifs sortis de terre
/** limite nord du relief actuel */
export const zMin = () => NORTH + first * CELL;
let noise = null;

function g(x, z, cx, cz, sx, sz, a) {
  const dx = (x - cx) / sx;
  const dz = (z - cz) / sz;
  return a * Math.exp(-0.5 * (dx * dx + dz * dz));
}

/** Relief brut de la vallée (avant aplanissements). */
function baseHeight(x, z) {
  const rise = smoothstep(20, -260, z);
  let h = rise * TERRAIN.rise;
  for (const p of TERRAIN.peaks) h += g(x, z, p[0], p[1], p[2], p[3], p[4]);
  h += g(x, z, -345, 40, 95, 230, TERRAIN.side) + g(x, z, 355, 30, 95, 230, TERRAIN.side * 0.965); // flancs de vallée
  h += g(x, z, 0, -440, 420, 70, TERRAIN.back); // arête du fond
  h += g(x, z, -40, 360, 320, 70, 55); // collines au sud
  const n = noise.fbm(x * 0.0075, z * 0.0075, 4);
  const sideRise = smoothstep(180, 300, Math.abs(x));
  h += n * (5 + (16 * rise + 14 * sideRise) * TERRAIN.rough);
  const r = noise.ridged(x * 0.012 + 7.3, z * 0.012 - 3.1, 3);
  h += r * 16 * TERRAIN.rough * (TERRAIN.soft ?? 1) * Math.max(rise, sideRise * 0.8);
  // aplanissement : village + front de neige
  const flatZ = smoothstep(2, 30, z) * (1 - smoothstep(150, 200, z));
  const flatX = 1 - smoothstep(165, 215, Math.abs(x - 10));
  const m = flatZ * flatX;
  const vh = Math.max(0, 40 - z) * 0.045 + noise.fbm(x * 0.02, z * 0.02, 2) * 0.35 * (1 - smoothstep(30, 46, z));
  let y = lerp(h, vh, m);
  // mer au sud
  if (TERRAIN.sea) y = lerp(y, -16, smoothstep(250, 300, z));
  // dunes en vagues, cratères
  if (TERRAIN.waves) y += Math.sin(x * 0.05 + Math.sin(z * 0.03) * 2) * TERRAIN.waves * (1 - m) * (0.4 + 0.6 * rise);
  for (const [cx, cz, cr, cd] of TERRAIN.craters || []) {
    const d = Math.hypot(x - cx, z - cz) / cr;
    if (d < 1.5) y += d < 1 ? -cd * (1 - d * d) : cd * 0.35 * Math.sin(((d - 1) / 0.5) * Math.PI);
  }
  return y;
}

// zones aplanies autour des gares et bâtiments d'altitude
const PADS = [];
function initPads() {
  for (const id in LIFTS) {
    const L = LIFTS[id];
    PADS.push({ x: L.top[0], z: L.top[1], r: 11, h: baseHeight(L.top[0], L.top[1]) });
    if (L.base[1] < 20) PADS.push({ x: L.base[0], z: L.base[1], r: 10, h: baseHeight(L.base[0], L.base[1]) });
  }
  for (const p of PLOTS) {
    if (p.mountain) PADS.push({ x: p.x, z: p.z, r: 15, h: baseHeight(p.x, p.z) });
  }
  // monuments : entaillés dans le flanc, jamais perchés dessus
  for (const [x, z, r] of FLATS[THEME.world] || []) PADS.push({ x, z, r, h: Math.min(baseHeight(x, z), (baseHeight(x, z) + baseHeight(x - Math.sign(x) * r, z)) / 2) });
}

function rawHeight(x, z) {
  let h = baseHeight(x, z);
  for (const p of PADS) {
    const dx = x - p.x;
    const dz = z - p.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < p.r + 16) {
      const w = 1 - smoothstep(p.r, p.r + 16, d);
      h = lerp(h, p.h, w);
    }
  }
  return h;
}

const H = (i, j) => heights[j * N + i];

/** Hauteur exacte du maillage (interpolation triangulaire identique au rendu). */
export function heightAt(x, z) {
  let fx = (x + HALF) / CELL;
  let fz = (z - NORTH) / CELL;
  if (fx < 0) fx = 0;
  if (fz < first) fz = first;
  if (fx > SEG - 0.0001) fx = SEG - 0.0001;
  if (fz > ROWS - 0.0001) fz = ROWS - 0.0001;
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const u = fx - i;
  const v = fz - j;
  if (u + v <= 1) {
    const ha = H(i, j);
    return ha + (H(i + 1, j) - ha) * u + (H(i, j + 1) - ha) * v;
  }
  const hc = H(i + 1, j + 1);
  return hc + (H(i, j + 1) - hc) * (1 - u) + (H(i + 1, j) - hc) * (1 - v);
}

const _n = new THREE.Vector3();
export function normalAt(x, z, out = _n) {
  const e = 1.5;
  const hl = heightAt(x - e, z);
  const hr = heightAt(x + e, z);
  const hd = heightAt(x, z - e);
  const hu = heightAt(x, z + e);
  return out.set(hl - hr, 2 * e, hd - hu).normalize();
}

/** Pente locale (0 = plat, 1 = 45°). */
export function slopeAt(x, z) {
  const n = normalAt(x, z);
  return Math.sqrt(1 - n.y * n.y) / Math.max(0.05, n.y);
}

// ─── maillage à facettes (recalculable localement) ───
const chunks = []; // {j0, j1, geo, pos, nor, col}
const SNOW = new THREE.Color();
const SNOW_SHADE = new THREE.Color();
const SNOW_WARM = new THREE.Color();
const PACKED = new THREE.Color('#f4f7fb');
let ROCKS = [];
const ICE = new THREE.Color('#c4ebff'), ICE2 = new THREE.Color('#8fd2f7'), BASALT = new THREE.Color('#4b4358'), VEIN = new THREE.Color('#ff6a2a');
const _c = new THREE.Color();
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _D = new THREE.Vector3();
const _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3(), _fn = new THREE.Vector3();

function rectMask(M, x, z) {
  const [x0, x1, z0, z1, f] = M.mask;
  return smoothstep(x0, x0 + f, x) * smoothstep(x1, x1 - f, x) * smoothstep(z0, z0 + f, z) * smoothstep(z1, z1 - f, z);
}

function face(G, a, b, d, p) {
  _e1.subVectors(b, a);
  _e2.subVectors(d, a);
  _fn.crossVectors(_e1, _e2).normalize();
  const x = (a.x + b.x + d.x) / 3, z = (a.z + b.z + d.z) / 3, h = (a.y + b.y + d.y) / 3;
  const nv = noise.noise2(x * 0.045, z * 0.045);
  const nf = noise.noise2(x * 0.31 + 9, z * 0.31);
  _c.copy(SNOW).lerp(SNOW_SHADE, smoothstep(-0.2, 0.8, nv) * 0.45);
  _c.lerp(SNOW_WARM, smoothstep(0.1, 0.8, nf) * 0.35);
  // roche : parois raides, plus présente en altitude
  let steep = 0.585 + nv * 0.05 + nf * 0.04 + smoothstep(60, 190, h) * 0.06 + THEME.steep * smoothstep(20, 80, h);
  let dark = 0;
  if (z < -320) for (const M of owned) {
    const w = rectMask(M, x, z);
    if (w < 0.02) continue;
    if (M.tint !== 'dragon') steep -= w * 0.11;
    if (M.tint === 'ice') {
      _c.lerp(ICE, w * smoothstep(-0.5, 0.6, nv) * 0.75);
      if (nf > 0.3) _c.lerp(ICE2, w * smoothstep(0.3, 0.75, nf) * 0.8);
    } else if (M.tint === 'dragon') {
      dark = w;
      steep += w * 0.02;
    }
  }
  if (_fn.y < steep) {
    const k = Math.floor((nf * 0.5 + 0.5) * 3.99);
    _c.copy(ROCKS[k < 0 ? 0 : k > 3 ? 3 : k]);
    if (dark) _c.lerp(BASALT, dark * 0.8);
    _c.lerp(SNOW, smoothstep(steep - 0.08, steep, _fn.y) * 0.45);
  }
  // veines de lave qui affleurent
  if (THEME.veins && h > 10 && (z < 10 || Math.abs(x - 10) > 178)) {
    const l = Math.abs(noise.noise2(x * 0.017 + 40, z * 0.017 - 9) + nf * 0.04);
    if (l < 0.05) _c.lerp(VEIN, 0.9 - l * 8);
  }
  if (z > 44 && z < 150 && Math.abs(x - 10) < 170) _c.lerp(PACKED, THEME.packed ? 0.75 : 0.6);
  const jitter = 1 + nf * 0.018;
  for (const v of [a, b, d]) {
    G.pos[p] = v.x; G.pos[p + 1] = v.y; G.pos[p + 2] = v.z;
    G.nor[p] = _fn.x; G.nor[p + 1] = _fn.y; G.nor[p + 2] = _fn.z;
    G.col[p] = _c.r * jitter; G.col[p + 1] = _c.g * jitter; G.col[p + 2] = _c.b * jitter;
    p += 3;
  }
}

function writeCells(i0, j0, i1, j1) {
  const vert = (i, j, out) => out.set(-HALF + i * CELL, H(i, j), NORTH + j * CELL);
  for (const G of chunks) {
    const a = Math.max(j0, G.j0), b = Math.min(j1, G.j1);
    if (a > b) continue;
    for (let j = a; j <= b; j++) {
      for (let i = i0; i <= i1; i++) {
        const p = ((j - G.j0) * SEG + i) * 18;
        vert(i, j, _A);
        vert(i, j + 1, _B);
        vert(i + 1, j + 1, _C);
        vert(i + 1, j, _D);
        face(G, _A, _B, _D, p);
        face(G, _B, _C, _D, p + 9);
      }
    }
    if (!G.geo) continue;
    // on ne renvoie à la carte graphique que les rangées modifiées
    for (const k of ['position', 'normal', 'color']) {
      const at = G.geo.attributes[k];
      at.addUpdateRange((a - G.j0) * SEG * 18, (b - a + 1) * SEG * 18);
      at.needsUpdate = true;
    }
  }
}

// ─── terrasses du village : le sol est parfaitement plat sous chaque bâtiment, dans n'importe quel ordre ───
const terraces = new Map(); // id -> { x0, z0, x1, z1, y }
const TJ0 = Math.floor((38 - NORTH) / CELL);
let natural = null; // relief sans les terrasses
const keepNatural = () => { natural ||= heights.slice(TJ0 * N); };
const gapTo = (t, x, z) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x1), Math.max(t.z0 - z, 0, z - t.z1));

/** réserve le sol d'un bâtiment ; les voisins proches partagent le même niveau */
export function setTerrace(id, x0, z0, x1, z1) {
  keepNatural();
  terraces.delete(id);
  let near = null, nd = 11;
  for (const t of terraces.values()) { const d = Math.hypot(Math.max(t.x0 - x1, 0, x0 - t.x1), Math.max(t.z0 - z1, 0, z0 - t.z1)); if (d < nd) { nd = d; near = t; } }
  let y = 0, n = 0;
  const hs = heights;
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) {
    const i = Math.round((x0 + ((x1 - x0) * a) / 4 + HALF) / CELL), j = Math.round((z0 + ((z1 - z0) * b) / 4 - NORTH) / CELL);
    y += j >= TJ0 ? natural[(j - TJ0) * N + i] : hs[j * N + i];
    n++;
  }
  terraces.set(id, { x0, z0, x1, z1, y: near ? near.y : y / n });
}
export function dropTerrace(id) { terraces.delete(id); }

/** applique toutes les terrasses ; renvoie l'étendue modifiée ou null */
export function settle() {
  if (!natural) return null;
  const M = 5.3, B = 15; // marge plate (plus grande qu'une case), puis raccord
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  const T = [...terraces.values()];
  for (let j = TJ0; j <= ROWS; j++) for (let i = 0; i < N; i++) {
    const x = -HALF + i * CELL, z = NORTH + j * CELL;
    let sw = 0, sy = 0, dm = 1e9;
    for (const t of T) {
      const d = gapTo(t, x, z);
      if (d > M + B) continue;
      const w = 1 / (d + 0.15) ** 2;
      sw += w;
      sy += w * t.y;
      if (d < dm) dm = d;
    }
    const n = natural[(j - TJ0) * N + i];
    const h = sw ? lerp(n, sy / sw, 1 - smoothstep(M, M + B, dm)) : n;
    const k = j * N + i;
    if (Math.abs(heights[k] - h) < 1e-4) continue;
    heights[k] = h;
    a0 = Math.min(a0, i); a1 = Math.max(a1, i); b0 = Math.min(b0, j); b1 = Math.max(b1, j);
  }
  if (a1 < a0) return null;
  writeCells(Math.max(0, a0 - 1), Math.max(first, b0 - 1), Math.min(SEG - 1, a1), Math.min(ROWS - 1, b1));
  return { x0: -HALF + (a0 - 1) * CELL, x1: -HALF + (a1 + 1) * CELL, z0: NORTH + (b0 - 1) * CELL, z1: NORTH + (b1 + 1) * CELL };
}

/**
 * Taille la montagne sous une piste : plate en largeur, descente régulière.
 * @param keep points à ne pas toucher (gares, bâtiments) : [x, z, rayon]
 * Renvoie l'étendue modifiée.
 */
export function carve(path, half, keep = [], blend = 8) {
  const n = path.n, y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let k = Math.max(0, i - 7); k <= Math.min(n - 1, i + 7); k++) { s += path.y[k]; c++; }
    y[i] = s / c;
  }
  // les extrémités restent à leur hauteur, et on ne remonte presque pas
  for (let i = 0; i < 8 && i < n; i++) { const t = i / 8; y[i] = lerp(path.y[i], y[i], t); y[n - 1 - i] = lerp(path.y[n - 1 - i], y[n - 1 - i], t); }
  for (let i = 1; i < n; i++) if (y[i] > y[i - 1] + 0.15) y[i] = Math.max(y[i - 1] + 0.15, path.y[i] - 5);
  const R = half + blend, best = new Map();
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, Math.ceil((path.x[i] - R + HALF) / CELL)), i1 = Math.min(SEG, Math.floor((path.x[i] + R + HALF) / CELL));
    const j0 = Math.max(first, Math.ceil((path.z[i] - R - NORTH) / CELL)), j1 = Math.min(ROWS, Math.floor((path.z[i] + R - NORTH) / CELL));
    for (let j = j0; j <= j1; j++) for (let a = i0; a <= i1; a++) {
      const d = Math.hypot(-HALF + a * CELL - path.x[i], NORTH + j * CELL - path.z[i]);
      if (d > R) continue;
      const k = j * N + a, o = best.get(k);
      if (!o || d < o[0]) best.set(k, [d, y[i]]);
    }
  }
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (const [k, [d, t]] of best) {
    const a = k % N, j = (k / N) | 0, x = -HALF + a * CELL, z = NORTH + j * CELL;
    let w = (1 - smoothstep(half, R, d)) * (1 - smoothstep(26, 36, z));
    for (const [kx, kz, kr] of keep) { const q = Math.hypot(kx - x, kz - z); if (q < kr + 8) w *= smoothstep(kr, kr + 8, q); }
    if (w <= 0.01) continue;
    heights[k] = lerp(heights[k], clamp(t, heights[k] - 24, heights[k] + 24), w);
    a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, j); b1 = Math.max(b1, j);
  }
  if (a1 < a0) return null;
  writeCells(Math.max(0, a0 - 1), Math.max(first, b0 - 1), Math.min(SEG - 1, a1), Math.min(ROWS - 1, b1));
  return { x0: -HALF + (a0 - 1) * CELL, x1: -HALF + (a1 + 1) * CELL, z0: NORTH + (b0 - 1) * CELL, z1: NORTH + (b1 + 1) * CELL };
}

/** Aplanit une zone (gare construite par le joueur). */
export function flatten(x, z, r, blend = 14) {
  const h = heightAt(x, z);
  const R = r + blend;
  const gi = (v) => Math.floor((v + HALF) / CELL);
  const gj = (v) => Math.floor((v - NORTH) / CELL);
  const i0 = Math.max(0, gi(x - R)), i1 = Math.min(SEG, gi(x + R) + 1);
  const j0 = Math.max(first, gj(z - R)), j1 = Math.min(ROWS, gj(z + R) + 1);
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(-HALF + i * CELL - x, NORTH + j * CELL - z);
      if (d >= R) continue;
      heights[j * N + i] = lerp(heights[j * N + i], h, 1 - smoothstep(r, R, d));
      if (natural && j >= TJ0) natural[(j - TJ0) * N + i] = lerp(natural[(j - TJ0) * N + i], h, 1 - smoothstep(r, R, d));
    }
  }
  writeCells(Math.max(0, i0 - 1), Math.max(first, j0 - 1), Math.min(SEG - 1, i1), Math.min(ROWS - 1, j1));
  return R;
}

/** Intersection rayon / relief par marche (bien plus rapide qu'un raycast de maillage). */
export function pickTerrain(ray, out = new THREE.Vector3(), max = 2400) {
  const zn = zMin();
  const o = ray.origin, d = ray.direction;
  let prev = 0;
  for (let t = 1; t < max; t += 2.5 + t * 0.004) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (Math.abs(x) < HALF && z < HALF && z > zn && y < heightAt(x, z)) {
      let lo = prev, hi = t;
      for (let k = 0; k < 14; k++) {
        const m = (lo + hi) / 2;
        if (o.y + d.y * m < heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m;
        else lo = m;
      }
      out.set(o.x + d.x * hi, 0, o.z + d.z * hi);
      out.y = heightAt(out.x, out.z);
      return hi;
    }
    prev = t;
  }
  return -1;
}

const group = new THREE.Group();
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });

function addChunk(j0, j1) {
  const n = (j1 - j0 + 1) * SEG * 2 * 9;
  const G = { j0, j1, pos: new Float32Array(n), nor: new Float32Array(n), col: new Float32Array(n), geo: null };
  chunks.push(G);
  writeCells(0, j0, SEG - 1, j1);
  G.geo = new THREE.BufferGeometry();
  G.geo.setAttribute('position', new THREE.BufferAttribute(G.pos, 3));
  G.geo.setAttribute('normal', new THREE.BufferAttribute(G.nor, 3));
  G.geo.setAttribute('color', new THREE.BufferAttribute(G.col, 3));
  G.geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(G.geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  group.add(mesh);
}

export function buildTerrain() {
  noise = new Noise(TERRAIN.seed);
  SNOW.set(THEME.snow);
  SNOW_SHADE.set(THEME.shade);
  SNOW_WARM.set(THEME.warm);
  if (THEME.packed) PACKED.set(THEME.packed);
  ROCKS = THEME.rocks.map((c) => new THREE.Color(c));
  initPads();
  for (let j = CORE; j <= ROWS; j++) {
    for (let i = 0; i < N; i++) heights[j * N + i] = rawHeight(-HALF + i * CELL, NORTH + j * CELL);
  }
  addChunk(CORE, ROWS - 1);
  return group;
}

// ─────────────── massifs ───────────────
/** le relief du nord s'efface vers ses bords */
function border(x, z) {
  const e = smoothstep(HALF, HALF - 60, Math.abs(x)) * smoothstep(NORTH, NORTH + 70, z);
  return lerp(1, e, smoothstep(-HALF, -HALF - 90, z));
}

/** ouvre les terres du nord (vallée cachée). Vrai si elles viennent d'apparaître. */
export function openNorth() {
  if (first === 0) return false;
  for (let j = 0; j < CORE; j++) {
    for (let i = 0; i < N; i++) {
      const x = -HALF + i * CELL, z = NORTH + j * CELL;
      heights[j * N + i] = (baseHeight(x, z) + 20) * border(x, z) - 20;
    }
  }
  first = 0;
  addChunk(0, CORE / 2 - 1);
  addChunk(CORE / 2, CORE - 1);
  return true;
}

/** hauteur ajoutée par un massif */
export function massifDelta(M, x, z) {
  let m = rectMask(M, x, z);
  if (m <= 0) return 0;
  if (M.inner) m *= smoothstep(M.inner[0], M.inner[1], Math.abs(x));
  if (m <= 0) return 0;
  let e = 0, ref = 0;
  for (const [cx, cz, sx, sz, a, p] of M.peaks) {
    e += a * Math.exp(-0.5 * Math.pow(Math.hypot((x - cx) / sx, (z - cz) / sz), p));
    ref = Math.max(ref, a);
  }
  const env = clamp(e / (ref * 0.6), 0, 1);
  e += env * (noise.fbm(x * 0.011 + 3, z * 0.011, 4) * M.rough[0] + noise.ridged(x * 0.015 + 1.3, z * 0.015 - 5.1, 3) * M.rough[1]);
  return e * m * border(x, z);
}

/** prépare la pousse d'un massif ; growStep(g, t) l'anime de 0 à 1 */
export function growStart(id) {
  const M = MASSIFS[id];
  owned.push(M);
  const [x0, x1, z0, z1] = M.mask;
  const i0 = clamp(Math.floor((x0 + HALF) / CELL), 0, SEG), i1 = clamp(Math.ceil((x1 + HALF) / CELL), 0, SEG);
  const j0 = clamp(Math.floor((z0 - NORTH) / CELL), first, ROWS), j1 = clamp(Math.ceil((z1 - NORTH) / CELL), first, ROWS);
  const V = [];
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = -HALF + i * CELL, z = NORTH + j * CELL;
      const d = massifDelta(M, x, z);
      if (Math.abs(d) < 0.02) continue;
      let near = 1e9;
      for (const p of M.peaks) near = Math.min(near, Math.hypot((x - p[0]) / p[2], (z - p[1]) / p[3]));
      V.push({ k: j * N + i, from: heights[j * N + i], d, wait: clamp(near / 4, 0, 1) * 0.4 + (noise.noise2(x * 0.05, z * 0.05) * 0.5 + 0.5) * 0.1 });
    }
  }
  for (const G of chunks) G.geo.boundingSphere.radius += 420;
  return { id, V, rect: [Math.max(0, i0 - 1), Math.max(first, j0 - 1), Math.min(SEG - 1, i1), Math.min(ROWS - 1, j1)] };
}

export function growStep(g, t) {
  for (const v of g.V) heights[v.k] = v.from + v.d * easeOutCubic(clamp((t - v.wait) / 0.5, 0, 1));
  writeCells(...g.rect);
  if (t >= 1) for (const G of chunks) G.geo.computeBoundingSphere();
}

/** maillage grossier du futur relief (hologramme) */
export function massifGhost(id) {
  const M = MASSIFS[id];
  const [x0, x1, z0, z1] = M.mask;
  const S = 12;
  const nx = Math.ceil((x1 - x0) / S), nz = Math.ceil((z1 - z0) / S);
  const pos = [], idx = [], del = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * S, z = z0 + j * S;
      const d = massifDelta(M, x, z);
      del.push(d);
      const low = z < zMin() ? (baseHeight(x, z) + 20) * border(x, z) - 20 : heightAt(x, z);
      pos.push(x, low + d + 1.5, z);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      if (Math.max(del[a], del[b], del[c], del[d]) < 6) continue;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
