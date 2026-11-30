import { view } from './native.js';
import * as THREE from 'three';
import { pickTerrain } from './world/terrain.js';
import { clamp } from './util.js';

const _d = new THREE.Vector3(), _f = new THREE.Vector3(), _v = new THREE.Vector3();

/**
 * Gestes de la caméra : le sol reste collé sous le doigt, le pincement zoome vers les doigts,
 * la torsion tourne, deux doigts vers le haut ou le bas inclinent. Fonctionne aussi quand un doigt
 * tombe sur une pastille posée sur la carte.
 */
export class TouchCam {
  constructor(rig) {
    this.r = rig;
    this.p = new Map();
    this.ray = new THREE.Raycaster();
    this.nd = new THREE.Vector2();
    this.vel = new THREE.Vector3();
    this.grab = new THREE.Vector3();
    this.focal = new THREE.Vector3();
    this.distTo = null;
    this.panning = false;
    this.two = null;
    const on = (ev, fn) => window.addEventListener(ev, fn, { passive: true });
    on('pointerdown', (e) => this._down(e));
    on('pointermove', (e) => { const q = this.p.get(e.pointerId); if (q) { q.x = e.clientX; q.y = e.clientY; } });
    for (const ev of ['pointerup', 'pointercancel']) on(ev, (e) => this._up(e));
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => this.reset());
    rig.dom.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    // la page elle-même ne doit jamais zoomer (iOS ignore user-scalable=no)
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  reset() { this.p.clear(); this.two = null; this.panning = false; this.vel.set(0, 0, 0); }
  get busy() { return this.p.size > 0; }

  _mine(e) { return e.pointerType === 'touch' && !this.r.locked && (e.target === this.r.dom || e.target.closest?.('#pins, #floaters')); }

  _down(e) {
    if (!this._mine(e)) return;
    if (e.isPrimary) this.p.clear(); // doigt oublié par le système
    this.p.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    this.vel.set(0, 0, 0);
    this.r.fly = null;
    if (this.p.size === 1) this._startPan();
    else { this.panning = false; this._startTwo(); }
  }

  _up(e) {
    if (!this.p.delete(e.pointerId)) return;
    this.two = null;
    if (this.p.size === 1) { this._startPan(true); this.vel.set(0, 0, 0); } else if (this.p.size >= 2) this._startTwo();
    else { if (!this.panning) this.vel.set(0, 0, 0); this.panning = false; }
  }

  _ray(x, y) {
    this.nd.set((x / view.w) * 2 - 1, -(y / view.h) * 2 + 1);
    this.ray.setFromCamera(this.nd, this.r.camera);
    return this.ray.ray;
  }
  /** point du plan horizontal y sous l'écran, ou faux si on regarde trop à plat */
  _plane(x, y, h, out) {
    const r = this._ray(x, y);
    if (r.direction.y > -0.06) return false;
    const t = (h - r.origin.y) / r.direction.y;
    if (t <= 0 || t > 1600) return false;
    out.copy(r.origin).addScaledVector(r.direction, t);
    return true;
  }
  _ground(x, y, out) {
    const r = this._ray(x, y);
    if (pickTerrain(r, out) > 0) return true;
    return this._plane(x, y, this.r.target.y, out);
  }

  _startPan(now = false) {
    const [q] = this.p.values();
    q.x0 = q.x;
    q.y0 = q.y;
    this.panning = now && this.r.c.touches.ONE !== -1;
    this.ok = this._ground(q.x, q.y, this.grab);
  }

  _pair() {
    const [a, b] = this.p.values();
    return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  _startTwo() {
    this.two = this._pair();
    this.distTo = this.r.distance;
    this._ground(this.two.x, this.two.y, this.focal);
    this.ok = this._ground(this.two.x, this.two.y, this.grab);
  }

  _wheel(e) {
    if (this.r.locked) return;
    e.preventDefault();
    this.r.fly = null;
    const k = e.ctrlKey ? 0.011 : e.deltaMode === 1 ? 0.04 : 0.0014;
    this.distTo = this._lim((this.distTo ?? this.r.distance) * Math.exp(clamp(e.deltaY, -160, 160) * k));
    if (!this._ground(e.clientX, e.clientY, this.focal)) this.focal.copy(this.r.target);
  }

  _lim(d) { return clamp(d, this.r.c.minDistance, this.r.c.maxDistance); }

  _shift(dx, dz) {
    const r = this.r;
    r.target.x += dx; r.target.z += dz;
    r.camera.position.x += dx; r.camera.position.z += dz;
  }

  /** garde le point saisi sous (x, y) */
  _drag(x, y, dt) {
    if (!this.ok || !this._plane(x, y, this.grab.y, _d)) return;
    _v.set(this.grab.x - _d.x, 0, this.grab.z - _d.z);
    const max = this.r.distance * 0.6;
    if (_v.length() > max) _v.setLength(max);
    this._shift(_v.x, _v.z);
    this.r.camera.updateMatrixWorld();
    if (dt > 0) {
      this.vel.lerp(_v.multiplyScalar(1 / dt), 0.4);
      this.vel.clampLength(0, this.r.distance * 1.5);
    }
  }

  update(dt) {
    const r = this.r, cam = r.camera, tg = r.target;
    if (this.p.size === 1) {
      const [q] = this.p.values();
      if (!this.panning && r.c.touches.ONE !== -1 && Math.hypot(q.x - q.x0, q.y - q.y0) > 7) {
        this.panning = true;
        this.ok = this._ground(q.x, q.y, this.grab);
        r.follow = null;
      }
      if (this.panning) this._drag(q.x, q.y, dt);
    } else if (this.p.size >= 2 && this.two) {
      const n = this._pair(), o = this.two;
      this.distTo = this._lim(this.distTo * Math.pow(o.d / n.d, 1.08));
      let da = n.a - o.a;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (r.drawing) this._drag(n.x, n.y, 0);
      else {
        const s = this._s || (this._s = new THREE.Spherical());
        s.setFromVector3(_d.copy(cam.position).sub(tg));
        s.theta += da - (n.x - o.x) * 0.0028;
        s.phi = clamp(s.phi - (n.y - o.y) * 0.0034, r.c.minPolarAngle, r.c.maxPolarAngle);
        cam.position.setFromSpherical(s).add(tg);
      }
      this.two = n;
      r.follow = null;
    } else if (!this.p.size && this.vel.lengthSq() > 4) {
      this.vel.multiplyScalar(Math.exp(-dt * 6.4));
      this._shift(this.vel.x * dt, this.vel.z * dt);
    }
    // zoom amorti, vers le point visé
    if (this.distTo !== null) {
      const d = r.distance;
      const nd = d + (this.distTo - d) * (1 - Math.exp(-dt * 17));
      const k = nd / d;
      if (!r.follow) {
        _f.set((this.focal.x - tg.x) * (1 - k), 0, (this.focal.z - tg.z) * (1 - k));
        const m = d * 0.25;
        if (_f.length() > m) _f.setLength(m);
        tg.add(_f);
        cam.position.add(_f);
      }
      cam.position.sub(tg).multiplyScalar(k).add(tg);
      if (Math.abs(nd - this.distTo) < 0.08 && this.p.size < 2) this.distTo = null;
    }
  }
}
