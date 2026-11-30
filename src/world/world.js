import * as THREE from 'three';
import { ECON, PLOTS, BUILDINGS, DISTRICTS, footBox, LIFTS, SLOPES, MASSIFS, THEME, diffOf, GAPS_X, STREET_Z, SNOW_Z, NORTH_Z, SOUTH_Z } from '../config.js';
import { buildTerrain, heightAt, flatten, openNorth, growStart, growStep, massifDelta, massifGhost, setTerrace, dropTerrace, settle, carve } from './terrain.js';
import { findRun, smoothRun } from './router.js';
import { Sky } from './sky.js';
import { Nature } from './nature.js';
import { FX } from './fx.js';
import { People } from './people.js';
import { Lift } from './lifts.js';
import { Slope } from './slopes.js';
import { GroundPath, ribbonGeometry } from './paths.js';
import { Builder, ColorBuilder } from './builder.js';
import { MAT, makeSign, setNightMaterials } from './materials.js';
import { Batch } from './batch.js';
import { Ways, ROAD_W, roadGeometries, roadMesh, themeRoads } from './ways.js';
import { Scenery, applyPalette } from './scenery.js';
import { buildModel, buildPlotMarker, BUILDING_DECOR } from './buildings.js';
import { clamp, easeOutElastic, rand, pick } from '../util.js';

const openNorthNeeded = (M) => M.mask[2] < -450;
const STAR_GEO = (() => {
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.48 : 1.1;
    s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false }).translate(0, 0, -0.17);
})();
const HOLO = new THREE.MeshBasicMaterial({ color: '#39c6ff', transparent: true, opacity: 0.34, depthWrite: false });

// ───────────────── bâtiment posé sur une parcelle ─────────────────
export class PlotEntity {
  constructor(world, plot) {
    this.world = world;
    this.plot = plot;
    this.id = plot.id;
    this.type = plot.type;
    this.def = BUILDINGS[plot.type];
    this.height = 8;
    this.k = this.def.scale || 1; // échelle au sol
    this.ky = this.k * ECON.grand; // échelle en hauteur
    this.rot = plot.rot ?? (plot.face > 0 ? 0 : Math.PI);
    this.pos = new THREE.Vector3(plot.x, heightAt(plot.x, plot.z), plot.z);
    this.level = 0;
    this.group = null;
    this.anim = 1;
    this.variant = Math.max(0, PLOTS.filter((p) => p.type === plot.type).indexOf(plot));
    this.door = this.pos.clone();
  }

  /** vide la parcelle (vente) */
  clear() {
    this.world.batch.touch();
    if (this.group) {
      this.world.scene.remove(this.group);
      this.world.pickables.delete(this.group);
      this.group.traverse((o) => o.geometry?.dispose());
    }
    this.showMarker(false);
    if (this.ghost) { this.world.scene.remove(this.ghost); this.ghost.traverse((o) => o.geometry?.dispose()); this.ghost = null; }
    this.world.fx.setEmitters('plot:' + this.id, null);
    this.group = this.model = this.stars = null;
    this.level = 0;
    this.anim = 1;
  }

  moveTo(x, z, rot) {
    Object.assign(this.plot, { x, z, rot });
    this.rot = rot;
    this.pos.set(x, heightAt(x, z), z);
    this.door.copy(this.pos);
    const L = this.level;
    if (L) { this.clear(); this.setLevel(L, true); }
  }

  toWorld(lx, lz, y = 0, out = new THREE.Vector3()) {
    const c = Math.cos(this.rot), s = Math.sin(this.rot);
    lx *= this.k;
    lz *= this.k;
    return out.set(this.pos.x + lx * c + lz * s, this.pos.y + y * this.ky, this.pos.z - lx * s + lz * c);
  }

  showMarker(on) {
    if (on && !this.marker) {
      this.marker = buildPlotMarker(this.type);
      this.marker.position.copy(this.pos);
      this.marker.rotation.y = this.rot;
      this.marker.userData.pick = { kind: 'plot', id: this.id };
      this.world.scene.add(this.marker);
      this.world.pickables.add(this.marker);
    } else if (!on && this.marker) {
      this.world.scene.remove(this.marker);
      this.world.pickables.delete(this.marker);
      this.marker = null;
    }
  }

  /** aperçu holographique du bâtiment à construire */
  showGhost(on) {
    on = on && !this.blocked;
    if (on && !this.ghost && !this.level) {
      const m = buildModel(this.type, 1, this.variant);
      m.group.traverse((o) => {
        if (o.isMesh) { o.material = HOLO; o.castShadow = o.receiveShadow = false; }
      });
      m.group.position.copy(this.pos);
      m.group.rotation.y = this.rot;
      m.group.scale.set(this.k, this.ky, this.k);
      this.ghost = m.group;
      this.world.scene.add(this.ghost);
    }
    if (this.ghost) {
      this.ghost.visible = on && !this.level;
      if (this.level) {
        this.world.scene.remove(this.ghost);
        this.ghost.traverse((o) => o.geometry?.dispose());
        this.ghost = null;
      }
    }
  }

  setLevel(level, instant) {
    this.world.batch.touch();
    this.showMarker(false);
    if (this.ghost) this.ghost.visible = false;
    if (this.group) {
      this.world.scene.remove(this.group);
      this.world.pickables.delete(this.group);
      this.group.traverse((o) => o.geometry?.dispose());
    }
    const first = this.level === 0;
    this.level = level;
    const m = buildModel(this.type, Math.min(5, level), this.variant);
    this.model = m;
    this.group = m.group;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.rot;
    this.group.scale.set(this.k, this.ky, this.k);
    this.group.userData.pick = { kind: 'plot', id: this.id };
    this.world.scene.add(this.group);
    this.world.pickables.add(this.group);
    this.door = this.toWorld(m.door[0], m.door[1]);
    if (this.plot.mountain) this.door.y = heightAt(this.door.x, this.door.z);
    const box = new THREE.Box3().setFromObject(this.group);
    this.height = box.max.y - this.pos.y;
    // niveaux d'or : étoiles au-dessus du toit
    this.stars = null;
    if (level > 5) {
      this.stars = new THREE.Group();
      const n = Math.min(5, 1 + Math.floor((level - 6) / 5));
      for (let k = 0; k < n; k++) {
        const s = new THREE.Mesh(STAR_GEO, MAT.gold);
        s.position.x = (k - (n - 1) / 2) * 2.3;
        this.stars.add(s);
      }
      this.stars.userData.live = true;
      this.stars.position.y = this.height + 2.2;
      this.group.add(this.stars);
    }
    this.anim = instant ? 1 : 0;
    this.first = first;
    const em = [];
    for (const c of m.chimney) {
      const p = this.toWorld(c[0], c[2], c[1]);
      em.push({ type: 'smoke', x: p.x, y: p.y, z: p.z });
    }
    for (const st of m.steam) {
      const p = this.toWorld(st[0], st[2], st[1]);
      for (let k = 0; k < 3; k++) em.push({ type: 'steam', x: p.x, y: p.y, z: p.z, w: st[3], d: st[4] });
    }
    this.world.fx.setEmitters('plot:' + this.id, em);
    if (this.type === 'parking') this.world.refreshCarSpots();
    if (!instant) {
      this.group.scale.setScalar(0.01);
      this.world.fx.puff(this.pos.x, this.pos.y, this.pos.z, 46, 8, 8);
    }
  }

  update(dt) {
    if (this.stars) this.stars.rotation.y += dt * 1.4;
    if (this.anim < 1 && this.group) {
      this.anim = Math.min(1, this.anim + dt * 0.9);
      const e = easeOutElastic(this.anim);
      const k = this.k * (this.first ? 0.4 + 0.6 * Math.min(1.1, e) : 1);
      this.group.scale.set(k, this.ky * (this.first ? Math.max(0.01, e) : 0.7 + 0.3 * e), k);
      if (this.anim >= 1) {
        this.world.batch.touch();
        this.group.scale.set(this.k, this.ky, this.k);
        this.world.fx.confetti(this.pos.x, this.pos.y + 8, this.pos.z, 50);
      }
    }
  }
}

// ───────────────── monde ─────────────────
export class World {
  constructor(scene) {
    this.scene = scene;
    this.pickables = new Set();
    applyPalette();
    themeRoads();
    this.sky = new Sky(scene);
    this.terrain = buildTerrain();
    scene.add(this.terrain);
    this.fx = new FX(scene);
    this.batch = new Batch(scene);
    this.people = new People(scene, 660);
    this.massifs = {}; // sortis de terre
    this.growing = null;
    this.lifts = {};
    this.slopes = {};
    this.plots = {};
    for (const id in LIFTS) this._newLift(id);
    this._autoSlopes();
    for (const id in SLOPES) this.slopes[id] = new Slope(scene, id, this.pickables);
    for (const p of PLOTS) this.plots[p.id] = new PlotEntity(this, p);
    this.nature = new Nature(scene);
    this.nature.onFall = (x, y, z) => { this.fx.puff(x, y + 0.4, z, 9, 1.6, 4); this.onTreeFall?.(); };
    this._buildNature();
    this._buildVillage();
    this.scenery = new Scenery(scene);
    this._buildCars();
    this._buildGroomers();
    this._buildBalloon();
    this.ways = new Ways(this);
    this.time = 0;
    this.visitorsShown = 0;
  }

  _buildNature() {
    const plotR = { hotel: 20, parking: 30, restoAlt: 18, igloo: 13 };
    const excl = (x, z) => {
      if (z > 8 && z < 118 && x > -108 && x < 166) return true; // village + front de neige
      if (x > 100 && Math.abs(z - STREET_Z) < 9) return true; // route
      for (const p of PLOTS) {
        const r = plotR[p.type] || 12;
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true;
      }
      for (const id in LIFTS) {
        const L = this.lifts[id];
        for (const q of [L.top, L.base]) if ((q.x - x) ** 2 + (q.z - z) ** 2 < 15 * 15) return true;
      }
      // pas d'arbres devant la caméra par défaut
      if (z > 165 && z < 260 && Math.abs(x) < 80) return true;
      return false;
    };
    const corridors = [];
    for (const id in SLOPES) corridors.push(this._slopeCorridor(id));
    for (const id in LIFTS) corridors.push(this._liftCorridor(id));
    this.nature.build(excl, corridors);
  }

  _slopeCorridor(id) {
    const s = this.slopes[id];
    return { id: 'slope:' + id, test: (x, z) => s.inCorridor(x, z, 2.5) };
  }

  _liftCorridor(id) {
    const L = this.lifts[id];
    const w = L.T.gauge + 3;
    return {
      id: 'lift:' + id,
      test: (x, z) => {
        const rx = x - L.base.x, rz = z - L.base.z;
        const along = rx * L.dir.x + rz * L.dir.z;
        const side = rx * L.lat.x + rz * L.lat.z;
        return along > -8 && along < L.flatLen + 8 && Math.abs(side) < w;
      },
    };
  }

  /** piste créée par le joueur (définition déjà dans SLOPES) */
  addSlope(id) {
    const s = new Slope(this.scene, id, this.pickables);
    this.slopes[id] = s;
    const c = this._slopeCorridor(id);
    this.nature.addCorridor(c.id, c.test);
    return s;
  }

  /** remontée créée par le joueur (définition déjà dans LIFTS) */
  addLift(id) {
    const [tx, tz] = LIFTS[id].top;
    this.flattenAt(tx, tz, 10);
    const [bx, bz] = LIFTS[id].base;
    this.flattenAt(bx, bz, 8);
    const l = this._newLift(id);
    const c = this._liftCorridor(id);
    this.nature.addCorridor(c.id, c.test);
    return l;
  }

  /** aplanit le relief et recale tout ce qui s'appuie dessus */
  flattenAt(x, z, r) {
    const R = flatten(x, z, r) + 6;
    this.nature.reseat(x, z, R, r + 5);
    for (const id in this.slopes) {
      const s = this.slopes[id];
      if (s.path.distanceTo(x, z) < R + s.def.width) s.reshape();
    }
  }

  /** taille la montagne sous une piste ; quick : au chargement, rien n'est encore construit */
  carveSlope(id, quick = false) {
    const s = this.slopes[id];
    if (!s) return;
    const keep = [];
    for (const k in this.lifts) { const l = this.lifts[k]; keep.push([l.top.x, l.top.z, l.def.massif ? 16 : 10], [l.base.x, l.base.z, 9]); }
    for (const k in this.plots) { const e = this.plots[k]; if (e.plot.mountain) keep.push([e.pos.x, e.pos.z, 13]); }
    this.nature.dropRocks((x, z, k) => s.path.distanceTo(x, z) < s.def.width / 2 + 2 + k * 1.1);
    const r = carve(s.path, s.def.width / 2 + 2.5, keep);
    if (!r) return;
    if (quick) return;
    const near = (p, m) => p.x.some((x, i) => i % 3 === 0 && x > r.x0 - m && x < r.x1 + m && p.z[i] > r.z0 - m && p.z[i] < r.z1 + m);
    this.nature.ground((x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
    for (const k in this.slopes) { const o = this.slopes[k]; if (k === id || (o.built && near(o.path, 4))) o.reshape(); }
    for (const k in this.lifts) {
      const l = this.lifts[k];
      if (!l.built) continue;
      for (let t = 0.08; t < 0.95; t += 0.04) { const x = l.base.x + (l.top.x - l.base.x) * t, z = l.base.z + (l.top.z - l.base.z) * t; if (s.path.distanceTo(x, z) < s.def.width / 2 + 10) { l.refit(); break; } }
    }
  }

  /** une piste peut-elle passer ici ? (ni bâtiment d'altitude, ni terrain à vendre) */
  skiable(x, z, from = null) {
    if (!this.inDomain(x, z)) return false;
    for (const k in this.plots) {
      const p = this.plots[k];
      if (!p.plot.mountain || p.blocked) continue;
      const r = from && Math.hypot(p.pos.x - from.x, p.pos.z - from.z) < 26 ? 11 : 19;
      if ((p.pos.x - x) ** 2 + (p.pos.z - z) ** 2 < r * r) return false;
    }
    return true;
  }

  /** stations suivantes : les pistes d'origine épousent le relief */
  _autoSlopes() {
    const done = [];
    let k = 0;
    for (const id in SLOPES) {
      const d = SLOPES[id];
      if (!d.auto || d.pts) continue;
      const l = this.lifts[d.lift];
      const n = LIFTS[d.lift].slopes.indexOf(id);
      const side = n % 2 ? 1 : -1;
      const sx = l.top.x + l.lat.x * side * 8 - l.dir.x * 5, sz = l.top.z + l.lat.z * side * 8 - l.dir.z * 5;
      k++;
      const extra = (x, z) => {
        let e = (Math.sin(x * 0.05 + k * 2.1) * Math.sin(z * 0.043 + k * 1.3) + 1) * 0.5;
        for (const p of done) if (p.distanceTo(x, z) < 15) { e += 2.2; break; }
        // on s'écarte de la ligne de remontée
        for (const q in this.lifts) {
          const o = this.lifts[q];
          const rx = x - o.base.x, rz = z - o.base.z;
          const al = rx * o.dir.x + rz * o.dir.z, la = Math.abs(rx * o.lat.x + rz * o.lat.z);
          if (al > 4 && al < o.flatLen - 10 && la < 9) e += 1.4;
        }
        for (const p of PLOTS) if (p.mountain && Math.hypot(p.x - x, p.z - z) < 17) e += 5;
        return e;
      };
      const goalX = [-96, -44, 100, 48, -12, -118, 30, 6, 84, 62][(k - 1) % 10];
      const goal = (x, z) => z >= 34 && Math.abs(x - goalX) < 26;
      const run = findRun(sx, sz, goal, (x, z) => z <= 40 && Math.abs(x) <= 190 && z >= -262, extra, { grade: d.grade, stiff: 16 }) || [[sx, sz], [(sx + goalX) / 2, sz / 2], [goalX, 38]];
      run[run.length - 1][1] = 38;
      d.pts = smoothRun([[sx, sz], ...run.slice(2)], 12, 5);
      const path = new GroundPath(d.pts);
      done.push(path);
      if (d.diff === 'park') continue;
      let flat = 0;
      for (let i = 1; i < path.n; i++) flat += Math.hypot(path.x[i] - path.x[i - 1], path.z[i] - path.z[i - 1]);
      d.diff = diffOf(path.drop, flat);
    }
  }

  // ───────────── ville ─────────────
  /** prépare le sol d'un bâtiment : terrasse plate et déboisement (now : applique tout de suite) */
  prepare(id, type, x, z, rot, now = true) {
    const F = footBox(type, rot);
    this.nature.clearZone((a, b) => a > x + F[0] - 3.5 && a < x + F[1] + 3.5 && b > z + F[2] - 3.5 && b < z + F[3] + 3.5, false);
    this.nature.dropStumps((a, b) => a > x + F[0] - 1.5 && a < x + F[1] + 1.5 && b > z + F[2] - 1.5 && b < z + F[3] + 1.5);
    setTerrace(id, x + F[0] - 0.5, z + F[2] - 0.5, x + F[1] + 0.5, z + F[3] + 0.5);
    if (now) this.settle();
  }
  /** le terrain d'un bâtiment vendu retrouve son relief */
  drop(id) { dropTerrace(id); this.settle(); }
  /** remet en place tout ce qui repose sur un sol modifié */
  settle() {
    const r = settle();
    if (!r) return;
    this.nature.ground((x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
    for (const id in this.plots) {
      const e = this.plots[id];
      if (e.plot.mountain) continue;
      const y = heightAt(e.pos.x, e.pos.z);
      if (Math.abs(y - e.pos.y) < 0.02) continue;
      e.pos.y = y;
      if (e.level) { const L = e.level; e.clear(); e.setLevel(L, true); }
      if (e.marker) e.marker.position.y = y;
    }
  }

  /** abat les arbres d'une parcelle */
  cutTrees([a, b, c, d], instant) { this.nature.cut((x, z) => x >= a && x < c && z >= b && z < d, instant); }

  /** rues et lampadaires d'un quartier */
  openDistrict(id) {
    const D = DISTRICTS[id];
    this.nature.clearZone((x, z) => D.rects.some(([a, b, c, e]) => x > a - 3 && x < c + 3 && z > b - 3 && z < e + 3), false);
    const b = new Builder();
    for (const [x0, z0, x1, z1] of D.streets) {
      const main = Math.hypot(x1 - x0, z1 - z0) > 70;
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 24));
      this._road(Array.from({ length: n + 1 }, (_, k) => [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]), main ? 7 : ROAD_W);
      for (let k = 0; k <= n; k++) {
        const x = x0 + ((x1 - x0) * k) / n + (x0 === x1 ? 3 : 0), z = z0 + ((z1 - z0) * k) / n + (z0 === z1 ? 4.6 : 0);
        const y = heightAt(x, z);
        b.cyl(0.1, 0.14, 4.2, 6, MAT.dark, x, y + 2.1, z);
        b.box(0.6, 0.7, 0.6, MAT.bulb, x, y + 4.4, z);
        b.cone(0.65, 0.45, 4, MAT.dark, x, y + 4.75, z, Math.PI / 4);
      }
    }
    this.scene.add(b.build());
  }

  // ───────────── massifs ─────────────
  /** peut-on tracer ou construire ici ? */
  inDomain(x, z) {
    if (z > 40) return false;
    if (Math.abs(x) <= 195 && z >= -262) return true;
    for (const id in this.massifs) for (const [x0, x1, z0, z1] of MASSIFS[id].areas) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true;
    return false;
  }

  /** plateaux d'altitude ouverts : arrivées de pistes et départs de remontées */
  hubs() { return Object.keys(this.massifs).filter((id) => MASSIFS[id].hub && this.lifts['l' + id]).map((id) => ({ id, lift: 'l' + id, M: MASSIFS[id], pos: this.massifs[id].pos })); }

  bounds() {
    const b = { x0: -190, x1: 205, z0: -250, z1: 275, max: 560 };
    for (const id in this.massifs) for (const [x0, x1, z0] of MASSIFS[id].areas) {
      b.x0 = Math.min(b.x0, x0); b.x1 = Math.max(b.x1, x1); b.z0 = Math.min(b.z0, z0); b.max = 680;
    }
    return b;
  }

  /** descente automatique vers le village ou un plateau */
  findDescent(sx, sz, { to = null, wander = 0 } = {}) {
    const hub = to ? this.lifts[to].top : null;
    const goal = hub ? (x, z) => Math.hypot(x - hub.x, z - hub.z) < 20 : (x, z) => z >= 34 && x > -118 && x < 132;
    const extra = this.runExtra(wander);
    const run = findRun(sx, sz, goal, (x, z) => this.inDomain(x, z), extra);
    if (!run) return null;
    if (!hub) run[run.length - 1][1] = 38;
    return run;
  }

  /** ce qu'une piste évite : gares, refuges, pistes voisines */
  runExtra(wander = 0) {
    const seed = Math.random() * 100;
    const paths = Object.values(this.slopes).filter((s) => s.built).map((s) => s.path);
    // cases proches des pistes ouvertes : mieux vaut passer ailleurs
    const busy = new Set();
    for (const s of Object.values(this.slopes)) if (s.built) { const r = s.def.width / 2 + 8; for (let i = 0; i < s.path.n; i += 2) for (let a = Math.floor((s.path.x[i] - r) / 6); a <= (s.path.x[i] + r) / 6; a++) for (let b = Math.floor((s.path.z[i] - r) / 6); b <= (s.path.z[i] + r) / 6; b++) busy.add(a * 4096 + b); }
    return (x, z) => {
      let e = busy.has(Math.floor(x / 6) * 4096 + Math.floor(z / 6)) ? 0.9 : 0;
      for (const k in this.lifts) { const l = this.lifts[k]; if (l.built && (l.def.from || l.def.at) && Math.hypot(l.base.x - x, l.base.z - z) < 12) e += 4; }
      for (const p of PLOTS) if (p.mountain && Math.hypot(p.x - x, p.z - z) < 17) e += 5;
      if (wander) {
        e += (Math.sin(x * 0.045 + seed) * Math.sin(z * 0.038 + seed * 1.7) + 1) * wander;
        for (const p of paths) if (p.distanceTo(x, z) < 11) { e += 1.1; break; }
      }
      return e;
    };
  }

  ghostMassif(id, on) {
    if (this._mg) {
      this.scene.remove(this._mg);
      this._mg.traverse((o) => o.geometry?.dispose());
      this._mg = null;
    }
    if (!on || this.massifs[id]) return;
    const g = massifGhost(id);
    this._mg = new THREE.Group();
    this._mg.add(
      new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#2f8fe8', transparent: true, opacity: 0.2, depthWrite: false, fog: false })),
      new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#7fe6ff', wireframe: true, transparent: true, opacity: 0.5, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })),
    );
    this.scene.add(this._mg);
  }

  /**
   * Fait surgir un massif. done() est appelé quand le relief est en place.
   * @param instant  au chargement d'une partie
   */
  raiseMassif(id, instant, done) {
    const M = MASSIFS[id];
    this.ghostMassif(id, false);
    if (openNorthNeeded(M) && openNorth()) this.nature.openNorth();
    const moved = (x, z) => Math.abs(massifDelta(M, x, z)) > 0.6;
    this.nature.clearZone(moved, instant);
    const g = growStart(id);
    const end = () => {
      growStep(g, 1);
      this.massifs[id] = { pos: new THREE.Vector3(0, 0, 0) };
      // ce qui touche la zone se recale sur le nouveau relief
      for (const k in this.slopes) if (this.slopes[k].path.x.some((x, i) => i % 3 === 0 && Math.abs(massifDelta(M, x, this.slopes[k].path.z[i])) > 0.2)) this.slopes[k].reshape();
      for (const k in this.lifts) {
        const l = this.lifts[k];
        for (let f = 0; f <= 1; f += 0.05) if (Math.abs(massifDelta(M, l.base.x + l.dir.x * l.flatLen * f, l.base.z + l.dir.z * l.flatLen * f)) > 0.2) { l.refit(); break; }
      }
      if (M.hub) {
        this.flattenAt(M.hub[0], M.hub[1], 30);
        this.flattenAt(M.refuge[0], M.refuge[1], 15);
        if (!M.from) this.flattenAt(M.base[0], M.base[1], 9);
        this.massifs[id].pos.set(M.hub[0], heightAt(M.hub[0], M.hub[1]), M.hub[1]);
        this._hubDecor(id);
      }
      done?.();
      const inside = (x, z) => massifDelta(M, x, z) > 2 || (M.base && Math.hypot(x - M.base[0], z - M.base[1]) < 60 && z < 0);
      const cor = [];
      for (const k in this.slopes) cor.push(this._slopeCorridor(k));
      for (const k in this.lifts) if (this.lifts[k].built) cor.push(this._liftCorridor(k));
      this.nature.plant(M, inside, cor, 100 + id.length * 7, instant);
    };
    if (instant) { end(); return; }
    this.growing = { g, t: 0, acc: 0, dur: 5.2, M, end };
  }

  _updateGrowth(dt) {
    const G = this.growing;
    if (!G) return;
    G.t = Math.min(1, G.t + dt / G.dur);
    G.acc += dt;
    if (G.acc > 0.03) {
      G.acc = 0;
      growStep(G.g, G.t);
    }
    // avalanches de poudreuse sur les flancs
    const [x0, x1, z0, z1] = G.M.mask;
    for (let k = 0; k < 5; k++) {
      const p = pick(G.M.peaks);
      const x = clamp(p[0] + rand(-1.6, 1.6) * p[2], x0 + 10, x1 - 10), z = clamp(p[1] + rand(-1.6, 1.6) * p[3], z0 + 10, z1 - 10);
      this.fx.spawn(x, heightAt(x, z) + 1, z, { vx: rand(-6, 6), vy: rand(4, 14), vz: rand(-6, 6), life: rand(1.2, 2.6), s0: rand(6, 10), s1: rand(18, 32), a: 0.5, grav: -2, drag: 0.8 });
    }
    if (G.t >= 1) {
      this.growing = null;
      G.end();
    }
  }

  /** panneau, drapeaux, bancs : la place du plateau d'altitude */
  _hubDecor(id) {
    const M = MASSIFS[id];
    const p = this.massifs[id].pos;
    const b = new Builder();
    const cols = [MAT.red, MAT.yellow, MAT.blue, MAT.green, MAT.orange, MAT.purple];
    const at = (a, r) => [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r];
    for (let k = 0; k < 6; k++) {
      const [x, z] = at((k / 6) * Math.PI * 2 + 0.3, 27);
      const y = heightAt(x, z);
      b.cyl(0.12, 0.16, 7, 6, MAT.steel, x, y + 3.5, z);
      b.box(0.1, 1.5, 2.6, cols[k], x, y + 6, z + 1.3);
      b.box(0.1, 0.5, 2.6, MAT.white, x, y + 6, z + 1.3);
    }
    for (let k = 0; k < 4; k++) {
      const [x, z] = at(k * 1.1 + 2.6, 17);
      const y = heightAt(x, z);
      b.box(3, 0.14, 1.1, MAT.woodLight, x, y + 0.9, z);
      b.box(0.3, 0.9, 0.9, MAT.woodDark, x, y + 0.45, z);
      for (const s of [-1, 1]) b.box(3, 0.12, 0.5, MAT.wood, x, y + 0.5, z + s * 1.1);
    }
    const [sx, sz] = at(0.5, 20);
    BUILDING_DECOR.snowman(b, sx, sz, 1.5);
    if (M.tint === 'dragon') {
      // braseros et crâne de roche
      for (const a of [1.2, 4.4]) {
        const [x, z] = at(a, 22);
        const y = heightAt(x, z);
        b.cyl(0.5, 0.8, 2.4, 6, MAT.dark, x, y + 1.2, z);
        b.cone(0.75, 2.2, 6, MAT.fire, x, y + 3.2, z);
      }
    }
    this._spot('hub:' + id, p.x, 1, p.z, 34, 2, 34);
    const grp = b.build();
    const y0 = heightAt(p.x + 8, p.z + 22);
    const sign = makeSign(M.name, { emoji: M.icon, w: 13, h: 2, bg: '#16335c' });
    sign.position.set(p.x + 8, y0 + 4.6, p.z + 22);
    grp.add(sign);
    const posts = new Builder();
    for (const s of [-1, 1]) posts.cyl(0.18, 0.22, 4.4, 6, MAT.woodDark, p.x + 8 + s * 5.4, y0 + 2.2, p.z + 21.8);
    grp.add(posts.build());
    this.scene.add(grp);
  }

  _newLift(id) {
    const l = new Lift(this.scene, id, this.pickables);
    l.onChange = () => this.batch.touch();
    this.lifts[id] = l;
    return l;
  }

  /** éléments immobiles à fusionner */
  _static() {
    const out = [];
    for (const id in this.plots) { const e = this.plots[id]; if (e.group && e.anim >= 1) out.push(e.group); }
    for (const id in this.lifts) { const l = this.lifts[id]; if (l.built && l.anim >= 1) out.push(...[l.merged, l.stationB, l.stationT, ...(l.cables || [])].filter(Boolean)); }
    return out;
  }

  removeSlope(id) {
    this.slopes[id].dispose();
    this.fx.setEmitters('cannon:' + id, null);
    delete this.slopes[id];
  }

  removeLift(id) {
    this.lifts[id].dispose();
    delete this.lifts[id];
  }

  /** route : même apparence partout */
  _road(pts, width) {
    const g = roadGeometries(pts, width);
    this.scene.add(roadMesh(g.road, 'road'), roadMesh(g.edge, 'edge'));
  }

  _buildVillage() {
    // rue, route, passages vers la neige
    this._road([[-102, STREET_Z], [-40, STREET_Z], [40, STREET_Z], [118, STREET_Z], [200, STREET_Z + 1], [300, STREET_Z - 2], [448, STREET_Z + 4]], 10);
    this._road([[128, STREET_Z], [128, 80], [128, 90]], 6);
    for (const gx of GAPS_X) this._road([[gx, STREET_Z - 2], [gx, 56], [gx, SNOW_Z]], ROAD_W);
    // ligne médiane de la route
    const b = new Builder();
    for (let x = 122; x < 440; x += 8) b.box(3, 0.03, 0.25, MAT.white, x, heightAt(x, STREET_Z) + 0.18, STREET_Z);
    // bourrelets de neige
    for (let x = 120; x < 300; x += 6) for (const s of [-1, 1]) {
      if (s > 0 && x < 140) continue;
      const z = STREET_Z + s * 6.2;
      b.sphere(1.5, MAT.snow, x + (x % 4) * 0.3, heightAt(x, z) + 0.1, z, 2.2, 0.6, 1);
    }
    // lampadaires
    this.lampPos = [];
    for (const gx of [...GAPS_X]) for (const z of [STREET_Z - 6.8, STREET_Z + 6.8]) {
      const lb = gx + 3.2;
      b.cyl(0.1, 0.14, 4.2, 6, MAT.dark, lb, heightAt(lb, z) + 2.1, z);
      b.box(0.6, 0.7, 0.6, MAT.bulb, lb, heightAt(lb, z) + 4.4, z);
      b.cone(0.65, 0.45, 4, MAT.dark, lb, heightAt(lb, z) + 4.75, z, Math.PI / 4);
      this.lampPos.push([lb, heightAt(lb, z) + 4.4, z]);
    }
    // bancs
    for (const x of [-60, -18, 16, 64]) {
      const z = STREET_Z + 8;
      b.box(2.4, 0.14, 0.7, MAT.woodLight, x, 0.65, z);
      b.box(2.4, 0.6, 0.12, MAT.woodLight, x, 1.05, z + 0.35);
      for (const s of [-1, 1]) b.box(0.14, 0.65, 0.6, MAT.dark, x + s, 0.32, z);
    }
    // sapin de Noël
    const tx = -13, tz = 81;
    b.cyl(0.6, 0.7, 1.6, 8, MAT.woodDark, tx, 0.8, tz);
    for (let i = 0; i < 5; i++) {
      const r = 4 - i * 0.75;
      b.cone(r, 3.4, 9, MAT.roofGreen, tx, 1.2 + i * 2, tz, i * 0.4);
      for (let k = 0; k < 8 - i; k++) {
        const a = (k / (8 - i)) * Math.PI * 2 + i;
        b.box(0.28, 0.28, 0.28, pick([MAT.bulb, MAT.red, MAT.yellow, MAT.bulb]), tx + Math.sin(a) * r * 0.86, 1.6 + i * 2, tz + Math.cos(a) * r * 0.86);
      }
    }
    b.sphere(0.6, MAT.bulb, tx, 13, tz, 1, 1, 1, 0);
    for (const [x, z, s] of [[-18.5, 79, 1.1], [-7, 78.5, 0.8], [100, 62, 1.2], [-94, 60, 1]]) BUILDING_DECOR.snowman(b, x, z, s);
    // portique d'entrée
    for (const s of [-1, 1]) {
      b.block(1.2, 7.5, 1.2, MAT.woodDark, 110, 0, STREET_Z + s * 7.2);
      b.block(1.6, 1, 1.6, MAT.stone, 110, 0, STREET_Z + s * 7.2);
    }
    b.box(1, 0.8, 16.6, MAT.woodDark, 110, 7.4, STREET_Z);
    b.box(1.3, 0.3, 17, MAT.snow, 110, 7.95, STREET_Z);
    // abribus
    b.block(5, 0.15, 2.4, MAT.concrete, 140, 0, 78.5);
    b.box(5, 2.4, 0.1, MAT.glass, 140, 1.4, 79.6);
    b.box(5.4, 0.2, 2.8, MAT.blue, 140, 2.7, 78.6);
    b.box(5.2, 0.2, 2.6, MAT.snow, 140, 2.9, 78.6);
    for (const s of [-1, 1]) b.cyl(0.08, 0.08, 2.6, 6, MAT.steel, 140 + s * 2.4, 1.3, 77.5);
    // clôture du front de neige
    for (let x = -100; x <= 104; x += 2.2) {
      if (GAPS_X.some((g) => Math.abs(g - x) < 3.4)) continue;
      b.box(0.12, 1.1, 0.12, MAT.woodDark, x, heightAt(x, 44.2) + 0.5, 44.2);
      b.box(2.3, 0.12, 0.08, MAT.woodLight, x, heightAt(x, 44.2) + 0.8, 44.2);
    }
    this.scene.add(b.build());
    this._spot('sapin', -13, 6, 81, 9, 13, 9);
    this._spot('portique', 110, 4, STREET_Z, 4, 9, 18);
    this._spot('bus', 140, 1.5, 78.5, 6, 3.4, 3.4);
    this._spot('route', 290, 1, STREET_Z, 300, 2, 14);
    this.setName('VALNEIGE');

    // halos de lampadaires (points additifs, visibles la nuit)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.lampPos.flat(), 3));
    this.halo = new THREE.Points(g, new THREE.PointsMaterial({ map: this.fx.uniforms.uMap.value, color: '#ffcf7a', size: 13, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(this.halo);
  }

  /** zone cliquable invisible */
  _spot(id, x, y, z, w, h, d) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MAT.dark);
    m.position.set(x, heightAt(x, z) + y, z);
    m.visible = false;
    m.updateMatrixWorld();
    m.userData.pick = { kind: 'decor', id };
    this.scene.add(m);
    this.pickables.add(m);
  }

  setName(name) {
    if (this.nameSign) {
      this.scene.remove(this.nameSign);
    }
    const grp = new THREE.Group();
    for (const s of [1, -1]) {
      const sg = makeSign(name.toUpperCase(), { emoji: '🏔️', w: 12, h: 1.9, bg: '#16335c' });
      sg.position.set(110 + s * 0.75, 6.0, STREET_Z);
      sg.rotation.y = (s * Math.PI) / 2;
      grp.add(sg);
    }
    this.nameSign = grp;
    this.scene.add(grp);
  }

  // ─── voitures ───
  _buildCars() {
    const cb = new ColorBuilder();
    cb.box(1.7, 0.65, 3.6, '#ffffff', 0, 0.62, 0);
    cb.box(1.5, 0.6, 1.9, '#22303f', 0, 1.18, -0.15);
    cb.box(1.45, 0.1, 1.7, '#ffffff', 0, 1.52, -0.15);
    for (const sx of [-1, 1]) for (const sz of [-1.1, 1.1]) cb.cyl(0.36, 0.36, 0.25, 8, '#17181b', sx * 0.8, 0.36, sz, 0, 0, Math.PI / 2);
    cb.box(1.4, 0.15, 0.06, '#fff0b0', 0, 0.7, 1.82);
    cb.box(1.4, 0.15, 0.06, '#c01818', 0, 0.7, -1.82);
    cb.box(1.5, 0.06, 0.1, '#dddddd', 0, 1.62, 0.2);
    this.carMax = 130;
    this.cars = new THREE.InstancedMesh(cb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5 }), this.carMax);
    this.cars.castShadow = true;
    this.cars.frustumCulled = false;
    const cols = ['#d8443a', '#2f6fd6', '#f5f5f5', '#2a2d33', '#8a919c', '#3aa55c', '#f2c230', '#7a2f2a', '#b7bac0', '#1f3358'];
    const c = new THREE.Color();
    for (let i = 0; i < this.carMax; i++) {
      this.cars.setColorAt(i, c.set(cols[(i * 7) % cols.length]));
      this.cars.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    }
    this.scene.add(this.cars);
    this.traffic = [];
    for (let i = 0; i < 6; i++) this.traffic.push({ x: 150 + i * 50, dir: i % 2 ? 1 : -1, sp: rand(16, 24) });
    this.refreshCarSpots();
  }

  refreshCarSpots() {
    this.carSpots = [];
    for (let k = 0; k < 8; k++) this.carSpots.push({ x: 148 + k * 3.4, y: 0.05, z: 79.5, ry: 0, base: true });
    const pk = this.plots.parking;
    if (pk?.model?.carSpots) {
      const order = pk.model.carSpots.map((s, i) => [s, (i * 37) % 101]).sort((a, b) => a[1] - b[1]);
      for (const [s] of order) {
        const p = pk.toWorld(s.x, s.z, 0.12);
        this.carSpots.push({ x: p.x, y: p.y, z: p.z, ry: s.ry + pk.rot });
      }
    }
    this._carsShown = -1;
  }

  _updateCars(dt, visitors) {
    const want = Math.min(this.carSpots.length, this.carMax - 6, Math.ceil(visitors / 2.2));
    const m = this._cm || (this._cm = new THREE.Matrix4());
    const q = this._cq || (this._cq = new THREE.Quaternion());
    const p = this._cp || (this._cp = new THREE.Vector3());
    const s = this._cs || (this._cs = new THREE.Vector3(1, 1, 1));
    const up = THREE.Object3D.DEFAULT_UP;
    if (want !== this._carsShown) {
      for (let i = 0; i < this.carMax - 6; i++) {
        if (i < want) {
          const c = this.carSpots[i];
          m.compose(p.set(c.x, c.y + heightAt(c.x, c.z) * (c.base ? 1 : 0), c.z), q.setFromAxisAngle(up, c.ry), s);
        } else m.makeScale(0, 0, 0);
        this.cars.setMatrixAt(i + 6, m);
      }
      this._carsShown = want;
    }
    this.traffic.forEach((t, i) => {
      t.x += t.dir * t.sp * dt;
      if (t.x > 446) { t.dir = -1; t.x = 446; t.sp = rand(16, 24); }
      if (t.x < 150) { t.dir = 1; t.x = 150; }
      const z = STREET_Z + t.dir * 2.3;
      const y = heightAt(t.x, z) + 0.14;
      m.compose(p.set(t.x, y, z), q.setFromAxisAngle(up, (t.dir * Math.PI) / 2), s);
      this.cars.setMatrixAt(i, m);
    });
    this.cars.instanceMatrix.needsUpdate = true;
  }

  // ─── dameuses nocturnes ───
  _buildGroomers() {
    this.groomers = [];
    for (let k = 0; k < 2; k++) {
      const b = new Builder();
      b.box(3.2, 1.0, 4.6, MAT.red, 0, 1.3, 0);
      b.box(2.8, 1.5, 2.0, MAT.glass, 0, 2.4, 0.9);
      b.box(3.0, 0.2, 2.2, MAT.red, 0, 3.2, 0.9);
      for (const sx of [-1, 1]) b.box(0.9, 0.9, 5.4, MAT.dark, sx * 1.8, 0.5, 0);
      b.box(5.6, 1.1, 0.3, MAT.yellow, 0, 0.8, 3.6, 0, 0.2);
      b.box(5.2, 0.5, 1.2, MAT.metal, 0, 0.4, -3.4);
      b.box(0.4, 0.4, 0.4, MAT.fire, 0, 3.5, 0.9);
      for (const sx of [-1, 1]) b.box(0.4, 0.4, 0.2, MAT.bulb, sx, 3.4, 2);
      const g = b.build();
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(4, 14, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 8.5),
        new THREE.MeshBasicMaterial({ color: '#fff0c0', transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      );
      cone.position.y = 2.6;
      cone.rotation.x = 0.16;
      g.add(cone);
      g.visible = false;
      this.scene.add(g);
      g.userData.pick = { kind: 'decor', id: 'groomer' };
      this.pickables.add(g);
      this.groomers.push({ g, slope: null, d: 0, dir: -1 });
    }
  }

  _updateGroomers(dt, hour) {
    const on = hour > 19.1 || hour < 7.3;
    const built = Object.values(this.slopes).filter((s) => s.built);
    this.groomers.forEach((gr, i) => {
      if (gr.slope && !gr.slope.built) gr.slope = null; // piste vendue pendant le damage
      if (!on || !built.length || (i > 0 && built.length < 3)) {
        gr.g.visible = false;
        gr.slope = null;
        return;
      }
      if (!gr.slope) {
        gr.slope = built[(i * 2 + Math.floor(Math.random() * built.length)) % built.length];
        gr.d = gr.slope.length - 2;
        gr.dir = -1;
      }
      gr.g.visible = true;
      gr.d += gr.dir * 13 * dt;
      if (gr.d < 2) { gr.d = 2; gr.dir = 1; }
      if (gr.d > gr.slope.length - 2 && gr.dir > 0) { gr.slope = null; return; }
      const p = gr.slope.path.sample(gr.d, i ? 2 : -2, new THREE.Vector3());
      const q = gr.slope.path.sample(gr.d + gr.dir * 2, i ? 2 : -2, new THREE.Vector3());
      gr.g.position.copy(p).y += 0.2;
      gr.g.lookAt(q.x, q.y + 0.2, q.z);
      if (Math.random() < 0.5) this.fx.spray(p.x, p.y, p.z, rand(-1, 1), rand(-1, 1));
    });
  }

  _buildBalloon() {
    const cb = new ColorBuilder();
    const cols = ['#d8443a', '#f5f5f5'];
    for (let k = 0; k < 10; k++) {
      const g = new THREE.SphereGeometry(7, 2, 10, (k / 10) * Math.PI * 2, (Math.PI * 2) / 10);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0) {
        const t = -pos.getY(i) / 7;
        pos.setXYZ(i, pos.getX(i) * (1 - t * 0.25), pos.getY(i) * 1.35, pos.getZ(i) * (1 - t * 0.25));
      }
      g.computeVertexNormals();
      cb.add(g, cols[k % 2]);
    }
    cb.box(2, 1.5, 2, '#8b5a35', 0, -12.5, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.box(0.08, 3.6, 0.08, '#333333', sx * 0.9, -10.2, sz * 0.9);
    this.balloon = new THREE.Mesh(cb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
    this.balloon.userData.pick = { kind: 'decor', id: 'balloon' };
    this.pickables.add(this.balloon);
    this.scene.add(this.balloon);
  }

  update(dtSim, dtReal, ctx) {
    this.time += dtReal;
    this._cam = ctx.cam;
    const { hour, weather, focus, dist, visitors } = ctx;
    // zone d'ombre proportionnelle au zoom
    const ext = clamp(dist * 0.62, 70, 210);
    const sc = this.sky.sun.shadow.camera;
    if (Math.abs(sc.right - ext) > 6) {
      sc.left = sc.bottom = -ext;
      sc.right = sc.top = ext;
    }
    this.sky.update(hour, weather, focus, dtReal, this.time, ctx.clear, dist);
    setNightMaterials(this.sky.night);
    this.halo.material.opacity = this.sky.night * 0.55;
    for (const id in this.slopes) {
      this.slopes[id].update(dtReal);
      this.slopes[id].lod(ctx.cam);
    }
    for (const id in this.plots) this.plots[id].update(dtReal);
    this.batch.update(dtReal, () => this._static());
    this.nature.update(dtReal);
    this.scenery.update(dtReal);
    this.ways.update(dtReal);
    if (this._cam) this.nature.lod(this._cam, dtReal);
    this._updateGrowth(dtReal);
    this.fx.update(dtReal, focus, weather, this.sky.night, dist, this.sky.clear);
    this._updateCars(Math.min(dtReal, 0.1), visitors);
    this._updateGroomers(dtReal, hour);
    const t = this.time * 0.02;
    this.balloon.position.set(Math.sin(t) * 210, 120 + Math.sin(this.time * 0.25) * 5, -20 + Math.cos(t) * 120);
    this.balloon.visible = this.sky.night < 0.7 && weather !== 'fog' && weather !== 'snow';
  }

  /** canons à neige actifs sur les pistes niveau 3+ */
  refreshCannons() {
    for (const id in this.slopes) {
      const s = this.slopes[id];
      const em = [];
      if (s.built && s.level >= 3) {
        const w = s.def.width / 2 + 1.5;
        const p = new THREE.Vector3(), q = new THREE.Vector3();
        for (let d = 20; d < s.length - 10; d += 45) {
          s.path.sample(d, w, p);
          s.path.sample(d, 0, q);
          const L = Math.hypot(q.x - p.x, q.z - p.z) || 1;
          em.push({ type: 'cannon', x: p.x, y: p.y + 2.6, z: p.z, dx: (q.x - p.x) / L, dz: (q.z - p.z) / L });
        }
      }
      this.fx.setEmitters('cannon:' + id, em);
    }
  }
}

export { NORTH_Z, SOUTH_Z };
