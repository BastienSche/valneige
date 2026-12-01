import { view } from './native.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { heightAt } from './world/terrain.js';
import { TouchCam } from './touch.js';
import { clamp, lerp, easeInOut } from './util.js';

/** Caméra tactile : 1 doigt = déplacer, 2 doigts = zoom + rotation. */
export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    const c = new OrbitControls(camera, dom);
    c.enableDamping = true;
    c.dampingFactor = 0.09;
    c.screenSpacePanning = false;
    c.minDistance = 26;
    c.maxDistance = 520;
    c.minPolarAngle = 0.3;
    c.maxPolarAngle = 1.38;
    c.rotateSpeed = 0.55;
    c.zoomSpeed = 1.0;
    c.panSpeed = 1.0;
    c.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    c.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.c = c;
    // la souris garde OrbitControls ; le tactile et la molette passent par TouchCam (plus fluide)
    c.enableZoom = false;
    dom.removeEventListener('pointerdown', c._onPointerDown);
    dom.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') c._onPointerDown(e); });
    this.touch = new TouchCam(this);
    this.fly = null;
    this.shift = 0; // décalage vertical écran (fraction) quand un panneau est ouvert
    this.shiftTo = 0;
    this.shiftX = 0; // idem en largeur (paysage)
    this.shiftXTo = 0;
    this.shake = 0;
    this.locked = false; // mode ski
    this.follow = null; // visiteur suivi
    this.setBounds({ x0: -190, x1: 200, z0: -250, z1: 150, max: 520 });
    this._tap();
  }

  /** domaine que la caméra peut parcourir (s'agrandit avec les massifs) */
  setBounds(b) {
    this.bounds = b;
    this.c.maxDistance = b.max;
  }

  get target() { return this.c.target; }
  get distance() { return this.camera.position.distanceTo(this.c.target); }

  _tap() {
    let down = null;
    let count = 0;
    this.dom.addEventListener('pointerdown', (e) => {
      count++;
      down = count === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
      this.fly = null;
      this.onTouch?.();
    });
    const up = (e) => {
      count = Math.max(0, count - 1);
      const moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) : 0;
      if (moved > 14 && e.button === 0) this.follow = null;
      if (down && !this.drawing && !this.locked && moved < (e.pointerType === 'touch' ? 13 : 9) && performance.now() - down.t < 520) this.onTap?.(e.clientX, e.clientY, e.pointerType);
      down = null;
    };
    this.dom.addEventListener('pointerup', up);
    this.dom.addEventListener('pointercancel', () => { count = Math.max(0, count - 1); down = null; });
    this.dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** survol animé vers un point. */
  flyTo(p, dist, { az = null, polar = null, time = 1.2 } = {}) {
    const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.target));
    const to = { x: p.x, y: p.y, z: p.z, r: dist, th: az ?? s.theta, ph: polar ?? s.phi };
    let dth = to.th - s.theta;
    while (dth > Math.PI) dth -= Math.PI * 2;
    while (dth < -Math.PI) dth += Math.PI * 2;
    this.fly = { t: 0, time, from: { x: this.target.x, y: this.target.y, z: this.target.z, r: s.radius, th: s.theta, ph: s.phi }, to: { ...to, th: s.theta + dth } };
  }

  update(dt) {
    const cam = this.camera;
    if (this.quake > 0) { this.quake -= dt; this.shake = Math.max(this.shake, 0.55); }
    const tg = this.target;
    if (this.locked) {
      this.c.enabled = false;
      this.fly = null;
      if (this.shift || this.shiftX) { this.shift = this.shiftTo = this.shiftX = this.shiftXTo = 0; cam.clearViewOffset(); }
      return;
    }
    if (this.follow && !this.follow.alive) this.follow = null;
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.time);
      const e = easeInOut(f.t);
      const L = (k) => lerp(f.from[k], f.to[k], e);
      tg.set(L('x'), L('y'), L('z'));
      const s = new THREE.Spherical(L('r'), clamp(L('ph'), 0.1, 1.45), L('th'));
      cam.position.setFromSpherical(s).add(tg);
      cam.lookAt(tg);
      if (f.t >= 1) this.fly = null;
      this.touch.distTo = null;
      this.touch.vel.set(0, 0, 0);
      this.c.enabled = false;
    } else {
      this.c.enabled = true;
      this.touch.update(dt);
      this.c.update();
      const B = this.bounds;
      const cx = clamp(tg.x, B.x0, B.x1), cz = clamp(tg.z, B.z0, B.z1);
      cam.position.x += cx - tg.x;
      cam.position.z += cz - tg.z;
      tg.x = cx;
      tg.z = cz;
      if (this.follow) {
        const f = this.follow.pos;
        const k = clamp(dt * 5, 0, 1);
        const mx = (f.x - tg.x) * k, mz = (f.z - tg.z) * k;
        tg.x += mx; cam.position.x += mx;
        tg.z += mz; cam.position.z += mz;
      }
      const ty = this.follow ? this.follow.pos.y + 1.5 : heightAt(tg.x, tg.z) + 3;
      const dy = (ty - tg.y) * clamp(dt * (this.touch.busy ? 2.5 : 5), 0, 1);
      tg.y += dy;
      cam.position.y += dy;
    }
    // recentre la scène à côté du panneau ouvert
    const ok = (v) => (Math.abs(v) < 2 ? v : 0); // une mesure folle rendrait tout l'écran noir
    this.shiftTo = ok(this.shiftTo);
    this.shiftXTo = ok(this.shiftXTo);
    const moving = (v, to) => (Math.abs(to - ok(v)) < 0.0006 ? to : lerp(ok(v), to, clamp(dt * 7, 0, 1)));
    if (this.shift || this.shiftTo || this.shiftX || this.shiftXTo) {
      this.shift = moving(this.shift, this.shiftTo);
      this.shiftX = moving(this.shiftX, this.shiftXTo);
      if (!this.shift && !this.shiftX) cam.clearViewOffset();
      else {
        const w = view.w, h = view.h;
        cam.setViewOffset(w, h, this.shiftX * w, this.shift * h, w, h);
      }
    }
    // la caméra ne traverse pas la montagne
    const floor = heightAt(cam.position.x, cam.position.z) + 5;
    if (cam.position.y < floor) cam.position.y = floor;
  }
}
