import * as THREE from 'three';
import { heightAt } from './terrain.js';

/** Polyligne 3D paramétrée par la distance. */
export class Polyline {
  constructor(points) {
    this.pts = points;
    this.cum = [0];
    for (let i = 1; i < points.length; i++) this.cum.push(this.cum[i - 1] + points[i].distanceTo(points[i - 1]));
    this.length = this.cum[this.cum.length - 1];
  }

  _seg(d) {
    const c = this.cum;
    if (d <= 0) return 0;
    if (d >= this.length) return c.length - 2;
    let lo = 0, hi = c.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (c[m] <= d) lo = m;
      else hi = m;
    }
    return lo;
  }

  pointAt(d, out = new THREE.Vector3()) {
    const i = this._seg(d);
    const a = this.pts[i];
    const b = this.pts[i + 1];
    const L = this.cum[i + 1] - this.cum[i];
    const t = L > 0 ? Math.min(1, Math.max(0, (d - this.cum[i]) / L)) : 0;
    return out.copy(a).lerp(b, t);
  }

  dirAt(d, out = new THREE.Vector3()) {
    const i = this._seg(d);
    return out.subVectors(this.pts[i + 1], this.pts[i]).normalize();
  }
}

/** Chemin de piste échantillonné sur le terrain. */
export class GroundPath {
  constructor(ctrl, step = 1.6) {
    const curve = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const flatLen = curve.getLength();
    const n = Math.max(8, Math.ceil(flatLen / step));
    this.n = n + 1;
    this.x = new Float32Array(this.n);
    this.z = new Float32Array(this.n);
    this.y = new Float32Array(this.n);
    this.tx = new Float32Array(this.n);
    this.tz = new Float32Array(this.n);
    this.cum = new Float32Array(this.n);
    const p = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      curve.getPointAt(i / n, p);
      this.x[i] = p.x;
      this.z[i] = p.z;
      this.y[i] = heightAt(p.x, p.z);
    }
    for (let i = 0; i < this.n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(this.n - 1, i + 1);
      let dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a];
      const l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
      if (i > 0) {
        const ddx = this.x[i] - this.x[i - 1], ddz = this.z[i] - this.z[i - 1], ddy = this.y[i] - this.y[i - 1];
        this.cum[i] = this.cum[i - 1] + Math.sqrt(ddx * ddx + ddz * ddz + ddy * ddy);
      }
    }
    this.length = this.cum[this.n - 1];
    this.drop = this.y[0] - this.y[this.n - 1];
  }

  _idx(d) {
    const c = this.cum;
    if (d <= 0) return [0, 0];
    if (d >= this.length) return [this.n - 2, 1];
    let lo = 0, hi = this.n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (c[m] <= d) lo = m;
      else hi = m;
    }
    return [lo, (d - c[lo]) / (c[lo + 1] - c[lo] || 1)];
  }

  /** position à la distance d, décalée latéralement de off (gauche +) */
  sample(d, off, out) {
    const [i, t] = this._idx(d);
    const x = this.x[i] + (this.x[i + 1] - this.x[i]) * t;
    const z = this.z[i] + (this.z[i + 1] - this.z[i]) * t;
    const tx = this.tx[i] + (this.tx[i + 1] - this.tx[i]) * t;
    const tz = this.tz[i] + (this.tz[i + 1] - this.tz[i]) * t;
    // latéral = (-tz, tx)
    const px = x - tz * off;
    const pz = z + tx * off;
    out.set(px, heightAt(px, pz), pz);
    return out;
  }

  /** pente locale (descente / distance) autour de d */
  gradeAt(d) {
    const [i] = this._idx(d);
    const j = Math.min(this.n - 1, i + 3);
    const run = this.cum[j] - this.cum[i] || 1;
    return (this.y[i] - this.y[j]) / run;
  }

  /** distance le long du chemin du point le plus proche */
  nearest(x, z) {
    let best = Infinity, bi = 0;
    for (let i = 0; i < this.n; i++) {
      const dx = this.x[i] - x, dz = this.z[i] - z, d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    return { d: this.cum[bi], dist: Math.sqrt(best), i: bi };
  }

  distanceTo(x, z) {
    let best = Infinity;
    for (let i = 0; i < this.n; i += 2) {
      const dx = this.x[i] - x, dz = this.z[i] - z;
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
}

/**
 * Ruban posé sur le relief (pistes, rues…). Les triangles sont ordonnés du début
 * à la fin du chemin, ce qui permet de « dérouler » avec setDrawRange.
 */
export function ribbonGeometry(path, width, { across = 6, yOff = 0.22, vScale = 0.08 } = {}) {
  const n = path.n;
  const cols = across + 1;
  const pos = new Float32Array(n * cols * 3);
  const uv = new Float32Array(n * cols * 2);
  for (let i = 0; i < n; i++) {
    const x = path.x[i], z = path.z[i];
    const lx = -path.tz[i], lz = path.tx[i];
    for (let k = 0; k < cols; k++) {
      const u = k / across;
      const off = (u - 0.5) * width;
      const px = x + lx * off;
      const pz = z + lz * off;
      const idx = (i * cols + k) * 3;
      pos[idx] = px;
      pos[idx + 1] = heightAt(px, pz) + yOff;
      pos[idx + 2] = pz;
      uv[(i * cols + k) * 2] = u;
      uv[(i * cols + k) * 2 + 1] = path.cum[i] * vScale;
    }
  }
  const index = [];
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < across; k++) {
      const a = i * cols + k;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // corrige l'orientation si nécessaire (normales vers le haut)
  const nrm = g.attributes.normal;
  if (nrm.getY(0) < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) {
      const t = ix[i + 1];
      ix[i + 1] = ix[i + 2];
      ix[i + 2] = t;
    }
    g.computeVertexNormals();
  }
  g.userData.trisPerRow = across * 2 * 3;
  return g;
}
