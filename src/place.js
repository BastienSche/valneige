import * as THREE from 'three';
import { BUILDINGS, PLOTS, DISTRICTS, FOOT, STREET_Z, GAPS_X, ALLEYS } from './config.js';
import { pickTerrain, heightAt } from './world/terrain.js';
import { buildModel } from './world/buildings.js';
import { fmtMoney, clamp } from './util.js';
import { sfx } from './audio.js';

const OK = new THREE.Color('#39e07a'), NO = new THREE.Color('#ff4b4b');
const HOLO = new THREE.MeshBasicMaterial({ color: '#39c6ff', transparent: true, opacity: 0.5, depthWrite: false });

/** emprise au sol [largeur, profondeur, décalage avant] */
export function footprint(type, rot = 0) {
  const [w, d] = FOOT[type] || [10, 9];
  return Math.abs(Math.sin(rot)) > 0.7 ? [d, w] : [w, d];
}

/** raison du refus, ou null si l'emplacement convient */
export function placeError(game, type, x, z, rot, ignore = null) {
  const [w, d] = footprint(type, rot);
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const deco = BUILDINGS[type].kind === 'deco';
  const inside = (px, pz) => game.townRects().some(([a, b, c, e]) => px >= a && px <= c && pz >= b && pz <= e);
  for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) if (!inside(px, pz)) return 'Hors de la ville';
  const hit = (a, b, c, e) => x0 < c && x1 > a && z0 < e && z1 > b;
  const pad = deco ? 0.3 : 1;
  if (hit(-170, STREET_Z - 5.6 - pad, 460, STREET_Z + 5.6 + pad)) return 'Sur la rue';
  for (const id in DISTRICTS) if (game.state.districts[id]) for (const s of DISTRICTS[id].streets) if (hit(s[0] - 4, s[1] - 4, s[2] + 4, s[3] + 4)) return 'Sur la rue';
  if (!deco) {
    for (const a of ALLEYS) if (hit(a - 2.2, STREET_Z, a + 2.2, 108)) return 'Laisse passer les piétons';
    for (const g of GAPS_X) if (z0 < 62 && hit(g - 2.2, 44, g + 2.2, 62)) return 'Passage vers les pistes';
  }
  for (const p of PLOTS) {
    if (p.id === ignore || !game.state.plots[p.id] || p.mountain) continue;
    const [pw, pd] = footprint(p.type, game.world.plots[p.id].rot);
    const g = deco || BUILDINGS[p.type].kind === 'deco' ? 0 : 2;
    if (hit(p.x - pw / 2 - g, p.z - pd / 2 - g, p.x + pw / 2 + g, p.z + pd / 2 + g)) return 'Trop près d’un bâtiment';
  }
  return null;
}

/** Choix de l'emplacement d'un bâtiment : glisser, tourner, valider. */
export class PlaceTool {
  constructor(game, rig, camera, canvas, hud) {
    Object.assign(this, { g: game, rig, cam: camera, canvas, hud });
    this.mode = null;
    this.ray = new THREE.Raycaster();
    this.group = new THREE.Group();
    game.world.scene.add(this.group);
    this.el = document.createElement('div');
    this.el.className = 'draw';
    this.el.style.display = 'none';
    document.getElementById('hud').append(this.el);
    this.ptrs = new Set();
    canvas.addEventListener('pointerdown', (e) => { if (!this.mode) return; this.ptrs.add(e.pointerId); if (this.ptrs.size === 1 && (e.pointerType !== 'mouse' || e.button === 0)) { this.drag = true; this._to(e); } else this.drag = false; });
    canvas.addEventListener('pointermove', (e) => { if (this.mode && (this.drag || (e.pointerType === 'mouse' && !e.buttons && !this.fixed))) this._to(e); });
    for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => { if (!this.mode) return; this.ptrs.delete(e.pointerId); if (this.drag) this.fixed = true; this.drag = false; });
  }

  get active() { return !!this.mode; }

  /** @param id  bâtiment existant à déplacer (sinon, construction) */
  start(type, id = null, at = null) {
    this.back = this.hud.keepNav();
    this.hud.closeSheet();
    this.type = type;
    this.id = id;
    this.fixed = true;
    const info = this.g.typeInfo(type);
    const e = id ? this.g.world.plots[id] : null;
    this.rot = e ? e.rot : at ? at.rot : 0;
    const t = this.rig.target;
    this.x = e ? e.pos.x : at ? at.x : clamp(Math.round(t.x), -90, 110);
    this.z = e ? e.pos.z : at ? at.z : clamp(Math.round(t.z), 52, 104);
    this.mode = id ? 'move' : 'build';
    this.cost = id ? 0 : info.cost;
    this.hud.setHidden(true);
    this.el.style.display = '';
    const c = this.rig.c;
    this._old = { one: c.touches.ONE, two: c.touches.TWO, left: c.mouseButtons.LEFT, mid: c.mouseButtons.MIDDLE };
    c.touches.ONE = -1;
    c.mouseButtons.LEFT = -1;
    c.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
    c.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    this.rig.drawing = true;
    if (this.hud.land) this.rig.shiftXTo = 0.2;
    this.rig.follow = null;
    if (e?.group) e.group.visible = false;
    if (!id && (!at || placeError(this.g, type, this.x, this.z, this.rot))) this._nearest();
    this._scene();
    this.rig.flyTo(new THREE.Vector3(this.x, 4, this.z + 4), window.innerHeight > window.innerWidth ? 120 : 92, { az: 0.02, polar: 0.62, time: 0.9 });
    this._ui();
    this._move();
  }

  /** première place libre autour du point regardé */
  _nearest() {
    const x0 = this.x, z0 = this.z;
    for (let r = 0; r < 150; r += 3) {
      for (let k = 0; k < Math.max(1, r); k++) {
        const a = (k / Math.max(1, r)) * Math.PI * 2;
        const x = Math.round(x0 + Math.cos(a) * r), z = Math.round(z0 + Math.sin(a) * r);
        const rot = z > STREET_Z && z < 112 ? Math.PI : 0;
        if (!placeError(this.g, this.type, x, z, rot, this.id)) { this.x = x; this.z = z; this.rot = rot; return; }
      }
    }
  }

  stop(keep = false) {
    if (!this.mode) return;
    const e = this.id ? this.g.world.plots[this.id] : null;
    if (e?.group && !keep) e.group.visible = true;
    this.mode = null;
    const c = this.rig.c;
    c.touches.ONE = this._old.one;
    c.touches.TWO = this._old.two;
    c.mouseButtons.LEFT = this._old.left;
    c.mouseButtons.MIDDLE = this._old.mid;
    this.rig.drawing = false;
    this.rig.shiftXTo = 0;
    this.el.style.display = 'none';
    this.hud.setHidden(false);
    this.ptrs.clear();
    this.group.traverse((o) => o.geometry?.dispose());
    this.group.clear();
  }

  /** annule et revient au menu d'où l'on vient */
  cancel() {
    const b = this.back;
    this.stop();
    b?.();
  }

  _scene() {
    const add = (geo, color, op, y, order = 14) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.position.y = y;
      m.renderOrder = order;
      this.group.add(m);
      return m;
    };
    // terrain constructible
    for (const [a, b, c, d] of this.g.townRects()) {
      const m = add(new THREE.PlaneGeometry(c - a, d - b).rotateX(-Math.PI / 2), '#39c6ff', 0.1, 0);
      m.position.set((a + c) / 2, 0.5, (b + d) / 2);
    }
    // emprises déjà prises
    for (const p of PLOTS) {
      if (!this.g.state.plots[p.id] || p.mountain || p.id === this.id) continue;
      const [w, d] = footprint(p.type, this.g.world.plots[p.id].rot);
      const m = add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), '#ff9a3c', 0.2, 0);
      m.position.set(p.x, heightAt(p.x, p.z) + 0.6, p.z);
    }
    const [w, d] = FOOT[this.type] || [10, 9];
    this.pad = add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), '#39e07a', 0.45, 0, 15);
    const lvl = this.id ? Math.min(5, this.g.state.plots[this.id]) : 1;
    const m = buildModel(this.type, lvl, 0);
    m.group.traverse((o) => { if (o.isMesh) { o.material = HOLO; o.castShadow = o.receiveShadow = false; o.renderOrder = 16; } });
    this.ghost = m.group;
    this.group.add(this.ghost);
    // flèche vers l'entrée
    this.arrow = add(new THREE.ConeGeometry(1.3, 3, 3).rotateX(Math.PI / 2), '#ffffff', 0.9, 0, 17);
  }

  _to(e) {
    const nd = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.ray.setFromCamera(nd, this.cam);
    const p = new THREE.Vector3();
    if (pickTerrain(this.ray.ray, p) <= 0) return;
    this.x = Math.round(p.x);
    this.z = Math.round(p.z);
    this._move();
  }

  _move() {
    const y = heightAt(this.x, this.z);
    this.err = placeError(this.g, this.type, this.x, this.z, this.rot, this.id);
    this.ghost.position.set(this.x, y, this.z);
    this.ghost.rotation.y = this.rot;
    this.pad.position.set(this.x, y + 0.7, this.z);
    this.pad.rotation.y = this.rot;
    this.pad.material.color.copy(this.err ? NO : OK);
    HOLO.color.copy(this.err ? NO : OK).lerp(new THREE.Color('#39c6ff'), 0.35);
    const d = (FOOT[this.type] || [10, 9])[1] / 2 + 3;
    this.arrow.position.set(this.x + Math.sin(this.rot) * d, y + 1.2, this.z + Math.cos(this.rot) * d);
    this.arrow.rotation.y = this.rot;
    this._stat();
  }

  _stat() {
    const h = this.el.querySelector('.dhint'), b = this.el.querySelector('[data-a=ok]');
    if (!h || !b) return;
    h.textContent = this.err ? '⛔ ' + this.err : this.mode === 'move' ? 'Glisse pour déplacer' : 'Glisse pour choisir l’endroit';
    h.classList.toggle('bad', !!this.err);
    const poor = this.g.state.money < this.cost;
    b.textContent = this.mode === 'move' ? '✔ Poser ici' : `✔ Construire · ${fmtMoney(this.cost)}`;
    b.disabled = !!this.err || poor;
  }

  _ui() {
    const d = BUILDINGS[this.type];
    this.el.innerHTML = `<div class="dtop"><button class="dx${this.back ? ' bk' : ''}" aria-label="${this.back ? 'Retour' : 'Annuler'}">${this.back ? '‹' : '✕'}</button><div class="dhint"></div><b class="dmoney num"><i>💰</i><span data-money>${fmtMoney(this.g.state.money)}</span></b></div>
      <div class="dbot"><div class="dstat"><b>${d.icon} ${d.name}</b><span>💖 +${d.appeal[0]}</span></div>
      <div class="drow"><button class="gbtn blue" data-a="rot" aria-label="Tourner">⟳</button><button class="gbtn green grow num" data-a="ok"></button></div></div>`;
    this.el.querySelector('.dx').addEventListener('click', () => { sfx('click'); this.cancel(); });
    this.el.querySelector('[data-a=rot]').addEventListener('click', () => { sfx('click'); this.rot = (this.rot + Math.PI / 2) % (Math.PI * 2); this._move(); });
    this.el.querySelector('[data-a=ok]').addEventListener('click', () => this.ok());
  }

  ok() {
    if (this.err) return;
    const { type, id, x, z, rot, mode } = this;
    if (mode === 'move') { this.stop(true); this.g.moveBuilding(id, x, z, rot); return; }
    if (this.g.state.money < this.cost) return;
    this.stop(true);
    this.g.buyPlaced(type, x, z, rot);
    // les décorations s'enchaînent
    if (BUILDINGS[type].kind === 'deco' && this.g.state.money >= this.g.typeInfo(type).cost) this.hud.askAgain?.(type, rot);
  }

  update() {
    if (!this.mode) return;
    const m = this.el.querySelector('[data-money]'), t = fmtMoney(this.g.state.money);
    if (m && m.textContent !== t) { m.textContent = t; this._stat(); }
  }
}
