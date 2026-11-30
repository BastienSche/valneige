// Chemins du village : chaque établissement est relié tout seul à la rue la plus proche.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS, DISTRICTS, STREET_Z, GAPS_X, SNOW_Z, footBox } from '../config.js';
import { GroundPath, ribbonGeometry } from './paths.js';
import { Builder } from './builder.js';
import { MAT } from './materials.js';
import { heightAt } from './terrain.js';

const X0 = -262, Z0 = 41, C = 2, NX = 244, NZ = 122; // grille de 2 m
const N = NX * NZ;
const cx = (i) => X0 + (i + 0.5) * C, cz = (j) => Z0 + (j + 0.5) * C;
const STEP = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];

/** simplifie une ligne brisée (Douglas-Peucker) */
function simplify(p, eps) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  let k = 0, m = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((p[i][0] - a[0]) * dz - (p[i][1] - a[1]) * dx) / l; if (d > m) { m = d; k = i; } }
  return m < eps ? [a, b] : [...simplify(p.slice(0, k + 1), eps).slice(0, -1), ...simplify(p.slice(k), eps)];
}

export class Ways {
  constructor(world) {
    this.world = world;
    this.links = {}; // id du bâtiment -> { pts de la porte à la rue, width }
    this.cost = new Float32Array(N);
    this.dist = new Float64Array(N); // double : sinon les arrondis écartent de bons trajets
    this.prev = new Int32Array(N);
    this.group = new THREE.Group();
    world.scene.add(this.group);
    this.mats = {};
    for (const [k, m, col, o] of [['path', MAT.path, '#e0cfae', 5], ['edge', MAT.path, '#a3927a', 3], ['road', MAT.asphalt, null, 4]]) {
      const c = m.clone();
      if (col) c.color.set(col);
      c.polygonOffset = true;
      c.polygonOffsetFactor = -o;
      c.polygonOffsetUnits = -o * 2;
      this.mats[k] = c;
    }
  }

  _cell(x, z) {
    const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C);
    return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i;
  }
  _rect(x0, z0, x1, z1, fn) {
    const i0 = Math.max(0, Math.floor((x0 - X0) / C)), i1 = Math.min(NX - 1, Math.floor((x1 - X0) / C));
    const j0 = Math.max(0, Math.floor((z0 - Z0) / C)), j1 = Math.min(NZ - 1, Math.floor((z1 - Z0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (cx(i) >= x0 && cx(i) <= x1 && cz(j) >= z0 && cz(j) <= z1) fn(j * NX + i);
  }

  /** carte des distances à la rue ; ignore : bâtiment en cours de déplacement */
  map(game, ignore = null) {
    const { cost, dist, prev } = this;
    cost.fill(Infinity);
    for (const [a, b, c, d] of game.townRects()) this._rect(a, b, c, d, (k) => { cost[k] = 1; });
    const boxes = [];
    for (const id in game.state.plots) {
      const e = this.world.plots[id];
      if (!e || e.plot.mountain || id === ignore) continue;
      const F = footBox(e.type, e.rot);
      boxes.push([e, e.pos.x + F[0], e.pos.z + F[2], e.pos.x + F[1], e.pos.z + F[3]]);
    }
    for (const [, a, b, c, d] of boxes) this._rect(a - 2.4, b - 2.4, c + 2.4, d + 2.4, (k) => { if (cost[k] < 2) cost[k] = 2; });
    for (const [, a, b, c, d] of boxes) this._rect(a - 0.4, b - 0.4, c + 0.4, d + 0.4, (k) => { cost[k] = Infinity; });
    for (const b of boxes) for (const [x, z] of this._front(b[0].type, b[0].door.x, b[0].door.z, b[0].pos.x, b[0].pos.z, b[0].rot)) this._rect(x - 1.5, z - 1.5, x + 1.5, z + 1.5, (k) => { if (cost[k] === Infinity) cost[k] = 1.5; });
    // rues : tout part de là
    dist.fill(Infinity);
    prev.fill(-1);
    const heap = [];
    const push = (k, d) => {
      let i = heap.push([d, k]) - 1;
      while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let m = i; const l = 2 * i + 1, r = l + 1;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top;
    };
    const src = (x0, z0, x1, z1) => this._rect(x0, z0, x1, z1, (k) => { if (dist[k] !== 0) { dist[k] = 0; cost[k] = Math.min(cost[k], 1); push(k, 0); } });
    src(-103, STREET_Z - 4.8, 200, STREET_Z + 4.8);
    for (const g of GAPS_X) src(g - 1.6, SNOW_Z, g + 1.6, STREET_Z);
    src(125, STREET_Z, 131, 90);
    for (const id in DISTRICTS) if (game.state.districts[id]) for (const [x0, z0, x1, z1] of DISTRICTS[id].streets) { const w = Math.hypot(x1 - x0, z1 - z0) > 70 ? 3 : 1.8; src(x0 - w, z0 - w, x1 + w, z1 + w); }
    while (heap.length) {
      const [d, k] = pop();
      if (d > dist[k]) continue;
      const i = k % NX, j = (k / NX) | 0;
      for (const [di, dj, w] of STEP) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
        const q = b * NX + a;
        if (cost[q] === Infinity) continue;
        if (di && dj && (cost[j * NX + a] === Infinity || cost[b * NX + i] === Infinity)) continue; // pas de coin coupé
        // tout droit de préférence
        const pk = prev[k], turn = pk >= 0 && (i - (pk % NX) !== di || j - ((pk / NX) | 0) !== dj) ? 0.35 : 0;
        const nd = d + w * cost[q] + turn;
        if (nd < dist[q] - 1e-4) { dist[q] = nd; prev[q] = k; push(q, nd); }
      }
    }
  }

  /** de la porte au bord de l'emprise */
  _front(type, dx, dz, x, z, rot) {
    const F = footBox(type, rot), sx = Math.round(Math.sin(rot)), sz = Math.round(Math.cos(rot));
    const edge = sx ? Math.abs(sx > 0 ? x + F[1] - dx : dx - x - F[0]) : Math.abs(sz > 0 ? z + F[3] - dz : dz - z - F[2]);
    const out = [];
    for (let d = 0; d <= edge + 1.6; d += 1) out.push([dx + sx * d, dz + sz * d]);
    return out;
  }

  /** ligne de la porte à la rue, ou null ; used : s'arrête en rejoignant un autre chemin */
  trace(type, dx, dz, x, z, rot, used = null) {
    const f = this._front(type, dx, dz, x, z, rot);
    let k = -1;
    for (let i = f.length - 1; i >= 0 && k < 0; i--) { const c = this._cell(...f[i]); if (c >= 0 && this.dist[c] < Infinity) { k = c; f.length = i + 1; } }
    if (k < 0) {
      // coincé entre des voisins : tout droit jusqu'à la rue si la porte y fait face
      const sx = Math.round(Math.sin(rot)), sz = Math.round(Math.cos(rot));
      for (let d = 1; d < 44; d++) { const c = this._cell(dx + sx * d, dz + sz * d); if (c >= 0 && this.dist[c] === 0) return { pts: [[dx, dz], [dx + sx * (d + 0.5), dz + sz * (d + 0.5)]], cells: [], joined: false }; }
      return null;
    }
    const pts = [f[0], f[f.length - 1]], cells = [];
    let stop = false;
    for (; k >= 0; k = this.prev[k]) {
      pts.push([cx(k % NX), cz((k / NX) | 0)]);
      if (used?.has(k)) { stop = true; break; }
      cells.push(k);
      if (this.dist[k] === 0) break;
    }
    const head = pts.slice(0, 2);
    const line = simplify(pts.slice(1), 1.1);
    const out = [head[0], ...line].filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.6);
    return { pts: out.length > 1 ? out : null, cells, joined: stop };
  }

  /** recalcule tous les chemins ; fresh : bâtiment dont le chemin se déroule sous les yeux */
  rebuild(game, fresh = null) {
    this.map(game);
    const list = [];
    for (const id in game.state.plots) {
      const e = this.world.plots[id];
      if (!e?.group || e.plot.mountain || BUILDINGS[e.type].kind === 'deco') continue;
      const c = this._cell(e.door.x, e.door.z);
      list.push([c >= 0 ? this.dist[c] : 1e9, id, e]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const used = new Set(), geos = { edge: [], path: [], road: [] };
    const lamps = new Builder();
    let nl = 0;
    this.links = {};
    this.cells = used;
    this._grow = null;
    this.group.traverse((o) => o.geometry?.dispose());
    this.group.clear();
    for (const [, id, e] of list) {
      const full = this.trace(e.type, e.door.x, e.door.z, e.pos.x, e.pos.z, e.rot);
      if (!full?.pts) continue;
      this.links[id] = { pts: full.pts, x: e.door.x, z: e.door.z };
      const t = this.trace(e.type, e.door.x, e.door.z, e.pos.x, e.pos.z, e.rot, used);
      for (const k of t.cells) used.add(k);
      if (!t.pts) continue;
      const park = e.type === 'parking';
      const path = new GroundPath(t.pts.length < 3 ? [t.pts[0], [(t.pts[0][0] + t.pts[1][0]) / 2, (t.pts[0][1] + t.pts[1][1]) / 2], t.pts[1]] : t.pts, 1.4);
      const g = ribbonGeometry(path, park ? 5.4 : 2.3, { across: 2, yOff: 0.12 });
      const eg = park ? null : ribbonGeometry(path, 3.1, { across: 2, yOff: 0.09 });
      // lanternes le long des grands chemins
      if (!park && path.length > 18) for (let d = 9; d < path.length - 6; d += 17) {
        const [i] = path._idx(d), x = path.x[i] - path.tz[i] * 2, z = path.z[i] + path.tx[i] * 2, c = this._cell(x, z);
        if (c < 0 || this.cost[c] === Infinity || this.dist[c] === 0) continue;
        const y = heightAt(x, z);
        lamps.cyl(0.08, 0.1, 2.6, 5, MAT.dark, x, y + 1.3, z);
        lamps.box(0.42, 0.5, 0.42, MAT.bulb, x, y + 2.75, z);
        lamps.cone(0.44, 0.32, 4, MAT.dark, x, y + 3.1, z, Math.PI / 4);
        nl++;
      }
      if (id === fresh) {
        const ms = [this._mesh(g, park ? 'road' : 'path')];
        if (eg) ms.push(this._mesh(eg, 'edge'));
        for (const m of ms) m.geometry.setDrawRange(0, 0);
        this._grow = { ms, t: 0, path, n: g.index.count };
      } else { geos[park ? 'road' : 'path'].push(g); if (eg) geos.edge.push(eg); }
    }
    for (const k in geos) if (geos[k].length) { this._mesh(geos[k].length > 1 ? mergeGeometries(geos[k], false) : geos[k][0], k); if (geos[k].length > 1) geos[k].forEach((g) => g.dispose()); }
    if (nl) this.group.add(lamps.build());
  }

  _mesh(geo, kind) {
    const m = new THREE.Mesh(geo, this.mats[kind]);
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  /** le nouveau chemin se déroule de la rue à la porte */
  update(dt) {
    const G = this._grow;
    if (!G) return;
    const was = G.t;
    G.t = Math.min(1, G.t + dt / Math.max(0.7, G.path.length / 34));
    const from = Math.floor(((1 - G.t) * G.n) / 6) * 6;
    for (const m of G.ms) m.geometry.setDrawRange(from, G.n - from);
    if (Math.floor(was * 14) !== Math.floor(G.t * 14)) {
      const [i] = G.path._idx((1 - G.t) * G.path.length);
      this.world.fx.puff(G.path.x[i], G.path.y[i] + 0.3, G.path.z[i], 5, 0.8, 2.4);
    }
    if (G.t >= 1) { for (const m of G.ms) m.geometry.setDrawRange(0, Infinity); this._grow = null; }
  }

  /** chemin du bâtiment dont la porte est en (x, z) */
  at(x, z, r = 5) {
    let best = null, bd = r * r;
    for (const id in this.links) { const l = this.links[id], d = (l.x - x) ** 2 + (l.z - z) ** 2; if (d < bd) { bd = d; best = l; } }
    return best;
  }
}
