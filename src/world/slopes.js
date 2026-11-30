import * as THREE from 'three';
import { THEME, SLOPES, DIFF, slopeQ } from '../config.js';
import { GroundPath, ribbonGeometry } from './paths.js';
import { heightAt } from './terrain.js';
import { Builder } from './builder.js';
import { MAT, makeSign } from './materials.js';
import { clamp } from '../util.js';

const textures = new Map();
/** neige damée + liserés à la couleur de la difficulté */
function corduroyTexture(color) {
  if (textures.has(color)) return textures.get(color);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 8) {
    g.fillStyle = x % 16 ? 'rgba(150,180,215,0.28)' : 'rgba(150,180,215,0.14)';
    g.fillRect(x, 0, 3, 64);
  }
  g.globalAlpha = 0.75;
  g.fillStyle = color;
  g.fillRect(0, 0, 7, 64);
  g.fillRect(249, 0, 7, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  textures.set(color, t);
  return t;
}

export class Slope {
  constructor(scene, id, pickables) {
    this.scene = scene;
    this.id = id;
    this.def = SLOPES[id]; // défini dans config ou enregistré par le joueur
    this.diff = DIFF[this.def.diff];
    this.pickables = pickables;
    this.built = false;
    this.level = 0;
    this.path = new GroundPath(this.def.pts);
    this.length = this.path.length;
    this.skiers = 0;
    this.closed = false; // fermée par le joueur
    this.shut = 0; // fermée par une avalanche (minutes restantes)
    this.groom = 0;
    this.access = 0;
    this.group = new THREE.Group();
    this.group.userData.pick = { kind: 'slope', id };
    scene.add(this.group);
    this.style = this.def.style || (this.def.diff === 'park' ? 'park' : 'classic');
    this._layout();
    this.reveal = 1;
    this.start = this.path.sample(0, 0, new THREE.Vector3());
    this.end = this.path.sample(this.length, 0, new THREE.Vector3());
    this.mid = this.path.sample(this.length * 0.5, 0, new THREE.Vector3());
  }

  get open() { return this.built && !this.closed && this.shut <= 0; }
  get quality() { return slopeQ(this.level) * [0.9, 1, 1.12][this.groom + 1]; }

  /** positions des éléments propres au style (tremplins, portes, bosses) */
  _layout() {
    const L = this.length;
    this.kickers = [];
    this.gates = [];
    this.moguls = [];
    if (this.style === 'park') {
      const n = Math.max(3, Math.min(7, Math.round(L / 42)));
      for (let k = 0; k < n; k++) this.kickers.push(L * (0.24 + (0.56 * k) / Math.max(1, n - 1)));
    } else if (this.style === 'slalom') {
      const w = this.def.width * 0.27;
      for (let d = 14, k = 0; d < L - 10; d += 11, k++) this.gates.push({ d, off: k % 2 ? w : -w });
    } else if (this.style === 'moguls') {
      const w = this.def.width / 2 - 1.4;
      for (let d = 12, k = 0; d < L - 12; d += 3.2, k++) {
        for (let o = -w + (k % 2 ? 1.2 : 0); o <= w; o += 2.6) this.moguls.push({ d, off: o });
      }
    }
  }

  /** relief modifié sous la piste */
  reshape() {
    this.path = new GroundPath(this.def.pts);
    this.length = this.path.length;
    this._layout();
    this.start = this.path.sample(0, 0, new THREE.Vector3());
    this.end = this.path.sample(this.length, 0, new THREE.Vector3());
    this.mid = this.path.sample(this.length * 0.5, 0, new THREE.Vector3());
    if (this.built) this._rebuildMesh();
  }

  unbuild() {
    this._clear();
    this.built = false;
    this.level = 0;
    this.skiers = 0;
  }

  dispose() {
    this.showGhost(false);
    this._clear();
    this.scene.remove(this.group);
    this.built = false;
  }

  _makeStyle() {
    const b = new Builder();
    const p = new THREE.Vector3();
    if (this.style === 'slalom') {
      this.gates.forEach((g, k) => {
        const mat = k % 2 ? MAT.blue : MAT.red;
        const a = Math.atan2(this.path.tx[this._i(g.d)], this.path.tz[this._i(g.d)]);
        for (const s of [-1.1, 1.1]) {
          this.path.sample(g.d, g.off + s, p);
          b.cyl(0.06, 0.06, 2.1, 5, mat, p.x, p.y + 1.05, p.z);
        }
        this.path.sample(g.d, g.off, p);
        b.box(2.2, 0.62, 0.05, mat, p.x, p.y + 1.7, p.z, a);
      });
    } else if (this.style === 'moguls') {
      for (const m of this.moguls) {
        this.path.sample(m.d, m.off, p);
        b.sphere(1.0, MAT.snow, p.x, p.y + 0.1, p.z, 1.15, 0.42, 1.15);
      }
    } else if (this.style === 'night') {
      const w = this.def.width / 2 + 1.6;
      let prev = null;
      for (let d = 8; d < this.length - 4; d += 18) {
        for (const s of [-1, 1]) {
          this.path.sample(d, s * w, p);
          b.cyl(0.09, 0.13, 5.2, 6, MAT.dark, p.x, p.y + 2.6, p.z);
          b.box(0.7, 0.4, 0.7, MAT.bulb, p.x, p.y + 5.3, p.z);
        }
        const q = this.path.sample(d, w, new THREE.Vector3());
        if (prev) for (let k = 1; k < 7; k++) {
          const t = k / 7;
          b.box(0.22, 0.22, 0.22, k % 2 ? MAT.bulb : MAT.neon, prev.x + (q.x - prev.x) * t, prev.y + (q.y - prev.y) * t + 5 - Math.sin(t * Math.PI) * 0.9, prev.z + (q.z - prev.z) * t);
        }
        prev = q;
      }
    } else if (this.style === 'park') return this._makePark();
    return b.byMat.size ? b.build({ shadow: false }) : null;
  }

  /** vrai si (x,z) se trouve dans le couloir de la piste */
  inCorridor(x, z, margin = 3) {
    return this.path.distanceTo(x, z) < this.def.width / 2 + margin;
  }

  _makeRibbon() {
    const g = ribbonGeometry(this.path, this.def.width, { across: 6, yOff: 0.26, vScale: 0.1 });
    const mat = new THREE.MeshStandardMaterial({
      map: corduroyTexture(this.diff.color), color: THEME.run || '#f7fbff', roughness: 0.85,
      polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -14,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    mesh.userData.pick = { kind: 'slope', id: this.id };
    return mesh;
  }

  _makeMarkers() {
    const b = new Builder();
    const col = new THREE.MeshStandardMaterial({ color: this.diff.color, flatShading: true, roughness: 0.6 });
    const w = this.def.width / 2 + 0.7;
    const p = new THREE.Vector3();
    const spacing = this.level >= 4 ? 8 : 14;
    for (let d = 4; d < this.length - 4; d += spacing) {
      for (const s of [-1, 1]) {
        this.path.sample(d, s * w, p);
        b.cyl(0.07, 0.07, 1.8, 5, col, p.x, p.y + 0.9, p.z);
        b.cyl(0.11, 0.11, 0.35, 5, MAT.orange, p.x, p.y + 1.75, p.z);
      }
    }
    if (this.level >= 4) {
      // filets de protection rouges dans les zones raides
      for (let d = 10; d < this.length - 10; d += 4) {
        if (this.path.gradeAt(d) < 0.45) continue;
        this.path.sample(d, w + 1.2, p);
        b.box(0.08, 1.2, 3.6, MAT.red, p.x, p.y + 0.6, p.z, Math.atan2(this.path.tx[0], this.path.tz[0]));
      }
    }
    if (this.level >= 3) {
      // canons à neige
      for (let d = 20; d < this.length - 10; d += 45) {
        this.path.sample(d, w + 1.5, p);
        b.cyl(0.14, 0.2, 2.2, 6, MAT.yellow, p.x, p.y + 1.1, p.z);
        b.cyl(0.55, 0.4, 1.0, 10, MAT.yellow, p.x, p.y + 2.4, p.z, Math.PI / 2 - 0.3);
      }
    }
    // grand panneau au départ
    const s = makeSign(this.def.name, { w: 5, h: 1.1, bg: this.diff.color, fg: '#ffffff', border: '#ffffff' });
    this.path.sample(2, w + 1.4, p);
    b.cyl(0.1, 0.1, 2.4, 6, MAT.woodDark, p.x, p.y + 1.2, p.z);
    s.position.set(p.x, p.y + 2.6, p.z);
    b.addObject(s);
    return b.build({ shadow: false });
  }

  _makePark() {
    const b = new Builder();
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    const kmat = MAT.snow;
    for (const d of this.kickers) {
      this.path.sample(d - 4, 0, p);
      this.path.sample(d, 0, q);
      const a = Math.atan2(this.path.tx[this._i(d)], this.path.tz[this._i(d)]);
      const g = new THREE.CylinderGeometry(0.01, 2.4, 2.2, 4, 1);
      b.add(g, kmat, { x: q.x, y: q.y + 0.9, z: q.z, rx: 0.35, ry: a + Math.PI / 4, sx: 1.5, sy: 1, sz: 1.5 });
      b.box(3.4, 0.5, 5, kmat, p.x, p.y + 0.4, p.z, a, -0.18);
      // drapeaux
      for (const s of [-1, 1]) {
        this.path.sample(d, s * 3, p);
        b.cyl(0.06, 0.06, 2.4, 5, MAT.orange, p.x, p.y + 1.2, p.z);
        b.box(0.9, 0.6, 0.04, s > 0 ? MAT.blue : MAT.pink, p.x + 0.5, p.y + 2.1, p.z, a);
      }
    }
    // rails
    for (const f of [0.12, 0.63, 0.88]) {
      const d = f * this.length;
      this.path.sample(d, -3, p);
      const a = Math.atan2(this.path.tx[this._i(d)], this.path.tz[this._i(d)]);
      b.box(0.25, 0.12, 6, MAT.neon, p.x, p.y + 0.8, p.z, a, 0.1);
      b.box(0.12, 0.8, 0.12, MAT.dark, p.x, p.y + 0.4, p.z, a);
    }
    return b.build();
  }

  _i(d) {
    return clamp(Math.floor((d / this.length) * (this.path.n - 1)), 0, this.path.n - 1);
  }

  build(level = 1, instant = false) {
    this.built = true;
    this.level = level;
    this._rebuildMesh();
    this.reveal = instant ? 1 : 0;
    this._applyReveal();
  }

  upgrade(level) {
    this.level = level;
    this._rebuildMesh();
    this._applyReveal();
  }

  _rebuildMesh() {
    this._clear();
    this.ribbon = this._makeRibbon();
    this.group.add(this.ribbon);
    this.markers = this._makeMarkers();
    this.group.add(this.markers);
    const deco = this._makeStyle();
    this.deco = deco;
    if (deco) this.group.add(deco);
    this.group.traverse((o) => {
      if (o.isMesh && !o.userData.pick) o.userData.pick = { kind: 'slope', id: this.id };
    });
    this.pickables.add(this.group);
  }

  _clear() {
    if (this.ribbon) this.ribbon.geometry.dispose();
    this.pickables.delete(this.group);
    while (this.group.children.length) {
      const c = this.group.children[0];
      this.group.remove(c);
      c.traverse?.((o) => {
        if (o.geometry) o.geometry.dispose();
      });
    }
    this.ribbon = null;
  }

  /** aperçu fantôme avant achat */
  showGhost(on) {
    if (on && !this.ghost) {
      const g = ribbonGeometry(this.path, this.def.width, { across: 4, yOff: 0.5, vScale: 0.1 });
      const mat = new THREE.MeshBasicMaterial({ color: this.diff.color === '#1d1f24' ? '#3a3f4a' : this.diff.color, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
      this.ghost = new THREE.Mesh(g, mat);
      this.scene.add(this.ghost);
    } else if (!on && this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost.geometry.dispose();
      this.ghost = null;
    }
  }

  _applyReveal() {
    if (!this.ribbon) return;
    const g = this.ribbon.geometry;
    const total = g.index.count;
    const rows = Math.floor(total / (6 * 6));
    const shown = Math.ceil(rows * this.reveal) * 36;
    g.setDrawRange(0, shown);
    if (this.markers) this.markers.visible = this.reveal > 0.55 && !this.far;
  }

  /** de loin, balises et décor sont invisibles : on ne les dessine pas */
  lod(cam) {
    if (!this.ribbon) return;
    const near = Math.min(cam.distanceTo(this.mid), cam.distanceTo(this.end), cam.distanceTo(this.start));
    this.far = near > 225;
    this.markers.visible = this.reveal > 0.55 && !this.far;
    if (this.deco) this.deco.visible = !this.far;
  }

  update(dt) {
    if (this.reveal < 1) {
      this.reveal = Math.min(1, this.reveal + dt * 0.45);
      this._applyReveal();
    }
  }
}

export const slopeHeight = heightAt;
