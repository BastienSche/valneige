// La carte suit le doigt ou la souris au bord de l'écran pendant qu'on construit ou qu'on trace ; flèches du clavier partout.
import { view } from './native.js';
import * as THREE from 'three';

const _f = new THREE.Vector3();

export class EdgePan {
  constructor(rig, canvas) {
    this.rig = rig;
    this.mx = this.my = null; // souris
    this.keys = new Set();
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const ui = e.target !== canvas && e.target.closest?.('.dbot, .dtop, .dareas, .sheet, .modal, .side, .bottom, .top');
      this.mx = ui ? null : e.clientX;
      this.my = e.clientY;
      this.t = e.target;
    });
    document.addEventListener('pointerleave', () => { this.mx = null; });
    window.addEventListener('blur', () => { this.mx = null; this.keys.clear(); });
    const K = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' };
    window.addEventListener('keydown', (e) => { if (K[e.key] && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { this.keys.add(K[e.key]); } });
    window.addEventListener('keyup', (e) => this.keys.delete(K[e.key]));
  }

  /**
   * @param tool outil actif ou null ; finger : position du doigt qui dessine ou déplace, ou null
   * Renvoie la position à viser si la carte a bougé.
   */
  update(dt, tool, finger) {
    const w = view.w, h = view.h, r = this.rig;
    let kx = 0, ky = 0, at = null;
    if (finger) {
      const top = h * 0.2, bot = h * 0.6, sd = Math.min(90, w * 0.16);
      kx = finger.x < sd ? finger.x / sd - 1 : finger.x > w - sd ? (finger.x - w + sd) / sd : 0;
      ky = finger.y < top ? finger.y / top - 1 : finger.y > bot ? Math.min(1, (finger.y - bot) / (h * 0.14)) : 0;
      at = finger;
    } else if (tool && this.mx !== null) {
      const m = 64;
      kx = this.mx < m ? this.mx / m - 1 : this.mx > w - m ? (this.mx - w + m) / m : 0;
      ky = this.my < m ? this.my / m - 1 : this.my > h - m ? (this.my - h + m) / m : 0;
      at = { x: this.mx, y: this.my };
    }
    const K = this.keys;
    if (K.size && !r.locked) { kx += (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0); ky += (K.has('d') ? 1 : 0) - (K.has('u') ? 1 : 0); }
    if (!kx && !ky) return null;
    r.fly = null;
    r.follow = null;
    r.camera.getWorldDirection(_f).setY(0).normalize();
    const v = r.distance * 0.62 * Math.min(dt, 0.05);
    r.touch._shift((-_f.z * kx - _f.x * ky) * v, (_f.x * kx - _f.z * ky) * v);
    r.camera.updateMatrixWorld();
    return at;
  }
}
