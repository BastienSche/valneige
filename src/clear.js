// Défrichage : on coupe la forêt parcelle par parcelle pour agrandir le village.
import * as THREE from 'three';
import { heightAt, pickTerrain } from './world/terrain.js';
import { ECON, UNLOCK } from './config.js';
import { fmtMoney } from './util.js';
import { sfx } from './audio.js';

const T = 28, GX = -106, GZ = 108, I0 = -5, I1 = 10, J0 = -2, J1 = 5;
export const tileKey = (i, j) => `${i},${j}`;
const ij = (key) => key.split(',').map(Number);
export function tileRect(key) {
  const [i, j] = ij(key);
  const x0 = GX + T * i, z0 = GZ + T * j;
  if (j === J0) return [x0, 45, x0 + T, i >= 8 ? 62 : z0 + T];
  return [x0, z0, x0 + T, z0 + T];
}
const flat = new Map();
/** terrain trop raide : pas de construction */
function buildable(key) {
  if (flat.has(key)) return flat.get(key);
  const [a, b, c, d] = tileRect(key);
  let lo = 1e9, hi = -1e9;
  for (let p = 0; p <= 4; p++) for (let q = 0; q <= 4; q++) { const y = heightAt(a + ((c - a) * p) / 4, b + ((d - b) * q) / 4); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  flat.set(key, hi - lo < 15);
  return flat.get(key);
}
const inside = (R, x, z) => R.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d);
/** parcelle déjà entièrement constructible */
function covered(R, key) {
  const [a, b, c, d] = tileRect(key);
  for (let p = 0; p <= 4; p++) for (let q = 0; q <= 4; q++) if (!inside(R, a + 0.5 + ((c - a - 1) * p) / 4, b + 0.5 + ((d - b - 1) * q) / 4)) return false;
  return true;
}
let tiles = null;
export function allTiles() {
  if (tiles) return tiles;
  const out = [];
  for (let j = J0; j <= J1; j++) for (let i = I0; i <= I1; i++) { const k = tileKey(i, j); if (buildable(k)) out.push(k); }
  return (tiles = out);
}
const around = (key) => { const [i, j] = ij(key); return [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].filter(([a, b]) => a >= I0 && a <= I1 && b >= J0 && b <= J1).map(([a, b]) => tileKey(a, b)); };

/** parcelles que l'on peut défricher maintenant (picked : déjà choisies, comptent comme acquises) */
export function freeTiles(game, picked = new Set()) {
  const R = game.town().rects, out = new Set();
  const mine = new Map();
  const own = (k) => { if (!mine.has(k)) mine.set(k, picked.has(k) || !!game.state.clear[k]); return mine.get(k); };
  for (const k of allTiles()) {
    if (picked.has(k) || game.state.clear[k] || covered(R, k)) continue;
    if (touches(R, k) || around(k).some(own)) out.add(k);
  }
  return out;
}
/** la parcelle touche-t-elle du terrain constructible ? */
function touches(R, key) {
  const [a, b, c, d] = tileRect(key);
  return R.some(([x0, z0, x1, z1]) => Math.min(c, x1) - Math.max(a, x0) > -0.5 && Math.min(d, z1) - Math.max(b, z0) > -0.5 && (Math.min(c, x1) - Math.max(a, x0) > 3 || Math.min(d, z1) - Math.max(b, z0) > 3));
}
/** parcelles à défricher pour bâtir dans cette emprise : liste, [] si rien à faire, null si impossible */
export function tilesFor(game, x0, z0, x1, z1) {
  const R = game.town().rects, need = new Set();
  for (let p = 0; p <= 6; p++) for (let q = 0; q <= 6; q++) {
    const x = x0 + ((x1 - x0) * p) / 6, z = z0 + ((z1 - z0) * q) / 6;
    if (inside(R, x, z)) continue;
    const k = allTiles().find((t) => { const [a, b, c, d] = tileRect(t); return x >= a && x <= c && z >= b && z <= d; });
    if (!k) return null;
    need.add(k);
  }
  // elles doivent se rattacher au village de proche en proche
  const got = new Set();
  for (let n = 0; n <= need.size; n++) for (const k of freeTiles(game, got)) if (need.has(k)) got.add(k);
  return got.size === need.size ? [...got] : null;
}

export function tileInfo(game, key) {
  const [a, b, c, d] = tileRect(key);
  let trees = 0;
  for (const t of game.world.nature.trees) if (!t.hidden && t.x >= a && t.x < c && t.z >= b && t.z < d) trees++;
  return { key, trees, wood: Math.round(trees * 7 * ECON.mult) };
}
/** coût total, arbres et bois d'un ensemble de parcelles */
export function clearQuote(game, keys) {
  const n0 = Object.keys(game.state.clear).length;
  let cost = 0, trees = 0, wood = 0;
  [...keys].forEach((k, n) => {
    const i = tileInfo(game, k);
    trees += i.trees;
    wood += i.wood;
    cost += 520 * Math.pow(1.07, n0 + n) * ECON.mult * ECON.hard * game.disc();
  });
  return { cost: Math.round(cost / 10) * 10, trees, wood, n: [...keys].length };
}

/** Outil de défrichage : on touche les parcelles, on valide, les arbres tombent. */
export class ClearTool {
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
    this.tags = document.createElement('div');
    document.getElementById('floaters').append(this.tags);
    this.ptrs = new Set();
    canvas.addEventListener('pointerdown', (e) => { if (!this.mode) return; this.ptrs.add(e.pointerId); this.d0 = this.ptrs.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
    for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => {
      if (!this.mode) return;
      this.ptrs.delete(e.pointerId);
      const d = this.d0;
      this.d0 = null;
      if (ev === 'pointerup' && d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 13 && performance.now() - d.t < 520) this._tap(e);
    });
  }

  get active() { return !!this.mode; }

  start() {
    if (!this.g.can('axe')) { sfx('error'); this.g.toast(`Couper la forêt se débloque au niveau ${UNLOCK.tool.axe}`, '🔒', 'bad'); return; }
    this.back = this.hud.keepNav();
    this.hud.place?.stop();
    this.hud.draw?.stop();
    this.stop();
    this.hud.closeSheet();
    this.mode = 'clear';
    this.sel = new Set();
    this.rig.drawing = true;
    this.rig.follow = null;
    if (this.hud.land) this.rig.shiftXTo = 0.2;
    this.hud.setHidden(true);
    this.el.style.display = '';
    this.rig.flyTo(new THREE.Vector3(6, 4, 108), window.innerHeight > window.innerWidth ? 330 : 250, { az: 0.02, polar: 0.5, time: 1 });
    this._ui();
    this._paint();
  }

  stop() {
    if (!this.mode) return;
    this.mode = null;
    this.ptrs.clear();
    this.rig.drawing = false;
    this.rig.shiftXTo = 0;
    this.el.style.display = 'none';
    this.hud.setHidden(false);
    this._wipe();
  }
  _wipe() {
    this.group.traverse((o) => o.geometry?.dispose());
    this.group.clear();
    this.tags.innerHTML = '';
    this.marks = [];
  }
  cancel() {
    const b = this.back;
    this.stop();
    b?.();
  }

  /** parcelle drapée sur le relief */
  _tile(key, color, op, line) {
    const [a, b, c, d] = tileRect(key), e = 0.7;
    const g = new THREE.PlaneGeometry(c - a - e * 2, d - b - e * 2, 6, 6).rotateX(-Math.PI / 2).translate((a + c) / 2, 0, (b + d) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)) + 0.7);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    m.renderOrder = 13;
    this.group.add(m);
    if (!line) return;
    const pts = [];
    const side = (x0, z0, x1, z1) => { for (let k = 0; k < 6; k++) pts.push(new THREE.Vector3(x0 + ((x1 - x0) * k) / 6, 0, z0 + ((z1 - z0) * k) / 6)); };
    side(a + e, b + e, c - e, b + e); side(c - e, b + e, c - e, d - e); side(c - e, d - e, a + e, d - e); side(a + e, d - e, a + e, b + e);
    for (const q of pts) q.y = heightAt(q.x, q.z) + 1;
    const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: line, transparent: true, opacity: 0.95, depthTest: false, fog: false }));
    l.renderOrder = 14;
    this.group.add(l);
  }

  _paint() {
    this._wipe();
    this.free = freeTiles(this.g, this.sel);
    for (const [a, b, c, d] of this.g.townRects()) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(c - a, d - b).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#39c6ff', transparent: true, opacity: 0.1, depthTest: false, depthWrite: false, fog: false }));
      m.position.set((a + c) / 2, 0.5, (b + d) / 2);
      this.group.add(m);
    }
    for (const k of this.sel) { this._tile(k, '#39e07a', 0.5, '#b6ffcf'); this._mark(k, true); }
    for (const k of this.free) { this._tile(k, '#ffb02e', 0.26, '#ffd98a'); this._mark(k, false); }
    this._stat();
  }
  _mark(key, on) {
    const [a, b, c, d] = tileRect(key), i = tileInfo(this.g, key);
    const e = document.createElement('div');
    e.className = 'dtag cut' + (on ? ' on' : '');
    e.textContent = on ? '✔' : i.trees ? `🌲 ${i.trees}` : '➕';
    this.tags.append(e);
    const x = (a + c) / 2, z = (b + d) / 2;
    (this.marks ||= []).push({ e, p: new THREE.Vector3(x, heightAt(x, z) + 5, z) });
  }

  _tap(e) {
    this.ray.setFromCamera(new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1), this.cam);
    const p = new THREE.Vector3();
    if (pickTerrain(this.ray.ray, p) <= 0) return;
    const hit = (k) => { const [a, b, c, d] = tileRect(k); return p.x >= a && p.x < c && p.z >= b && p.z < d; };
    const on = [...this.sel].find(hit), off = [...this.free].find(hit);
    if (on) {
      this.sel.delete(on);
      // celles qui ne tiennent plus au village
      for (let n = 0; n < 40; n++) { const ok = new Set(); for (let q = 0; q <= this.sel.size; q++) for (const k of freeTiles(this.g, ok)) if (this.sel.has(k)) ok.add(k); if (ok.size === this.sel.size) break; this.sel = ok; }
    } else if (off) this.sel.add(off);
    else { this._hint(inside(this.g.townRects(), p.x, p.z) ? 'Déjà constructible' : '⛔ Trop loin ou trop pentu : avance de proche en proche', true); return; }
    sfx('click');
    this._paint();
  }

  _hint(t, bad) {
    const h = this.el.querySelector('.dhint');
    h.textContent = t;
    h.classList.toggle('bad', !!bad);
    if (bad) sfx('error');
  }

  _ui() {
    this.el.innerHTML = `<div class="dtop"><button class="dx${this.back ? ' bk' : ''}" aria-label="${this.back ? 'Retour' : 'Annuler'}">${this.back ? '‹' : '✕'}</button><div class="dhint">🪓 Touche les parcelles à défricher</div><b class="dmoney num"><i>💰</i><span data-money>${fmtMoney(this.g.state.money)}</span></b></div>
      <div class="dbot"><div class="dstat num"></div><div class="drow"><button class="gbtn blue" data-a="all" aria-label="Tout choisir">▦</button><button class="gbtn green grow num" data-a="ok"></button></div></div>`;
    this.el.querySelector('.dx').addEventListener('click', () => { sfx('click'); this.cancel(); });
    this.el.querySelector('[data-a=all]').addEventListener('click', () => {
      sfx('click');
      if (this.sel.size) this.sel.clear();
      else for (const k of this.free) { this.sel.add(k); if (clearQuote(this.g, this.sel).cost > this.g.state.money) { this.sel.delete(k); break; } }
      this._paint();
    });
    this.el.querySelector('[data-a=ok]').addEventListener('click', () => this.ok());
  }
  _stat() {
    const q = (this.q = clearQuote(this.g, this.sel)), b = this.el.querySelector('[data-a=ok]');
    this.el.querySelector('.dstat').innerHTML = q.n ? `<b>🪓 ${q.trees} arbre${q.trees > 1 ? 's' : ''}</b><span>${q.n} parcelle${q.n > 1 ? 's' : ''}</span><span>🪵 bois +${fmtMoney(q.wood)}</span>` : '<span>Chaque parcelle défrichée devient constructible</span>';
    b.textContent = q.n ? `🪓 Défricher · ${fmtMoney(q.cost)}` : 'Choisis des parcelles';
    b.disabled = !q.n || q.cost > this.g.state.money;
    const a = this.el.querySelector('[data-a=all]');
    a.textContent = this.sel.size ? '✕' : '▦';
    const h = this.el.querySelector('.dhint');
    h.classList.remove('bad');
    h.textContent = '🪓 Touche les parcelles à défricher';
  }

  ok() {
    const keys = [...this.sel];
    if (!keys.length || !this.g.clearTiles(keys)) return;
    this.sel.clear();
    this._paint();
  }

  update() {
    if (!this.mode) return;
    const m = this.el.querySelector('[data-money]'), t = fmtMoney(this.g.state.money);
    if (m.textContent !== t) { m.textContent = t; this.el.querySelector('[data-a=ok]').disabled = !this.q?.n || this.q.cost > this.g.state.money; }
    const v = this._v || (this._v = new THREE.Vector3());
    for (const k of this.marks || []) {
      v.copy(k.p).project(this.cam);
      const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      k.e.style.display = on ? '' : 'none';
      if (on) k.e.style.transform = `translate(-50%,-50%) translate(${((v.x * 0.5 + 0.5) * window.innerWidth).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * window.innerHeight).toFixed(1)}px)`;
    }
  }
}
