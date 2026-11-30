import { rowPager } from './ui/pager.js';
import { view } from './native.js';
import * as THREE from 'three';
import { LIFTS, SLOPES, STYLES, DIFF, LIFT_KITS, MASSIFS, UNLOCK, lv, diffOf } from './config.js';
import { pickTerrain, heightAt } from './world/terrain.js';
import { GroundPath, ribbonGeometry } from './world/paths.js';
import { smoothRun, floodRun, escapes } from './world/router.js';
import { fmtMoney, fmtShort, clamp } from './util.js';
import { sfx } from './audio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const GREY = new THREE.Color('#5d6675');
const GRADE_COL = [[0.3, '#39d66b'], [0.47, '#3d8bff'], [0.62, '#ff4747'], [0.8, '#2a2d38'], [9, '#a32cf0']].map(([g, c]) => [g, new THREE.Color(c)]);

/** Outil de tracé : pistes dessinées au doigt, remontées posées en deux touches. */
export class DrawTool {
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
    canvas.addEventListener('pointerdown', (e) => this._down(e));
    canvas.addEventListener('pointermove', (e) => this._move(e));
    for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => this._up(e, ev));
    this.ptrs = new Set();
    // zones où la remontée peut être posée
    this.zone = new THREE.Group();
    game.world.scene.add(this.zone);
  }

  get active() { return !!this.mode; }

  // ────────── ouverture ──────────
  /**
   * Tracé guidé : on choisit un sommet, puis une piste proposée ou des zones à toucher.
   * Le dessin au doigt reste disponible (✏️).
   */
  startSlope(liftId = null) {
    if (this._locked()) return;
    this._enter('slope');
    this.style = 'classic';
    this.width = 12;
    this.free = false;
    this._reset();
    this.name = this.g.pisteName();
    const built = Object.values(this.g.world.lifts).filter((l) => l.built);
    for (const l of built) this._ring(l.top, '#ffd23a', l.id);
    this._finishLine();
    for (const h of this.g.world.hubs()) this._hubGoal(h);
    const l = liftId && this.g.world.lifts[liftId]?.built ? this.g.world.lifts[liftId] : built.length === 1 ? built[0] : null;
    if (l) this._summit(l);
    else { this._viewTops(built); this._ui(); }
  }

  /** montre tous les sommets d'où l'on peut partir */
  _viewTops(list) {
    const area = this._area();
    const tops = list.filter((l) => !l.def.massif && l.top.z > -330);
    if (area || tops.length < 2) { this._viewArea(area); return; }
    const b = new THREE.Box3().setFromPoints(tops.map((l) => l.top)).expandByPoint(new THREE.Vector3(0, 0, 30)), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const a = view.w / view.h;
    this._view(c, clamp(Math.max((s.x + 130) / Math.min(0.85, a * 0.5), s.z + s.y * 0.6 + 170), 330, 560));
  }

  _reset() {
    this.pts = [];
    this.marks = [];
    this.lift = this.to = this.join = this.fl = this.esc = null;
    this.dead = false;
    this.finished = false;
    this.sugg = [];
    this.joinOpt = null;
    this._sg = (this._sg || 0) + 1;
    this._dropLines();
    this._wipeZones();
  }

  /** sommet choisi : propositions et zones atteignables */
  _summit(l) {
    this._reset();
    this.lift = l;
    // on part du côté qui descend
    let best = null;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, x = l.top.x + Math.cos(a) * 9, z = l.top.z + Math.sin(a) * 9;
      if (!this.g.world.inDomain(x, z)) continue;
      const y = heightAt(x, z) + heightAt(l.top.x + Math.cos(a) * 24, l.top.z + Math.sin(a) * 24);
      if (!best || y < best.y) best = { y, x, z };
    }
    const q = best || { x: l.top.x - l.dir.x * 7, z: l.top.z - l.dir.z * 7 };
    this.pts = [new THREE.Vector3(q.x, heightAt(q.x, q.z), q.z)];
    this._view(new THREE.Vector3(l.top.x * 0.9, l.top.y * 0.7, Math.min(30, l.top.z + 85)), clamp(l.top.y * 1.5, 250, 420));
    this._flood();
    this._suggest();
    this._touchMode();
    this._ui();
  }

  _touchMode() {
    const c = this.rig.c, f = this.mode === 'slope' && this.free && !this.finished;
    c.touches.ONE = f ? -1 : this._old.one;
    c.mouseButtons.LEFT = f ? -1 : this._old.left;
    c.mouseButtons.MIDDLE = f ? THREE.MOUSE.PAN : this._old.mid;
  }

  /** toutes les descentes possibles depuis le bout du tracé */
  _flood() {
    const p = this.pts[this.pts.length - 1], W = this.g.world;
    const top = this.lift.top;
    this.fl = floodRun(p.x, p.z, (x, z) => W.skiable(x, z, top), W.runExtra(0), { grade: 0.6, stiff: 5 });
    if (!this.esc) {
      const tops = Object.values(W.lifts).filter((l) => l.built && l.def.massif && l !== this.lift).map((l) => l.top);
      this.esc = escapes((x, z) => W.skiable(x, z, top), (x, z) => (z >= 34 && x > -148 && x < 160) || tops.some((t) => Math.hypot(t.x - x, t.z - z) < 14));
    }
    this.dead = !this.esc[this.fl.start];
    this._slopeZones();
  }

  /** zones atteignables, colorées selon la difficulté obtenue */
  _slopeZones() {
    this._wipeZones();
    if (!this.fl || this.finished || this.free) return;
    const pos = [], col = [], C = {}, st = this.fl.C, h = st * 0.47;
    for (const d in DIFF) C[d] = new THREE.Color(d === 'black' ? '#3a4358' : DIFF[d].color);
    let f0 = 0;
    for (let i = 1; i < this.pts.length; i++) f0 += Math.hypot(this.pts[i].x - this.pts[i - 1].x, this.pts[i].z - this.pts[i - 1].z);
    const y0 = this.pts[0].y;
    this.fl.each((k, x, z) => {
      if (z > 40.5) return;
      const y = heightAt(x, z), fl = f0 + this.fl.flat(k);
      if (fl < 16) return;
      const good = this.esc[k], c = good ? C[diffOf(y0 - y, fl)] : GREY;
      const q = [[-h, -h], [h, -h], [-h, h], [h, h]].map(([u, v]) => [x + u, heightAt(x + u, z + v) + 0.9, z + v]);
      for (const n of [0, 2, 1, 1, 2, 3]) { pos.push(...q[n]); col.push(c.r, c.g, c.b, good ? 0.46 : 0.2); }
    });
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
    m.renderOrder = 3;
    this.zone.add(m);
    this.zoneMat = m.material;
  }

  // ────────── pistes proposées ──────────
  /** arrivées possibles d'une carte de descentes : village, plateaux, sommets plus bas */
  _goals(f) {
    const out = [], W = this.g.world;
    let v = -1;
    f.each((k, x, z) => { if (z >= 34 && x > -140 && x < 155 && (v < 0 || f.dist[k] < f.dist[v])) v = k; });
    if (v >= 0) out.push({ k: v, to: null, label: 'Village', icon: '🏘️' });
    for (const l of Object.values(W.lifts)) {
      if (!l.built || l === this.lift || !l.def.massif) continue;
      let b = -1, bd = 16;
      f.each((k, x, z) => { const d = Math.hypot(x - l.top.x, z - l.top.z); if (d < bd) { bd = d; b = k; } });
      if (b >= 0 && f.drop(b) > 10) out.push({ k: b, to: { lift: l.id }, label: MASSIFS[l.def.massif].name, icon: MASSIFS[l.def.massif].icon });
    }
    return out;
  }

  /** quelques tracés tout prêts, du plus facile au plus raide */
  _suggest() {
    const id = ++this._sg, p = this.pts[0], W = this.g.world, base = W.runExtra(0);
    const V = [[0.25, 46, 0.5], [0.4, 16, 1.1], [0.56, 7, 0.8], [3, 0, 0], [0.33, 26, 1.6]];
    let n = 0;
    this.busy = true;
    const step = () => {
      if (id !== this._sg || this.mode !== 'slope' || this.finished) return;
      const [grade, stiff, w] = V[n], ph = n * 2.4;
      const f = floodRun(p.x, p.z, (x, z) => W.skiable(x, z, this.lift.top), (x, z) => base(x, z) + w * (Math.sin(x * 0.03 + ph) * Math.sin(z * 0.026 + ph * 1.7) + 1), { grade, stiff, cliff: grade > 1 ? 1.5 : 1.15 });
      for (const g of this._goals(f)) {
        const pts = [p.clone(), ...f.path(g.k).slice(1).map(([x, z]) => new THREE.Vector3(x, heightAt(x, z), z))];
        if (pts.length < 6) continue;
        if (!g.to) pts[pts.length - 1].z = 38;
        const path = new GroundPath(smoothRun(pts.map((q) => [q.x, q.z])), 2.5);
        const q = this.g.slopeQuote(path, this.style);
        if (this.sugg.some((o) => o.label === g.label && o.q.diff === q.diff && Math.abs(o.q.length - q.length) < q.length * 0.14)) continue;
        this.sugg.push({ ...g, pts, path, q });
      }
      const R = ['green', 'blue', 'red', 'black', 'extreme'];
      this.sugg.sort((a, b) => R.indexOf(a.q.diff) - R.indexOf(b.q.diff) || a.q.length - b.q.length);
      this.busy = ++n < V.length;
      this._lines();
      this._chips();
      if (this.busy) setTimeout(step, 30);
    };
    setTimeout(step, 60);
  }

  _lines() {
    this._dropLines();
    if (this.finished || this.pts.length > 1) return;
    for (const o of this.sugg) {
      const m = new THREE.Mesh(ribbonGeometry(o.path, 6, { across: 2, yOff: 1.4 }), new THREE.MeshBasicMaterial({ color: o.q.diff === 'black' ? '#10151f' : DIFF[o.q.diff].color, transparent: true, opacity: 0.95, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -16 }));
      m.renderOrder = 5;
      this.group.add(m);
      this.lines.push(m);
    }
  }
  _dropLines() {
    for (const m of this.lines || []) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.lines = [];
  }

  _use(o) {
    sfx('click');
    this.marks = [];
    this.pts = o.pts.map((q) => q.clone());
    this._complete(o.to);
  }

  /** étiquettes à toucher : sommets, pistes proposées, piste à rejoindre */
  _chips() {
    const box = this.el.querySelector('.dchips');
    if (!box) return;
    if (!this.lift) {
      const L = Object.values(this.g.world.lifts).filter((l) => l.built).sort((a, b) => b.top.y - a.top.y);
      box.innerHTML = L.map((l) => `<button data-l="${l.id}"><b>⛳ ${esc(l.def.name)}</b><small>${Math.round(1000 + l.top.y * 5)} m</small></button>`).join('');
      box.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => { sfx('click'); this._summit(this.g.world.lifts[b.dataset.l]); }));
      rowPager(box);
      return;
    }
    const far = this.pts.length > 1;
    box.innerHTML = `${this.joinOpt ? `<button class="join" data-j><b>🔀 Rejoindre</b><small>${esc(this.joinOpt.s.def.name)}</small></button>` : ''}${far ? '' : this.sugg.map((o, k) => `<button data-g="${k}" style="--c:${DIFF[o.q.diff].color}"><b><i></i>${DIFF[o.q.diff].label}</b><small>${o.icon} ${Math.round(o.q.length * 6)} m · ${fmtShort(o.q.cost)}</small></button>`).join('')}${this.busy && !far ? '<span class="wait">recherche…</span>' : ''}${!far && !this.busy && !this.sugg.length ? '<span class="wait">Pas de descente directe : touche une zone colorée</span>' : ''}`;
    box.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => this._use(this.sugg[+b.dataset.g])));
    box.querySelector('[data-j]')?.addEventListener('click', () => { sfx('click'); this._joinNow(); });
    rowPager(box);
  }

  /** toucher en mode guidé */
  _slopeTap(e) {
    if (this.finished) return;
    const v = new THREE.Vector3();
    const near = (p, px) => { v.copy(p).project(this.cam); return v.z < 1 && Math.hypot((v.x * 0.5 + 0.5) * view.w - e.clientX, (-v.y * 0.5 + 0.5) * view.h - e.clientY) < px; };
    if (!this.lift) {
      const r = this.rings.find((x) => near(x.p, 46) || near(x.m.position, 46));
      if (!r) { this._hint('Choisis un sommet ⛳ : sur la carte ou dans la liste', true); return; }
      sfx('click');
      this._summit(this.g.world.lifts[r.id]);
      return;
    }
    const p = this._pick(e);
    if (!p) return;
    // une piste proposée
    if (this.pts.length === 1) {
      let b = null;
      for (const o of this.sugg) { const d = o.path.distanceTo(p.x, p.z); if (d < 9 && (!b || d < b.d)) b = { d, o }; }
      if (b) { this._use(b.o); return; }
    }
    // un sommet ou un plateau plus bas
    for (const l of Object.values(this.g.world.lifts)) {
      if (!l.built || l === this.lift || l.top.y > this.pts[0].y - 4) continue;
      if (Math.hypot(l.top.x - p.x, l.top.z - p.z) < (l.def.massif ? 24 : 12) && this._go(l.top.x, l.top.z, 24)) { this._complete({ lift: l.id }); this._hint('Arrivée : sommet de ' + l.def.name); return; }
    }
    // le village
    if (p.z > 28) {
      let k = -1, bd = 1e9;
      this.fl.each((c, x, z) => { if (z < 34 || x < -148 || x > 160) return; const d = Math.abs(x - p.x); if (d < bd) { bd = d; k = c; } });
      if (k >= 0) { this._append(k); this._complete(); return; }
    }
    if (!this._go(p.x, p.z, 45)) { this._hint('⛔ Il faudrait remonter : touche une zone colorée', true); return; }
    sfx('click');
    const l = this.pts[this.pts.length - 1];
    if (l.z > 33 && l.x > -148 && l.x < 160) { this._complete(); return; }
    const hub = this._hubAt(l);
    if (hub) { this._complete(hub); return; }
    this.joinOpt = this._joinable();
    this._dropLines();
    this._lr = 0;
    this._refresh();
    this._flood();
    this._follow();
    this._ui();
  }

  /** amène le tracé à la case atteignable la plus proche ; faux s'il n'y en a pas */
  _go(x, z, r) {
    const f = this.fl;
    let k = f.cell(x, z);
    if (!f.reach(k)) { let bd = r; k = -1; f.each((c, a, b) => { const d = Math.hypot(a - x, b - z); if (d < bd) { bd = d; k = c; } }); }
    if (k < 0 || k === f.start) return false;
    this._append(k);
    return true;
  }
  _append(k) {
    this.marks.push(this.pts.length);
    for (const [x, z] of this.fl.path(k).slice(1)) this.pts.push(new THREE.Vector3(x, heightAt(x, z), z));
  }

  /** piste existante au bout du tracé, que l'on peut rejoindre */
  _joinable() {
    const q = this.pts[this.pts.length - 1];
    let best = null;
    for (const s of Object.values(this.g.world.slopes)) {
      if (!s.built) continue;
      const n = s.path.nearest(q.x, q.z);
      if (n.dist < s.def.width / 2 + 10 && n.d < s.length - 18 && (!best || n.dist < best.dist)) best = { ...n, s };
    }
    if (!best) return null;
    best.p = best.s.path.sample(best.d, 0, new THREE.Vector3());
    return best.p.y > q.y + 2 ? null : best;
  }
  _joinNow() {
    const b = this.joinOpt;
    if (!b) return;
    this.pts.push(b.p);
    this.join = { slope: b.s.id, d: +b.d.toFixed(1) };
    this._complete({ join: true });
    this._hint('Rejoint ' + b.s.def.name);
  }

  /** la caméra suit le bout du tracé */
  _follow() {
    const l = this.pts[this.pts.length - 1];
    this._view(new THREE.Vector3(l.x, l.y * 0.85, Math.min(30, l.z + 45)), clamp(this.rig.distance / (view.h > view.w ? 1.15 : 0.85), 190, 330));
  }
  /** vue d'ensemble du tracé terminé */
  _overview() {
    const b = new THREE.Box3().setFromPoints(this.pts), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    this._view(c, clamp(Math.max(s.x, s.z) * 1.05 + 70, 160, 620));
  }

  /** tracer se débloque avec le niveau */
  _locked() {
    const n = UNLOCK.tool.draw;
    if (this.g.lvlAll() >= n) return false;
    sfx('error');
    this.g.toast(`Le tracé se débloque au niveau ${n}`, '🔒', 'bad');
    return true;
  }

  startLift() {
    if (this._locked()) return;
    this._enter('lift');
    this.type = this.g.state.lifts.telesiege && this.g.lvlAll() >= UNLOCK.kit.telesiege ? 'telesiege' : 'teleski';
    this.a = this.b = null;
    this.from = null;
    const ar = this._area();
    if (ar && MASSIFS[ar].hub) this._viewArea(ar);
    else this._view(new THREE.Vector3(0, 30, -50), 360);
    this._hubMarks();
    this._zones();
    this._ui();
  }

  // ────────── zones de pose ──────────
  /** étendues où l'on peut construire : [x0, x1, z0, z1] */
  _regions() {
    const out = [[-192, 192, -262, 52]];
    for (const id in this.g.world.massifs) out.push(...MASSIFS[id].areas);
    return out;
  }

  /** vert : on peut poser ici · rouge : proche, mais refusé */
  _zones() {
    const W = this.g.world, top = !!this.a && !this.b;
    this._wipeZones();
    if (this.a && this.b) return;
    const st = 6, pos = [], col = [], seen = new Set();
    const OKC = new THREE.Color('#00d45a'), BEST = new THREE.Color('#ffe600'), NOC = new THREE.Color('#ff2a2a');
    const c = new THREE.Color();
    const K = LIFT_KITS[this.type];
    // départ : bords de pistes proches, repérés une fois pour toutes
    let edge = null;
    if (!top) {
      edge = new Set();
      for (const s of Object.values(W.slopes)) {
        if (!s.built) continue;
        const r = s.def.width / 2 + 16;
        for (let i = 0; i < s.path.n; i += 2) {
          if (s.path.cum[i] < 16 || s.path.cum[i] > s.length - 22) continue;
          const i0 = Math.floor((s.path.x[i] - r) / st), i1 = Math.ceil((s.path.x[i] + r) / st), j0 = Math.floor((s.path.z[i] - r) / st), j1 = Math.ceil((s.path.z[i] + r) / st);
          for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) edge.add(a * 4096 + b);
        }
      }
    }
    const lifts = Object.values(W.lifts).filter((l) => l.built);
    const P = new THREE.Vector3();
    // renvoie 0..1 (qualité) si possible, -1 si refusé tout près, null si hors sujet
    const test = (a, b, x, z) => {
      if (top) {
        const len = Math.hypot(x - this.a.x, z - this.a.z);
        if (len > K.max * 1.18 || z > -6 || !W.inDomain(x, z)) return null;
        const up = heightAt(x, z) - this.a.y;
        if (len > K.max || len < 34 || up < 7) return -1;
        return clamp(up / (K.max * 0.42), 0, 1);
      }
      const front = z >= 2 && z <= 50 && x > -175 && x < 190;
      if (!front && !edge.has(a * 4096 + b) && !lifts.some((l) => Math.hypot(l.top.x - x, l.top.z - z) < (l.def.massif ? 62 : 34))) return null;
      P.set(x, 0, z);
      return this._snapBase(P).err ? -1 : front ? 0.5 : 0.25;
    };
    for (const [x0, x1, z0, z1] of this._regions()) {
      for (let a = Math.floor(x0 / st); a * st < x1; a++) for (let b = Math.floor(z0 / st); b * st < z1; b++) {
        const key = a * 4096 + b;
        if (seen.has(key)) continue;
        seen.add(key);
        const x = (a + 0.5) * st, z = (b + 0.5) * st;
        const q = test(a, b, x, z);
        if (q === null) continue;
        if (q < 0) c.copy(NOC); else c.copy(OKC).lerp(BEST, top ? q : 0);
        const h = st * 0.46, y = [[-h, -h], [h, -h], [-h, h], [h, h]].map(([u, v]) => [x + u, heightAt(x + u, z + v) + 0.9, z + v]);
        for (const k of [0, 2, 1, 1, 2, 3]) { pos.push(...y[k]); col.push(c.r, c.g, c.b, q < 0 ? 0.36 : 0.6); }
      }
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
    m.renderOrder = 12;
    this.zone.add(m);
    this.zoneMat = m.material;
  }
  _wipeZones() {
    for (const m of this.zone.children) { m.geometry.dispose(); m.material.dispose(); }
    this.zone.clear();
    this.zoneMat = null;
  }

  _view(t, d) {
    const port = view.h > view.w;
    this.rig.flyTo(t, d * (port ? 1.15 : 0.85), { az: 0.02, polar: 0.62, time: 1.1 });
  }

  /** massif actuellement regardé */
  _area() {
    let best = null, bd = 170;
    for (const h of this.g.world.hubs()) {
      const d = Math.hypot(h.pos.x - this.rig.target.x, h.pos.z - this.rig.target.z);
      if (d < bd) { bd = d; best = h.id; }
    }
    return best;
  }

  _viewArea(id) {
    if (!id) { this._view(new THREE.Vector3(0, 40, -70), this.g.state.massifs.epaules ? 470 : 400); return; }
    const [x, y, z, d] = MASSIFS[id].view;
    this._view(new THREE.Vector3(x, y, z), d * 0.95);
  }

  /** arrivée en damier sur un plateau d'altitude */
  _hubGoal(h) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { x.fillStyle = (i + j) % 2 ? '#101a33' : '#ffffff'; x.fillRect(i * 8, j * 8, 8, 8); }
    const m = new THREE.Mesh(new THREE.RingGeometry(13, 21, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.75, depthTest: false, side: THREE.DoubleSide }));
    m.position.copy(h.pos).y += 2.2;
    m.renderOrder = 18;
    this.group.add(m);
  }

  _hubMarks() {
    const mark = (geo, x, y, z, op = 0.3) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#39c6ff', transparent: true, opacity: op, depthTest: false, side: THREE.DoubleSide, fog: false }));
      m.position.set(x, y, z);
      m.renderOrder = 18;
      this.group.add(m);
    };
    for (const l of Object.values(this.g.world.lifts)) {
      if (!l.built) continue;
      const hub = !!l.def.massif;
      mark(new THREE.RingGeometry(hub ? 40 : 23, hub ? 42 : 25, 40).rotateX(-Math.PI / 2), l.top.x, l.top.y + 2.2, l.top.z, 0.9);
    }
  }

  /** annule et revient au menu d'où l'on vient */
  cancel() {
    const b = this.back;
    this.stop();
    b?.();
  }

  _enter(mode) {
    this.back = this.hud.keepNav();
    if (this.mode) this.stop();
    this.hud.place?.stop();
    this.hud.axe?.stop();
    this.hud.closeSheet();
    this.mode = mode;
    this.hud.setHidden(true);
    this.el.style.display = '';
    const c = this.rig.c;
    this._old = { one: c.touches.ONE, two: c.touches.TWO, left: c.mouseButtons.LEFT, mid: c.mouseButtons.MIDDLE };
    c.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    this.rig.drawing = true;
    if (this.hud.land) this.rig.shiftXTo = 0.2;
  }

  stop() {
    if (!this.mode) return;
    this.ptrs.clear();
    this.dragging = false;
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
    this._clearGroup();
    this._wipeZones();
    this.tags.innerHTML = '';
    this.rings = [];
    this.mesh = null;
  }

  _clearGroup() {
    while (this.group.children.length) {
      const o = this.group.children[0];
      this.group.remove(o);
      o.geometry?.dispose();
    }
  }

  _ring(p, color, id) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(7, 9.5, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide }),
    );
    m.position.copy(p).y += 2;
    m.renderOrder = 20;
    this.group.add(m);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(5, 7, 46, 20, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    );
    beam.position.copy(p).y += 23;
    this.group.add(beam);
    const tag = document.createElement('div');
    tag.className = 'dtag';
    tag.textContent = '⛳ ' + this.g.world.lifts[id].def.name;
    this.tags.append(tag);
    (this.rings ||= []).push({ m, beam, p: p.clone().setY(p.y + 14), tag, id });
  }

  _finishLine() {
    const g = new THREE.PlaneGeometry(250, 7).rotateX(-Math.PI / 2);
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 32;
    const x = c.getContext('2d');
    for (let i = 0; i < 128; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#101a33' : '#ffffff'; x.fillRect(i * 8, j * 8, 8, 8); }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.7, depthTest: false }));
    m.position.set(0, 1.4, 38);
    m.renderOrder = 18;
    this.group.add(m);
  }

  // ────────── pointeur ──────────
  _pick(e) {
    const nd = new THREE.Vector2((e.clientX / view.w) * 2 - 1, -(e.clientY / view.h) * 2 + 1);
    this.ray.setFromCamera(nd, this.cam);
    const p = new THREE.Vector3();
    return pickTerrain(this.ray.ray, p) > 0 ? p : null;
  }

  _down(e) {
    if (!this.mode) return;
    this.ptrs.add(e.pointerId);
    this.dragging = false;
    this.d0 = { x: e.clientX, y: e.clientY };
    if (this.ptrs.size > 1 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (this.mode !== 'slope' || this.finished || !this.free) return;
    this.px = e.clientX;
    this.py = e.clientY;
    const p = this._pick(e);
    if (!p) return;
    if (!this.pts.length) {
      let best = null, bd = 60;
      for (const l of Object.values(this.g.world.lifts)) {
        if (!l.built) continue;
        const d = Math.hypot(l.top.x - p.x, l.top.z - p.z);
        if (d < bd) { bd = d; best = l; }
      }
      if (!best) { this._hint('Pars d’un sommet ⛳ (cercle doré)', true); return; }
      this._dropLines();
      this.lift = best;
      const dir = new THREE.Vector3(p.x - best.top.x, 0, p.z - best.top.z);
      if (dir.lengthSq() < 1) dir.copy(best.dir).multiplyScalar(-1);
      dir.normalize().multiplyScalar(7);
      const s = best.top.clone().add(dir);
      s.y = heightAt(s.x, s.z);
      this.pts.push(s);
      sfx('click');
      this.dragging = true;
    } else {
      const l = this.pts[this.pts.length - 1];
      if (Math.hypot(l.x - p.x, l.z - p.z) < 75) { this.dragging = true; this.marks.push(this.pts.length); }
      else this._hint('Reprends le tracé depuis son extrémité', true);
    }
    this._ui();
  }

  _move(e) {
    if (!this.mode) return;
    if (this.mode === 'lift') { if (e.pointerType === 'mouse') this._liftHover(e); return; }
    if (!this.dragging || this.ptrs.size > 1 || this.finished) return;
    this.px = e.clientX;
    this.py = e.clientY;
    const p = this._pick(e);
    if (p) this._extend(p);
  }

  _extend(p) {
    let last = this.pts[this.pts.length - 1];
    let dx = p.x - last.x, dz = p.z - last.z;
    let d = Math.hypot(dx, dz);
    if (d < 4) return;
    // on avance par petits pas pour suivre le relief même si le doigt va vite
    const n = Math.min(14, Math.ceil(d / 6));
    for (let k = 1; k <= n; k++) {
      const x = last.x + (dx * k) / n, z = Math.min(40, last.z + (dz * k) / n);
      if (!this.g.world.inDomain(x, z)) { this._hint('⛔ Hors de ton domaine', true); break; }
      if (!this.g.world.skiable(x, z, this.lift.top)) { this._hint('⛔ Un bâtiment est prévu ici', true); break; }
      const q = new THREE.Vector3(x, heightAt(x, z), z);
      { const u = this.pts[this.pts.length - 1], run = Math.hypot(u.x - x, u.z - z) || 1; if ((u.y - q.y) / run > 1.6) { this._hint('⛔ Falaise ! Contourne-la', true); break; } }
      // les petites bosses passent : la dameuse s'en charge
      let low = Infinity;
      for (let i = Math.max(0, this.pts.length - 14); i < this.pts.length; i++) low = Math.min(low, this.pts[i].y);
      if (q.y > low + 4.5) { this._hint('⛔ Ça monte ! Une piste descend 😉', true); break; }
      this.pts.push(q);
      if (q.z > 36.5 && q.x > -150 && q.x < 165) { this._complete(); return; }
      const hub = this._hubAt(q);
      if (hub && this.pts.length > 5) { this._complete(hub); return; }
    }
    this._refresh();
  }

  /** plateau atteint (autre que celui du départ) */
  _hubAt(q) {
    for (const h of this.g.world.hubs()) if (h.lift !== this.lift.id && Math.hypot(h.pos.x - q.x, h.pos.z - q.z) < 21 && q.y < this.pts[0].y - 6) return h;
    return null;
  }

  /** doigt levé sur une autre piste ou un sommet : le tracé s'y raccorde */
  _tryJoin() {
    const q = this.pts[this.pts.length - 1], W = this.g.world;
    for (const l of Object.values(W.lifts)) {
      if (!l.built || l === this.lift || Math.hypot(l.top.x - q.x, l.top.z - q.z) > 18 || l.top.y > this.pts[0].y - 4) continue;
      this._complete({ lift: l.id });
      this._hint('Arrivée : sommet de ' + l.def.name);
      return;
    }
    this.joinOpt = this._joinable();
  }

  _up(e, ev) {
    if (!this.mode) return;
    this.ptrs.delete(e.pointerId);
    this.dragging = false;
    if (this.mode === 'slope' && !this.free) {
      if (ev === 'pointerup' && this.ptrs.size === 0 && this.d0 && Math.hypot(e.clientX - this.d0.x, e.clientY - this.d0.y) < 12) this._slopeTap(e);
    } else if (this.mode === 'slope') {
      if (!this.finished && this.pts.length > 6) this._tryJoin();
      if (!this.finished && this.pts.length > 1) this._flood();
      this._lr = 0;
      this._refresh();
      this._ui();
    } else if (ev === 'pointerup' && this.ptrs.size === 0 && this.d0 && Math.hypot(e.clientX - this.d0.x, e.clientY - this.d0.y) < 9) this._liftTap(e);
  }

  // ────────── piste ──────────
  /** termine tout seul : le village, sinon un plateau, sinon la piste la plus proche */
  auto() {
    if (!this.pts.length) {
      const l = this.g.world.lifts['l' + this._area()] || Object.values(this.g.world.lifts).filter((x) => x.built).sort((a, b) => b.top.y - a.top.y)[0];
      this._summit(l);
    }
    if (!this.fl) this._flood();
    const G = this._goals(this.fl), g = G[0];
    if (g) { this._append(g.k); this._complete(g.to); return; }
    // aucune arrivée directe : on rejoint une piste existante
    let best = null;
    for (const s of Object.values(this.g.world.slopes)) {
      if (!s.built) continue;
      for (let i = 4; i < s.path.n; i += 4) {
        if (s.path.cum[i] > s.length - 20) break;
        const k = this.fl.cell(s.path.x[i], s.path.z[i]);
        if (this.fl.reach(k) && this.fl.flat(k) > 20 && (!best || this.fl.dist[k] < best.d)) best = { d: this.fl.dist[k], k };
      }
    }
    if (!best) { this._hint('Pas de descente possible d’ici', true); return; }
    this._append(best.k);
    this.joinOpt = this._joinable();
    if (this.joinOpt) this._joinNow();
    else { this._lr = 0; this._refresh(); this._ui(); }
  }

  _complete(hub = null) {
    this.finished = true;
    this.dragging = false;
    this.to = hub?.lift || null;
    if (!hub?.join) this.join = null;
    const l = this.pts[this.pts.length - 1];
    if (!hub) l.z = 38;
    l.y = heightAt(l.x, l.z);
    this.joinOpt = null;
    this._sg++;
    this._dropLines();
    this._wipeZones();
    this._touchMode();
    sfx('win');
    this._lr = 0;
    this._refresh();
    this._ui();
    this._overview();
  }

  /** guidé ↔ dessin au doigt */
  _toggle() {
    this.free = !this.free;
    this._touchMode();
    if (this.free) { this._dropLines(); this._wipeZones(); } else if (this.lift) { this._flood(); if (this.pts.length === 1) { this.sugg.length ? this._lines() : this._suggest(); } }
    this._ui();
  }

  undo() {
    this.joinOpt = null;
    if (!this.lift) return;
    if (this.pts.length < 2) { // on change de sommet
      const l = this.lift;
      this._reset();
      this._view(new THREE.Vector3(l.top.x * 0.6, l.top.y * 0.5, l.top.z * 0.6), 430);
      this._touchMode();
      this._ui();
      return;
    }
    this.finished = false;
    this.to = this.join = null;
    this.pts.length = Math.max(1, this.marks.length ? this.marks.pop() : 1);
    this._touchMode();
    this._lr = 0;
    this._refresh();
    this._flood();
    if (this.pts.length === 1 && !this.free) { this.sugg.length ? (this._lines(), this.busy = false) : this._suggest(); }
    this._follow();
    this._ui();
  }

  /** lissage + rééchantillonnage en points de contrôle */
  control() { return smoothRun(this.pts.map((p) => [p.x, p.z])); }

  _refresh() {
    const now = performance.now();
    if (!this.finished && this._lr && now - this._lr < 45) return;
    this._lr = now;
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    if (this.pts.length < 3) { this.quote = null; return; }
    const path = new GroundPath(this.control(), 2);
    this.path = path;
    const g = ribbonGeometry(path, this.width, { across: 4, yOff: 0.5 });
    const col = new Float32Array(g.attributes.position.count * 3);
    const cols = 5;
    for (let i = 0; i < path.n; i++) {
      const a = Math.max(0, i - 3), b = Math.min(path.n - 1, i + 3);
      const run = Math.hypot(path.x[b] - path.x[a], path.z[b] - path.z[a]) || 1;
      const gr = (path.y[a] - path.y[b]) / run;
      const c = GRADE_COL.find((x) => gr < x[0])[1];
      for (let k = 0; k < cols; k++) col.set([c.r, c.g, c.b], (i * cols + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 4;
    this.group.add(this.mesh);
    this.quote = this.g.slopeQuote(path, this.style);
    if (!this.finished) this._stats();
  }

  build() {
    if (!this.finished || !this.quote) return;
    const id = this.g.buildCustomSlope({ name: this.name, lift: this.lift.id, to: this.to, join: this.join, pts: this.control(), style: this.style, width: this.width, quote: this.quote });
    if (id) this.stop();
  }

  // ────────── remontée ──────────
  /**
   * Départ possible à cet endroit : village, plateau, sommet d'une autre remontée, bord d'une piste.
   * Renvoie { b, from, at } ou { err }.
   */
  _snapBase(p) {
    const W = this.g.world;
    const b = new THREE.Vector3();
    let from = null, at = null;
    // sommet d'une remontée (ou plateau d'altitude)
    let best = null;
    for (const l of Object.values(W.lifts)) {
      if (!l.built) continue;
      const d = Math.hypot(l.top.x - p.x, l.top.z - p.z);
      if (d < (l.def.massif ? 62 : 34) && (!best || d < best.d)) best = { d, l };
    }
    const onFront = p.z >= 2 && p.z <= 50 && p.x > -175 && p.x < 190;
    if (best) {
      from = best.l.id;
      const hub = !!best.l.def.massif;
      const dir = new THREE.Vector3(p.x - best.l.top.x, 0, p.z - best.l.top.z);
      const r = clamp(dir.length(), hub ? 22 : 17, hub ? 44 : 28);
      b.copy(best.l.top).addScaledVector(dir.lengthSq() < 1 ? dir.copy(best.l.dir) : dir.normalize(), r);
    } else if (onFront) b.set(clamp(p.x, -138, 150), 0, clamp(p.z, 20, 28));
    else {
      // bord de piste
      let n = null;
      for (const s of Object.values(W.slopes)) {
        if (!s.built) continue;
        const q = s.path.nearest(p.x, p.z);
        if (q.dist < s.def.width / 2 + 16 && q.d > 16 && q.d < s.length - 22 && (!n || q.dist < n.dist)) n = { ...q, s };
      }
      if (!n) return { err: 'Il faut qu’une piste ou une remontée y mène' };
      const c = n.s.path.sample(n.d, 0, new THREE.Vector3());
      const lx = -n.s.path.tz[n.i], lz = n.s.path.tx[n.i];
      const side = (p.x - c.x) * lx + (p.z - c.z) * lz >= 0 ? 1 : -1;
      n.s.path.sample(n.d, side * (n.s.def.width / 2 + 8), b);
      at = { slope: n.s.id, d: +n.d.toFixed(1) };
    }
    for (const l of Object.values(W.lifts)) {
      for (const q of from || at ? [l.base, l.top] : [l.base]) {
        const gap = Math.hypot(q.x - b.x, q.z - b.z);
        if (from || at ? gap < 14 : q.z > 0 && Math.abs(q.x - b.x) < 17) return { err: 'Trop près d’une autre gare' };
      }
    }
    b.y = heightAt(b.x, b.z);
    return { b, from, at };
  }

  _liftTap(e) {
    const p = this._pick(e);
    if (!p) return;
    if (!this.a) {
      const r = this._snapBase(p);
      if (r.err) { this._hint('⛔ ' + r.err, true); return; }
      Object.assign(this, { a: r.b, from: r.from, at: r.at, b: null });
      sfx('click');
    } else {
      const q = this.g.liftQuote(this.type, this.a, p);
      const why = p.z > -6 ? 'Touche un sommet plus haut sur la montagne' : !this.g.world.inDomain(p.x, p.z) ? '⛔ Hors de ton domaine' : q.err ? `⛔ ${q.err} : reste dans le vert` : null;
      if (why) { this._hint(why, true); return; }
      this.b = p;
      sfx('click');
    }
    this._liftPreview(this.b || null);
    this._zones();
    this._ui();
  }

  _liftHover(e) {
    if (!this.a || this.b) return;
    const p = this._pick(e);
    if (p && p.z < -6 && this.g.world.inDomain(p.x, p.z)) this._liftPreview(p);
  }

  _liftPreview(top) {
    this._clearGroup();
    if (!this.a) this._hubMarks();
    const col = LIFT_KITS[this.type].color;
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthTest: false });
    const post = (p) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(5, 6, 10, 18, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
      m.position.copy(p).y += 5;
      this.group.add(m);
    };
    if (this.a) post(this.a);
    if (this.a && top) {
      post(top);
      const q = this.g.liftQuote(this.type, this.a, top);
      const pts = [];
      for (let k = 0; k <= 24; k++) {
        const p = this.a.clone().lerp(top, k / 24);
        p.y = Math.max(p.y, heightAt(p.x, p.z)) + 8;
        pts.push(p);
      }
      const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.7, 6), mat);
      if (q.err) mat.color.set('#ff3030');
      line.renderOrder = 15;
      this.group.add(line);
      this.lq = q;
      this._stats();
    }
  }

  buildLift() {
    if (!this.a || !this.b || this.lq.err) return;
    const id = this.g.buildCustomLift({ type: this.type, base: this.a, top: this.b, from: this.from, at: this.at, quote: this.lq });
    if (!id) return;
    this.stop();
    setTimeout(() => this.hud.askDraw?.(id), 2600);
  }

  // ────────── interface ──────────
  /** raccourcis vers les massifs */
  _areas() {
    const hubs = this.g.world.hubs();
    if (!hubs.length) return '';
    return `<div class="dareas"><button data-ar="">🏠 Village</button>${hubs.map((h) => `<button data-ar="${h.id}">${h.M.icon}</button>`).join('')}</div>`;
  }

  _hint(t, bad) {
    const h = this.el.querySelector('.dhint');
    if (!h) return;
    h.textContent = t;
    h.classList.toggle('bad', !!bad);
    if (bad && performance.now() - (this._he || 0) > 500) { this._he = performance.now(); sfx('error'); }
    clearTimeout(this._ht);
    this._ht = setTimeout(() => { h.classList.remove('bad'); this._baseHint(); }, 1600);
  }

  _baseHint() {
    const h = this.el.querySelector('.dhint');
    if (!h || !this.mode) return;
    h.textContent = this.mode === 'lift'
      ? !this.a ? '1. Le départ : touche une zone verte 🟢' : !this.b ? '2. L’arrivée : touche une zone verte 🟢' : this.lq?.err ? '⛔ ' + this.lq.err : 'Prêt à construire !'
      : this.finished ? 'Belle trace !' : this.free ? (this.pts.length < 2 ? 'Glisse d’un sommet ⛳ vers le bas' : 'Continue jusqu’à l’arrivée 🏁') : !this.lift ? '1. Choisis un sommet ⛳' : this.pts.length < 2 ? '2. Choisis une piste, ou touche une zone' : this.dead ? '⚠️ Cul-de-sac : reviens ↩︎ ou rejoins une piste 🔀' : 'Touche la suite, ou le village 🏁';
  }

  _ui() {
    const el = this.el;
    if (this.mode === 'slope') {
      el.innerHTML = `<div class="dtop"><button class="dx${this.back ? ' bk' : ''}" aria-label="${this.back ? 'Retour' : 'Annuler'}">${this.back ? '‹' : '✕'}</button><div class="dhint"></div><b class="dmoney num"><i>💰</i><span data-money>${fmtMoney(this.g.state.money)}</span></b></div>${this.lift ? '' : this._areas()}
        <div class="dbot">${this.finished ? '<div class="dstat num"></div>' : '<div class="dstat num"></div><div class="dchips num"></div>'}
          ${this.finished ? `<div class="dstyles">${Object.entries(STYLES).map(([k, s]) => { const n = UNLOCK.style[k] || 1, ok = this.g.lvlAll() >= n; return `<button data-s="${k}" class="${k === this.style ? 'on' : ok ? '' : 'lock'}">${ok ? s.icon : '🔒'}<small>${ok ? s.label : `Niv. ${n}`}</small></button>`; }).join('')}</div><div class="drow"><input class="field" maxlength="20" value="${esc(this.name)}" aria-label="Nom de la piste" enterkeyhint="done"/><div class="dw"><button data-w="-2" aria-label="Moins large">−</button><span class="num">${this.width * 2} m</span><button data-w="2" aria-label="Plus large">+</button></div></div>` : ''}
          <div class="drow"><button class="gbtn blue" data-a="undo" aria-label="Revenir en arrière" ${this.lift ? '' : 'disabled'}>↩︎</button>
          ${this.finished ? '<button class="gbtn green grow num" data-a="build"></button>' : `<button class="gbtn white" data-a="mode">${this.free ? '🧭 Guidé' : '✏️ Au doigt'}</button><button class="gbtn orange grow" data-a="auto">✨ Finir</button>`}</div></div>`;
      el.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { if (b.classList.contains('lock')) { sfx('error'); return; } sfx('click'); this.style = b.dataset.s; this._lr = 0; this._refresh(); this._ui(); }));
      el.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.width = clamp(this.width + +b.dataset.w, 8, 18); this._lr = 0; this._refresh(); this._ui(); }));
      el.querySelector('input')?.addEventListener('input', (e) => { this.name = e.target.value.trim() || this.name; });
      const act = { undo: () => this.undo(), auto: () => this.auto(), build: () => this.build(), mode: () => this._toggle() };
      el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => { sfx('click'); act[b.dataset.a](); }));
      this._chips();
    } else {
      el.innerHTML = `<div class="dtop"><button class="dx${this.back ? ' bk' : ''}" aria-label="${this.back ? 'Retour' : 'Annuler'}">${this.back ? '‹' : '✕'}</button><div class="dhint"></div><b class="dmoney num"><i>💰</i><span data-money>${fmtMoney(this.g.state.money)}</span></b></div>${this._areas()}
        <div class="dbot"><div class="dstat num"></div>
          <div class="dstyles">${Object.entries(LIFT_KITS).map(([k, s]) => { const n = UNLOCK.kit[k] || 1, ok = this.g.lvlAll() >= n; return `<button data-t="${k}" class="${k === this.type ? 'on' : ok ? '' : 'lock'}">${ok ? s.icon : '🔒'}<small>${ok ? s.label : `Niv. ${n}`}</small></button>`; }).join('')}</div>
          <div class="drow"><button class="gbtn blue" data-a="undo" ${this.a ? '' : 'disabled'}>↩︎</button><button class="gbtn green grow num" data-a="build" ${this.b && !this.lq?.err ? '' : 'disabled'}></button></div></div>`;
      el.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { if (b.classList.contains('lock')) { sfx('error'); return; } sfx('click'); this.type = b.dataset.t; this._liftPreview(this.b); this._zones(); this._ui(); }));
      el.querySelector('[data-a=undo]').addEventListener('click', () => { if (this.b) this.b = null; else this.a = null; this.lq = null; this._liftPreview(null); this._zones(); this._ui(); });
      el.querySelector('[data-a=build]').addEventListener('click', () => this.buildLift());
    }
    el.querySelectorAll('[data-ar]').forEach((b) => b.addEventListener('click', () => { sfx('click'); this._viewArea(b.dataset.ar); }));
    el.querySelector('.dx').addEventListener('click', () => { sfx('click'); this.cancel(); });
    this._baseHint();
    this._stats();
  }

  _stats() {
    const s = this.el.querySelector('.dstat');
    if (!s) return;
    const money = this.g.state.money;
    if (this.mode === 'slope') {
      const q = this.quote;
      if (!q) { s.innerHTML = !this.lift ? '<span>Le sommet d’où partira la piste</span>' : this.free ? '<span>Deux doigts : bouger la carte</span>' : '<span class="lg"><i style="background:#39d66b"></i>facile<i style="background:#3d8bff"></i>moyen<i style="background:#ff4747"></i>difficile<i style="background:#3a4358"></i>expert</span>'; return; }
      s.innerHTML = `<b style="color:${DIFF[q.diff].color}">● ${DIFF[q.diff].label}</b><span>${Math.round(q.length * 6)} m</span><span>↘ ${Math.round(q.drop * 5)} m</span><span>💖 +${q.appeal}</span><b class="${money < q.cost ? 'badc' : ''}">${fmtMoney(q.cost)}</b>`;
      const b = this.el.querySelector('[data-a=build]');
      if (b) { b.textContent = `Ouvrir la piste · ${fmtMoney(q.cost)}`; b.disabled = money < q.cost; }
    } else {
      const q = this.lq;
      if (!this.a || !q) { s.innerHTML = `<span>${LIFT_KITS[this.type].label} : ${LIFT_KITS[this.type].max * 6} m max</span><span class="lg"><i></i>possible${this.a ? '<i class="y"></i>haut' : ''}<i class="r"></i>refusé</span>`; }
      else s.innerHTML = `<span>${Math.round(q.len * 6)} m</span><span>↗ ${Math.round(q.drop * 5)} m</span><span>💖 +${lv(LIFT_KITS[this.type].appeal, 1)}</span><b class="${money < q.cost || q.err ? 'badc' : ''}">${fmtMoney(q.cost)}</b>`;
      const b = this.el.querySelector('[data-a=build]');
      if (b) { b.textContent = this.b ? `Construire · ${fmtMoney(q.cost)}` : 'Construire'; b.disabled = !this.b || !!q?.err || money < (q?.cost || 0); }
      this._baseHint();
    }
  }

  /** position du doigt qui dessine, pour faire suivre la carte */
  get finger() { return this.mode === 'slope' && this.free && this.dragging && this.ptrs.size === 1 ? { x: this.px, y: this.py } : null; }
  onPan(q) {
    if (this.mode === 'lift') { if (this.a && !this.b) this._liftHover({ clientX: q.x, clientY: q.y }); return; }
    if (!this.finger) return;
    const p = this._pick({ clientX: q.x, clientY: q.y });
    if (p) this._extend(p);
  }

  update(dt, time) {
    if (this.mode) {
      const m = this.el.querySelector('[data-money]'), t = fmtMoney(this.g.state.money);
      if (m && m.textContent !== t) m.textContent = t;
    }
    if (this.zoneMat) this.zoneMat.opacity = 0.8 + Math.sin(time * 3.2) * 0.2;
    if (!this.mode || !this.rings) return;
    const v = this._v || (this._v = new THREE.Vector3());
    const put = [];
    for (const r of this.rings) {
      const show = !this.lift || this.lift.id === r.id;
      const k = 1 + Math.sin(time * 4) * 0.12;
      r.m.scale.set(k, 1, k);
      r.m.visible = r.beam.visible = show;
      v.copy(r.p).project(this.cam);
      const ok = show && !this.pts?.length && v.z < 1;
      r.tag.style.display = ok ? '' : 'none';
      if (!ok) continue;
      // l'étiquette reste entière à l'écran, sous la barre du haut
      const hw = (r.hw ||= r.tag.offsetWidth / 2 || 60) + 10, W = view.w;
      let tx = clamp((v.x * 0.5 + 0.5) * W, hw, Math.max(hw, W - hw)), ty = Math.max(104, (-v.y * 0.5 + 0.5) * view.h);
      // deux sommets proches : les étiquettes s'empilent au lieu de se recouvrir
      for (let q = 0; q < 6; q++) { const o = put.find((c) => Math.abs(c.x - tx) < c.hw + hw - 12 && Math.abs(c.y - ty) < 34); if (!o) break; const rx = o.x + o.hw + hw - 8; if (q === 0 && rx + hw < W && rx - tx < 250) tx = rx; else ty = o.y + 35; }
      put.push({ x: tx, y: ty, hw });
      r.tag.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
}

export { SLOPES };
