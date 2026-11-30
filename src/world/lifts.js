import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LIFTS, LIFT_TYPES, lv } from '../config.js';
import { heightAt } from './terrain.js';
import { Polyline } from './paths.js';
import { Builder, ColorBuilder } from './builder.js';
import { MAT, makeSign } from './materials.js';
import { clamp, easeOutBack, easeInOut } from '../util.js';

const UP = new THREE.Vector3(0, 1, 0);

/** Câble : succession de prismes fins, ordonnés pour setDrawRange. */
function cableGeometry(points, r = 0.07) {
  const geos = [];
  const a = new THREE.Vector3();
  const q = new THREE.Quaternion();
  for (let i = 0; i < points.length - 1; i++) {
    a.subVectors(points[i + 1], points[i]);
    const L = a.length();
    if (L < 0.01) continue;
    q.setFromUnitVectors(UP, a.clone().normalize());
    const g = new THREE.CylinderGeometry(r, r, L, 4, 1, true).toNonIndexed();
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(points[i].clone().add(points[i + 1]).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    geos.push(g);
  }
  return mergeGeometries(geos, false);
}

function carrierGeometry(type, seats, color) {
  const cb = new ColorBuilder();
  if (type === 'telesiege') {
    const w = seats * 0.85 + 0.3;
    cb.box(0.12, 0.35, 0.5, '#555b66', 0, 0, 0);
    cb.box(0.1, 2.0, 0.1, '#8a919c', 0, -1.0, -0.15);
    cb.box(w, 0.1, 0.1, '#8a919c', 0, -2.0, -0.35);
    cb.box(w, 0.14, 0.75, color, 0, -2.75, 0.05);
    cb.box(w, 0.8, 0.12, color, 0, -2.3, -0.35, 0, -0.12);
    for (const s of [-1, 1]) {
      cb.box(0.08, 0.95, 0.08, '#8a919c', (s * w) / 2, -2.3, -0.3);
      cb.box(0.08, 0.08, 0.8, '#8a919c', (s * w) / 2, -2.15, 0.1);
    }
    cb.box(w, 0.07, 0.07, '#c7ccd3', 0, -2.1, 0.5);
    cb.box(w * 0.8, 0.07, 0.07, '#c7ccd3', 0, -3.3, 0.65);
  } else if (type === 'telecabine') {
    cb.box(0.3, 0.4, 0.9, '#555b66', 0, 0, 0);
    cb.box(0.14, 1.3, 0.14, '#8a919c', 0, -0.65, 0);
    cb.box(2.3, 0.2, 2.1, '#e9edf2', 0, -1.35, 0);
    cb.box(2.5, 0.75, 2.3, color, 0, -3.15, 0);
    cb.box(2.4, 1.05, 2.2, '#26384b', 0, -2.3, 0);
    cb.box(2.5, 0.16, 2.3, color, 0, -1.6, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.box(0.14, 1.3, 0.14, color, sx * 1.18, -2.3, sz * 1.08);
    cb.box(2.2, 0.12, 2.0, '#3a3f48', 0, -3.6, 0);
    for (const sx of [-1, 1]) cb.box(0.2, 0.9, 0.5, '#d8443a', sx * 1.36, -2.9, 0.3);
  } else {
    // téléski : perche
    cb.box(0.2, 0.25, 0.3, '#555b66', 0, 0, 0);
  }
  return cb.build();
}

function tramCabin(color) {
  const b = new Builder();
  const body = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.5, metalness: 0.15 });
  b.box(0.5, 0.5, 4.6, MAT.dark, 0, 0.15, 0);
  for (const z of [-1.8, -0.6, 0.6, 1.8]) b.cyl(0.4, 0.4, 0.3, 10, MAT.metal, 0, 0.25, z, 0, 0, Math.PI / 2);
  b.box(0.28, 3.2, 0.28, MAT.metal, 0, -1.6, 0);
  b.box(0.22, 2.6, 0.22, MAT.metal, 0, -2, 0.9, 0, 0.5);
  b.box(0.22, 2.6, 0.22, MAT.metal, 0, -2, -0.9, 0, -0.5);
  b.box(3.4, 0.25, 5.8, MAT.white, 0, -3.25, 0);
  b.box(3.6, 1.2, 6.0, body, 0, -6.0, 0);
  b.box(3.45, 1.5, 5.85, MAT.glass, 0, -4.75, 0);
  b.box(3.6, 0.4, 6.0, body, 0, -3.6, 0);
  b.box(3.64, 0.22, 6.04, MAT.white, 0, -5.55, 0);
  for (const sx of [-1, 1]) for (const z of [-2.9, -1, 1, 2.9]) b.box(0.18, 1.6, 0.18, body, sx * 1.72, -4.75, z);
  b.box(3.2, 0.2, 5.4, MAT.dark, 0, -6.7, 0);
  return b.build();
}

export class Lift {
  constructor(scene, id, pickables) {
    this.scene = scene;
    this.id = id;
    this.def = LIFTS[id];
    this.type = this.def.type;
    this.T = this.def.T ? { ...LIFT_TYPES[this.type], ...this.def.T } : LIFT_TYPES[this.type];
    this.pickables = pickables;
    this.built = false;
    this.level = 0;
    this.group = new THREE.Group();
    this.group.userData.pick = { kind: 'lift', id };
    scene.add(this.group);
    this.queue = [];
    this.running = false;
    this.speedK = 0; // démarrage / arrêt progressif
    this.servedToday = 0;
    this.onUnload = null;
    this.anim = 1;
    this.riderCount = 0;
    this.closed = false;
    this.speedMul = 1;

    const [bx, bz] = this.def.base;
    const [tx, tz] = this.def.top;
    this.base = new THREE.Vector3(bx, heightAt(bx, bz), bz);
    this.top = new THREE.Vector3(tx, heightAt(tx, tz), tz);
    this.dir = new THREE.Vector3(tx - bx, 0, tz - bz).normalize();
    this.lat = new THREE.Vector3(this.dir.z, 0, -this.dir.x);
    this.yaw = Math.atan2(this.dir.x, this.dir.z);
    this._computeProfile();
    // quai d'embarquement et point de sortie au sommet
    const g = this.T.gauge;
    this.loadPoint = this.base.clone().addScaledVector(this.lat, g);
    this.unloadPoint = this.top.clone().addScaledVector(this.lat, g * 0.5).addScaledVector(this.dir, -3);
    this.unloadPoint.y = heightAt(this.unloadPoint.x, this.unloadPoint.z);
  }

  _computeProfile() {
    const T = this.T;
    const len = Math.hypot(this.top.x - this.base.x, this.top.z - this.base.z);
    this.flatLen = len;
    const at = (d) => {
      const p = new THREE.Vector3(this.base.x + this.dir.x * d, 0, this.base.z + this.dir.z * d);
      p.y = heightAt(p.x, p.z);
      return p;
    };
    // nœuds : gare basse, pylônes, gare haute
    const nodes = [{ d: 0, y: this.base.y + T.stationH, tower: false }];
    if (this.type === 'telepherique') {
      const k = Math.max(2, Math.round(len / 105));
      const fs = k === 2 ? [0.34, 0.72] : Array.from({ length: k }, (_, i) => (i + 0.9) / (k + 0.8));
      for (const f of fs) nodes.push({ d: len * f, y: at(len * f).y + T.towerH, tower: true });
    } else {
      const n = Math.max(2, Math.round((len - 16) / T.towerSpacing));
      for (let i = 0; i <= n; i++) {
        const d = 8 + ((len - 16) * i) / n;
        nodes.push({ d, y: at(d).y + (i === 0 || i === n ? T.stationH + 0.6 : T.towerH), tower: true });
      }
    }
    nodes.push({ d: len, y: this.top.y + T.stationH, tower: false });
    // garde au sol : on rehausse les pylônes voisins si besoin
    for (let it = 0; it < 12; it++) {
      let ok = true;
      for (let i = 0; i < nodes.length - 1; i++) {
        const A = nodes[i], B = nodes[i + 1];
        for (let k = 1; k < 8; k++) {
          const t = k / 8;
          const d = A.d + (B.d - A.d) * t;
          const edge = Math.min(d, len - d);
          const clear = T.clearance * clamp(edge / 18, 0.35, 1);
          const y = A.y + (B.y - A.y) * t;
          const need = at(d).y + clear - y;
          if (need > 0.05) {
            ok = false;
            if (A.tower) A.y += need * (B.tower ? 0.6 : 1.1);
            if (B.tower) B.y += need * (A.tower ? 0.6 : 1.1);
          }
        }
      }
      if (ok) break;
    }
    this.nodes = nodes;
    const center = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      const A = nodes[i], B = nodes[i + 1];
      const span = B.d - A.d;
      const sag = span * 0.012;
      const steps = Math.max(2, Math.ceil(span / 7));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        const d = A.d + span * t;
        const p = at(d);
        p.y = A.y + (B.y - A.y) * t - sag * 4 * t * (1 - t);
        center.push(p);
      }
    }
    const last = at(len);
    last.y = nodes[nodes.length - 1].y;
    center.push(last);

    const g = T.gauge;
    const up = center.map((p) => p.clone().addScaledVector(this.lat, g));
    const down = center.map((p) => p.clone().addScaledVector(this.lat, -g)).reverse();
    this.up = new Polyline(up);
    this.down = new Polyline(down);
    // boucle fermée : montée, poulie haute, descente, poulie basse
    const loop = [...up];
    const C = center[center.length - 1], D = center[0];
    for (let k = 1; k < 8; k++) {
      const a = (k / 8) * Math.PI;
      loop.push(C.clone().addScaledVector(this.lat, g * Math.cos(a)).addScaledVector(this.dir, g * Math.sin(a)));
    }
    loop.push(...down);
    for (let k = 1; k < 8; k++) {
      const a = (k / 8) * Math.PI;
      loop.push(D.clone().addScaledVector(this.lat, -g * Math.cos(a)).addScaledVector(this.dir, -g * Math.sin(a)));
    }
    loop.push(up[0].clone());
    this.loop = new Polyline(loop);
    this.Lup = this.up.length;
  }

  // ─────────── construction ───────────
  build(level = 1, instant = false) {
    this.built = true;
    this.level = level;
    this._makeStructure();
    this._makeCarriers();
    this.anim = instant ? 1 : 0;
    this._applyAnim();
  }

  upgrade(level) {
    const old = this.carriers;
    this.level = level;
    this._makeStructure();
    this._makeCarriers(old);
    this.anim = 1;
    this._applyAnim();
  }

  /** le relief a bougé sous la ligne : on recale gares, pylônes et câbles */
  refit() {
    this.base.y = heightAt(this.base.x, this.base.z);
    this.top.y = heightAt(this.top.x, this.top.z);
    this._computeProfile();
    this.unloadPoint.y = heightAt(this.unloadPoint.x, this.unloadPoint.z);
    if (this.built) this.upgrade(this.level);
  }

  /** vendue : redevient un projet */
  unbuild() {
    this._disposeGroup();
    this.built = false;
    this.level = 0;
    this.queue.length = 0;
    this.riderCount = 0;
    this.carriers = this.tram = this.inst = this.poles = this.bars = this.merged = null;
    this.towers = [];
  }

  dispose() {
    this.showGhost(false);
    this._disposeGroup();
    this.scene.remove(this.group);
    this.built = false;
  }

  _disposeGroup() {
    this.onChange?.();
    this.pickables.delete(this.group);
    while (this.group.children.length) {
      const c = this.group.children[0];
      this.group.remove(c);
      c.traverse((o) => {
        if (o.geometry && !o.userData.shared) o.geometry.dispose();
      });
    }
  }

  _makeStructure() {
    this._disposeGroup();
    const T = this.T;
    this.towers = [];
    this.merged = null;
    for (const n of this.nodes) {
      if (!n.tower) continue;
      const x = this.base.x + this.dir.x * n.d;
      const z = this.base.z + this.dir.z * n.d;
      const gy = heightAt(x, z);
      const h = n.y - gy;
      const b = new Builder();
      const g = T.gauge;
      if (this.type === 'telepherique') {
        b.block(5, 1.2, 5, MAT.concrete, 0, -0.6, 0);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          // jambes inclinées
          b.box(0.5, h, 0.5, MAT.red, sx * 1.4, h / 2, sz * 1.1, 0, (-sz * 0.9) / h, (sx * 0.9) / h);
        }
        for (let y = 3; y < h - 2; y += 4) {
          const w = 2.9 - (y / h) * 0.9;
          b.box(w, 0.2, 0.2, MAT.white, 0, y, 1.1);
          b.box(w, 0.2, 0.2, MAT.white, 0, y, -1.1);
          b.box(0.2, 0.2, 2.2, MAT.white, 1.4 - y / h, y, 0);
          b.box(0.2, 0.2, 2.2, MAT.white, -1.4 + y / h, y, 0);
        }
        b.box(g * 2 + 1.6, 0.7, 1.2, MAT.red, 0, h - 0.6, 0);
        for (const s of [-1, 1]) b.box(0.5, 0.5, 4, MAT.metal, s * g, h - 0.15, 0);
        b.box(g * 2 + 1.4, 0.25, 1.1, MAT.snow, 0, h - 0.1, 0);
      } else {
        const r = this.type === 'telecabine' ? 0.55 : this.type === 'telesiege' ? 0.42 : 0.2;
        b.block(r * 4, 0.6, r * 4, MAT.concrete, 0, -0.2, 0);
        b.cyl(r * 0.75, r, h, 8, MAT.steel, 0, h / 2, 0);
        b.box(g * 2 + 0.6, r * 0.8, r * 0.9, MAT.metal, 0, h - 0.1, 0);
        for (const s of [-1, 1]) {
          b.box(0.3, 0.35, this.type === 'teleski' ? 1 : 2.2, MAT.dark, s * g, h - 0.05, 0);
          if (this.type !== 'teleski') for (const z of [-0.75, 0, 0.75]) b.cyl(0.24, 0.24, 0.18, 8, MAT.yellow, s * g, h - 0.12, z, 0, 0, Math.PI / 2);
        }
        b.box(g * 2 + 0.4, 0.14, r, MAT.snow, 0, h + r * 0.35, 0);
      }
      const t = b.build();
      t.position.set(x, gy, z);
      t.rotation.y = this.yaw;
      t.userData.pick = { kind: 'lift', id: this.id };
      this.towers.push(t);
      this.group.add(t);
    }
    this.stationB = this._station(true);
    this.stationB.position.copy(this.base);
    this.stationB.rotation.y = this.yaw;
    this.group.add(this.stationB);
    this.stationT = this._station(false);
    this.stationT.position.copy(this.top);
    this.stationT.rotation.y = this.yaw;
    this.group.add(this.stationT);

    // câbles
    const cables = [];
    cables.push(cableGeometry(this.up.pts, this.type === 'telepherique' ? 0.11 : 0.07));
    cables.push(cableGeometry(this.down.pts, this.type === 'telepherique' ? 0.11 : 0.07));
    this.cables = cables.map((g) => {
      const m = new THREE.Mesh(g, MAT.dark);
      this.group.add(m);
      return m;
    });
    this.group.traverse((o) => {
      if (o.isMesh) o.userData.pick = { kind: 'lift', id: this.id };
    });
    this.pickables.add(this.group);
  }

  _station(isBase) {
    const T = this.T;
    const g = T.gauge;
    const h = T.stationH;
    const b = new Builder();
    const col = new THREE.MeshStandardMaterial({ color: this.def.color, flatShading: true, roughness: 0.7 });
    // poulie (animée, séparée)
    const wheelB = new Builder();
    wheelB.cyl(g, g, 0.25, 20, MAT.metal, 0, 0, 0);
    wheelB.cyl(g * 0.82, g * 0.82, 0.32, 20, MAT.dark, 0, 0, 0);
    for (let k = 0; k < 4; k++) wheelB.box(g * 1.9, 0.36, 0.25, col, 0, 0, 0, (k * Math.PI) / 4);
    wheelB.cyl(0.4, 0.4, 0.7, 10, MAT.steel, 0, 0, 0);
    let wheel = null;
    if (this.type !== 'telepherique') {
      wheel = wheelB.build();
      wheel.userData.live = true;
      wheel.position.y = h + 0.1;
    }

    if (this.type === 'teleski') {
      b.cyl(0.35, 0.45, h + 0.6, 8, MAT.steel, 0, (h + 0.6) / 2, 0);
      b.box(1.4, 0.8, 1.4, col, 0, h + 0.7, 0);
      b.box(1.5, 0.15, 1.5, MAT.snow, 0, h + 1.2, 0);
      if (isBase) {
        b.block(3, 0.4, 3, MAT.concrete, -4.4, 0, 0);
        b.block(2.6, 2.4, 2.6, MAT.woodLight, -4.4, 0.4, 0);
        b.window(-4.4, 1.8, -1.3, Math.PI, 1.4, 1.0, null);
        b.window(-3.1, 1.8, 0, Math.PI / 2, 1.2, 1.0, null);
        b.gableRoof(3, 3, 1.1, MAT.roof, -4.4, 2.8, 0, { overhang: 0.4 });
      }
    } else if (this.type === 'telesiege') {
      b.block(g * 2 + 5, 0.3, 11, MAT.concrete, 0, 0, 0);
      b.box(0.9, h + 1.2, 1.1, MAT.steel, 0, (h + 1.2) / 2, 2.6);
      b.box(0.9, h + 1.2, 1.1, MAT.steel, 0, (h + 1.2) / 2, -3.0);
      b.box(1.2, 0.9, 8.6, MAT.metal, 0, h + 1.2, 0);
      b.box(g * 2 + 3.6, 0.5, 9.6, col, 0, h + 1.95, 0);
      b.box(g * 2 + 3.4, 0.35, 9.3, MAT.snow, 0, h + 2.35, 0);
      if (isBase) {
        b.block(3, 2.8, 3, MAT.woodLight, -g - 5, 0, 0);
        b.window(-g - 3.5, 1.7, 0, Math.PI / 2, 1.6, 1.1, null);
        b.window(-g - 5, 1.7, -1.5, Math.PI, 1.6, 1.1, null);
        b.gableRoof(3.2, 3.2, 1.1, MAT.roofSlate, -g - 5, 2.8, 0, { overhang: 0.4 });
      }
    } else if (this.type === 'telecabine') {
      const W = g * 2 + 7, D = 15, H = h + 3;
      b.block(W, 0.35, D, MAT.concrete, 0, 0, 0);
      for (const s of [-1, 1]) {
        b.block(0.5, H, D, MAT.concrete, (s * W) / 2, 0, 0);
        b.box(0.2, 2.2, D * 0.75, MAT.glass, s * (W / 2 + 0.2), H * 0.6, 0);
      }
      b.box(W + 1.4, 0.5, D + 1.5, col, 0, H + 0.2, 0, 0, 0.05);
      b.box(W + 1.1, 0.4, D + 1.2, MAT.snow, 0, H + 0.65, 0, 0, 0.05);
      b.box(1.0, H, 1.0, MAT.steel, 0, H / 2, 0);
      for (let k = -1; k <= 1; k++) b.box(W, 0.4, 0.4, MAT.metal, 0, H - 0.2, k * 5);
    } else {
      const W = g * 2 + 11, D = 17, H = h + 5;
      b.block(W, 1.0, D, MAT.stone, 0, -0.5, 0);
      for (const s of [-1, 1]) {
        b.block(1.0, H, D, MAT.concrete, (s * W) / 2, 0, 0);
        for (const z of [-5, 0, 5]) b.box(0.2, 3.4, 2.4, MAT.glass, s * (W / 2 + 0.55), H * 0.5, z);
      }
      b.block(W, H * 0.55, 1.0, MAT.concrete, 0, 0, isBase ? -D / 2 : -D / 2);
      b.box(W * 0.5, H * 0.35, 0.3, MAT.glass, 0, H * 0.75, -D / 2);
      b.box(W + 2, 0.8, D + 2, MAT.roofSlate, 0, H + 0.5, 0, 0, -0.08);
      b.box(W + 1.6, 0.5, D + 1.6, MAT.snow, 0, H + 1.1, 0, 0, -0.08);
      b.box(0.8, 0.8, D, MAT.steel, g, h + 1, 0);
      b.box(0.8, 0.8, D, MAT.steel, -g, h + 1, 0);
      b.box(W * 0.9, 0.6, 1, col, 0, H - 0.4, D / 2 + 0.3);
      if (!isBase) {
        // terrasse panoramique
        b.block(W, 0.5, 5, MAT.woodLight, 0, 0, -D / 2 - 2.5);
        b.box(W, 0.1, 0.1, MAT.woodDark, 0, 1.5, -D / 2 - 5);
        for (let x = -W / 2; x <= W / 2; x += 1.6) b.box(0.1, 1.1, 0.1, MAT.woodDark, x, 1, -D / 2 - 5);
      }
    }
    if (this.def.custom) b.block(g * 2 + 4, 6, 10, MAT.stone, 0, -6, 0);
    if (isBase) {
      const yS = this.type === 'teleski' ? 4.4 : this.type === 'telesiege' ? h + 1.95 : this.type === 'telecabine' ? h + 2 : h + 3.6;
      const zS = this.type === 'teleski' ? 1.8 : this.type === 'telesiege' ? -4.95 : this.type === 'telecabine' ? -7.8 : -9.1;
      const s = makeSign(this.def.name, { w: this.type === 'teleski' ? 5 : 9, h: this.type === 'teleski' ? 0.9 : 1.35, bg: '#1b2740', fg: '#ffffff', border: this.def.color });
      s.position.set(this.type === 'teleski' ? -4.4 : 0, this.type === 'teleski' ? 4.6 : yS, this.type === 'teleski' ? -1.7 : zS);
      s.rotation.y = Math.PI;
      b.addObject(s);
      // barrières de file
      for (let k = 0; k < 4; k++) for (const sx of [0.9, -0.9]) b.cyl(0.05, 0.05, 1.1, 5, MAT.orange, g + sx, 0.55, -7 - k * 2.4);
      for (const sx of [0.9, -0.9]) b.box(0.05, 0.08, 7.2, MAT.orange, g + sx, 1.0, -10.6);
      if (this.level >= 3) {
        for (const sx of [-1, 1]) {
          b.cyl(0.08, 0.1, 6, 6, MAT.steel, sx * (g + 4.5), 3, -6);
          b.box(1.5, 0.95, 0.05, col, sx * (g + 4.5) + 0.8, 5.4, -6);
        }
      }
      if (this.level >= 5) for (let k = 0; k < 12; k++) b.box(0.25, 0.25, 0.25, MAT.bulb, -g - 3 + (k * (g * 2 + 6)) / 11, h + (this.type === 'telepherique' ? 4.5 : 1.2), this.type === 'telesiege' ? -4.9 : -7.5);
    }
    const grp = b.build();
    if (wheel) {
      grp.add(wheel);
      grp.userData.wheel = wheel;
    }
    return grp;
  }

  _makeCarriers(old = null) {
    const T = this.T;
    if (this.type === 'telepherique') {
      const prev = this.tram;
      this.tram = prev || { t: 0, dirUp: true, state: 'dwell', timer: 4, cabins: [{ riders: [] }, { riders: [] }] };
      this.tram.cabins.forEach((c, i) => {
        c.mesh = tramCabin(i ? '#2f6fd6' : this.def.color);
        c.mesh.traverse((o) => { if (o.isMesh) o.userData.pick = { kind: 'lift', id: this.id }; });
        this.group.add(c.mesh);
      });
      return;
    }
    const spacing = lv(T.spacing, this.level);
    const n = Math.max(4, Math.floor(this.loop.length / spacing));
    const real = this.loop.length / n;
    this.carriers = [];
    for (let i = 0; i < n; i++) this.carriers.push({ s: i * real, riders: [] });
    const seats = lv(T.seats, this.level);
    if (old) {
      for (const oc of old) {
        for (const r of oc.riders) {
          let best = null, bd = 1e9;
          for (const c of this.carriers) {
            if (c.riders.length >= seats) continue;
            const d = Math.abs(c.s - oc.s);
            if (d < bd) { bd = d; best = c; }
          }
          (best || this.carriers[0]).riders.push({ v: r.v, seat: (best || this.carriers[0]).riders.length });
        }
      }
    }
    const geo = carrierGeometry(this.type, seats, this.def.color);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6 });
    this.inst = new THREE.InstancedMesh(geo, mat, n);
    this.inst.castShadow = true;
    this.inst.frustumCulled = false;
    this.group.add(this.inst);
    if (this.type === 'teleski') {
      const cb = new ColorBuilder();
      cb.box(0.07, 1, 0.07, '#3a3f48', 0, -0.5, 0);
      this.poles = new THREE.InstancedMesh(cb.build(), mat, n);
      const cb2 = new ColorBuilder();
      cb2.box(1.1, 0.09, 0.12, '#f08a24', 0, 0, 0);
      this.bars = new THREE.InstancedMesh(cb2.build(), mat, n);
      for (const m of [this.poles, this.bars]) {
        m.frustumCulled = false;
        this.group.add(m);
      }
    }
  }

  /** fusionne tous les pylônes par matériau (4 draw calls au lieu de ~40) */
  _mergeTowers() {
    if (this.merged) return;
    const by = new Map();
    for (const t of this.towers) {
      t.scale.set(1, 1, 1);
      t.updateMatrix();
      for (const m of t.children) {
        if (!by.has(m.material)) by.set(m.material, []);
        by.get(m.material).push(m.geometry.clone().applyMatrix4(t.matrix));
      }
      this.group.remove(t);
      t.traverse((o) => o.geometry?.dispose());
    }
    this.merged = new THREE.Group();
    for (const [mat, gs] of by) {
      const m = new THREE.Mesh(mergeGeometries(gs, false), mat);
      m.castShadow = m.receiveShadow = true;
      this.merged.add(m);
      for (const g of gs) g.dispose();
    }
    this.towers = [];
    this.group.add(this.merged);
  }

  // ─────────── animation de construction ───────────
  _applyAnim() {
    const a = this.anim;
    const done = a >= 1;
    const sc = (k) => Math.max(0.001, easeOutBack(clamp(k, 0, 1)));
    this.stationB.scale.setScalar(done ? 1 : sc(a / 0.2));
    this.stationT.scale.setScalar(done ? 1 : sc((a - 0.55) / 0.2));
    const n = this.towers.length;
    this.towers.forEach((t, i) => {
      const k = (a - 0.12 - (0.5 * i) / n) / 0.15;
      t.scale.set(1, done ? 1 : sc(k), 1);
      t.visible = done || k > 0;
    });
    const ck = clamp((a - 0.68) / 0.25, 0, 1);
    for (const m of this.cables) m.geometry.setDrawRange(0, done ? Infinity : Math.floor((m.geometry.attributes.position.count / 3) * ck) * 3);
    if (done) { this._mergeTowers(); this.onChange?.(); }
    const show = a > 0.92;
    if (this.inst) this.inst.visible = show;
    if (this.poles) this.poles.visible = this.bars.visible = show;
    if (this.tram) this.tram.cabins.forEach((c) => (c.mesh.visible = show));
  }

  // ─────────── file d'attente ───────────
  queueSpot(i, out) {
    const row = Math.floor(i / 8);
    const col = i % 8;
    const c = row % 2 === 0 ? col : 7 - col;
    out.copy(this.loadPoint).addScaledVector(this.dir, -(6.2 + c * 1.35)).addScaledVector(this.lat, row * 1.7);
    out.y = heightAt(out.x, out.z) + 0.02;
    return out;
  }

  get seats() {
    return lv(this.T.seats || this.T.capacity, this.level);
  }

  get queueWait() {
    // estimation du temps d'attente (s)
    if (this.type === 'telepherique') {
      const cyc = this.up.length / lv(this.T.speed, this.level) + lv(this.T.dwell, this.level);
      return (this.queue.length / lv(this.T.capacity, this.level)) * cyc + cyc * 0.4;
    }
    const interval = lv(this.T.spacing, this.level) / lv(this.T.speed, this.level);
    return (this.queue.length / this.seats) * interval;
  }

  /** débit horaire théorique (skieurs / minute réelle) */
  throughput(level = this.level) {
    const T = this.T;
    if (this.type === 'telepherique') {
      const cyc = this.up.length / (lv(T.speed, level) * this.speedMul) + lv(T.dwell, level);
      return (lv(T.capacity, level) / cyc) * 60;
    }
    return ((lv(T.seats, level) * lv(T.speed, level) * this.speedMul) / lv(T.spacing, level)) * 60;
  }

  leaveQueue(v) {
    const i = this.queue.indexOf(v);
    if (i >= 0) this.queue.splice(i, 1);
  }

  _board(list, cap) {
    while (list.length < cap && this.queue.length) {
      const v = this.queue[0];
      if (!v.readyForLift) break;
      this.queue.shift();
      const used = new Set(list.map((r) => r.seat));
      let seat = 0;
      while (used.has(seat)) seat++;
      list.push({ v, seat });
      v.onBoard(this);
      this.servedToday++;
    }
  }

  // ─────────── boucle ───────────
  update(dt, realDt, accept) {
    if (!this.built) return;
    if (this.anim < 1) {
      this.anim = Math.min(1, this.anim + realDt * 0.32);
      this._applyAnim();
      return;
    }
    const has = this.riderCount > 0;
    const target = this.running || has ? 1 : 0;
    this.speedK += clamp(target - this.speedK, -realDt * 0.6, realDt * 0.6);
    const T = this.T;
    accept = accept && !this.closed;
    const speed = lv(T.speed, this.level) * this.speedK * this.speedMul;
    let riders = 0;

    if (this.type === 'telepherique') {
      riders = this._updateTram(dt, speed, accept);
    } else {
      const total = this.loop.length;
      const seats = this.seats;
      const ds = speed * dt;
      const p = this._p || (this._p = new THREE.Vector3());
      const d = this._d || (this._d = new THREE.Vector3());
      const m4 = this._m4 || (this._m4 = new THREE.Matrix4());
      const q = this._q || (this._q = new THREE.Quaternion());
      const one = this._one || (this._one = new THREE.Vector3(1, 1, 1));
      const sv = this._sv || (this._sv = new THREE.Vector3());
      for (let i = 0; i < this.carriers.length; i++) {
        const c = this.carriers[i];
        const prev = c.s;
        c.s += ds;
        if (prev < this.Lup - 1 && c.s >= this.Lup - 1 && c.riders.length) {
          for (const r of c.riders) this.onUnload(r.v, this);
          c.riders.length = 0;
        }
        if (c.s >= total) {
          c.s -= total;
          if (accept) this._board(c.riders, seats);
        } else if (accept && c.s < 2.5 && c.riders.length < seats) {
          this._board(c.riders, seats);
        }
        this.loop.pointAt(c.s, p);
        this.loop.dirAt(c.s, d);
        const yaw = Math.atan2(d.x, d.z);
        q.setFromAxisAngle(UP, yaw);
        m4.compose(p, q, one);
        this.inst.setMatrixAt(i, m4);
        if (this.type === 'teleski') {
          const gy = heightAt(p.x, p.z);
          const onUp = c.s < this.Lup;
          const len = onUp && c.riders.length ? Math.max(0.8, p.y - gy - 1.0) : 1.6;
          m4.compose(p, q, sv.set(1, len, 1));
          this.poles.setMatrixAt(i, m4);
          p.y -= len;
          m4.compose(p, q, one);
          this.bars.setMatrixAt(i, m4);
        }
        for (const r of c.riders) {
          riders++;
          const v = r.v;
          if (this.type === 'telesiege') {
            const off = (r.seat - (seats - 1) / 2) * 0.85;
            v.pos.copy(p);
            v.pos.x += Math.cos(yaw) * off;
            v.pos.z += -Math.sin(yaw) * off;
            v.pos.y = p.y - 2.68 - 0.5;
            v.pose = 'sit';
            v.pitch = 0;
          } else if (this.type === 'telecabine') {
            v.pos.copy(p);
            v.pose = 'hidden';
          } else {
            const off = seats > 1 ? (r.seat - 0.5) * 0.9 : 0;
            v.pos.set(p.x + Math.cos(yaw) * off, 0, p.z - Math.sin(yaw) * off);
            v.pos.y = heightAt(v.pos.x, v.pos.z) + 0.02;
            const fx = v.pos.x + d.x * 1.5, fz = v.pos.z + d.z * 1.5;
            v.pitch = -Math.atan2(heightAt(fx, fz) - v.pos.y, 1.5);
            v.pose = 'tbar';
          }
          v.yaw = yaw;
          v.roll = 0;
        }
      }
      this.inst.instanceMatrix.needsUpdate = true;
      if (this.poles) this.poles.instanceMatrix.needsUpdate = this.bars.instanceMatrix.needsUpdate = true;
      const w = (speed * dt) / T.gauge;
      for (const st of [this.stationB, this.stationT]) if (st.userData.wheel) st.userData.wheel.rotation.y += w;
    }
    this.riderCount = riders;
  }

  _updateTram(dt, speed, accept) {
    const tr = this.tram;
    const T = this.T;
    const L = this.up.length;
    const cap = lv(T.capacity, this.level);
    // cabine 0 sur la voie "up", cabine 1 sur la voie "down" ; t = position de la cabine 0 (0 bas, 1 haut)
    const bottom = tr.t < 0.5 ? tr.cabins[0] : tr.cabins[1];
    if (tr.state === 'dwell') {
      tr.timer -= dt;
      if (accept) this._board(bottom.riders, cap);
      const waiting = this.queue.length > 0 || bottom.riders.length > 0;
      if (tr.timer <= 0 && this.speedK > 0.5 && (this.running || waiting || tr.cabins.some((c) => c.riders.length))) {
        tr.state = 'move';
        tr.k = 0;
        tr.from = tr.t < 0.5 ? 0 : 1;
      }
    } else {
      tr.k = Math.min(1, tr.k + (speed * dt) / L);
      const e = easeInOut(tr.k);
      tr.t = tr.from === 0 ? e : 1 - e;
      if (tr.k >= 1) {
        tr.t = tr.from === 0 ? 1 : 0;
        tr.state = 'dwell';
        tr.timer = lv(T.dwell, this.level);
        const top = tr.t > 0.5 ? tr.cabins[0] : tr.cabins[1];
        for (const r of top.riders) this.onUnload(r.v, this);
        top.riders.length = 0;
      }
    }
    const p = this._p || (this._p = new THREE.Vector3());
    let riders = 0;
    tr.cabins.forEach((c, i) => {
      const poly = i === 0 ? this.up : this.down;
      const f = i === 0 ? tr.t : tr.t; // voie "down" inversée : t=1 -> bas
      poly.pointAt(clamp(f, 0.006, 0.994) * poly.length, p);
      c.mesh.position.copy(p);
      c.mesh.rotation.y = this.yaw;
      c.sway = (c.sway || 0) + dt;
      c.mesh.rotation.z = tr.state === 'move' ? Math.sin(c.sway * 1.6) * 0.02 : 0;
      for (const r of c.riders) {
        riders++;
        r.v.pos.copy(p);
        r.v.pose = 'hidden';
      }
    });
    return riders;
  }

  /** évacue tout le monde (fin de journée) */
  flush() {
    const out = [...this.queue];
    this.queue.length = 0;
    for (const c of this.carriers || []) {
      for (const r of c.riders) out.push(r.v);
      c.riders.length = 0;
    }
    if (this.tram) for (const c of this.tram.cabins) {
      for (const r of c.riders) out.push(r.v);
      c.riders.length = 0;
    }
    return out;
  }

  showGhost(on) {
    if (on && !this.ghost) {
      const mat = new THREE.MeshBasicMaterial({ color: this.def.color, transparent: true, opacity: 0.75, depthWrite: false });
      this.ghost = new THREE.Group();
      this.ghost.add(new THREE.Mesh(cableGeometry(this.up.pts, 0.5), mat));
      for (const s of [this.base, this.top]) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 8, 16, 1, true), mat);
        m.position.copy(s).y += 4;
        this.ghost.add(m);
      }
      this.scene.add(this.ghost);
    } else if (!on && this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost.traverse((o) => o.geometry?.dispose());
      this.ghost = null;
    }
  }
}
