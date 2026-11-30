import { heightAt, HALF, zMin, CELL } from './terrain.js';

const C = CELL + 1; // pas de la grille (6 unités)
const STEPS = [];
for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
  const a = Math.abs(di), b = Math.abs(dj);
  if (a + b === 1 || (a === 1 && b === 1) || a + b === 3) STEPS.push([di, dj, Math.hypot(di, dj) * C]);
}

/**
 * Trouve une belle descente (plus court chemin qui évite de monter).
 * @param goal (x,z)=>bool  arrivée
 * @param inside (x,z)=>bool  zone permise
 * @param extra (x,z)=>number  malus local (≥ 0)
 * @param grade pente visée ; au-delà, le tracé préfère zigzaguer (d'autant plus que stiff est grand)
 */
export function findRun(sx, sz, goal, inside, extra = () => 0, { grade = 0.75, stiff = 4 } = {}) {
  const Z0 = zMin() + 6, X0 = -HALF + 6;
  const W = Math.floor((HALF * 2 - 12) / C), D = Math.floor((48 - Z0) / C) + 1;
  const n = W * D;
  const h = new Float32Array(n).fill(NaN), ex = new Float32Array(n);
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const X = (k) => X0 + (k % W) * C, Z = (k) => Z0 + Math.floor(k / W) * C;
  const look = (k) => {
    if (Number.isNaN(h[k])) {
      const x = X(k), z = Z(k);
      h[k] = heightAt(x, z);
      ex[k] = inside(x, z) ? extra(x, z) : -1;
    }
    return h[k];
  };
  // tas binaire
  const hk = [], hc = [];
  const push = (c, k) => {
    let i = hk.length;
    hk.push(k); hc.push(c);
    while (i) {
      const p = (i - 1) >> 1;
      if (hc[p] <= c) break;
      hk[i] = hk[p]; hc[i] = hc[p];
      i = p;
    }
    hk[i] = k; hc[i] = c;
  };
  const pop = () => {
    const k = hk[0], c = hc[0], lk = hk.pop(), lc = hc.pop();
    const len = hk.length;
    if (len) {
      let i = 0;
      for (;;) {
        let m = 2 * i + 1;
        if (m >= len) break;
        if (m + 1 < len && hc[m + 1] < hc[m]) m++;
        if (hc[m] >= lc) break;
        hk[i] = hk[m]; hc[i] = hc[m];
        i = m;
      }
      hk[i] = lk; hc[i] = lc;
    }
    return [c, k];
  };
  const clampi = (v, m) => Math.max(0, Math.min(m, v));
  const s = clampi(Math.round((sz - Z0) / C), D - 1) * W + clampi(Math.round((sx - X0) / C), W - 1);
  dist[s] = 0;
  push(0, s);
  while (hk.length) {
    const [c, k] = pop();
    if (c > dist[k]) continue;
    const i = k % W, j = Math.floor(k / W);
    if (goal(X(k), Z(k))) {
      const out = [];
      for (let q = k; q >= 0; q = prev[q]) out.push([X(q), Z(q)]);
      return out.reverse();
    }
    const a = look(k);
    for (const [di, dj, L] of STEPS) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= W || jj >= D) continue;
      const q = jj * W + ii;
      const dy = look(q) - a;
      if (ex[q] < 0) continue;
      const w = L * (1 + ex[q]) + Math.max(0, dy) * 70 + Math.max(0, -dy / L - grade) * L * stiff;
      if (c + w < dist[q]) {
        dist[q] = c + w;
        prev[q] = k;
        push(c + w, q);
      }
    }
  }
  return null;
}

/** adoucit et rééchantillonne un tracé [x, z] */
export function smoothRun(src, gap = 11, passes = 4) {
  let pts = src;
  for (let it = 0; it < passes; it++) pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : [(pts[i - 1][0] + p[0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + p[1] * 2 + pts[i + 1][1]) / 4]));
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc >= gap && i < pts.length - 1) { out.push(pts[i]); acc = 0; }
  }
  if (out.length > 2 && acc < 4) out.pop();
  out.push(pts[pts.length - 1]);
  return out;
}
