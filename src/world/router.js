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

/**
 * Toutes les descentes possibles depuis un point.
 * Renvoie { each(fn), cell(x,z), path(k), reach(k), drop(k), flat(k), X, Z, C }.
 * @param maxClimb montée cumulée tolérée (petites bosses)
 */
export function floodRun(sx, sz, inside, extra = () => 0, { grade = 0.75, stiff = 4, maxClimb = 7, cliff = 1.25 } = {}) {
  const Z0 = zMin() + 6, X0 = -HALF + 6;
  const W = Math.floor((HALF * 2 - 12) / C), D = Math.floor((48 - Z0) / C) + 1;
  const n = W * D;
  const h = new Float32Array(n).fill(NaN), ex = new Float32Array(n), climb = new Float32Array(n), flat = new Float32Array(n);
  const dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
  const X = (k) => X0 + (k % W) * C, Z = (k) => Z0 + Math.floor(k / W) * C;
  const look = (k) => { if (Number.isNaN(h[k])) { const x = X(k), z = Z(k); h[k] = heightAt(x, z); ex[k] = inside(x, z) ? extra(x, z) : -1; } return h[k]; };
  const heap = [];
  const push = (c, k) => { let i = heap.push([c, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= c) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop(), len = heap.length;
    if (len) {
      heap[0] = last;
      for (let i = 0; ;) {
        let m = i; const l = 2 * i + 1, r = l + 1;
        if (l < len && heap[l][0] < heap[m][0]) m = l;
        if (r < len && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m;
      }
    }
    return top;
  };
  const clampi = (v, m) => Math.max(0, Math.min(m, v));
  const cell = (x, z) => clampi(Math.round((z - Z0) / C), D - 1) * W + clampi(Math.round((x - X0) / C), W - 1);
  const s = cell(sx, sz);
  dist[s] = 0;
  look(s);
  h[s] = Math.max(h[s], heightAt(sx, sz));
  push(0, s);
  while (heap.length) {
    const [c, k] = pop();
    if (c > dist[k]) continue;
    const i = k % W, j = Math.floor(k / W), a = look(k);
    for (const [di, dj, L] of STEPS) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= W || jj >= D) continue;
      const q = jj * W + ii, dy = look(q) - a;
      if (ex[q] < 0) continue;
      const up = climb[k] + Math.max(0, dy);
      if (up > maxClimb || h[q] > h[s] + 1 || -dy > L * cliff) continue; // ni montée, ni falaise
      const w = L * (1 + ex[q]) + Math.max(0, dy) * 40 + Math.max(0, -dy / L - grade) * L * stiff;
      if (c + w < dist[q]) {
        dist[q] = c + w;
        prev[q] = k;
        climb[q] = up;
        flat[q] = flat[k] + L;
        push(c + w, q);
      }
    }
  }
  return {
    X, Z, C, cell, y0: h[s], start: s, dist,
    reach: (k) => dist[k] < Infinity,
    drop: (k) => h[s] - h[k],
    flat: (k) => flat[k],
    path: (k) => { const out = []; for (let q = k; q >= 0; q = prev[q]) out.push([X(q), Z(q)]); return out.reverse(); },
    each: (fn) => { for (let k = 0; k < n; k++) if (dist[k] < Infinity) fn(k, X(k), Z(k)); },
  };
}

/** cases d'où une arrivée reste atteignable (le reste est un cul-de-sac) ; même grille que floodRun */
export function escapes(inside, goal) {
  const Z0 = zMin() + 6, X0 = -HALF + 6;
  const W = Math.floor((HALF * 2 - 12) / C), D = Math.floor((48 - Z0) / C) + 1, n = W * D;
  const h = new Float32Array(n), ok = new Uint8Array(n), st = [];
  for (let k = 0; k < n; k++) {
    const x = X0 + (k % W) * C, z = Z0 + Math.floor(k / W) * C;
    h[k] = inside(x, z) ? heightAt(x, z) : -1e9;
    if (h[k] > -1e8 && goal(x, z)) { ok[k] = 1; st.push(k); }
  }
  while (st.length) {
    const k = st.pop(), i = k % W, j = Math.floor(k / W);
    for (const [di, dj] of STEPS) {
      const a = i - di, b = j - dj;
      if (a < 0 || b < 0 || a >= W || b >= D) continue;
      const q = b * W + a;
      if (ok[q] || h[q] < -1e8 || h[k] - h[q] > 1.1 || h[q] - h[k] > Math.hypot(di, dj) * C * 1.25) continue;
      ok[q] = 1;
      st.push(q);
    }
  }
  return ok;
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
