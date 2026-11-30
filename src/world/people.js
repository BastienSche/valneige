import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ColorBuilder } from './builder.js';
import { pick } from '../util.js';
import { mobile } from '../native.js';

const SCALE = 1.12;
const JACKETS = ['#e23b3b', '#2f6fd6', '#f2c230', '#2fa84f', '#e86aa6', '#7d4cc2', '#f08a24', '#2bb3a8', '#f5f5f5', '#25282f', '#ff5fa8', '#56c1ff', '#a4e04b'];
const PANTS = ['#23262d', '#3a4150', '#1f3358', '#5a2f3a', '#e6e6e6', '#4a3b2a', '#2b5a4a', '#8a2a2a'];
const SKINS = ['#f3cfb3', '#e5b48f', '#c98f66', '#8d5a3c', '#6a4028'];
const SKIS = ['#e23b3b', '#2f6fd6', '#f2c230', '#111318', '#f5f5f5', '#ff7a2a', '#2fd6a8'];

export function randomLook() {
  return {
    jacket: new THREE.Color(pick(JACKETS)), pants: new THREE.Color(pick(PANTS)),
    hat: new THREE.Color(pick(JACKETS)), skin: new THREE.Color(pick(SKINS)), skis: new THREE.Color(pick(SKIS)),
  };
}

function strip(g) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  return n;
}
const boxAt = (w, h, d, x, y, z, rx = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return strip(g);
};

const HID = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Rendu instancié de tous les visiteurs : 5 draw calls quel que soit leur nombre.
 */
export class People {
  constructor(scene, max = 360) {
    this.max = max;
    const mat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.75 });
    const matV = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.6, vertexColors: true });

    const legs = mergeGeometries([boxAt(0.25, 0.8, 0.32, -0.15, -0.4, 0), boxAt(0.25, 0.8, 0.32, 0.15, -0.4, 0)]);
    const torso = mergeGeometries([
      boxAt(0.64, 0.74, 0.42, 0, 0.37, 0),
      boxAt(0.17, 0.62, 0.2, -0.42, 0.4, 0.1, -0.35, -0.12),
      boxAt(0.17, 0.62, 0.2, 0.42, 0.4, 0.1, -0.35, 0.12),
    ]);
    const head = strip(new THREE.IcosahedronGeometry(0.27, mobile ? 0 : 1).translate(0, 0.98, 0));
    const cb = new ColorBuilder();
    cb.add(new THREE.SphereGeometry(0.3, mobile ? 6 : 9, mobile ? 3 : 5, 0, Math.PI * 2, 0, Math.PI / 2), '#ffffff', { y: 1.0 });
    cb.add(mobile ? new THREE.OctahedronGeometry(0.12, 0) : new THREE.IcosahedronGeometry(0.11, 0), '#ffffff', { y: 1.33 });
    cb.box(0.46, 0.13, 0.14, '#141821', 0, 0.99, 0.22);
    const hat = cb.build();
    const skis = mobile ? mergeGeometries([boxAt(0.14, 0.06, 2.1, -0.17, 0.04, 0.12), boxAt(0.14, 0.06, 2.1, 0.17, 0.04, 0.12)]) : mergeGeometries([
      boxAt(0.14, 0.05, 1.8, -0.17, 0.03, 0.05), boxAt(0.14, 0.05, 1.8, 0.17, 0.03, 0.05),
      boxAt(0.14, 0.05, 0.28, -0.17, 0.09, 1.02, -0.5), boxAt(0.14, 0.05, 0.28, 0.17, 0.09, 1.02, -0.5),
    ]);
    this.parts = {
      pants: new THREE.InstancedMesh(legs, mat, max),
      jacket: new THREE.InstancedMesh(torso, mat, max),
      skin: new THREE.InstancedMesh(head, mat, max),
      hat: new THREE.InstancedMesh(hat, matV, max),
      skis: new THREE.InstancedMesh(skis, mat, max),
    };
    const white = new THREE.Color('#ffffff');
    for (const k in this.parts) {
      const m = this.parts[k];
      m.frustumCulled = false;
      m.castShadow = k !== 'skin';
      m.receiveShadow = false;
      for (let i = 0; i < max; i++) {
        m.setMatrixAt(i, HID);
        m.setColorAt(i, white);
      }
      m.count = 0;
      scene.add(m);
    }
    this.free = [];
    for (let i = max - 1; i >= 0; i--) this.free.push(i);
    this.used = 0;
    this.live = new Uint8Array(max);
    this.base = new THREE.Matrix4();
    this.loc = new THREE.Matrix4();
    this.tmp = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.s = new THREE.Vector3();
  }

  alloc(look) {
    if (!this.free.length) return -1;
    const i = this.free.pop();
    this.live[i] = 1;
    this.used = Math.max(this.used, i + 1);
    for (const k in this.parts) {
      this.parts[k].setColorAt(i, look[k]);
      this.parts[k].instanceColor.needsUpdate = true;
    }
    return i;
  }

  release(i) {
    if (i < 0) return;
    for (const k in this.parts) this.parts[k].setMatrixAt(i, HID);
    this.live[i] = 0;
    while (this.used > 0 && !this.live[this.used - 1]) this.used--;
    // les places basses d'abord : moins d'instances à envoyer
    let k = this.free.length;
    while (k > 0 && this.free[k - 1] < i) k--;
    this.free.splice(k, 0, i);
  }

  _part(mesh, i, ty, tz, rx, sy = 1, tx = 0, ry = 0) {
    this.e.set(rx, ry, 0, 'YXZ');
    this.q.setFromEuler(this.e);
    this.loc.compose(this._v.set(tx, ty, tz), this.q, this.s.set(1, sy, 1));
    this.tmp.multiplyMatrices(this.base, this.loc);
    mesh.setMatrixAt(i, this.tmp);
  }

  _v = new THREE.Vector3();

  write(v) {
    const i = v.slot;
    if (i < 0) return;
    const P = this.parts;
    if (v.pose === 'hidden') {
      for (const k in P) P[k].setMatrixAt(i, HID);
      return;
    }
    const sc = SCALE * (v.size || 1);
    let yOff = 0, hip = 0.8, legRot = 0, legS = 1, lean = 0.04, roll = v.roll || 0;
    let ski = 'flat'; // flat | shoulder | none | hang
    let pitchBody = 0;
    const ph = v.phase || 0;
    switch (v.pose) {
      case 'walk':
        hip = 0.8; yOff = Math.abs(Math.sin(ph)) * 0.1; legRot = Math.sin(ph) * 0.35; lean = 0.08; ski = v.hasGear ? 'shoulder' : 'none';
        roll = Math.sin(ph) * 0.05;
        break;
      case 'skate':
        hip = 0.76; legS = 0.95; lean = 0.22; roll = Math.sin(ph * 0.7) * 0.12;
        break;
      case 'ski':
        hip = 0.66; legS = 0.82; legRot = 0.08; lean = 0.38; pitchBody = v.pitch * 0.35;
        break;
      case 'jump':
        hip = 0.58; legS = 0.72; lean = 0.6;
        break;
      case 'stand':
        lean = 0.04 + Math.sin(ph * 0.4) * 0.03;
        ski = v.hasGear ? (v.onSnow ? 'flat' : 'shoulder') : 'none';
        break;
      case 'idle':
        lean = Math.sin(ph * 0.5) * 0.06; yOff = Math.abs(Math.sin(ph * 0.5)) * 0.04; ski = 'none';
        break;
      case 'sit':
        hip = 0.5; legRot = -1.15; lean = -0.08; ski = 'hang';
        break;
      case 'tbar':
        hip = 0.76; lean = -0.12; legS = 0.95;
        break;
      case 'bath':
        yOff = -0.15; hip = 0.15; legS = 0.2; lean = Math.sin(ph * 0.3) * 0.08; ski = 'none';
        break;
      case 'lounge':
        hip = 0.15; legRot = -1.5; lean = -0.5; ski = 'none';
        break;
      case 'fall':
        hip = 0.4; yOff = 0.25; lean = 0.2; roll = 1.45 + Math.sin(ph * 2) * 0.1; ski = 'fall';
        break;
    }
    this.e.set(v.flip || 0, v.yaw, roll, 'YXZ');
    this.q.setFromEuler(this.e);
    if (v.flip) {
      // rotation autour du bassin
      this._v.set(0, -0.9 * sc, 0).applyQuaternion(this.q);
      yOff += 0.9 * sc + this._v.y;
    }
    this.base.compose(this._v.set(v.pos.x, v.pos.y + yOff, v.pos.z), this.q, this.s.set(sc, sc, sc));
    this._part(P.pants, i, hip, 0, legRot - pitchBody * 0.2, legS);
    this._part(P.jacket, i, hip, 0, lean + pitchBody);
    this._part(P.skin, i, hip, 0, lean * 0.6 + pitchBody);
    this._part(P.hat, i, hip, 0, lean * 0.6 + pitchBody);
    if (ski === 'none') P.skis.setMatrixAt(i, HID);
    else if (ski === 'shoulder') this._part(P.skis, i, 1.25, -0.1, -1.1, 1, 0.34);
    else if (ski === 'hang') this._part(P.skis, i, 0.1, 0.8, 0.25);
    else if (ski === 'fall') this._part(P.skis, i, 0.5, 0.3, 0.5, 1, 0.3, 0.9);
    else this._part(P.skis, i, 0, 0.1, v.pitch || 0);
  }

  commit() {
    for (const k in this.parts) {
      const m = this.parts[k];
      m.count = this.used;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, this.used * 16);
      m.instanceMatrix.needsUpdate = true;
    }
  }
}
