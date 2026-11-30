// Routes du village : toutes pareilles, droites, et chaque établissement est relié tout seul à la plus proche.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS, DISTRICTS, STREET_Z, GAPS_X, SNOW_Z, THEME, footBox } from '../config.js';
import { GroundPath, ribbonGeometry } from './paths.js';
import { Builder } from './builder.js';
import { MAT } from './materials.js';
import { heightAt } from './terrain.js';

const X0 = -262, Z0 = 41, C = 2, NX = 244, NZ = 122; // grille de 2 m
const N = NX * NZ;
const TURN = 7; // un virage coûte autant que 14 m : les routes vont droit
export const ROAD_W = 3.8;
const DI = [1, 0, -1, 0], DJ = [0, 1, 0, -1];
const cx = (k) => X0 + ((k % NX) + 0.5) * C, cz = (k) => Z0 + (((k / NX) | 0) + 0.5) * C;

// une seule apparence pour toutes les routes
const mats = {};
for (const [k, col, o] of [['edge', '#9c8b70', 2], ['road', '#dccbaa', 5]]) {
  const m = MAT.path.clone();
  m.color.set(col);
  m.polygonOffset = true;
  m.polygonOffsetFactor = -o;
  m.polygonOffsetUnits = -o * 2;
  mats[k] = m;
}

/** couleur des routes du monde */
export function themeRoads() { if (THEME.road) { mats.road.color.set(THEME.road[0]); mats.edge.color.set(THEME.road[1]); } }

/** points d'une ligne droite par morceaux, virages arrondis */
function rounded(p, r = 2.4) {
  const q = p.filter((a, i) => i === 0 || i === p.length - 1 || Math.abs((a[0] - p[i - 1][0]) * (p[i + 1][1] - a[1]) - (a[1] - p[i - 1][1]) * (p[i + 1][0] - a[0])) > 0.01);
  const out = [];
  const line = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 5)); for (let i = 0; i < n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); };
  let from = q[0];
  for (let i = 1; i < q.length - 1; i++) {
    const a = q[i - 1], c = q[i], b = q[i + 1];
    const la = Math.hypot(c[0] - a[0], c[1] - a[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]), d = Math.min(r, la * 0.45, lb * 0.45);
    const p1 = [c[0] - ((c[0] - a[0]) / la) * d, c[1] - ((c[1] - a[1]) / la) * d], p3 = [c[0] + ((b[0] - c[0]) / lb) * d, c[1] + ((b[1] - c[1]) / lb) * d];
    line(from, p1);
    out.push(p1, [(p1[0] + 2 * c[0] + p3[0]) / 4, (p1[1] + 2 * c[1] + p3[1]) / 4]);
    from = p3;
  }
  line(from, q[q.length - 1]);
  out.push(q[q.length - 1]);
  return out;
}

/** surface et bordure d'une route */
export function roadGeometries(pts, width) {
  const path = new GroundPath(pts.length < 3 ? [pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pts[1]] : pts, 1.6);
  return { path, road: ribbonGeometry(path, width, { across: 3, yOff: 0.12 }), edge: ribbonGeometry(path, width + 0.9, { across: 3, yOff: 0.09 }) };
}
export function roadMesh(geo, kind) {
  const m = new THREE.Mesh(geo, mats[kind]);
  m.receiveShadow = true;
  return m;
}

export class Ways {
  constructor(world) {
    this.world = world;
    this.links = {}; // id du bâtiment -> { pts de la porte à la rue, x, z }
    this.cost = new Float32Array(N);
    this.dist = new Float64Array(N * 4); // double : sinon les arrondis écartent de bons trajets
    this.prev = new Int32Array(N * 4);
    this.group = new THREE.Group();
    world.scene.add(this.group);
  }

  _cell(x, z) {
    const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C);
    return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i;
  }
  _rect(x0, z0, x1, z1, fn) {
    const i0 = Math.max(0, Math.floor((x0 - X0) / C)), i1 = Math.min(NX - 1, Math.floor((x1 - X0) / C));
    const j0 = Math.max(0, Math.floor((z0 - Z0) / C)), j1 = Math.min(NZ - 1, Math.floor((z1 - Z0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * NX + i; if (cx(k) >= x0 && cx(k) <= x1 && cz(k) >= z0 && cz(k) <= z1) fn(k); }
  }
  /** est-on déjà sur une route ? */
  onRoad(k) { return this.dist[k * 4] === 0; }
  best(k) { const d = this.dist; return Math.min(d[k * 4], d[k * 4 + 1], d[k * 4 + 2], d[k * 4 + 3]); }

  // ────────── distances à la route ──────────
  _push(d, s) {
    const D = this.hd, K = this.hk;
    let i = this.hn++;
    while (i) { const p = (i - 1) >> 1; if (D[p] <= d) break; D[i] = D[p]; K[i] = K[p]; i = p; }
    D[i] = d;
    K[i] = s;
  }
  /** retire le plus proche : distance dans this.pd, état renvoyé */
  _pop() {
    const D = this.hd, K = this.hk, top = K[0];
    this.pd = D[0];
    const n = --this.hn, ld = D[n], lk = K[n];
    if (n) {
      let i = 0;
      for (;;) {
        let m = 2 * i + 1;
        if (m >= n) break;
        if (m + 1 < n && D[m + 1] < D[m]) m++;
        if (D[m] >= ld) break;
        D[i] = D[m];
        K[i] = K[m];
        i = m;
      }
      D[i] = ld;
      K[i] = lk;
    }
    return top;
  }
  _source(k) {
    if (this.dist[k * 4] === 0) return;
    for (let d = 0; d < 4; d++) { this.dist[k * 4 + d] = 0; this.prev[k * 4 + d] = -1; this._push(0, k * 4 + d); }
  }
  _run() {
    const { dist, prev, cost } = this;
    while (this.hn) {
      const s = this._pop(), c = this.pd;
      if (c > dist[s]) continue;
      const k = s >> 2, d = s & 3, i = k % NX, j = (k / NX) | 0;
      for (let e = 0; e < 4; e++) {
        if (e === (d ^ 2) && c > 0) continue; // pas de demi-tour
        const a = i + DI[e], b = j + DJ[e];
        if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
        const q = b * NX + a;
        if (cost[q] === Infinity) continue;
        const nd = c + cost[q] + (e === d || c === 0 ? 0 : TURN), t = q * 4 + e;
        if (nd < dist[t] - 1e-6) { dist[t] = nd; prev[t] = s; this._push(nd, t); }
      }
    }
  }

  /** terrain praticable et rues ; ignore : bâtiment en cours de déplacement */
  _ground(game, ignore) {
    const { cost } = this;
    cost.fill(Infinity);
    for (const [a, b, c, d] of game.townRects()) this._rect(a, b, c, d, (k) => { cost[k] = 1; });
    const boxes = [];
    for (const id in game.state.plots) {
      const e = this.world.plots[id];
      if (!e || e.plot.mountain || id === ignore) continue;
      const F = footBox(e.type, e.rot);
      boxes.push([e, e.pos.x + F[0], e.pos.z + F[2], e.pos.x + F[1], e.pos.z + F[3]]);
    }
    // on laisse un peu d'air autour des bâtiments
    for (const [, a, b, c, d] of boxes) this._rect(a - 3.4, b - 3.4, c + 3.4, d + 3.4, (k) => { if (cost[k] < 2.2) cost[k] = 2.2; });
    for (const [, a, b, c, d] of boxes) this._rect(a - 0.9, b - 0.9, c + 0.9, d + 0.9, (k) => { cost[k] = Infinity; });
    for (const [e] of boxes) for (const [x, z] of this._front(e.type, e.door.x, e.door.z, e.pos.x, e.pos.z, e.rot)) this._rect(x - 1.1, z - 1.1, x + 1.1, z + 1.1, (k) => { if (cost[k] === Infinity) cost[k] = 1.2; });
    this.dist.fill(Infinity);
    this.prev.fill(-1);
    this.hd = [];
    this.hk = [];
    this.hn = 0;
    const src = (x0, z0, x1, z1) => this._rect(x0, z0, x1, z1, (k) => { cost[k] = Math.min(cost[k], 1); this._source(k); });
    src(-103, STREET_Z - 4.2, 200, STREET_Z + 4.2);
    for (const g of GAPS_X) src(g - 1.2, SNOW_Z, g + 1.2, STREET_Z);
    src(125, STREET_Z, 131, 88);
    for (const id in DISTRICTS) if (game.state.districts[id]) for (const [x0, z0, x1, z1] of DISTRICTS[id].streets) { const w = Math.hypot(x1 - x0, z1 - z0) > 70 ? 2.6 : 1.4; src(x0 - w, z0 - w, x1 + w, z1 + w); }
    this._run();
  }

  /** de la porte au bord de l'emprise */
  _front(type, dx, dz, x, z, rot) {
    const F = footBox(type, rot), sx = Math.round(Math.sin(rot)), sz = Math.round(Math.cos(rot));
    const edge = sx ? (sx > 0 ? x + F[1] - dx : dx - x - F[0]) : sz > 0 ? z + F[3] - dz : dz - z - F[2];
    const out = [];
    for (let d = 0; d <= Math.max(0, edge) + 2.2; d += 1) out.push([dx + sx * d, dz + sz * d]);
    return out;
  }

  /** longueur (virages compris) de la route jusqu'à cette porte ; Infinity si on ne peut pas y aller */
  reach(type, dx, dz, x, z, rot) {
    const e = this._end(type, dx, dz, x, z, rot);
    return e ? e.d + e.f.length : Infinity;
  }
  _end(type, dx, dz, x, z, rot) {
    const f = this._front(type, dx, dz, x, z, rot);
    const sx = Math.round(Math.sin(rot)), sz = Math.round(Math.cos(rot));
    const need = sx ? (sx > 0 ? 2 : 0) : sz > 0 ? 3 : 1; // on arrive face à la porte
    for (let i = f.length - 1; i >= 0; i--) {
      const k = this._cell(...f[i]);
      if (k < 0) continue;
      let best = -1, bd = Infinity;
      for (let d = 0; d < 4; d++) { const v = this.dist[k * 4 + d] + (d === need || this.dist[k * 4 + d] === 0 ? 0 : TURN); if (v < bd) { bd = v; best = k * 4 + d; } }
      if (best >= 0) { f.length = i + 1; return { f, s: best, d: bd, need }; }
    }
    return null;
  }

  /** route de la porte à la plus proche : { pts, cells } ou null */
  trace(type, dx, dz, x, z, rot) {
    const e = this._end(type, dx, dz, x, z, rot);
    if (!e) {
      // coincé entre des voisins : tout droit jusqu'à la rue si la porte y fait face
      const sx = Math.round(Math.sin(rot)), sz = Math.round(Math.cos(rot));
      for (let d = 1; d < 44; d++) { const c = this._cell(dx + sx * d, dz + sz * d); if (c >= 0 && this.onRoad(c)) return { pts: [[dx, dz], [dx + sx * (d + 1.5), dz + sz * (d + 1.5)]], cells: [], at: c }; }
      return null;
    }
    const cells = [];
    let s = e.s;
    for (; s >= 0; s = this.prev[s]) { cells.push(s >> 2); if (this.dist[s] === 0) break; }
    const P = cells.map((k) => [cx(k), cz(k)]);
    // la porte n'est pas forcément au centre d'une case : on aligne le départ sur elle
    const d0 = [dx, dz];
    if (P.length > 1) {
      const along = e.need % 2 ? 0 : 1; // axe fixe du premier tronçon
      for (let i = 0; i < P.length && Math.abs(P[i][along] - (along ? cz(cells[0]) : cx(cells[0]))) < 0.1; i++) P[i][along] = d0[along];
      // on entre franchement dans la route rejointe
      const a = P[P.length - 2], b = P[P.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      P.push([b[0] + ((b[0] - a[0]) / l) * 1.6, b[1] + ((b[1] - a[1]) / l) * 1.6]);
    } else if (P.length === 1) P[0] = [e.need % 2 ? dx : P[0][0], e.need % 2 ? P[0][1] : dz];
    const pts = [d0, ...P].filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.3);
    return { pts: pts.length > 1 ? rounded(pts) : null, cells, at: cells[cells.length - 1] };
  }

  /** tous les tracés, sans rien dessiner ; ignore : bâtiment en cours de déplacement */
  map(game, ignore = null) {
    this._ground(game, ignore);
    const list = [];
    for (const id in game.state.plots) {
      const e = this.world.plots[id];
      if (!e?.group || e.plot.mountain || id === ignore || BUILDINGS[e.type].kind === 'deco') continue;
      list.push([this.reach(e.type, e.door.x, e.door.z, e.pos.x, e.pos.z, e.rot), id, e]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const out = [], owner = new Map();
    this.links = {};
    for (const [, id, e] of list) {
      const t = this.trace(e.type, e.door.x, e.door.z, e.pos.x, e.pos.z, e.rot);
      if (!t?.pts) continue;
      // suite du trajet le long de la route rejointe, pour les visiteurs
      const o = owner.get(t.at);
      const rest = o ? o.pts.filter((p, i) => i > 0 && Math.hypot(p[0] - cx(t.at), p[1] - cz(t.at)) >= 0).slice(o.near(cx(t.at), cz(t.at))) : [];
      const link = { pts: [...t.pts, ...rest], x: e.door.x, z: e.door.z };
      link.near = (x, z) => { let b = 0, bd = 1e9; link.pts.forEach((p, i) => { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };
      this.links[id] = link;
      // la nouvelle route sert aux suivants
      let n = 0;
      for (const k of t.cells) { if (!owner.has(k)) owner.set(k, link); if (n++ > 0 && this.cost[k] < Infinity) this._source(k); }
      this._run();
      out.push({ id, e, t });
    }
    this.cells = new Set(owner.keys());
    return out;
  }

  /** recalcule et dessine les routes ; fresh : bâtiment dont la route se déroule sous les yeux */
  rebuild(game, fresh = null) {
    const geos = { edge: [], road: [] }, lamps = new Builder();
    let nl = 0;
    this._grow = null;
    this.group.traverse((o) => o.geometry?.dispose());
    this.group.clear();
    for (const { id, t } of this.map(game)) {
      const g = roadGeometries(t.pts, ROAD_W);
      // lampadaires le long des grandes routes
      for (let d = 12; d < g.path.length - 8; d += 22) {
        const [i] = g.path._idx(d), off = ROAD_W / 2 + 1, x = g.path.x[i] - g.path.tz[i] * off, z = g.path.z[i] + g.path.tx[i] * off, c = this._cell(x, z);
        if (c < 0 || this.cost[c] === Infinity) continue;
        const y = heightAt(x, z);
        lamps.cyl(0.1, 0.14, 4.2, 6, MAT.dark, x, y + 2.1, z);
        lamps.box(0.6, 0.7, 0.6, MAT.bulb, x, y + 4.4, z);
        lamps.cone(0.65, 0.45, 4, MAT.dark, x, y + 4.75, z, Math.PI / 4);
        nl++;
      }
      if (id === fresh) {
        const ms = [roadMesh(g.road, 'road'), roadMesh(g.edge, 'edge')];
        for (const m of ms) { m.geometry.setDrawRange(0, 0); this.group.add(m); }
        this._grow = { ms, t: 0, path: g.path, n: g.road.index.count };
      } else { geos.road.push(g.road); geos.edge.push(g.edge); }
    }
    for (const k in geos) if (geos[k].length) {
      this.group.add(roadMesh(geos[k].length > 1 ? mergeGeometries(geos[k], false) : geos[k][0], k));
      if (geos[k].length > 1) geos[k].forEach((g) => g.dispose());
    }
    if (nl) this.group.add(lamps.build());
  }

  /** la nouvelle route se déroule jusqu'à la porte */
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

  /** route du bâtiment dont la porte est en (x, z) */
  at(x, z, r = 5) {
    let best = null, bd = r * r;
    for (const id in this.links) { const l = this.links[id], d = (l.x - x) ** 2 + (l.z - z) ** 2; if (d < bd) { bd = d; best = l; } }
    return best;
  }
}
