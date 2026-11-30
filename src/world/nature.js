import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ColorBuilder } from './builder.js';
import { heightAt, normalAt, HALF } from './terrain.js';
import { Noise } from '../noise.js';
import { THEME, TERRAIN } from '../config.js';
import { mulberry32, smoothstep, clamp } from '../util.js';
import { mobile } from '../native.js';

const LIGHT = mobile;

function pineGeometry(variant) {
  const cb = new ColorBuilder();
  const green = variant ? THEME.pines[2] : THEME.pines[0];
  const green2 = variant ? THEME.pines[3] : THEME.pines[1];
  cb.cyl(0.18, 0.26, 1.4, 5, '#5a3a22', 0, 0.7, 0);
  const layers = variant && !LIGHT ? 4 : 3;
  const seg = LIGHT ? 5 : 7;
  for (let i = 0; i < layers; i++) {
    const r = (variant ? 1.9 : 2.3) * (1 - i * 0.22);
    const h = (variant ? 2.4 : 2.7) * (1 - i * 0.1);
    const y = 1.0 + i * (variant ? 1.45 : 1.6);
    cb.add(new THREE.ConeGeometry(r, h, seg, 1, LIGHT), i % 2 ? green2 : green, { x: 0, y: y + h / 2, z: 0, ry: i * 0.6 });
    // neige sur les branches
    cb.add(new THREE.ConeGeometry(r * 0.72, h * 0.42, seg, 1, true), '#f2f6fb', { x: 0, y: y + h * 0.8, z: 0, ry: i * 0.6 + 0.3 });
  }
  return cb.build();
}

/** arbre vu de loin : une vingtaine de triangles */
function farPine(variant) {
  const cb = new ColorBuilder();
  const g1 = variant ? THEME.pines[2] : THEME.pines[0], g2 = variant ? THEME.pines[3] : THEME.pines[1];
  const r = variant ? 1.9 : 2.3, H = variant ? 6.2 : 5.9;
  cb.add(new THREE.ConeGeometry(r, H * 0.62, 5, 1, true), g1, { y: 1 + H * 0.31 });
  cb.add(new THREE.ConeGeometry(r * 0.68, H * 0.5, 5, 1, true), g2, { y: 1 + H * 0.66, ry: 0.5 });
  cb.add(new THREE.ConeGeometry(r * 0.46, H * 0.24, 4, 1, true), '#f2f6fb', { y: 1 + H * 0.84 });
  return cb.build();
}

function rockGeometry() {
  const g = new THREE.DodecahedronGeometry(1, 0);
  const p = g.attributes.position;
  const rnd = mulberry32(9);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.8 + rnd() * 0.5), p.getY(i) * (0.6 + rnd() * 0.4), p.getZ(i) * (0.8 + rnd() * 0.5));
  const cb = new ColorBuilder();
  cb.add(g, '#6a6461');
  cb.add(new THREE.DodecahedronGeometry(0.7, 0), '#f2f6fb', { y: 0.45, sy: 0.35 });
  return cb.build();
}

export class Nature {
  constructor(scene) {
    this.scene = scene;
    this.trees = [];
    this.stumps = [];
    this.blockers = []; // fonctions (x,z)=>bool pour zones interdites
  }

  /**
   * @param exclusion (x,z)=>bool  vrai si un arbre ne peut pas pousser ici
   * @param corridors [{id, test:(x,z)=>bool}]  arbres retirés quand l'élément est construit
   */
  build(exclusion, corridors) {
    const noise = new Noise(77);
    const rnd = mulberry32(2024);
    const items = [];
    const tries = 46000;
    for (let t = 0; t < tries; t++) {
      const x = (rnd() * 2 - 1) * (HALF - 20);
      const z = (rnd() * 2 - 1) * (HALF - 20);
      const h = heightAt(x, z);
      if (h > 125 * TERRAIN.rise / 95) continue;
      const n = normalAt(x, z);
      if (n.y < 0.8) continue;
      if (exclusion(x, z)) continue;
      const dens = noise.fbm(x * 0.012, z * 0.012, 3) * 0.5 + 0.5;
      const alt = 1 - smoothstep(70 * TERRAIN.rise / 95, 125 * TERRAIN.rise / 95, h);
      const nearVillage = (z > 40 && z < 150 && Math.abs(x - 10) < 175) ? 0.55 : 1;
      if (rnd() > dens * dens * 2.1 * alt * nearVillage * THEME.trees * (LIGHT ? 0.72 : 1)) continue;
      const tags = [];
      for (const c of corridors) if (c.test(x, z)) tags.push(c.id);
      items.push({ x, y: h, z, s: 0.8 + rnd() * 0.75, ry: rnd() * Math.PI * 2, v: rnd() < 0.45 ? 1 : 0, tags, hidden: false, anim: 0 });
      if (items.length > 6200) break;
    }
    this.trees = [];
    const geos = [pineGeometry(0), pineGeometry(1)];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
    this.mat = mat;
    this.geos = geos;
    this.far = [farPine(0), farPine(1)];
    this.meshes = [];
    this._addTrees(items, true);

    // rochers
    const rocks = [];
    for (let t = 0; t < 9000 && rocks.length < 500; t++) {
      const x = (rnd() * 2 - 1) * (HALF - 20);
      const z = (rnd() * 2 - 1) * (HALF - 20);
      const n = normalAt(x, z);
      const steep = n.y < 0.78;
      if (!steep && rnd() > 0.04) continue;
      if (exclusion(x, z)) continue;
      let blocked = false;
      for (const c of corridors) if (c.test(x, z)) { blocked = true; break; }
      if (blocked) continue;
      rocks.push({ x, y: heightAt(x, z), z, s: 1 + rnd() * (steep ? 3.5 : 1.5), ry: rnd() * 6 });
    }
    this.rocks = [];
    this._addRocks(rocks);

    this._buildDistant();
  }

  /** un InstancedMesh par bloc de terrain, pour que les blocs hors champ soient ignorés */
  _addTrees(items, instant) {
    const chunks = new Map();
    for (const it of items) {
      const key = `${it.v}_${Math.floor(it.x / 150)}_${Math.floor(it.z / 150)}`;
      if (!chunks.has(key)) chunks.set(key, []);
      chunks.get(key).push(it);
    }
    for (const list of chunks.values()) {
      const m = new THREE.InstancedMesh(this.geos[list[0].v], this.mat, list.length);
      m.castShadow = true;
      m.receiveShadow = true;
      list.forEach((it, i) => {
        it.mesh = m;
        it.index = i;
        this._setMatrix(it, it.hidden ? 0 : it.s);
      });
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
      // même tampon de positions, modèle simplifié pour les blocs éloignés
      const f = new THREE.InstancedMesh(this.far[list[0].v], this.mat, list.length);
      f.instanceMatrix = m.instanceMatrix;
      f.boundingSphere = m.boundingSphere;
      f.castShadow = !LIGHT;
      f.receiveShadow = false;
      f.visible = false;
      m.userData.far = f;
      this.scene.add(f);
      if (!instant) for (const it of list) if (!it.hidden) { it.grow = -Math.random() * 1.2; this._setMatrix(it, 0); }
      this.scene.add(m);
      this.meshes.push(m);
    }
    this.trees.push(...items);
  }

  _addRocks(list) {
    if (!list.length) return;
    const rm = new THREE.InstancedMesh(rockGeometry(), this.mat, list.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    list.forEach((r, i) => {
      r.mesh = rm;
      r.index = i;
      rm.setMatrixAt(i, m4.compose(p.set(r.x, r.y - 0.2 * r.s, r.z), q.setFromEuler(e.set(0, r.ry, 0)), sc.setScalar(r.s)));
    });
    rm.castShadow = true;
    rm.receiveShadow = true;
    rm.computeBoundingSphere();
    this.scene.add(rm);
    this.rocks.push(...list);
  }

  /** le sol va bouger : arbres et rochers de la zone disparaissent */
  clearZone(test, instant) {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const it of this.trees) if (!it.hidden && test(it.x, it.z)) {
      it.hidden = true;
      it.anim = instant ? 1 : 0.0001 + Math.random() * 0.3;
      if (instant) this._setMatrix(it, 0);
    }
    for (const r of this.rocks) if (!r.gone && test(r.x, r.z)) {
      r.gone = true;
      r.mesh.setMatrixAt(r.index, zero);
      r.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  /** abattage : les arbres tombent un à un, il reste des souches */
  cut(test, instant) {
    const dir = Math.random() * 6.28;
    for (const it of this.trees) {
      if (it.hidden || !test(it.x, it.z)) continue;
      it.hidden = true;
      it.anim = 1;
      if (instant) this._setMatrix(it, 0);
      else it.fall = { t: -0.15 - Math.random() * 1.9, a: dir + (Math.random() - 0.5) * 1.1 };
      if (this.stumps.length < 500 && it.ry % 1 < 0.45) this.stumps.push([it.x, it.y, it.z, 0.6 + it.s * 0.25, it.ry]);
    }
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const r of this.rocks) if (!r.gone && test(r.x, r.z)) { r.gone = true; r.mesh.setMatrixAt(r.index, zero); r.mesh.instanceMatrix.needsUpdate = true; }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
    this._stumpMesh();
  }
  /** rochers posés sur une piste */
  dropRocks(test) {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const r of this.rocks) {
      if (r.gone || !test(r.x, r.z, r.s)) continue;
      r.gone = true;
      r.mesh.setMatrixAt(r.index, zero);
      r.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  dropStumps(test) {
    const n = this.stumps.length;
    this.stumps = this.stumps.filter((s) => !test(s[0], s[2]));
    if (this.stumps.length !== n) this._stumpMesh();
  }
  _stumpMesh() {
    if (this.sm) { this.scene.remove(this.sm); this.sm.dispose(); this.sm = null; }
    if (!this.stumps.length) return;
    if (!this.sgeo) {
      const cb = new ColorBuilder();
      cb.cyl(0.36, 0.46, 0.55, 6, '#6b4529', 0, 0.2, 0);
      cb.cyl(0.34, 0.34, 0.06, 6, '#d9ab74', 0, 0.5, 0);
      this.sgeo = cb.build();
    }
    this.sm = new THREE.InstancedMesh(this.sgeo, this.mat, this.stumps.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    this.stumps.forEach(([x, , z, s, r], i) => this.sm.setMatrixAt(i, m4.compose(new THREE.Vector3(x, heightAt(x, z), z), q.setFromAxisAngle(up, r), new THREE.Vector3(s, s, s))));
    this.sm.receiveShadow = true;
    this.sm.computeBoundingSphere();
    this.scene.add(this.sm);
  }

  /** forêt et rochers d'un massif sorti de terre */
  plant(M, inside, corridors, seed, instant) {
    const noise = new Noise(77);
    const rnd = mulberry32(seed);
    const [x0, x1, z0, z1] = M.mask;
    const trees = [], rocks = [];
    const tries = Math.round(((x1 - x0) * (z1 - z0)) / 17);
    for (let t = 0; t < tries; t++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (Math.abs(x) > HALF - 12 || !inside(x, z)) continue;
      if (M.hub && Math.hypot(x - M.hub[0], z - M.hub[1]) < 44) continue;
      if (M.base && Math.hypot(x - M.base[0], z - M.base[1]) < 16) continue;
      const h = heightAt(x, z);
      const n = normalAt(x, z);
      const steep = n.y < 0.76;
      if (corridors.some((c) => c.test(x, z))) continue;
      if ((steep || M.tint === 'dragon') && rocks.length < 220 && rnd() < 0.05) {
        rocks.push({ x, y: h, z, s: 1 + rnd() * (steep ? 4 : 2), ry: rnd() * 6 });
        continue;
      }
      if (n.y < 0.74 || h > M.treeline) continue;
      const dens = noise.fbm(x * 0.012, z * 0.012, 3) * 0.5 + 0.5;
      if (rnd() > dens * dens * 1.9 * THEME.trees * (LIGHT ? 0.7 : 1) * (1 - smoothstep(M.treeline - 70, M.treeline, h))) continue;
      trees.push({ x, y: h, z, s: 0.8 + rnd() * 0.75, ry: rnd() * Math.PI * 2, v: rnd() < 0.45 ? 1 : 0, tags: [], hidden: false, anim: 0 });
      if (trees.length > 1500) break;
    }
    this._addTrees(trees, instant);
    this._addRocks(rocks);
  }

  /** ajoute un couloir après coup (piste / remontée tracée par le joueur) */
  addCorridor(id, test) {
    for (const it of this.trees) if (!it.tags.includes(id) && test(it.x, it.z)) it.tags.push(id);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const r of this.rocks) {
      if (r.gone || !test(r.x, r.z)) continue;
      r.gone = true;
      r.mesh.setMatrixAt(r.index, zero);
      r.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** repose les arbres après une modification du relief ; retire ceux trop proches */
  reseat(x, z, R, clearR) {
    const touched = new Set();
    for (const it of this.trees) {
      const d = Math.hypot(it.x - x, it.z - z);
      if (d > R) continue;
      if (d < clearR) it.hidden = true;
      it.y = heightAt(it.x, it.z);
      if (!it.hidden) this._setMatrix(it, it.s);
      else if (it.anim === 0) it.anim = 0.0001;
      touched.add(it.mesh);
    }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
  }

  /** arbre penché de « a » vers la direction dir */
  _tilt(it, dir, a, k) {
    const m4 = this._m4 || (this._m4 = new THREE.Matrix4());
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(dir), 0, -Math.sin(dir)), a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.ry));
    const s = it.s * k;
    m4.compose(new THREE.Vector3(it.x, it.y - 0.3 + 0.5 * Math.sin(a), it.z), q, new THREE.Vector3(s, s * (0.9 + (it.v ? 0.25 : 0)), s));
    it.mesh.setMatrixAt(it.index, m4);
  }

  /** le sol a bougé : arbres et souches se reposent dessus */
  ground(test) {
    const touched = new Set();
    for (const it of this.trees) {
      if (!test(it.x, it.z)) continue;
      it.y = heightAt(it.x, it.z);
      if (!it.hidden) { this._setMatrix(it, it.s); touched.add(it.mesh); }
    }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
    if (this.stumps.length) this._stumpMesh();
  }

  _setMatrix(it, s) {
    const m4 = this._m4 || (this._m4 = new THREE.Matrix4());
    const q = this._q || (this._q = new THREE.Quaternion());
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.ry);
    m4.compose(new THREE.Vector3(it.x, it.y - 0.3, it.z), q, new THREE.Vector3(s, s * (0.9 + (it.v ? 0.25 : 0)), s));
    it.mesh.setMatrixAt(it.index, m4);
  }

  /** retire (animé) les arbres d'un couloir de piste / remontée */
  clear(id, instant = false) {
    for (const it of this.trees) {
      if (!it.hidden && it.tags.includes(id)) {
        it.hidden = true;
        it.anim = instant ? 1 : 0.0001 + Math.random() * 0.6;
        if (instant) this._setMatrix(it, 0);
      }
    }
    if (instant) for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  /** détail selon la distance à la caméra */
  lod(cam, dt) {
    this.lt = (this.lt || 0) - dt;
    if (this.lt > 0) return;
    this.lt = 0.25;
    for (const m of this.meshes) {
      const b = m.boundingSphere, d = cam.distanceTo(b.center) - b.radius;
      const far = d > (LIGHT ? 150 : 320) + (m.userData.isFar ? -18 : 0);
      if (far === !!m.userData.isFar) continue;
      m.userData.isFar = far;
      m.visible = !far;
      m.userData.far.visible = far;
    }
  }

  update(dt) {
    let dirty = false;
    for (const it of this.trees) {
      if (it.fall) {
        const f = it.fall;
        f.t += dt;
        if (f.t < 0) continue;
        dirty = true;
        const k = f.t / 0.85;
        if (k < 1) this._tilt(it, f.a, 1.5 * k * k * k, 1);
        else {
          if (!f.hit) { f.hit = true; this.onFall?.(it.x + Math.sin(f.a) * 4 * it.s, it.y, it.z + Math.cos(f.a) * 4 * it.s); }
          const s = clamp((f.t - 1.7) / 0.5, 0, 1);
          this._tilt(it, f.a, 1.5 - 0.08 * Math.max(0, Math.sin((f.t - 0.85) * 9)) * Math.exp(-(f.t - 0.85) * 5), 1 - s * s);
          if (s >= 1) { it.fall = null; this._setMatrix(it, 0); }
        }
      } else if (it.hidden && it.anim < 1) {
        it.anim = Math.min(1, it.anim + dt * 1.6);
        const k = clamp((it.anim - 0.2) / 0.8, 0, 1);
        this._setMatrix(it, it.s * (1 - k * k));
        dirty = true;
      } else if (it.grow !== undefined) {
        it.grow += dt * 1.3;
        const k = clamp(it.grow, 0, 1);
        this._setMatrix(it, it.hidden ? 0 : it.s * k * (2 - k));
        if (k >= 1) it.grow = undefined;
        dirty = true;
      }
    }
    if (dirty) for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  _buildDistant() {
    // chaînes de montagnes lointaines
    const rnd = mulberry32(31);
    const sets = { always: [], near: [], far: [] };
    const ring = 26;
    for (let i = 0; i < ring + 17; i++) {
      const back = i >= ring; // seconde chaîne, loin derrière les massifs à acheter
      const a = back ? Math.PI + ((i - ring) / 16 - 0.5) * 2.5 : (i / ring) * Math.PI * 2 + rnd() * 0.1;
      const r = back ? 1150 + rnd() * 260 : 700 + rnd() * 250;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r - (back ? 420 : 80);
      const h = 160 + rnd() * 220 + (z < 0 ? 120 : 0);
      const w = (160 + rnd() * 140) * (back ? 1.25 : 1);
      const inNorth = !back && z < -300 && Math.abs(x) < 450 + w;
      const geos = back ? sets.far : inNorth ? sets.near : sets.always;
      const g = new THREE.ConeGeometry(w, h, 7 + Math.floor(rnd() * 3), 4);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k);
        if (y > -h / 2 + 1 && y < h / 2 - 1) p.setXYZ(k, p.getX(k) * (0.85 + rnd() * 0.3), y + (rnd() - 0.5) * h * 0.08, p.getZ(k) * (0.85 + rnd() * 0.3));
      }
      const ng = g.toNonIndexed();
      ng.deleteAttribute('uv');
      ng.computeVertexNormals();
      const np = ng.attributes.position;
      const col = new Float32Array(np.count * 3);
      for (let k = 0; k < np.count; k += 3) {
        // couleur par face : neige en haut, roche bleutée en bas
        const my = (np.getY(k) + np.getY(k + 1) + np.getY(k + 2)) / 3 / h + 0.5;
        const c = new THREE.Color(my > 0.52 + (rnd() - 0.5) * 0.15 ? '#eef3fa' : my > 0.3 ? '#b9c6d8' : '#93a3bb');
        for (let q = 0; q < 3; q++) {
          col[(k + q) * 3] = c.r;
          col[(k + q) * 3 + 1] = c.g;
          col[(k + q) * 3 + 2] = c.b;
        }
      }
      ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
      ng.applyMatrix4(new THREE.Matrix4().makeRotationY(rnd() * 6));
      ng.translate(x, h / 2 - 25, z);
      geos.push(ng);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
    this.distant = {};
    for (const k in sets) {
      this.distant[k] = new THREE.Mesh(mergeGeometries(sets[k], false), mat);
      this.scene.add(this.distant[k]);
    }
    this.distant.far.visible = false;
  }

  /** les terres du nord s'ouvrent : l'horizon recule */
  openNorth() {
    this.distant.near.visible = false;
    this.distant.far.visible = true;
  }
}
