import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, ColorBuilder } from './builder.js';
import { MAT, makeSign } from './materials.js';
import { BUILDINGS, lv } from '../config.js';
import { mulberry32 } from '../util.js';

const PI = Math.PI;
const BASE = 0.8;

// ───────────────────── éléments communs ─────────────────────
function chalet(b, o) {
  const {
    w, d, floors = 1, fh = 3, wall = MAT.wood, roof = MAT.roof, shutter = MAT.green,
    gableFront = true, door = true, doorX = 0, balcony = false, chimney = true,
    frontWindows = true, roofH = (gableFront ? w : d) * 0.36, base = BASE,
  } = o;
  b.block(w + 0.4, base, d + 0.4, MAT.stone, 0, 0, 0);
  b.block(w, floors * fh, d, wall, 0, base, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.block(0.38, floors * fh, 0.38, MAT.woodDark, (sx * w) / 2, base, (sz * d) / 2);
  for (let f = 1; f < floors; f++) b.box(w + 0.12, 0.25, d + 0.12, MAT.woodDark, 0, base + f * fh, 0);
  const top = base + floors * fh;
  const nF = Math.max(1, Math.floor(w / 3.2));
  for (let f = 0; f < floors; f++) {
    const y = base + f * fh + fh * 0.55;
    for (let k = 0; k < nF; k++) {
      const x = -w / 2 + (k + 0.5) * (w / nF);
      const nearDoor = f === 0 && door && Math.abs(x - doorX) < 1.7;
      if (frontWindows && !nearDoor) b.window(x, y, d / 2, 0, 1.2, 1.3, shutter);
      b.window(x, y, -d / 2, PI, 1.2, 1.3, shutter);
    }
    const nS = Math.max(1, Math.floor(d / 3.6));
    for (let k = 0; k < nS; k++) {
      const z = -d / 2 + (k + 0.5) * (d / nS);
      b.window(-w / 2, y, z, -PI / 2, 1.1, 1.2, shutter);
      b.window(w / 2, y, z, PI / 2, 1.1, 1.2, shutter);
    }
  }
  if (door) {
    b.box(1.5, 2.4, 0.2, MAT.woodDark, doorX, base + 1.2, d / 2 + 0.08);
    b.box(0.14, 0.14, 0.1, MAT.yellow, doorX + 0.5, base + 1.2, d / 2 + 0.2);
    b.box(2.5, 0.18, 1.3, MAT.wood, doorX, base + 2.75, d / 2 + 0.6);
    b.box(2.4, 0.16, 1.2, MAT.snow, doorX, base + 2.92, d / 2 + 0.6);
  }
  if (gableFront) {
    b.gableRoof(d, w, roofH, roof, 0, top, 0, { ry: PI / 2, overhang: 0.8 });
    // fenêtre de grenier
    b.window(0, top + roofH * 0.33, d / 2, 0, 1.0, 1.0, null);
  } else {
    b.gableRoof(w, d, roofH, roof, 0, top, 0, { overhang: 0.8 });
  }
  if (balcony && floors >= 2) {
    const y = base + fh;
    b.box(w * 0.86, 0.22, 1.4, MAT.woodLight, 0, y, d / 2 + 0.7);
    b.box(w * 0.86, 0.12, 0.12, MAT.woodDark, 0, y + 1.0, d / 2 + 1.35);
    const n = Math.floor(w * 0.86 / 0.6);
    for (let k = 0; k <= n; k++) b.box(0.1, 1.0, 0.1, MAT.woodDark, -w * 0.43 + k * 0.6, y + 0.5, d / 2 + 1.35);
    // jardinières
    b.box(w * 0.8, 0.3, 0.3, MAT.red, 0, y + 1.15, d / 2 + 1.45);
  }
  let chim = null;
  if (chimney) {
    const cx = w * 0.24;
    const cz = -d * 0.15;
    const yR = gableFront ? top + roofH * (1 - Math.abs(cx) / (w / 2)) : top + roofH * (1 - Math.abs(cz) / (d / 2));
    b.block(0.9, 2.4, 0.9, MAT.stone, cx, yR - 0.9, cz);
    b.block(1.1, 0.25, 1.1, MAT.snow, cx, yR + 1.5, cz);
    chim = [cx, yR + 1.8, cz];
  }
  return { top, roofTop: top + roofH, chimney: chim };
}

function flag(b, x, z, h, mat) {
  b.cyl(0.08, 0.1, h, 6, MAT.steel, x, h / 2, z);
  b.sphere(0.14, MAT.yellow, x, h + 0.1, z);
  b.box(1.6, 1.0, 0.05, mat, x + 0.82, h - 0.6, z);
}

function parasol(b, x, z, mat) {
  b.cyl(0.06, 0.06, 2.6, 6, MAT.woodDark, x, BASE + 1.3, z);
  b.cone(1.5, 0.7, 8, mat, x, BASE + 2.3, z);
  b.cone(1.3, 0.25, 8, MAT.snow, x, BASE + 2.85, z);
}

function table(b, x, z) {
  b.cyl(0.6, 0.6, 0.08, 10, MAT.woodLight, x, BASE + 1.0, z);
  b.cyl(0.08, 0.12, 0.95, 6, MAT.woodDark, x, BASE + 0.5, z);
}

function lamp(b, x, z, h = 3.4) {
  b.cyl(0.07, 0.1, h, 6, MAT.dark, x, h / 2, z);
  b.box(0.45, 0.5, 0.45, MAT.bulb, x, h + 0.15, z);
  b.box(0.6, 0.12, 0.6, MAT.dark, x, h + 0.45, z);
}

function deckChair(b, x, z, ry, mat) {
  const cs = Math.cos(ry), sn = Math.sin(ry);
  const P = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
  let p = P(0, 0);
  b.box(0.7, 0.12, 1.6, mat, p[0], 0.45, p[1], ry, 0.15);
  p = P(0, -0.85);
  b.box(0.7, 0.9, 0.1, mat, p[0], 0.85, p[1], ry, -0.5);
  p = P(0, 0.2);
  b.box(0.75, 0.4, 1.3, MAT.woodDark, p[0], 0.2, p[1], ry);
}

function skiRack(b, x, z, ry, rnd) {
  const cs = Math.cos(ry), sn = Math.sin(ry);
  const P = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
  for (const s of [-1.4, 1.4]) {
    const p = P(s, 0);
    b.box(0.15, 1.5, 0.15, MAT.woodDark, p[0], 0.75, p[1], ry);
  }
  let p = P(0, 0);
  b.box(3, 0.12, 0.2, MAT.woodDark, p[0], 1.35, p[1], ry);
  const cols = [MAT.red, MAT.blue, MAT.yellow, MAT.green, MAT.orange, MAT.pink, MAT.teal, MAT.purple, MAT.white];
  for (let k = 0; k < 8; k++) {
    p = P(-1.25 + k * 0.36, 0.12);
    b.box(0.12, 1.8, 0.05, cols[Math.floor(rnd() * cols.length)], p[0], 0.95, p[1], ry, -0.12);
  }
}

function snowman(b, x, z, s = 1) {
  b.sphere(0.75 * s, MAT.snow, x, 0.65 * s, z);
  b.sphere(0.55 * s, MAT.snow, x, 1.6 * s, z);
  b.sphere(0.38 * s, MAT.snow, x, 2.3 * s, z);
  b.cone(0.09 * s, 0.45 * s, 5, MAT.orange, x, 2.25 * s, z + 0.35 * s);
  b.cyl(0.3 * s, 0.3 * s, 0.4 * s, 8, MAT.dark, x, 2.75 * s, z);
  b.box(0.9 * s, 0.12 * s, 0.25 * s, MAT.red, x, 1.95 * s, z + 0.1);
}

function bulbString(b, x0, x1, y, z, n = 12) {
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const sag = Math.sin(t * PI) * 0.5;
    b.box(0.22, 0.22, 0.22, MAT.bulb, x0 + (x1 - x0) * t, y - sag, z);
  }
}

function addSign(b, text, opts, x, y, z, ry = 0) {
  const s = makeSign(text, opts);
  s.position.set(x, y, z);
  s.rotation.y = ry;
  b.addObject(s);
  return s;
}

/** génère des places autour de tables (terrasses) */
function terraceSlots(b, n, { x0, x1, z0, z1, parasols = true, rnd }) {
  const slots = [];
  const tables = Math.ceil(n / 3);
  const cols = Math.max(1, Math.round(Math.sqrt(tables * ((x1 - x0) / (z1 - z0)))));
  const rows = Math.ceil(tables / cols);
  const pmats = [MAT.red, MAT.white, MAT.blue, MAT.yellow];
  let t = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols && t < tables; c++, t++) {
      const tx = x0 + ((c + 0.5) * (x1 - x0)) / cols;
      const tz = z0 + ((r + 0.5) * (z1 - z0)) / rows;
      table(b, tx, tz);
      if (parasols) parasol(b, tx, tz, pmats[Math.floor(rnd() * pmats.length)]);
      for (let k = 0; k < 3 && slots.length < n; k++) {
        const a = (k / 3) * PI * 2 + 0.5;
        const sx = tx + Math.sin(a) * 1.15;
        const sz = tz + Math.cos(a) * 1.15;
        slots.push({ x: sx, z: sz, y: BASE + 0.15, ry: a + PI, visible: true, pose: 'idle' });
      }
    }
  }
  return slots;
}

function deck(b, x0, x1, z0, z1, rail = true) {
  b.block(x1 - x0, BASE + 0.1, z1 - z0, MAT.woodLight, (x0 + x1) / 2, 0, (z0 + z1) / 2);
  if (!rail) return;
  const h = BASE + 1.1;
  for (const z of [z1]) {
    // bord avant avec ouverture au centre
    const mid = (x0 + x1) / 2;
    b.box((mid - 1.4) - x0, 0.12, 0.12, MAT.woodDark, (x0 + mid - 1.4) / 2, h, z);
    b.box(x1 - (mid + 1.4), 0.12, 0.12, MAT.woodDark, (x1 + mid + 1.4) / 2, h, z);
  }
  for (const x of [x0, x1]) b.box(0.12, 0.12, z1 - z0, MAT.woodDark, x, h, (z0 + z1) / 2);
  for (let x = x0; x <= x1 + 0.01; x += 1.5) b.box(0.12, 1.1, 0.12, MAT.woodDark, x, BASE + 0.55, z1);
  for (let z = z0; z <= z1 + 0.01; z += 1.5) {
    b.box(0.12, 1.1, 0.12, MAT.woodDark, x0, BASE + 0.55, z);
    b.box(0.12, 1.1, 0.12, MAT.woodDark, x1, BASE + 0.55, z);
  }
}

// ───────────────────── modèles par type ─────────────────────
const MODELS = {
  billetterie(level) {
    const b = new Builder();
    const W = [7, 9, 11, 13, 14][level - 1];
    const D = [5.5, 5.5, 6.5, 7, 7.5][level - 1];
    const floors = level >= 5 ? 2 : 1;
    const c = chalet(b, { w: W, d: D, floors, wall: MAT.woodLight, roof: MAT.roof, shutter: MAT.red, door: false, gableFront: false, frontWindows: false, chimney: level >= 3 });
    const n = lv(BUILDINGS.billetterie.slots, level);
    const slots = [];
    for (let k = 0; k < n; k++) {
      const x = -W / 2 + ((k + 0.5) * W) / n;
      b.box(1.7, 1.1, 0.12, MAT.glass, x, BASE + 1.45, D / 2 + 0.06);
      b.box(2.0, 1.4, 0.1, MAT.woodDark, x, BASE + 1.45, D / 2 + 0.02);
      b.box(2.0, 0.15, 0.7, MAT.woodDark, x, BASE + 0.85, D / 2 + 0.35);
      slots.push({ x, z: D / 2 + 1.05, y: 0, ry: PI, visible: true, pose: 'stand' });
    }
    addSign(b, 'FORFAITS', { emoji: '🎟️', w: Math.min(W - 1.5, 6.5), h: 0.95, bg: '#8e2a22' }, 0, c.top + 0.55, D / 2 + 1.0);
    if (level >= 2) flag(b, W / 2 + 1.2, D / 2 + 0.5, 6, MAT.red);
    if (level >= 3) {
      for (let k = 0; k < 8; k++) b.box(W / 8, 0.12, 1.2, k % 2 ? MAT.white : MAT.red, -W / 2 + (k + 0.5) * (W / 8), BASE + 2.15, D / 2 + 0.7, 0, 0.35);
      // barrières de file
      for (let k = 0; k < 5; k++) {
        b.cyl(0.06, 0.06, 1, 6, MAT.steel, -0.9, 0.5, D / 2 + 2.6 + k * 1.2);
        b.cyl(0.06, 0.06, 1, 6, MAT.steel, 0.9, 0.5, D / 2 + 2.6 + k * 1.2);
      }
      b.box(0.04, 0.06, 4.8, MAT.red, -0.9, 0.9, D / 2 + 5);
      b.box(0.04, 0.06, 4.8, MAT.red, 0.9, 0.9, D / 2 + 5);
    }
    if (level >= 4) {
      b.box(3.2, 1.8, 0.2, MAT.dark, -W / 2 - 1.8, 2.2, D / 2, 0);
      b.box(2.9, 1.5, 0.05, MAT.neon, -W / 2 - 1.8, 2.2, D / 2 + 0.12);
      b.cyl(0.1, 0.1, 1.5, 6, MAT.dark, -W / 2 - 1.8, 0.7, D / 2);
      flag(b, -W / 2 - 3.8, D / 2 + 0.5, 6.5, MAT.blue);
    }
    if (level >= 5) {
      const ty = c.roofTop - 0.6;
      b.block(2.4, 3.2, 2.4, MAT.woodLight, 0, ty, 0);
      b.box(1.5, 1.5, 0.1, MAT.white, 0, ty + 2.1, 1.25);
      b.box(0.1, 0.6, 0.06, MAT.dark, 0, ty + 2.3, 1.32);
      b.box(0.45, 0.1, 0.06, MAT.dark, 0.2, ty + 2.1, 1.32);
      b.cone(2.0, 2.2, 4, MAT.roof, 0, ty + 3.2, 0, PI / 4);
    }
    return { b, door: [0, D / 2 + 1.5], slots, queue: { head: [0, D / 2 + 2.6], dir: [0, 1], fold: 6, dir2: [1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  bar(level) {
    const b = new Builder();
    const rnd = mulberry32(17 + level);
    const W = [9, 10, 11, 12, 13][level - 1];
    const D = [7, 7, 8, 8, 9][level - 1];
    const floors = level >= 4 ? 2 : 1;
    const Tz = [4.5, 5.5, 6.5, 7, 7.5][level - 1];
    const c = chalet(b, { w: W, d: D, floors, wall: MAT.wood, roof: MAT.roof, shutter: MAT.green, balcony: level >= 4 });
    addSign(b, 'BAR LE FLOCON', { emoji: '🍺', w: Math.min(W - 1, 7), h: 1.05, bg: '#1f5a3a' }, 0, BASE + 3.4, D / 2 + 0.25);
    const tx0 = -W / 2 - 1.5, tx1 = W / 2 + 1.5;
    deck(b, tx0, tx1, D / 2, D / 2 + Tz);
    const n = lv(BUILDINGS.bar.slots, level);
    const slots = terraceSlots(b, n, { x0: tx0 + 0.6, x1: tx1 - 0.6, z0: D / 2 + 0.8, z1: D / 2 + Tz - 0.6, parasols: level >= 2, rnd });
    if (level >= 3) {
      for (let k = 0; k < 4; k++) deckChair(b, tx0 - 2.2, D / 2 - 1 + k * 1.6, PI / 2 - 0.2, k % 2 ? MAT.yellow : MAT.blue);
      b.block(W * 0.6, 1.1, 0.8, MAT.woodDark, 0, BASE, D / 2 + 0.6);
    }
    if (level >= 5) {
      for (const x of [tx0, tx1]) b.cyl(0.08, 0.08, 4.5, 6, MAT.woodDark, x, BASE + 2.25, D / 2 + Tz);
      bulbString(b, tx0, tx1, BASE + 4.3, D / 2 + Tz, 16);
    }
    return { b, door: [0, D / 2 + Tz + 1.4], slots, queue: { head: [0, D / 2 + Tz + 2], dir: [0, 1], fold: 4, dir2: [-1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  toilettes(level) {
    const b = new Builder();
    const W = [5, 6, 7.5, 9, 10.5][level - 1];
    const D = 4.6;
    b.block(W + 0.3, 0.5, D + 0.3, MAT.stone, 0, 0, 0);
    b.block(W, 2.9, D, MAT.woodLight, 0, 0.5, 0);
    b.box(W + 1, 0.3, D + 1.2, MAT.woodDark, 0, 3.55, 0, 0, -0.06);
    b.box(W + 0.8, 0.3, D + 1.0, MAT.snow, 0, 3.8, 0, 0, -0.06);
    const n = Math.min(lv(BUILDINGS.toilettes.slots, level), 6);
    const slots = [];
    for (let k = 0; k < n; k++) {
      const x = -W / 2 + ((k + 0.5) * W) / n;
      b.box(0.95, 2.1, 0.12, k % 2 ? MAT.pink : MAT.blue, x, 1.55, D / 2 + 0.06);
      b.box(0.3, 0.3, 0.05, MAT.white, x, 2.25, D / 2 + 0.14);
    }
    for (let k = 0; k < lv(BUILDINGS.toilettes.slots, level); k++) slots.push({ x: 0, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    addSign(b, 'WC', { emoji: '🚻', w: 2.4, h: 0.9, bg: '#2f6fd6', border: '#fff' }, 0, 4.2, D / 2 + 0.55);
    if (level >= 3) {
      b.block(1.2, 0.9, 0.6, MAT.white, W / 2 + 1, 0, D / 2 - 0.5);
      lamp(b, -W / 2 - 1, D / 2 + 1);
    }
    if (level >= 5) b.block(W, 0.6, D, MAT.roofGreen, 0, 3.7, 0);
    return { b, door: [0, D / 2 + 1.3], slots, queue: { head: [0, D / 2 + 2.2], dir: [0, 1], fold: 5, dir2: [-1, 0] }, chimney: [] };
  },

  location(level) {
    const b = new Builder();
    const rnd = mulberry32(5 + level);
    const W = [10, 11, 12, 13, 14][level - 1];
    const D = [7, 7, 8, 8, 9][level - 1];
    const floors = level >= 4 ? 2 : 1;
    const c = chalet(b, { w: W, d: D, floors, wall: MAT.wood, roof: MAT.roofSlate, shutter: MAT.blue, gableFront: false, frontWindows: false, doorX: -W / 2 + 2 });
    b.box(W - 5, 2.0, 0.12, MAT.glass, 1.4, BASE + 1.4, D / 2 + 0.06);
    b.box(W - 4.6, 2.3, 0.1, MAT.woodDark, 1.4, BASE + 1.4, D / 2 + 0.02);
    addSign(b, 'LOCATION SKI', { emoji: '🎿', w: Math.min(W - 1, 7.5), h: 1.0, bg: '#24427a' }, 0, c.top + 0.6, D / 2 + 1.0);
    const racks = level + 1;
    for (let k = 0; k < racks; k++) {
      const side = k % 2 ? 1 : -1;
      skiRack(b, side * (W / 2 + 1.8), D / 2 - 1 - Math.floor(k / 2) * 2.6, PI / 2, rnd);
    }
    if (level >= 3) flag(b, W / 2 + 0.5, D / 2 + 1.5, 6, MAT.blue);
    if (level >= 5) bulbString(b, -W / 2, W / 2, c.top - 0.3, D / 2 + 0.9, 14);
    const slots = [];
    for (let k = 0; k < lv(BUILDINGS.location.slots, level); k++) slots.push({ x: -W / 2 + 2, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    return { b, door: [-W / 2 + 2, D / 2 + 1.4], slots, queue: { head: [-W / 2 + 2, D / 2 + 2.4], dir: [0, 1], fold: 5, dir2: [1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  restaurant(level) {
    const b = new Builder();
    const rnd = mulberry32(99 + level);
    const W = [13, 14, 15, 16, 17][level - 1];
    const D = [9, 9, 10, 10, 11][level - 1];
    const floors = [1, 2, 2, 2, 3][level - 1];
    const Tz = [5, 5.5, 6, 6.5, 7][level - 1];
    const c = chalet(b, { w: W, d: D, floors, wall: MAT.woodDark, roof: MAT.roof, shutter: MAT.red, balcony: level >= 3, roofH: W * 0.32 });
    addSign(b, 'LA MARMITE', { emoji: '🍲', w: 7, h: 1.1, bg: '#6b2d14' }, 0, BASE + 3.5, D / 2 + 0.25);
    const tx0 = -W / 2 - 1.5, tx1 = W / 2 + 1.5;
    deck(b, tx0, tx1, D / 2, D / 2 + Tz);
    const n = lv(BUILDINGS.restaurant.slots, level);
    const vis = Math.min(n, 12 + level * 2);
    const slots = terraceSlots(b, vis, { x0: tx0 + 0.6, x1: tx1 - 0.6, z0: D / 2 + 0.8, z1: D / 2 + Tz - 0.6, parasols: true, rnd });
    while (slots.length < n) slots.push({ x: 0, z: D / 2 + 0.5, y: 0, ry: PI, visible: false });
    if (level >= 4) {
      for (const x of [tx0, tx1]) b.cyl(0.08, 0.08, 4.5, 6, MAT.woodDark, x, BASE + 2.25, D / 2 + Tz);
      bulbString(b, tx0, tx1, BASE + 4.3, D / 2 + Tz, 18);
    }
    if (level >= 5) {
      b.cyl(1.2, 1.2, 0.5, 10, MAT.stone, tx1 + 2.5, 0.25, D / 2 + 1);
      b.cone(0.6, 1, 5, MAT.fire, tx1 + 2.5, 0.5, D / 2 + 1);
    }
    return { b, door: [0, D / 2 + Tz + 1.4], slots, queue: { head: [0, D / 2 + Tz + 2], dir: [0, 1], fold: 4, dir2: [1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  ecole(level) {
    const b = new Builder();
    const W = [10, 11, 12, 13, 14][level - 1];
    const D = [8, 8, 9, 9, 10][level - 1];
    const floors = level >= 3 ? 2 : 1;
    const c = chalet(b, { w: W, d: D, floors, wall: MAT.cream, roof: MAT.red, shutter: MAT.red, gableFront: true, balcony: level >= 4 });
    addSign(b, 'ÉCOLE DE SKI', { emoji: '⛷️', w: 7, h: 1.05, bg: '#c0392b' }, 0, BASE + 3.5, D / 2 + 0.25);
    const flags = [MAT.red, MAT.white, MAT.blue, MAT.yellow, MAT.green];
    for (let k = 0; k < Math.min(5, level + 1); k++) flag(b, -W / 2 - 1 + k * 1.2, D / 2 + 2.2, 4.5 + (k % 2) * 0.6, flags[k]);
    // jardin des neiges
    for (let k = 0; k < 6; k++) b.cone(0.3, 0.7, 6, MAT.orange, W / 2 + 2, 0, D / 2 - 3 + k * 1.2);
    snowman(b, W / 2 + 3.5, D / 2 + 1.5, 0.9);
    if (level >= 5) snowman(b, -W / 2 - 3, -D / 2 + 1, 1.2);
    const slots = [];
    for (let k = 0; k < lv(BUILDINGS.ecole.slots, level); k++) slots.push({ x: 0, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    return { b, door: [0, D / 2 + 1.4], slots, queue: { head: [0, D / 2 + 2.4], dir: [0, 1], fold: 5, dir2: [-1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  secours(level) {
    const b = new Builder();
    const W = [8, 9, 10, 10, 11][level - 1];
    const D = 7;
    const c = chalet(b, { w: W, d: D, floors: level >= 3 ? 2 : 1, wall: MAT.white, roof: MAT.red, shutter: MAT.red, gableFront: false, chimney: false });
    b.box(2.2, 0.6, 0.1, MAT.red, W / 2 - 1.8, BASE + 1.6, D / 2 + 0.1);
    b.box(0.6, 2.2, 0.1, MAT.red, W / 2 - 1.8, BASE + 1.6, D / 2 + 0.1);
    addSign(b, 'SECOURS', { emoji: '⛑️', w: 4.6, h: 0.9, bg: '#c0392b', border: '#fff' }, 0, c.top + 0.55, D / 2 + 1.0);
    flag(b, -W / 2 - 1, D / 2, 6, MAT.red);
    if (level >= 2) {
      // motoneige
      const x = -W / 2 - 3.5, z = 1;
      b.box(1.0, 0.5, 2.4, MAT.red, x, 0.55, z);
      b.box(0.9, 0.4, 1.0, MAT.dark, x, 0.95, z - 0.3);
      b.box(1.3, 0.12, 0.5, MAT.dark, x, 0.25, z + 1.3);
      b.box(0.8, 0.3, 2.6, MAT.dark, x, 0.2, z - 0.2);
    }
    if (level >= 4) {
      // héliport sur le toit : rien ne dépasse chez les voisins
      const hx = 0, hz = -1, hy = c.top + 3.6;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.4, hy, 0.4, MAT.dark, hx + sx * 3.6, hy / 2, hz + sz * 3.2);
      b.cyl(5.2, 5.2, 0.3, 16, MAT.concrete, hx, hy + 0.05, hz);
      b.box(0.6, 0.06, 3.4, MAT.yellow, hx - 1.2, hy + 0.24, hz);
      b.box(0.6, 0.06, 3.4, MAT.yellow, hx + 1.2, hy + 0.24, hz);
      b.box(2.4, 0.06, 0.6, MAT.yellow, hx, hy + 0.24, hz);
      if (level >= 5) {
        b.sphere(1.6, MAT.red, hx, hy + 1.8, hz, 1, 0.85, 1.4);
        b.box(0.4, 0.4, 4, MAT.red, hx, hy + 2.0, hz - 3.4);
        b.box(0.1, 1.4, 0.8, MAT.red, hx, hy + 2.6, hz - 5.2);
        b.box(0.12, 0.08, 9, MAT.dark, hx, hy + 3.3, hz, 0.6);
        b.box(0.12, 0.08, 9, MAT.dark, hx, hy + 3.3, hz, -0.97);
        b.box(0.1, 0.1, 3.2, MAT.dark, hx + 0.9, hy + 0.3, hz);
        b.box(0.1, 0.1, 3.2, MAT.dark, hx - 0.9, hy + 0.3, hz);
        b.sphere(0.9, MAT.glass, hx, hy + 2.0, hz + 1.2, 1, 0.8, 0.8);
      }
    }
    return { b, door: [0, D / 2 + 1.4], slots: [], queue: null, chimney: [] };
  },

  chalet(level, variant = 0) {
    const b = new Builder();
    const rnd = mulberry32(300 + variant * 13);
    const walls = [MAT.wood, MAT.woodLight, MAT.woodDark, MAT.cream];
    const roofs = [MAT.roof, MAT.roofSlate, MAT.roofGreen, MAT.roof];
    const shutters = [MAT.green, MAT.red, MAT.blue, MAT.yellow];
    const W = [8, 9, 10, 11, 12][level - 1];
    const D = [7, 8, 8, 9, 10][level - 1];
    const floors = [1, 2, 2, 2, 3][level - 1];
    const c = chalet(b, { w: W, d: D, floors, wall: walls[variant % 4], roof: roofs[variant % 4], shutter: shutters[variant % 4], balcony: level >= 3 });
    // tas de bois
    b.block(2.2, 1.0, 0.9, MAT.woodLight, -W / 2 - 1.2, 0, -D / 2 + 1.2);
    if (level >= 2) snowman(b, W / 2 + 2, D / 2 + 1.5, 0.8 + rnd() * 0.3);
    if (level >= 4) {
      b.cyl(1.2, 1.2, 1.0, 12, MAT.woodDark, W / 2 + 2.2, 0.5, -D / 2 + 1.5);
      b.cyl(1.05, 1.05, 0.12, 12, MAT.water, W / 2 + 2.2, 0.95, -D / 2 + 1.5);
    }
    if (level >= 5) {
      bulbString(b, -W / 2, W / 2, c.top - 0.2, D / 2 + 0.85, 14);
      b.cone(0.9, 2.6, 7, MAT.roofGreen, -W / 2 - 2, 0, D / 2 + 1.5);
      b.box(0.3, 0.3, 0.3, MAT.yellow, -W / 2 - 2, 2.7, D / 2 + 1.5);
    }
    // petite clôture
    for (let k = 0; k < 6; k++) b.box(0.1, 0.8, 0.1, MAT.woodDark, -W / 2 - 0.5 + k * ((W + 1) / 5), 0.4, D / 2 + 3);
    b.box(W + 1, 0.1, 0.1, MAT.woodDark, 0, 0.7, D / 2 + 3);
    return { b, door: [0, D / 2 + 1.5], slots: [], queue: null, chimney: c.chimney ? [c.chimney] : [] };
  },

  hotel(level) {
    const b = new Builder();
    const W = [24, 24, 26, 26, 28][level - 1];
    const D = [11, 12, 12, 13, 13][level - 1];
    const floors = [3, 3, 4, 4, 5][level - 1];
    const fh = 3;
    const c = chalet(b, { w: W, d: D, floors, fh, wall: MAT.cream, roof: MAT.roofSlate, shutter: MAT.green, gableFront: false, door: false, chimney: true, roofH: D * 0.4 });
    // tour centrale
    const tw = 7;
    b.block(tw, floors * fh + 1, 1.4, MAT.woodDark, 0, BASE, D / 2 + 0.2);
    b.gableRoof(2.2, tw, 3, MAT.roofSlate, 0, BASE + floors * fh + 1, D / 2 + 0.2, { ry: PI / 2, overhang: 0.6 });
    for (let f = 1; f < floors; f++) b.window(0, BASE + f * fh + 1.6, D / 2 + 0.9, 0, 2.2, 1.6, null);
    // entrée
    b.box(3, 2.8, 0.2, MAT.glass, 0, BASE + 1.4, D / 2 + 0.95);
    b.box(6, 0.3, 3.2, MAT.woodDark, 0, BASE + 3.1, D / 2 + 2.4);
    b.box(5.8, 0.2, 3.0, MAT.snow, 0, BASE + 3.32, D / 2 + 2.4);
    for (const s of [-1, 1]) b.cyl(0.18, 0.18, 3, 8, MAT.white, s * 2.7, BASE + 1.5, D / 2 + 3.8);
    b.box(4, 0.06, 3.4, MAT.red, 0, BASE + 0.04, D / 2 + 2.5);
    addSign(b, 'GRAND HÔTEL', { emoji: '🏨', w: 8, h: 1.2, bg: '#1d2b4f', fg: '#f2c230' }, 0, BASE + floors * fh + 0.4, D / 2 + 0.95);
    // balcons
    for (let f = 1; f < floors; f++) {
      for (const s of [-1, 1]) {
        const x = s * (W / 4 + 1.5);
        b.box(W / 2 - 6, 0.2, 1.2, MAT.woodLight, x, BASE + f * fh, D / 2 + 0.6);
        b.box(W / 2 - 6, 0.9, 0.1, MAT.woodDark, x, BASE + f * fh + 0.5, D / 2 + 1.2);
      }
    }
    if (level >= 2) for (const x of [-7, -3.5, 3.5, 7]) flag(b, x, D / 2 + 5.5, 7, [MAT.red, MAT.blue, MAT.yellow, MAT.green][Math.abs(x | 0) % 4]);
    if (level >= 3) for (const x of [-10, 10]) b.cone(1.1, 3.2, 7, MAT.roofGreen, x, BASE, D / 2 + 3);
    if (level >= 4) bulbString(b, -W / 2, W / 2, c.top - 0.2, D / 2 + 0.85, 30);
    if (level >= 5) {
      b.cyl(2, 2, 0.6, 14, MAT.stone, -W / 2 - 3, 0.3, D / 2 + 3);
      b.cyl(1.8, 1.8, 0.1, 14, MAT.water, -W / 2 - 3, 0.62, D / 2 + 3);
      b.cyl(0.25, 0.3, 1.8, 6, MAT.stone, -W / 2 - 3, 1.2, D / 2 + 3);
    }
    return { b, door: [0, D / 2 + 4.5], slots: [], queue: null, chimney: c.chimney ? [c.chimney] : [] };
  },

  spa(level) {
    const b = new Builder();
    const rnd = mulberry32(77 + level);
    const W = [12, 12, 13, 14, 15][level - 1];
    const D = 8;
    const c = chalet(b, { w: W, d: D, floors: level >= 4 ? 2 : 1, wall: MAT.woodLight, roof: MAT.roofSlate, shutter: MAT.teal, gableFront: false, doorX: -W / 2 + 2 });
    addSign(b, 'SPA', { emoji: '♨️', w: 4, h: 1.05, bg: '#1f6f7a' }, 0, c.top + 0.6, D / 2 + 1.0);
    const pw = [8, 9, 10, 11, 12][level - 1];
    const pd = [5, 5.5, 6, 6.5, 7][level - 1];
    const pz = D / 2 + 1.5 + pd / 2;
    b.block(pw + 1.2, 0.9, pd + 1.2, MAT.stone, 1, 0, pz);
    b.box(pw, 0.12, pd, MAT.water, 1, 0.86, pz);
    const slots = [];
    const n = lv(BUILDINGS.spa.slots, level);
    const inPool = Math.min(n, Math.floor(pw * pd / 3.2));
    for (let k = 0; k < inPool; k++) {
      slots.push({ x: 1 - pw / 2 + 0.8 + rnd() * (pw - 1.6), z: pz - pd / 2 + 0.8 + rnd() * (pd - 1.6), y: 0.0, ry: rnd() * PI * 2, visible: true, pose: 'bath' });
    }
    for (let k = 0; k < Math.min(n - inPool, 4); k++) {
      const x = -W / 2 - 2, z = D / 2 + 1 + k * 1.9;
      deckChair(b, x, z, PI / 2, MAT.white);
      slots.push({ x, z, y: 0.55, ry: PI / 2, visible: true, pose: 'lounge' });
    }
    while (slots.length < n) slots.push({ x: -W / 2 + 2, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    if (level >= 3) {
      b.cyl(1.4, 1.4, 3.2, 10, MAT.woodLight, W / 2 + 2.5, 1.6, 0, 0, 0, PI / 2);
      b.cyl(0.15, 0.15, 1.2, 6, MAT.dark, W / 2 + 2.5, 3.2, 0.8);
    }
    for (let k = 0; k < 4; k++) lamp(b, 1 - pw / 2 + k * (pw / 3), pz + pd / 2 + 1.2, 2.6);
    return { b, door: [-W / 2 + 2, D / 2 + 1.0], slots, queue: { head: [-W / 2 + 2, D / 2 + 2.5], dir: [-1, 0.4], fold: 4, dir2: [0, 1] }, chimney: c.chimney ? [c.chimney] : [], steam: [[1, 1.2, pz, pw, pd]] };
  },

  parking(level) {
    const b = new Builder();
    const W = [28, 30, 32, 34, 36][level - 1];
    const D = 24;
    b.block(W, 0.12, D, MAT.asphalt, 0, 0, 0);
    // bordures de neige
    b.box(W + 2, 1.0, 1.4, MAT.snow, 0, 0.3, -D / 2 - 0.5);
    b.box(1.4, 1.0, D, MAT.snow, -W / 2 - 0.5, 0.3, 0);
    b.box(1.4, 1.0, D, MAT.snow, W / 2 + 0.5, 0.3, 0);
    const spots = [];
    const cols = Math.floor((W - 2) / 3);
    for (const row of [-1, 1]) {
      const zr = row * 6.5;
      b.box(W - 2, 0.02, 0.12, MAT.white, 0, 0.13, zr - row * 3);
      for (let k = 0; k <= cols; k++) b.box(0.12, 0.02, 5, MAT.white, -W / 2 + 1 + k * 3, 0.13, zr);
      for (let k = 0; k < cols; k++) spots.push({ x: -W / 2 + 2.5 + k * 3, z: zr, ry: row > 0 ? 0 : PI });
    }
    const s = makeSign('P', { w: 1.8, h: 1.8, bg: '#2f6fd6', border: '#fff' });
    s.position.set(W / 2 - 1, 3.6, D / 2 + 0.5);
    b.addObject(s);
    b.cyl(0.08, 0.08, 3, 6, MAT.steel, W / 2 - 1, 1.5, D / 2 + 0.45);
    for (let k = 0; k < 3; k++) lamp(b, -W / 2 + 2 + k * ((W - 4) / 2), 0, 4.5);
    return { b, door: [0, D / 2 + 1], slots: [], queue: null, chimney: [], carSpots: spots };
  },

  restoAlt(level) {
    const b = new Builder();
    const rnd = mulberry32(55 + level);
    const W = [14, 15, 16, 17, 18][level - 1];
    const D = [9, 9, 10, 10, 11][level - 1];
    const Tz = [6, 6.5, 7, 7.5, 8][level - 1];
    const c = chalet(b, { w: W, d: D, floors: level >= 3 ? 2 : 1, wall: MAT.wood, roof: MAT.roofSlate, shutter: MAT.red, balcony: level >= 3, roofH: W * 0.32 });
    addSign(b, 'LE BELVÉDÈRE', { emoji: '🏔️', w: 7.5, h: 1.1, bg: '#3a2a1a' }, 0, BASE + 3.5, D / 2 + 0.25);
    const tx0 = -W / 2 - 2, tx1 = W / 2 + 2;
    deck(b, tx0, tx1, D / 2, D / 2 + Tz);
    const n = lv(BUILDINGS.restoAlt.slots, level);
    const slots = terraceSlots(b, Math.min(n, 18), { x0: tx0 + 0.6, x1: tx1 - 0.6, z0: D / 2 + 0.8, z1: D / 2 + Tz - 0.6, parasols: true, rnd });
    while (slots.length < n) slots.push({ x: 0, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    flag(b, tx1 + 1, D / 2 + Tz, 7, MAT.red);
    if (level >= 4) {
      b.box(3, 2, 0.15, MAT.dark, tx0 - 2, 2.4, D / 2);
      b.cyl(0.1, 0.1, 1.5, 6, MAT.dark, tx0 - 2, 0.7, D / 2);
    }
    return { b, door: [0, D / 2 + Tz + 1.4], slots, queue: { head: [0, D / 2 + Tz + 2], dir: [0, 1], fold: 5, dir2: [1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  igloo(level) {
    const b = new Builder();
    const R = [4, 4.5, 5, 5.5, 6][level - 1];
    b.dome(R, MAT.ice, 0, 0, 0, 14);
    // blocs
    for (let r = 1; r < 4; r++) b.cyl(R * Math.cos((r * PI) / 8) + 0.05, R * Math.cos((r * PI) / 8) + 0.05, 0.08, 14, MAT.snow, 0, R * Math.sin((r * PI) / 8), 0);
    b.cyl(1.6, 1.6, 3.4, 10, MAT.ice, 0, 1.0, R - 0.3, PI / 2);
    b.box(2.0, 2.0, 0.1, MAT.dark, 0, 1.0, R + 1.4);
    addSign(b, 'IGLOO BAR', { emoji: '🧊', w: 4.6, h: 1.0, bg: '#123a5a', fg: '#9ff3ff', border: '#ff5fa8' }, 0, R + 0.6, R + 1.0);
    b.block(5, 1.1, 1.2, MAT.ice, R + 2.5, 0, 2);
    const slots = [];
    const n = lv(BUILDINGS.igloo.slots, level);
    for (let k = 0; k < Math.min(n, 6); k++) {
      const x = R + 0.5 + k * 0.9;
      b.cyl(0.3, 0.3, 0.7, 8, MAT.ice, x, 0.35, 3.3);
      slots.push({ x, z: 3.6, y: 0, ry: PI, visible: true, pose: 'idle' });
    }
    while (slots.length < n) slots.push({ x: 0, z: R + 1.2, y: 0, ry: PI, visible: false });
    if (level >= 3) b.dome(R * 0.55, MAT.ice, -R - 2, 0, -1, 10);
    if (level >= 4) for (let k = 0; k < 6; k++) b.cyl(0.08, 0.08, 2.4, 6, MAT.neon, -R - 1 + k * 0.1, 1.2, R + k * 0.6);
    if (level >= 5) {
      b.sphere(1.2, MAT.ice, R + 5, 1.2, -2, 1, 1.4, 1);
      b.sphere(0.6, MAT.ice, R + 5, 2.9, -2);
    }
    return { b, door: [0, R + 2.2], slots, queue: { head: [0, R + 3.2], dir: [0, 1], fold: 5, dir2: [-1, 0] }, chimney: [] };
  },
};

// ───────────────────── établissements supplémentaires ──────────────────
Object.assign(MODELS, {
  auberge(level) {
    const b = new Builder();
    const W = [10, 11, 12, 13, 14][level - 1], D = [8, 8, 9, 9, 10][level - 1], floors = [2, 2, 2, 3, 3][level - 1];
    const c = chalet(b, { w: W, d: D, floors, wall: MAT.woodLight, roof: MAT.roofGreen, shutter: MAT.yellow, balcony: level >= 2 });
    addSign(b, 'AUBERGE', { emoji: '🛏️', w: 5, h: 1, bg: '#2d5d3f' }, 0, BASE + 3.1, D / 2 + 0.3);
    for (let k = 0; k < level + 1; k++) { const x = -W / 2 - 1.4, z = -D / 2 + 1 + k * 1.2; b.cyl(0.5, 0.5, 0.08, 12, MAT.dark, x, 0.55, z, 0, 0, PI / 2); b.box(0.08, 0.5, 1, [MAT.red, MAT.blue, MAT.yellow][k % 3], x, 0.95, z); }
    if (level >= 3) for (const s of [-1, 1]) flag(b, s * (W / 2 + 1.2), D / 2 + 1.5, 6, s > 0 ? MAT.yellow : MAT.green);
    if (level >= 4) bulbString(b, -W / 2, W / 2, c.top - 0.2, D / 2 + 0.6, 16);
    return { b, door: [0, D / 2 + 1.8], slots: [], queue: null, chimney: c.chimney ? [c.chimney] : [] };
  },

  residence(level) {
    const b = new Builder();
    const W = [14, 15, 16, 17, 18][level - 1], D = 10, floors = [3, 3, 4, 4, 5][level - 1], fh = 2.9;
    b.block(W + 0.4, BASE, D + 0.4, MAT.stone, 0, 0, 0);
    b.block(W, floors * fh, D, MAT.cream, 0, BASE, 0);
    const n = Math.floor(W / 3.6);
    for (let f = 0; f < floors; f++) {
      const y = BASE + f * fh;
      b.box(W + 0.15, 0.25, D + 0.15, MAT.woodDark, 0, y + fh, 0);
      for (let k = 0; k < n; k++) {
        const x = -W / 2 + (k + 0.5) * (W / n);
        b.window(x, y + 1.6, -D / 2, PI, 1.3, 1.4, null);
        if (f === 0 && Math.abs(x) < 1.9) continue;
        b.box(1.7, 2, 0.12, MAT.glass, x, y + 1.35, D / 2 + 0.05);
        if (f) { b.box(W / n - 0.5, 0.18, 1.3, MAT.woodLight, x, y + 0.15, D / 2 + 0.65); b.box(W / n - 0.5, 0.8, 0.1, k % 2 ? MAT.wood : MAT.woodLight, x, y + 0.6, D / 2 + 1.25); }
      }
      for (const s of [-1, 1]) for (const z of [-2.4, 2.4]) b.window((s * W) / 2, y + 1.6, z, (s * PI) / 2, 1.2, 1.3, null);
    }
    const top = BASE + floors * fh;
    b.gableRoof(W, D, 3.4, MAT.roofSlate, 0, top, 0, { overhang: 0.9 });
    b.box(2.6, 2.6, 0.2, MAT.glass, 0, BASE + 1.3, D / 2 + 0.1);
    b.box(4.2, 0.25, 2.4, MAT.woodDark, 0, BASE + 2.9, D / 2 + 1.2);
    b.box(4, 0.2, 2.2, MAT.snow, 0, BASE + 3.1, D / 2 + 1.2);
    addSign(b, 'RÉSIDENCE', { emoji: '🏢', w: 5.4, h: 0.95, bg: '#38506f' }, 0, BASE + 3.8, D / 2 + 1.4);
    if (level >= 3) for (const s of [-1, 1]) b.cone(1, 2.8, 7, MAT.roofGreen, s * (W / 2 - 1), 0, D / 2 + 2.6);
    return { b, door: [0, D / 2 + 3], slots: [], queue: null, chimney: [[W * 0.3, top + 3, 0]] };
  },

  palace(level) {
    const b = new Builder();
    const W = [26, 26, 28, 28, 30][level - 1], D = 13, floors = [4, 4, 5, 5, 6][level - 1], fh = 3;
    const c = chalet(b, { w: W, d: D, floors, fh, wall: MAT.white, roof: MAT.roofSlate, shutter: MAT.blue, gableFront: false, door: false, chimney: false, roofH: 4 });
    for (const s of [-1, 1]) {
      const x = s * (W / 2 - 1);
      b.cyl(3.2, 3.4, floors * fh + 3, 10, MAT.cream, x, BASE + (floors * fh + 3) / 2, D / 2 - 1);
      b.cone(4, 6.5, 10, MAT.roofSlate, x, BASE + floors * fh + 3, D / 2 - 1);
      b.sphere(0.5, MAT.gold, x, BASE + floors * fh + 9.8, D / 2 - 1);
      for (let f = 0; f < floors; f++) b.box(1, 1.5, 0.2, MAT.glass, x, BASE + f * fh + 1.7, D / 2 + 2.2);
    }
    for (let k = 0; k < 4; k++) b.cyl(0.35, 0.4, 5, 8, MAT.white, -4.5 + k * 3, BASE + 2.5, D / 2 + 3);
    b.box(12, 0.5, 4.4, MAT.white, 0, BASE + 5.2, D / 2 + 1.8);
    b.box(11.6, 0.25, 4.2, MAT.snow, 0, BASE + 5.55, D / 2 + 1.8);
    b.box(3.6, 3.6, 0.2, MAT.glass, 0, BASE + 1.8, D / 2 + 0.15);
    b.box(4.4, 0.08, 6, MAT.red, 0, 0.1, D / 2 + 4);
    addSign(b, 'PALACE', { emoji: '👑', w: 8, h: 1.5, bg: '#3a1d5c', fg: '#ffe066', border: '#ffcf2e' }, 0, BASE + floors * fh - 0.6, D / 2 + 0.3);
    if (level >= 2) bulbString(b, -W / 2 + 3, W / 2 - 3, c.top - 0.3, D / 2 + 0.7, 34);
    if (level >= 3) for (const x of [-7, -4, 4, 7]) flag(b, x, D / 2 + 6.5, 8, MAT.purple);
    b.cyl(2.2, 2.4, 0.7, 14, MAT.stone, -W / 2 + 4, 0.35, D / 2 + 5.5);
    b.cyl(2, 2, 0.1, 14, MAT.water, -W / 2 + 4, 0.72, D / 2 + 5.5);
    return { b, door: [0, D / 2 + 6], slots: [], queue: null, chimney: [], steam: level >= 4 ? [[-W / 2 + 4, 1.4, D / 2 + 5.5, 2, 2]] : [] };
  },

  creperie(level) {
    const b = new Builder();
    const rnd = mulberry32(51 + level);
    const W = [5, 6, 7, 8, 9][level - 1], D = 5, T = [3.4, 3.8, 4.4, 5, 5.6][level - 1];
    const c = chalet(b, { w: W, d: D, floors: 1, fh: 2.8, wall: MAT.yellow, roof: MAT.roof, shutter: MAT.red, frontWindows: false, door: false });
    b.box(W * 0.7, 1.3, 0.15, MAT.glass, 0, BASE + 1.6, D / 2 + 0.05);
    for (let k = 0; k < 6; k++) b.box((W * 0.85) / 6, 0.14, 1.4, k % 2 ? MAT.white : MAT.red, -W * 0.425 + (k + 0.5) * ((W * 0.85) / 6), BASE + 2.6, D / 2 + 0.7, 0, 0.3);
    addSign(b, 'CRÊPES', { emoji: '🥞', w: 4, h: 0.95, bg: '#b5452c' }, 0, BASE + 3.4, D / 2 + 0.3);
    const tx = Math.max(W / 2 + 1, 4);
    deck(b, -tx, tx, D / 2, D / 2 + T);
    const slots = terraceSlots(b, lv(BUILDINGS.creperie.slots, level), { x0: -tx + 0.5, x1: tx - 0.5, z0: D / 2 + 0.6, z1: D / 2 + T - 0.5, parasols: level >= 3, rnd });
    return { b, door: [0, D / 2 + T + 1.2], slots, queue: { head: [0, D / 2 + T + 1.8], dir: [0, 1], fold: 3, dir2: [-1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  gastro(level) {
    const b = new Builder();
    const W = [13, 14, 15, 16, 17][level - 1], D = 10;
    const c = chalet(b, { w: W, d: D, floors: 2, wall: MAT.woodDark, roof: MAT.roofSlate, shutter: MAT.purple, balcony: true, frontWindows: true });
    addSign(b, 'LA TABLE ÉTOILÉE', { emoji: '⭐', w: 8, h: 1.15, bg: '#20152f', fg: '#ffe066', border: '#ffcf2e' }, 0, BASE + 3.3, D / 2 + 0.3);
    for (const s of [-1, 1]) { b.cone(0.9, 2.6, 8, MAT.roofGreen, s * 2.6, BASE, D / 2 + 1.6); b.block(1.2, 0.8, 1.2, MAT.stone, s * 2.6, 0, D / 2 + 1.6); }
    b.box(2.4, 0.08, 4, MAT.red, 0, 0.1, D / 2 + 2.6);
    for (let k = 0; k < Math.min(3, level); k++) b.sphere(0.4, MAT.gold, -1 + k, c.roofTop + 0.6, D / 2 - 0.5);
    if (level >= 3) bulbString(b, -W / 2, W / 2, c.top - 0.3, D / 2 + 1.5, 20);
    for (let k = 0; k < 3; k++) lamp(b, -W / 2 + 1 + k * ((W - 2) / 2), D / 2 + 3.6, 2.8);
    const n = lv(BUILDINGS.gastro.slots, level), slots = [];
    while (slots.length < n) slots.push({ x: 0, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    return { b, door: [0, D / 2 + 3.4], slots, queue: { head: [0, D / 2 + 4.4], dir: [0, 1], fold: 3, dir2: [1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  boutique(level) {
    const b = new Builder();
    const W = [8, 9, 10, 11, 13][level - 1], D = 7, floors = level >= 4 ? 2 : 1;
    const c = chalet(b, { w: W, d: D, floors, wall: MAT.cream, roof: MAT.teal, shutter: MAT.pink, frontWindows: false });
    for (const s of [-1, 1]) b.box(W / 2 - 1.8, 1.9, 0.15, MAT.glass, s * (W / 4 + 0.6), BASE + 1.4, D / 2 + 0.06);
    for (let k = 0; k < 8; k++) b.box(W / 8, 0.14, 1.5, k % 2 ? MAT.white : MAT.pink, -W / 2 + (k + 0.5) * (W / 8), BASE + 2.85, D / 2 + 0.75, 0, 0.28);
    addSign(b, 'SOUVENIRS', { emoji: '🛍️', w: Math.min(W - 1, 6.4), h: 1, bg: '#8a2f63' }, 0, BASE + 3.6, D / 2 + 0.4);
    const cols = [MAT.red, MAT.blue, MAT.yellow, MAT.green, MAT.orange];
    for (let k = 0; k < 2 + level; k++) { const x = -W / 2 + 0.8 + k * 1.15; b.cyl(0.34, 0.34, 0.5, 10, cols[k % 5], x, BASE + 0.4, D / 2 + 1.1); b.sphere(0.28, cols[(k + 2) % 5], x, BASE + 0.85, D / 2 + 1.1); }
    const n = lv(BUILDINGS.boutique.slots, level), slots = [];
    while (slots.length < n) slots.push({ x: 0, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    return { b, door: [0, D / 2 + 2], slots, queue: { head: [0, D / 2 + 2.6], dir: [0.3, 1], fold: 3, dir2: [-1, 0] }, chimney: c.chimney ? [c.chimney] : [] };
  },

  patinoire(level) {
    const b = new Builder();
    const rnd = mulberry32(88 + level);
    const R = [7, 8, 9, 10, 11][level - 1];
    b.cyl(R + 0.8, R + 1, 0.5, 26, MAT.stone, 0, 0.25, 0);
    b.cyl(R, R, 0.12, 26, MAT.ice, 0, 0.52, 0);
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * PI * 2;
      if (Math.cos(a) > 0.95) continue;
      b.box(0.16, 1, 0.16, MAT.woodDark, Math.sin(a) * (R + 0.4), 0.9, Math.cos(a) * (R + 0.4));
      b.box((R * 2 * PI) / 26, 0.16, 0.12, k % 2 ? MAT.red : MAT.white, Math.sin(a) * (R + 0.4), 1.35, Math.cos(a) * (R + 0.4), a);
    }
    for (let k = 0; k < 4 + level; k++) { const a = (k / (4 + level)) * PI * 2 + 0.4; b.cyl(0.1, 0.14, 4.4, 6, MAT.dark, Math.sin(a) * (R + 1.4), 2.2, Math.cos(a) * (R + 1.4)); b.sphere(0.35, MAT.bulb, Math.sin(a) * (R + 1.4), 4.6, Math.cos(a) * (R + 1.4)); }
    if (level >= 3) { b.cyl(0.3, 0.5, 5, 8, MAT.woodDark, 0, 2.5, 0); for (let k = 0; k < 4; k++) b.cone(2.4 - k * 0.5, 2, 8, MAT.roofGreen, 0, 1.2 + k * 1.3, 0, k); b.sphere(0.4, MAT.gold, 0, 7.4, 0); }
    addSign(b, 'PATINOIRE', { emoji: '⛸️', w: 5, h: 1, bg: '#1f6f9a' }, 0, 3.6, R + 1.8);
    for (const s of [-1, 1]) b.cyl(0.14, 0.16, 3.4, 6, MAT.woodDark, s * 2.2, 1.7, R + 1.7);
    const n = lv(BUILDINGS.patinoire.slots, level), slots = [];
    for (let k = 0; k < n; k++) { const a = rnd() * PI * 2, r = 1.8 + rnd() * (R - 3); slots.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, y: 0.58, ry: a + PI / 2, visible: true, pose: 'skate' }); }
    return { b, door: [0, R + 2.4], slots, queue: { head: [0, R + 3], dir: [0, 1], fold: 3, dir2: [1, 0] }, chimney: [] };
  },

  cinema(level) {
    const b = new Builder();
    const W = [14, 15, 16, 17, 18][level - 1], D = 11, H = [6.5, 7, 7.5, 8.5, 9.5][level - 1];
    b.block(W + 0.4, BASE, D + 0.4, MAT.stone, 0, 0, 0);
    b.block(W, H, D, MAT.roof, 0, BASE, 0);
    b.box(W + 0.8, 0.5, D + 0.8, MAT.dark, 0, BASE + H + 0.2, 0);
    b.box(W + 0.6, 0.35, D + 0.6, MAT.snow, 0, BASE + H + 0.6, 0);
    b.box(W * 0.8, 0.9, 2.4, MAT.white, 0, BASE + 3.6, D / 2 + 1.1);
    for (let k = 0; k < 14; k++) b.box(0.25, 0.25, 0.25, k % 2 ? MAT.bulb : MAT.neon, -W * 0.39 + k * ((W * 0.78) / 13), BASE + 3.1, D / 2 + 2.3);
    b.box(W * 0.5, 2.6, 0.2, MAT.glass, 0, BASE + 1.4, D / 2 + 0.1);
    b.box(1.6, H * 0.9, 1.2, MAT.yellow, W / 2 - 1.5, BASE + H * 0.75, D / 2 + 0.7);
    addSign(b, 'CINÉMA', { emoji: '🎬', w: 6, h: 1.4, bg: '#5c1020', fg: '#ffe066' }, -1, BASE + H - 1.2, D / 2 + 0.2);
    for (let k = 0; k < Math.min(4, level + 1); k++) b.box(1.5, 2.1, 0.12, [MAT.blue, MAT.orange, MAT.purple, MAT.green][k], -W / 2 + 1.6 + k * 2, BASE + 1.6, D / 2 + 0.12);
    const n = lv(BUILDINGS.cinema.slots, level), slots = [];
    while (slots.length < n) slots.push({ x: 0, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    return { b, door: [0, D / 2 + 3], slots, queue: { head: [0, D / 2 + 3.6], dir: [0, 1], fold: 4, dir2: [1, 0] }, chimney: [] };
  },

  club(level) {
    const b = new Builder();
    const W = [12, 13, 14, 15, 16][level - 1], D = 10;
    const c = chalet(b, { w: W, d: D, floors: 2, wall: MAT.dark, roof: MAT.purple, shutter: MAT.neon, frontWindows: false, balcony: level >= 3 });
    for (let f = 0; f < 2; f++) b.box(W * 0.9, 0.18, 0.14, f ? MAT.neon : MAT.bulb, 0, BASE + 2.8 + f * 3, D / 2 + 0.12);
    b.box(2.6, 2.6, 0.2, MAT.neon, 0, BASE + 1.3, D / 2 + 0.1);
    b.box(2.2, 2.3, 0.22, MAT.dark, 0, BASE + 1.2, D / 2 + 0.12);
    addSign(b, 'YÉTI CLUB', { emoji: '🪩', w: 7, h: 1.4, bg: '#2a0f45', fg: '#ff7ad9', border: '#ff5fa8' }, 0, BASE + 4.6, D / 2 + 0.3);
    b.sphere(1.4, MAT.steel, 0, c.roofTop + 1.2, 0);
    if (level >= 2) for (const s of [-1, 1]) { b.cyl(0.1, 0.1, 3, 6, MAT.dark, s * 3, 1.5, D / 2 + 2.6); b.sphere(0.4, MAT.neon, s * 3, 3.2, D / 2 + 2.6); }
    const n = lv(BUILDINGS.club.slots, level), slots = [];
    while (slots.length < n) slots.push({ x: 0, z: D / 2 + 0.6, y: 0, ry: PI, visible: false });
    return { b, door: [0, D / 2 + 2], slots, queue: { head: [0, D / 2 + 2.6], dir: [0, 1], fold: 4, dir2: [-1, 0] }, chimney: [] };
  },

  garderie(level) {
    const b = new Builder();
    const W = [9, 10, 11, 12, 13][level - 1], D = 7;
    const c = chalet(b, { w: W, d: D, floors: 1, wall: MAT.yellow, roof: MAT.blue, shutter: MAT.red });
    addSign(b, 'CLUB OURSONS', { emoji: '🧸', w: 6, h: 1, bg: '#d96a1e' }, 0, BASE + 3.1, D / 2 + 0.3);
    // aire de jeux
    b.box(0.2, 2, 0.2, MAT.red, W / 2 + 2, 1, 1); b.box(0.2, 2, 0.2, MAT.red, W / 2 + 4.6, 1, 1); b.box(2.8, 0.2, 0.2, MAT.red, W / 2 + 3.3, 2, 1);
    for (const s of [-0.6, 0.6]) { b.box(0.06, 1.3, 0.06, MAT.dark, W / 2 + 3.3 + s, 1.35, 1); b.box(0.5, 0.08, 0.4, MAT.yellow, W / 2 + 3.3 + s, 0.7, 1); }
    if (level >= 2) { b.box(1, 0.15, 3.4, MAT.teal, W / 2 + 3.2, 1.1, -2.2, 0, 0.5); b.box(0.9, 1.8, 0.9, MAT.orange, W / 2 + 3.2, 0.9, -4); }
    snowman(b, -W / 2 - 1.8, 2.4, 1.1);
    if (level >= 3) snowman(b, -W / 2 - 3.4, 0.6, 0.8);
    if (level >= 4) bulbString(b, -W / 2, W / 2, c.top - 0.2, D / 2 + 0.5, 14);
    return { b, door: [0, D / 2 + 1.6], slots: [], queue: null, chimney: c.chimney ? [c.chimney] : [] };
  },

  office(level) {
    const b = new Builder();
    const W = [8, 9, 10, 11, 12][level - 1], D = 7;
    const c = chalet(b, { w: W, d: D, floors: level >= 3 ? 2 : 1, wall: MAT.cream, roof: MAT.roofGreen, shutter: MAT.blue });
    addSign(b, 'OFFICE DE TOURISME', { emoji: 'ℹ️', w: W - 0.6, h: 1, bg: '#16539a' }, 0, BASE + 3.1, D / 2 + 0.3);
    b.box(2.6, 1.8, 0.15, MAT.white, -W / 2 - 1.8, 1.9, 1.6, 0.4); b.box(2.2, 1.4, 0.18, MAT.teal, -W / 2 - 1.8, 1.9, 1.62, 0.4); b.cyl(0.1, 0.1, 2, 6, MAT.woodDark, -W / 2 - 1.8, 0.9, 1.5);
    for (let k = 0; k < Math.min(4, level + 1); k++) flag(b, W / 2 + 1.2, -2.6 + k * 1.9, 6.5, [MAT.red, MAT.yellow, MAT.blue, MAT.green][k]);
    return { b, door: [0, D / 2 + 1.6], slots: [], queue: null, chimney: c.chimney ? [c.chimney] : [] };
  },

  clinique(level) {
    const b = new Builder();
    const W = [12, 13, 14, 15, 16][level - 1], D = 9, floors = level >= 3 ? 3 : 2;
    b.block(W + 0.4, BASE, D + 0.4, MAT.concrete, 0, 0, 0);
    b.block(W, floors * 3, D, MAT.white, 0, BASE, 0);
    for (let f = 0; f < floors; f++) { b.box(W + 0.1, 0.3, D + 0.1, MAT.teal, 0, BASE + f * 3 + 2.9, 0); for (let k = 0; k < 4; k++) { if (!f && (k === 1 || k === 2)) continue; b.window(-W / 2 + (k + 0.5) * (W / 4), BASE + f * 3 + 1.6, D / 2, 0, 1.7, 1.4, null); b.window(-W / 2 + (k + 0.5) * (W / 4), BASE + f * 3 + 1.6, -D / 2, PI, 1.7, 1.4, null); } }
    const top = BASE + floors * 3;
    b.box(W + 0.6, 0.4, D + 0.6, MAT.concrete, 0, top + 0.2, 0);
    b.box(W + 0.3, 0.25, D + 0.3, MAT.snow, 0, top + 0.5, 0);
    b.box(3.6, 2.5, 0.2, MAT.glass, 0, BASE + 1.3, D / 2 + 0.1);
    b.box(0.9, 2.8, 0.3, MAT.red, 0, top - 1.8, D / 2 + 0.2); b.box(2.8, 0.9, 0.32, MAT.red, 0, top - 1.8, D / 2 + 0.2);
    b.box(1.9, 1.5, 3.8, MAT.white, W / 2 + 2.4, 1.1, 1.4); b.box(1.95, 0.35, 3.85, MAT.red, W / 2 + 2.4, 1.1, 1.4); b.box(0.8, 0.25, 0.4, MAT.blue, W / 2 + 2.4, 2, 0.6);
    for (const sz of [0.2, 2.6]) for (const sx of [-0.9, 0.9]) b.cyl(0.38, 0.38, 0.3, 8, MAT.dark, W / 2 + 2.4 + sx, 0.38, sz, 0, 0, PI / 2);
    return { b, door: [0, D / 2 + 1.8], slots: [], queue: null, chimney: [] };
  },

  // ─── décorations ───
  dSapin() { const b = new Builder(); b.cyl(0.35, 0.4, 1, 8, MAT.woodDark, 0, 0.5, 0); for (let i = 0; i < 4; i++) { b.cone(2 - i * 0.42, 1.9, 8, MAT.roofGreen, 0, 0.7 + i * 1.15, 0, i); for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2 + i; b.box(0.2, 0.2, 0.2, [MAT.bulb, MAT.red, MAT.yellow][k % 3], Math.sin(a) * (1.75 - i * 0.38), 0.95 + i * 1.15, Math.cos(a) * (1.75 - i * 0.38)); } } b.sphere(0.3, MAT.gold, 0, 6, 0); return { b, door: [0, 2], slots: [], queue: null }; },
  dBonhomme() { const b = new Builder(); snowman(b, 0, 0, 1.6); return { b, door: [0, 2], slots: [], queue: null }; },
  dBanc() { const b = new Builder(); b.box(2.6, 0.14, 0.8, MAT.woodLight, 0, 0.6, 0); b.box(2.6, 0.6, 0.12, MAT.woodLight, 0, 1, -0.36); for (const s of [-1, 1]) b.box(0.14, 0.6, 0.7, MAT.dark, s, 0.3, 0); lamp(b, 1.9, 0, 3.2); return { b, door: [0, 2], slots: [], queue: null }; },
  dFontaine() { const b = new Builder(); b.cyl(3.2, 3.5, 0.9, 18, MAT.stone, 0, 0.45, 0); b.cyl(2.8, 2.8, 0.1, 18, MAT.water, 0, 0.92, 0); b.cyl(0.4, 0.6, 2, 8, MAT.stone, 0, 1.6, 0); b.cyl(1.3, 0.8, 0.4, 12, MAT.stone, 0, 2.6, 0); b.cyl(1.1, 1.1, 0.1, 12, MAT.water, 0, 2.82, 0); b.sphere(0.4, MAT.ice, 0, 3.2, 0); return { b, door: [0, 4], slots: [], queue: null, steam: [[0, 1.2, 0, 4, 4]] }; },
  dStatue() { const b = new Builder(); b.block(2.6, 1.6, 2.6, MAT.stone, 0, 0, 0); b.block(2, 0.5, 2, MAT.concrete, 0, 1.6, 0); b.box(0.5, 1.3, 0.5, MAT.gold, -0.2, 2.7, 0, 0, 0, 0.3); b.box(0.5, 1.2, 0.5, MAT.gold, 0.3, 2.7, 0.2, 0, 0, -0.2); b.box(0.9, 1.3, 0.7, MAT.gold, 0.1, 3.9, 0, 0, 0.4); b.sphere(0.45, MAT.gold, 0.1, 4.9, 0.4); b.box(0.2, 0.12, 3.6, MAT.gold, -0.3, 2.15, 0.3); b.box(0.2, 0.12, 3.6, MAT.gold, 0.4, 2.15, 0.3); return { b, door: [0, 3], slots: [], queue: null }; },
  dKiosque() { const b = new Builder(); b.cyl(3.4, 3.6, 0.8, 8, MAT.stone, 0, 0.4, 0); for (let k = 0; k < 8; k++) { const a = (k / 8) * PI * 2; b.cyl(0.14, 0.14, 3, 6, MAT.white, Math.sin(a) * 3, 2.3, Math.cos(a) * 3); b.box(0.22, 0.22, 0.22, MAT.bulb, Math.sin(a + 0.39) * 3, 3.6, Math.cos(a + 0.39) * 3); } b.cone(4.2, 2.4, 8, MAT.teal, 0, 3.8, 0); b.cone(3, 1.2, 8, MAT.snow, 0, 5, 0); b.sphere(0.3, MAT.gold, 0, 6.5, 0); return { b, door: [0, 4], slots: [], queue: null }; },
  dArche() { const b = new Builder(); for (const s of [-1, 1]) { b.cyl(0.3, 0.4, 6, 8, MAT.steel, s * 4, 3, 0); flag(b, s * 4.8, 0, 7.4, s > 0 ? MAT.red : MAT.blue); } for (let k = 0; k <= 18; k++) { const a = PI * (k / 18); b.box(0.5, 0.5, 0.5, k % 2 ? MAT.bulb : MAT.neon, -Math.cos(a) * 4, 6 + Math.sin(a) * 2.2, 0); } return { b, door: [0, 2], slots: [], queue: null }; },
  dTour() { const b = new Builder(); b.block(4, 1, 4, MAT.stone, 0, 0, 0); b.block(3, 12, 3, MAT.cream, 0, 1, 0); for (const [x, z, ry] of [[0, 1.55, 0], [0, -1.55, PI], [1.55, 0, PI / 2], [-1.55, 0, -PI / 2]]) { b.cyl(1.1, 1.1, 0.15, 16, MAT.white, x, 11, z, ry === 0 || ry === PI ? PI / 2 : 0, 0, ry === PI / 2 || ry === -PI / 2 ? PI / 2 : 0); b.box(0.12, 0.8, 0.12, MAT.dark, x * 1.06, 11.3, z * 1.06); } b.cone(2.8, 4.4, 4, MAT.roof, 0, 13, 0, PI / 4); b.sphere(0.35, MAT.gold, 0, 17.6, 0); return { b, door: [0, 3], slots: [], queue: null }; },
});

/** Construit le modèle 3D d'un bâtiment. */
export function buildModel(type, level, variant = 0) {
  type = BUILDINGS[type]?.model || type;
  const fn = MODELS[type];
  const r = fn(level, variant);
  const group = r.b.build();
  group.userData.type = type;
  return { group, door: r.door, slots: r.slots || [], queue: r.queue, chimney: r.chimney || [], steam: r.steam || [], carSpots: r.carSpots || null };
}

/** Piquets « À vendre » pour une parcelle libre. */
export function buildPlotMarker(type) {
  type = BUILDINGS[type]?.model || type;
  const size = { billetterie: [8, 6], bar: [12, 12], toilettes: [7, 6], location: [11, 8], restaurant: [16, 15], ecole: [11, 9], secours: [9, 7], chalet: [9, 8], hotel: [26, 13], spa: [13, 14], parking: [28, 24], restoAlt: [16, 15], igloo: [9, 9] }[type] || [10, 8];
  const [w, d] = size;
  const cb = new ColorBuilder();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cb.box(0.18, 1.2, 0.18, '#c9925c', (sx * w) / 2, 0.6, (sz * d) / 2);
    cb.box(0.2, 0.25, 0.2, '#f08a24', (sx * w) / 2, 1.25, (sz * d) / 2);
  }
  for (const sz of [-1, 1]) cb.box(w, 0.05, 0.05, '#f08a24', 0, 0.95, (sz * d) / 2);
  for (const sx of [-1, 1]) cb.box(0.05, 0.05, d, '#f08a24', (sx * w) / 2, 0.95, 0);
  cb.box(0.15, 2.2, 0.15, '#5a3720', 0, 1.1, d / 2 + 0.6);
  const grp = new THREE.Group();
  if (!saleMat) {
    saleMat = makeSign('À VENDRE', { w: 2.6, h: 0.9, bg: '#f2c230', fg: '#3a2a10', border: '#3a2a10' }).material;
    const f = new THREE.PlaneGeometry(2.6, 0.9).translate(0, 0, 0.1);
    const k = new THREE.PlaneGeometry(2.6, 0.9).rotateY(PI).translate(0, 0, -0.1);
    saleGeo = mergeGeometries([f, k]);
    stakeMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
    padMat = new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.1, depthWrite: false });
  }
  grp.add(new THREE.Mesh(cb.build(), stakeMat));
  const sign = new THREE.Mesh(saleGeo, saleMat);
  sign.position.set(0, 2.0, d / 2 + 0.6);
  grp.add(sign);
  // surface cliquable / survolable de la parcelle
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), padMat);
  pad.position.y = 0.25;
  grp.add(pad);
  return grp;
}

let saleMat = null, saleGeo = null, stakeMat = null, padMat = null;

export const BUILDING_DECOR = { lamp, snowman, flag, deckChair, parasol };
