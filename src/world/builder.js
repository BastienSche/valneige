import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAT } from './materials.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

const GEO_CACHE = new Map();
function cached(key, make) {
  let g = GEO_CACHE.get(key);
  if (!g) {
    g = make();
    GEO_CACHE.set(key, g);
  }
  return g;
}

export function prismGeometry(w, d, h) {
  // prisme triangulaire : base w (x) × d (z), faîte à hauteur h le long de x
  const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
  const v = [
    // pignons
    x0, 0, z1, x0, h, 0, x0, 0, z0,
    x1, 0, z0, x1, h, 0, x1, 0, z1,
    // pans
    x0, 0, z1, x1, 0, z1, x1, h, 0,
    x0, 0, z1, x1, h, 0, x0, h, 0,
    x1, 0, z0, x0, 0, z0, x0, h, 0,
    x1, 0, z0, x0, h, 0, x1, h, 0,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Assemble un modèle low-poly à partir de primitives, puis fusionne par matériau
 * (1 draw call par matériau et par modèle).
 */
export class Builder {
  constructor() {
    this.byMat = new Map();
    this.extra = [];
  }

  add(geo, mat, t = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    _e.set(t.rx || 0, t.ry || 0, t.rz || 0, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(t.x || 0, t.y || 0, t.z || 0), _q, _s.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1));
    g.applyMatrix4(_m);
    if (!this.byMat.has(mat)) this.byMat.set(mat, []);
    this.byMat.get(mat).push(g);
    return this;
  }

  box(w, h, d, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    return this.add(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), mat, { x, y, z, rx, ry, rz, sx: w, sy: h, sz: d });
  }

  /** boîte posée au sol (y = base) */
  block(w, h, d, mat, x = 0, y = 0, z = 0, ry = 0) {
    return this.box(w, h, d, mat, x, y + h / 2, z, ry);
  }

  cyl(rt, rb, h, seg, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = cached(`cyl${rt}_${rb}_${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
    return this.add(g, mat, { x, y, z, rx, ry, rz, sy: h });
  }

  cone(r, h, seg, mat, x = 0, y = 0, z = 0, ry = 0) {
    const g = cached(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg));
    return this.add(g, mat, { x, y: y + h / 2, z, ry, sx: r, sy: h, sz: r });
  }

  sphere(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, detail = 1) {
    const g = cached(`ico${detail}`, () => new THREE.IcosahedronGeometry(1, detail));
    return this.add(g, mat, { x, y, z, sx: r * sx, sy: r * sy, sz: r * sz });
  }

  dome(r, mat, x = 0, y = 0, z = 0, seg = 10) {
    const g = cached(`dome${seg}`, () => new THREE.SphereGeometry(1, seg, Math.ceil(seg / 2), 0, Math.PI * 2, 0, Math.PI / 2));
    return this.add(g, mat, { x, y, z, sx: r, sy: r, sz: r });
  }

  /** Toit à deux pans (faîte le long de x). y = hauteur de l'égout. */
  gableRoof(w, d, h, mat, x = 0, y = 0, z = 0, { ry = 0, overhang = 0.7, thick = 0.35, snow = true, gable = MAT.wood } = {}) {
    const half = d / 2;
    const a = Math.atan2(h, half);
    const run = half + overhang;
    const L = run / Math.cos(a);
    const yE = -h * (overhang / half);
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const P = (lx, ly, lz) => ({ x: x + lx * cs + lz * sn, y: y + ly, z: z - lx * sn + lz * cs });
    for (const side of [1, -1]) {
      const cz = (side * run) / 2;
      const cy = (h + yE) / 2;
      const p = P(0, cy, cz);
      this.add(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), mat, { ...p, rx: side * a, ry, sx: w + overhang * 2, sy: thick, sz: L });
      if (snow) {
        const ny = Math.cos(a), nz = Math.sin(a) * side;
        const off = thick / 2 + 0.12;
        const ps = P(0, cy + ny * off, cz + nz * off);
        this.add(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), MAT.snow, { ...ps, rx: side * a, ry, sx: w + overhang * 2 - 0.3, sy: 0.28, sz: L - 0.25 });
      }
    }
    if (gable) this.add(prismGeometry(w, d, h), gable, { ...P(0, 0, 0), ry });
    return this;
  }

  /** fenêtre avec cadre et volets ; face = direction normale (rotation y) */
  window(x, y, z, ry, w = 1.2, h = 1.3, shutter = null) {
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const P = (lx, lz) => ({ x: x + lx * cs + lz * sn, z: z - lx * sn + lz * cs });
    let p = P(0, 0.02);
    this.box(w + 0.3, h + 0.3, 0.16, MAT.woodDark, p.x, y, p.z, ry);
    p = P(0, 0.1);
    this.box(w, h, 0.1, MAT.glass, p.x, y, p.z, ry);
    p = P(0, 0.17);
    this.box(0.1, h, 0.06, MAT.woodDark, p.x, y, p.z, ry);
    if (shutter) {
      for (const s of [-1, 1]) {
        const q = P(s * (w / 2 + 0.38), 0.08);
        this.box(0.5, h + 0.1, 0.1, shutter, q.x, y, q.z, ry);
      }
    }
    return this;
  }

  addObject(o) {
    this.extra.push(o);
    return this;
  }

  build({ shadow = true } = {}) {
    const grp = new THREE.Group();
    for (const [mat, geos] of this.byMat) {
      const merged = mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      grp.add(mesh);
      for (const g of geos) g.dispose();
    }
    for (const o of this.extra) grp.add(o);
    return grp;
  }
}

/** Fusionne en une seule géométrie avec couleurs par sommet (pour InstancedMesh). */
export class ColorBuilder {
  constructor() {
    this.parts = [];
  }

  add(geo, color, t = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    _e.set(t.rx || 0, t.ry || 0, t.rz || 0, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(t.x || 0, t.y || 0, t.z || 0), _q, _s.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1));
    g.applyMatrix4(_m);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    return this;
  }

  box(w, h, d, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { x, y, z, rx, ry, rz });
  }

  cyl(rt, rb, h, seg, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, { x, y, z, rx, ry, rz });
  }

  build() {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    g.computeBoundingSphere();
    return g;
  }
}
