import { EARN } from './shop/catalog.js';
import { view } from './native.js';
import * as THREE from 'three';
import { THEME, SLOPES, DIFF } from './config.js';
import { Builder } from './world/builder.js';
import { MAT, makeSign } from './world/materials.js';
import { heightAt, zMin } from './world/terrain.js';
import { talent } from './meta.js';
import { clamp, lerp, angleLerp, mulberry32, rand, fmtMoney, smoothstep } from './util.js';
import { sfx, setMusicMode, setWind } from './audio.js';

const MEDALS = ['', '🥉', '🥈', '🥇'];
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Vitesse visée selon la pente. */
export const targetSpeed = (grade) => 6.9 + 12.4 * clamp(grade, 0, 0.8);

/** Mode « je skie » : descente libre à la 3ᵉ personne. On part d'une piste, mais on va où l'on veut. */
export class SkiRun {
  constructor(game, rig, camera, hud) {
    Object.assign(this, { g: game, rig, cam: camera, hud });
    this.scene = game.world.scene;
    this.state = null;
    this.keys = { l: 0, r: 0 };
    this.touch = new Map();
    this.el = document.createElement('div');
    this.el.className = 'ski';
    this.el.style.display = 'none';
    document.getElementById('app').append(this.el);
    window.addEventListener('keydown', (e) => this._key(e, 1));
    window.addEventListener('keyup', (e) => this._key(e, 0));
  }

  get active() { return !!this.state; }

  record(id) { return this.g.state.ski[id] || { best: 0, medal: 0 }; }

  /** temps de référence et médailles */
  times(slope) {
    // même physique que la descente, sans turbo ni porte : l'or se gagne avec les deux
    const P = slope.path, dt = 0.05;
    let t = 0, d = 5, v = 4;
    while (d < P.length - 2.4 && t < 400) {
      const vt = targetSpeed(P.gradeAt(d));
      v += (vt - v) * dt * (vt > v ? 1.3 : 0.75);
      d += v * dt;
      t += dt;
    }
    return { gold: t * 0.93, silver: t * 1.06 + 0.4, bronze: t * 1.4 + 2 };
  }

  // ────────── départ ──────────
  start(id) {
    const s = this.g.world.slopes[id];
    if (!s?.built || this.state) return;
    this.hud.closeSheet();
    this.hud.setHidden(true);
    this.slope = s;
    this.par = this.times(s);
    this.g.frozen = true;
    this.prevSpeed = this.g.state.speed;
    this.g.state.speed = 1;
    this.rig.locked = true;
    this.fov0 = this.cam.fov;
    this.state = 'intro';
    this.t = 0;
    this.time = 0;
    this.d = 5;
    this.off = 0;
    this.theta = 0;
    this.steer = 0;
    this.v = 0;
    this.y = 0;
    this.vy = 0;
    this.air = false;
    this.airT = 0;
    this.spin = 0;
    this.flip = 0;
    this.flipOn = false;
    this.crash = 0;
    this.boost = 0;
    this.coins = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.points = 0;
    this.gatesOk = 0;
    this.inv = 0;
    this.wob = 0;
    this.wild = 0;
    this.wildC = 0;
    this.shave = 0;
    this.falls = 0;
    this.vG = 0;
    this.slowT = 0;
    this.idle = 2;
    this.missed = 0;
    this.pIdx = 0;
    this.free = false;
    this.keys.l = this.keys.r = 0;
    this.touch.clear();
    const look = { jacket: new THREE.Color('#ff3d3d'), pants: new THREE.Color('#1b2340'), hat: new THREE.Color('#ffd23a'), skin: new THREE.Color('#f3cfb3'), skis: new THREE.Color('#ffd23a') };
    this.p = { slot: this.g.world.people.alloc(look), pos: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, pose: 'stand', phase: 0, size: 1.22, hasGear: true, onSnow: true, flip: 0 };
    if (this.p.slot < 0) { this._cleanup(); this.hud.toast('La station est trop pleine pour skier', '⛷️', 'bad'); return; }
    this._spot();
    this._obstacles();
    this._course();
    this._tracks();
    this._ui();
    this._place(0);
    this.cam.up.set(0, 1, 0);
    this.camPos = this.p.pos.clone().add(new THREE.Vector3(10, 13, 16));
    this.camLook = this.p.pos.clone();
    this.g.state.flags.skied = true;
    setMusicMode('ski');
    this.count = 4;
  }

  _course() {
    const s = this.slope;
    const L = s.length;
    const hw = s.def.width / 2 - 1.2;
    let seed = 7;
    for (const c of s.id) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = mulberry32(seed);
    this.items = [];
    this.course = new THREE.Group();
    this.scene.add(this.course);
    const yawAt = (d) => {
      const [i] = s.path._idx(d);
      return Math.atan2(s.path.tx[i], s.path.tz[i]);
    };
    const put = (type, d, off, mesh, r) => {
      s.path.sample(d, off, _p);
      if (mesh) {
        mesh.position.copy(_p);
        mesh.rotation.y = yawAt(d);
        this.course.add(mesh);
      }
      const it = { type, d, off, r, mesh, pos: _p.clone(), on: true };
      this.items.push(it);
      return it;
    };
    const hard = { green: 0, blue: 1, red: 2, black: 3, park: 1, extreme: 4 }[s.def.diff];

    // portes
    const gateGap = 24 - hard * 1.5;
    let k = 0;
    if (s.style === 'slalom') for (const g of s.gates) if (g.d > 16) put('gate', g.d, g.off, null, 1.5);
    for (let d = 20; s.style !== 'slalom' && d < L - 14; d += gateGap, k++) {
      const o = (k % 2 ? 1 : -1) * hw * (0.52 + rnd() * 0.3); // il faut tourner pour les prendre
      const b = new Builder();
      const m = k % 2 ? MAT.blue : MAT.red;
      for (const x of [-1.9, 1.9]) {
        b.cyl(0.07, 0.07, 2.4, 6, m, x, 1.2, 0);
        b.box(0.7, 0.8, 0.05, m, x * 1.18, 1.9, 0);
      }
      put('gate', d, o, b.build({ shadow: false }), 2.1);
    }
    // pièces en serpentins entre les portes
    this.coinList = [];
    for (let d = 10; d < L - 8; d += 2.2) {
      const seg = Math.floor(d / 17);
      if ((seg * 7 + seed) % 4 === 0) continue;
      const o = Math.sin(d * 0.13 + seed) * hw * 0.75;
      const c = put('coin', d, o, null, 1.15);
      c.i = this.coinList.length;
      this.coinList.push(c);
    }
    const cg = new THREE.CylinderGeometry(0.55, 0.55, 0.14, 14).rotateX(Math.PI / 2);
    this.coinMesh = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: '#ffc928', emissive: '#c27a00', emissiveIntensity: 0.55, metalness: 0.4, roughness: 0.3, flatShading: true }), Math.max(1, this.coinList.length));
    this.coinMesh.frustumCulled = false;
    this.course.add(this.coinMesh);
    // accélérateurs
    const boostMat = this.boostMat || (this.boostMat = new THREE.MeshBasicMaterial({ color: '#1fe0ff', transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, side: THREE.DoubleSide }));
    for (let d = 34; d < L - 20; d += 38 + rnd() * 16) {
      const g = new THREE.Group();
      const o = (rnd() * 2 - 1) * hw * 0.7;
      const pitch = Math.atan(s.path.gradeAt(d));
      for (let c = 0; c < 3; c++) {
        const sh = new THREE.Shape();
        sh.moveTo(-1.2, -0.5); sh.lineTo(0, 0.5); sh.lineTo(1.2, -0.5); sh.lineTo(1.2, -0.1); sh.lineTo(0, 0.95); sh.lineTo(-1.2, -0.1);
        const m = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2).rotateX(pitch), boostMat);
        m.position.set(0, 0.5 - c * 1.1 * Math.sin(pitch), c * 1.1 * Math.cos(pitch));
        g.add(m);
      }
      put('boost', d, o, g, 1.6);
    }
    // tremplins
    for (let d = s.style === 'park' ? 28 : 48; d < L - 24; d += s.style === 'park' ? 30 + rnd() * 10 : 58 + rnd() * 24) {
      const o = (rnd() * 2 - 1) * hw * 0.5;
      const b = new Builder();
      b.box(3.6, 0.3, 3.2, MAT.ice, 0, 0.75, 0, 0, -0.32);
      b.box(3.6, 1.1, 0.3, MAT.blue, 0, 0.6, 1.5);
      for (const x of [-1.7, 1.7]) b.box(0.2, 0.5, 3.2, MAT.orange, x, 1.0, 0, 0, -0.32);
      put('ramp', d, o, b.build(), 1.9);
    }
    // obstacles
    const gap = 17 - hard * 2.4;
    for (let d = 26; d < L - 16; d += gap * (0.7 + rnd() * 0.7)) {
      const o = (rnd() * 2 - 1) * hw;
      if (this.items.some((i) => i.type !== 'coin' && Math.abs(i.d - d) < 5 && Math.abs(i.off - o) < 3)) continue;
      const b = new Builder();
      const kind = rnd();
      if (kind < 0.45) {
        b.sphere(0.75, MAT.snow, 0, 0.65, 0);
        b.sphere(0.55, MAT.snow, 0, 1.6, 0);
        b.sphere(0.38, MAT.snow, 0, 2.3, 0);
        b.cyl(0.3, 0.3, 0.4, 8, MAT.dark, 0, 2.75, 0);
        b.box(0.9, 0.12, 0.25, MAT.red, 0, 1.95, 0);
        b.cone(0.09, 0.45, 5, MAT.orange, 0, 2.2, -0.35);
        put('snowman', d, o, b.build(), 1.25);
      } else if (kind < 0.75) {
        b.sphere(1.0, MAT.stone, 0, 0.4, 0, 1.1, 0.75, 0.9, 0);
        b.sphere(0.6, MAT.snow, 0, 0.95, 0, 1.2, 0.4, 1, 0);
        put('rock', d, o, b.build(), 1.3);
      } else {
        b.cyl(0.35, 0.4, 3.4, 8, MAT.wood, 0, 0.45, 0, 0, 0, Math.PI / 2);
        b.cyl(0.3, 0.3, 3.45, 8, MAT.woodLight, 0, 0.45, 0, 0, 0, Math.PI / 2);
        put('log', d, o, b.build(), 1.8);
      }
    }
    // cadeau bonus
    {
      const b = new Builder();
      b.box(1.3, 1.1, 1.3, MAT.purple, 0, 0.75, 0);
      b.box(1.4, 0.25, 0.3, MAT.yellow, 0, 1.2, 0);
      b.box(0.3, 1.2, 1.4, MAT.yellow, 0, 0.76, 0);
      b.sphere(0.3, MAT.yellow, 0.25, 1.5, 0);
      b.sphere(0.3, MAT.yellow, -0.25, 1.5, 0);
      put('gift', L * (0.35 + rnd() * 0.4), (rnd() * 2 - 1) * hw * 0.9, b.build(), 1.5);
    }
    // arche d'arrivée
    const b = new Builder();
    const aw = s.def.width / 2 + 1.5;
    for (const x of [-aw, aw]) {
      b.block(1, 6.4, 1, MAT.red, x, 0, 0);
      b.sphere(0.8, MAT.yellow, x, 6.9, 0);
    }
    b.box(aw * 2 + 1, 1.8, 0.7, MAT.red, 0, 6, 0);
    const arch = b.build();
    for (const r of [0, Math.PI]) {
      const sg = makeSign('ARRIVÉE', { w: Math.min(9, aw * 1.5), h: 1.5, bg: '#14233d', fg: '#ffffff', emoji: '🏁' });
      sg.position.set(0, 6, r ? -0.5 : 0.5);
      sg.rotation.y = r;
      arch.add(sg);
    }
    s.path.sample(L - 3, 0, _p);
    arch.position.copy(_p);
    arch.rotation.y = yawAt(L - 3);
    this.course.add(arch);
    this._coinMatrices(0);
  }

  _coinMatrices(time) {
    const m = this._m || (this._m = new THREE.Matrix4());
    const q = this._qq || (this._qq = new THREE.Quaternion());
    const one = this._s || (this._s = new THREE.Vector3());
    for (const c of this.coinList) {
      const near = Math.abs(c.d - this.d) < 90;
      one.setScalar(c.on && near ? 1.1 : 0);
      q.setFromAxisAngle(UP, time * 3.4 + c.d * 0.3);
      m.compose(_p.set(c.pos.x, c.pos.y + 1.15 + Math.sin(time * 3 + c.d) * 0.12, c.pos.z), q, one);
      this.coinMesh.setMatrixAt(c.i, m);
    }
    this.coinMesh.instanceMatrix.needsUpdate = true;
  }

  _tracks() {
    const N = 220;
    const g = new THREE.BufferGeometry();
    this.trk = new Float32Array(N * 4 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.trk, 3));
    const idx = [];
    for (let i = 0; i < N - 1; i++) for (const o of [0, 2]) {
      const a = i * 4 + o, b = a + 1, c = a + 4, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    g.setIndex(idx);
    this.trackMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#8fb2dc', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -8 }));
    this.trackMesh.frustumCulled = false;
    this.course.add(this.trackMesh);
    this.tn = 0;
    this.tN = N;
    this.tLast = null;
  }

  _addTrack() {
    const p = this.p.pos;
    if (this.tLast && p.distanceToSquared(this.tLast) < 0.2) return;
    this.tLast = p.clone();
    const N = this.tN;
    if (this.tn >= N) {
      this.trk.copyWithin(0, 12);
      this.tn = N - 1;
    }
    const cs = Math.cos(this.p.yaw), sn = Math.sin(this.p.yaw);
    const base = this.tn * 12;
    [-0.32, -0.14, 0.14, 0.32].forEach((o, k) => {
      const x = p.x + cs * o, z = p.z - sn * o;
      this.trk[base + k * 3] = x;
      this.trk[base + k * 3 + 1] = this.air ? -50 : heightAt(x, z) + 0.26;
      this.trk[base + k * 3 + 2] = z;
    });
    this.tn++;
    for (let i = this.tn; i < N; i++) this.trk.copyWithin(i * 12, base, base + 12);
    this.trackMesh.geometry.attributes.position.needsUpdate = true;
  }

  // ────────── commandes ──────────
  _key(e, on) {
    if (!this.state) return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'q' || k === 'a') this.keys.l = on;
    else if (k === 'ArrowRight' || k === 'd') this.keys.r = on;
    else if ((k === ' ' || k === 'ArrowUp') && on && !e.repeat) this.jump();
    else if (k === 'Escape' && on) this.quit();
    else return;
    e.preventDefault();
  }

  _ui() {
    const t = this.par;
    this.el.style.display = '';
    this.el.innerHTML = `
      <div class="ski-lines"></div>
      <div class="ski-top"><button class="dx" aria-label="Quitter">✕</button>
        <div class="ski-time num" id="k-time">0,00</div>
        <div class="ski-coins num">🪙 <b id="k-coins">0</b></div></div>
      <div class="ski-medals num"><span>🥇 ${t.gold.toFixed(1).replace('.', ',')}</span><span>🥈 ${t.silver.toFixed(1).replace('.', ',')}</span><span>🥉 ${t.bronze.toFixed(1).replace('.', ',')}</span></div>
      <div class="ski-bar"><i id="k-bar"></i><em>🏁</em></div>
      <div class="ski-off num" id="k-off"></div>
      <div class="ski-msg" id="k-msg"></div>
      <div class="ski-combo num" id="k-combo"></div>
      <div class="ski-speed num"><b id="k-speed">0</b><small>km/h</small></div>
      <div class="ski-pad l" data-z="l"><span>◀</span></div><div class="ski-pad r" data-z="r"><span>▶</span></div>
      <button class="ski-jump" data-z="j">SAUT</button>`;
    this.$ = (id) => this.el.querySelector('#' + id);
    this.el.querySelector('.dx').addEventListener('click', () => this.quit());
    for (const z of this.el.querySelectorAll('[data-z]')) {
      const k = z.dataset.z;
      z.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { z.setPointerCapture?.(e.pointerId); } catch { /* doigt déjà levé */ }
        z.classList.add('on');
        if (k === 'j') this.jump();
        else this.touch.set(e.pointerId, k);
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(ev, (e) => { z.classList.remove('on'); this.touch.delete(e.pointerId); });
    }
  }

  msg(t, cls = '') {
    const m = this.$('k-msg');
    m.className = 'ski-msg ' + cls;
    m.textContent = t;
    void m.offsetWidth;
    m.classList.add('go');
  }

  jump() {
    if (this.state !== 'run' || this.crash > 0) return;
    if (!this.air) {
      this.vy = Math.max(this.vG, -9) + 6; // par rapport à la pente
      this._takeoff();
      sfx('jump');
    } else if (!this.flipOn && this.airT > 0.08) {
      this.flipOn = true;
      sfx('jump');
    }
  }

  _takeoff() {
    this.air = true;
    this.airT = 0;
    this.spin = 0;
    this.flip = 0;
    this.flipOn = false;
    this.y = Math.max(this.y, 0.05);
  }

  /** appel, notification… : on repart avec un compte à rebours. */
  interrupted() {
    if (this.state !== 'run') return;
    this.state = 'intro';
    this.t = 0.75;
    this.count = 4;
    this.touch.clear();
    this.keys.l = this.keys.r = 0;
    setWind(0);
  }

  // ────────── boucle ──────────
  update(dt, time) {
    if (!this.state) return;
    // une fenêtre par-dessus la descente : on attend qu'elle soit fermée
    if (this.state !== 'end' && this.hud.modal.classList.contains('open')) { this.interrupted(); this._camera(dt); return; }
    this.t += dt;
    if (this.state === 'intro') {
      const c = 4 - Math.floor(this.t / 0.8);
      if (c !== this.count && c >= 0) {
        this.count = c;
        if (c > 0 && c < 4) { this.msg(String(c), 'huge'); sfx('tick'); }
        if (c === 0) {
          this.msg('GO !', 'huge');
          sfx('go');
          this.state = 'run';
          this.v = Math.max(this.v, 4);
        }
      }
    }
    if (this.state === 'run') this._run(dt, time);
    // filet : une valeur folle ne doit jamais envoyer la caméra dans le vide
    if (Number.isFinite(this.X + this.Y + this.Z + this.yaw + this.v + this.vy + this.vG)) this.ok = [this.X, this.Z, this.yaw];
    else { [this.X, this.Z, this.yaw] = this.ok; this.Y = heightAt(this.X, this.Z); this.v = 6; this.vy = this.vG = this.y = this.steer = 0; this.air = false; this.pIdx = 0; this._project(); }
    this._place(dt);
    this._camera(dt);
    this._coinMatrices(time);
    if (this.boostMat) this.boostMat.opacity = 0.6 + Math.sin(time * 9) * 0.3;
    this.g.world.people.write(this.p);
  }

  /** départ : au sommet de la piste, dans son axe */
  _spot() {
    const P = this.slope.path, [i] = P._idx(5);
    P.sample(5, 0, _p);
    this.X = _p.x; this.Z = _p.z; this.Y = _p.y;
    this.yaw = Math.atan2(P.tx[i], P.tz[i]);
    this.pIdx = i;
  }

  /** tout ce qu'on peut heurter hors des pistes, rangé par cases de 10 m ; et les zones damées */
  _obstacles() {
    const W = this.g.world, H = (this.hash = new Map()), P0 = this.slope.path, put = (x, z, r, k, h) => {
      // rien ne gêne le départ ni l'arrivée
      if (Math.hypot(x - this.X, z - this.Z) < r + 9 || Math.hypot(x - P0.x[P0.n - 1], z - P0.z[P0.n - 1]) < r + 7) return;
      const key = Math.floor(x / 10) + ',' + Math.floor(z / 10); let l = H.get(key); if (!l) H.set(key, (l = [])); l.push({ x, z, r, k, h, seen: 0 }); };
    for (const t of W.nature.trees) if (!t.hidden) put(t.x, t.z, 0.42 * t.s + 0.2, 'arbre', 5 * t.s);
    for (const r of W.nature.rocks) if (!r.gone) put(r.x, r.z, 0.75 * r.s, 'rocher', 1.2 * r.s);
    for (const l of Object.values(W.lifts)) {
      if (!l.built) continue;
      for (const q of [l.base, l.top]) put(q.x, q.z, 4.2, 'gare', 9);
      for (const t of l.towers || []) put(t.position.x, t.position.z, 0.7, 'pylône', 14);
    }
    for (const id in W.plots) { const e = W.plots[id]; if (e.plot.mountain && this.g.state.plots[id]) put(e.pos.x, e.pos.z, 8, 'chalet', 10); }
    this.walls = this.g.town().boxes.filter((b) => !b.deco);
    this.pk = new Set();
    for (const sl of Object.values(W.slopes)) {
      if (!sl.built) continue;
      const P = sl.path, hw = sl.def.width / 2 + 1;
      for (let i = 0; i < P.n; i += 2) for (let o = -hw; o <= hw; o += 3) this.pk.add(((P.x[i] - P.tz[i] * o) >> 2) + ',' + ((P.z[i] + P.tx[i] * o) >> 2));
    }
  }
  /** bâtiment du village à cet endroit (marge m) */
  _wall(x, z, m) { for (const b of this.walls) if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) return b; return null; }
  _near(x, z, f) {
    const cx = Math.floor(x / 10), cz = Math.floor(z / 10);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.hash.get(cx + i + ',' + (cz + j)); if (l) for (const o of l) f(o); }
  }

  /** où en est-on par rapport à la piste : distance parcourue et écart */
  _project() {
    const P = this.slope.path;
    let bi = this.pIdx, bd = Infinity;
    const scan = (a, b, st = 1) => { for (let i = Math.max(0, a); i < Math.min(P.n, b); i += st) { const d = (P.x[i] - this.X) ** 2 + (P.z[i] - this.Z) ** 2; if (d < bd) { bd = d; bi = i; } } };
    scan(this.pIdx - 14, this.pIdx + 26);
    if (bd > 900) scan(0, P.n, 3);
    this.pIdx = bi;
    const ex = this.X - P.x[bi], ez = this.Z - P.z[bi];
    this.d = clamp(P.cum[bi] + ex * P.tx[bi] + ez * P.tz[bi], 0, P.length);
    this.off = -ex * P.tz[bi] + ez * P.tx[bi];
    // plus loin que le bout de la piste, ou loin au-dessus : l'écart réel
    if (bi === 0 || bi >= P.n - 1) { const r = Math.sqrt(bd); if (r > Math.abs(this.off) + 8) this.off = (Math.sign(this.off) || 1) * r; }
  }

  _run(dt, time) {
    const s = this.slope, P = s.path, L = s.length, G = 13.5 * (THEME.gravity || 1);
    this.time += dt;
    let l = this.keys.l ? 1 : 0, r = this.keys.r ? 1 : 0;
    for (const k of this.touch.values()) if (k === 'r') r = 1; else l = 1;
    const brake = l && r && !this.air, st = brake ? 0 : r - l;
    this.steer = lerp(this.steer, st, clamp(dt * 11, 0, 1));
    this.idle = Math.abs(st) < 0.1 && !brake ? this.idle + dt : 0; // commandes lâchées : on revient vers la piste
    const hw = s.def.width / 2, on = Math.abs(this.off) <= hw + 1, pack = on || this.pk.has((this.X >> 2) + ',' + (this.Z >> 2));
    // pente sous les skis, et ligne de plus grande pente
    const e = 2.2, dx = Math.sin(this.yaw), dz = Math.cos(this.yaw), h0 = heightAt(this.X, this.Z);
    const tan = (h0 - heightAt(this.X + dx * e, this.Z + dz * e)) / e, cosG = 1 / Math.sqrt(1 + tan * tan), grade = tan * cosG;
    const gx = heightAt(this.X - e, this.Z) - heightAt(this.X + e, this.Z), gz = heightAt(this.X, this.Z - e) - heightAt(this.X, this.Z + e), fall = Math.atan2(gx, gz), steep = Math.hypot(gx, gz) / (2 * e);

    if (this.crash > 0) {
      this.crash -= dt;
      this.v = Math.max(2, this.v - 12 * dt);
      this.p.pose = 'fall';
      this.p.phase += dt * 9;
      if (this.crash <= 0) { this.v = Math.max(this.v, 6); this.inv = 1.6; }
    } else {
      let vt = grade > -0.03 ? targetSpeed(grade) : Math.max(2.4, 6.9 + 15 * grade);
      vt *= (pack || this.air ? 1 : 0.88) * (1 - 0.15 * Math.abs(this.steer));
      if (this.slowT > 1.5) vt = Math.max(vt, 7);
      if (brake) vt = Math.min(vt, 2.2);
      if (this.boost > 0) { this.boost -= dt; vt *= 1.5; }
      const k = this.boost > 0 ? 4 : brake ? 3 : vt > this.v ? 1.3 : 0.75; // on garde son élan
      if (!this.air) this.v += (vt - this.v) * clamp(dt * k, 0, 1);
      if (!this.air) {
        this.yaw -= this.steer * lerp(2.7, 1.75, clamp(this.v / 22, 0, 1)) * dt;
        if (Math.abs(st) < 0.1 && !brake) {
          if (Math.abs(this.off) <= (this.idle > 2 ? hw + 26 : hw + 2)) {
            // on suit la piste tout seul, en visant un point plus bas
            const [j, q] = P._idx(Math.min(L, this.d + 7 + this.v * 0.5)), ax = lerp(P.x[j], P.x[j + 1], q), az = lerp(P.z[j], P.z[j + 1], q);
            this.yaw = angleLerp(this.yaw, Math.atan2(ax - this.X, az - this.Z), clamp(dt * 3.4, 0, 1));
          } else if (steep > 0.07) this.yaw = angleLerp(this.yaw, fall, clamp(dt * (grade < 0 ? 1.5 : 0.45), 0, 1));
        }
        // commandes lâchées loin de tout : on met le cap sur l'arrivée
        if (this.idle > 4 && Math.abs(this.off) > hw + 26) { this.slowT = Math.max(this.slowT, 1.6); this.yaw = angleLerp(this.yaw, Math.atan2(s.end.x - this.X, s.end.z - this.Z), clamp(dt * 1.3, 0, 1)); }
        // presque arrêté face à la pente : les skis se tournent vers la descente
        if (this.v < 4 && grade < 0.03 && steep > 0.07 && !brake && this.slowT < 1.5) this.yaw = angleLerp(this.yaw, fall, clamp(dt * 2.2, 0, 1));
        // sur un replat ou dans un creux : pas de patineur vers la piste, ou vers le bas du domaine
        this.slowT = this.v < 5.2 && !brake ? this.slowT + dt : Math.max(0, this.slowT - dt * 2);
        if (this.slowT > 1.5 && Math.abs(st) < 0.1) {
          const j = Math.abs(this.off) < 90 ? Math.min(P.n - 1, this.pIdx + 14) : P.n - 1;
          this.yaw = angleLerp(this.yaw, Math.atan2(P.x[j] - this.X, P.z[j] - this.Z), clamp(dt * 2, 0, 1));
        }
      } else {
        this.spin += this.steer * 8.2 * dt;
        if (this.flipOn) this.flip = Math.min(1, this.flip + dt / 0.72);
      }
    }
    const prevD = this.d, mx = Math.sin(this.yaw), mz = Math.cos(this.yaw);
    this.X += mx * this.v * (this.air ? 1 : cosG) * dt;
    this.Z += mz * this.v * (this.air ? 1 : cosG) * dt;
    // bords du monde : on glisse le long
    const x0 = clamp(this.X, -400, 400), z0 = clamp(this.Z, zMin() + 30, 250);
    if (x0 !== this.X || z0 !== this.Z) { this.X = x0; this.Z = z0; this.yaw = angleLerp(this.yaw, fall, clamp(dt * 4, 0, 1)); this.v *= 1 - dt; }

    // relief : on colle à la neige, on décolle sur les bosses et les barres
    const h1 = heightAt(this.X, this.Z);
    if (this.air) {
      this.airT += dt;
      this.vy -= G * dt;
      this.Y += this.vy * dt;
      this.y = this.Y - h1;
      if (this.y <= 0) this._land((h1 - h0) / Math.max(dt, 1e-3) - this.vy);
    } else {
      this.vG = lerp(this.vG, clamp((h1 - this.Y) / Math.max(dt, 1e-3), -40, 40), clamp(dt * 12, 0, 1));
      this.Y = h1;
      this.y = 0;
      const T = 0.34, ahead = heightAt(this.X + mx * this.v * T, this.Z + mz * this.v * T);
      if (this.v > 9 && this.crash <= 0 && h1 + this.vG * T - 0.5 * G * T * T - ahead > (pack ? 1.9 : 1.25)) { this.vy = Math.max(this.vG, -12) + 0.6; this._takeoff(); }
    }
    this._project();
    if (s.moguls.length && !this.air && on && this.d > 11 && this.d < L - 11) this.y = Math.abs(Math.sin(this.d * 1.96)) * 0.35;
    this.inv = Math.max(0, this.inv - dt);
    this.wob = Math.max(0, this.wob - dt);
    this.shave = Math.max(0, this.shave - dt);

    // arbres, rochers, pylônes : on les frôle, on les évite un peu, on rebondit
    if (this.crash <= 0) this._near(this.X, this.Z, (o) => {
      const ox = this.X - o.x, oz = this.Z - o.z, q = Math.hypot(ox, oz) || 0.01;
      if (this.Y - heightAt(o.x, o.z) > o.h) return;
      const rr = o.r + 0.45;
      if (q < rr) {
        const nx = ox / q, nz = oz / q, vn = -(mx * nx + mz * nz) * this.v;
        this.X = o.x + nx * rr;
        this.Z = o.z + nz * rr;
        if (vn <= 0.5) return;
        if (vn > (o.k === 'arbre' ? 21 : 19.5) && this.inv <= 0) { this._crash(); return; } // vrai gros choc de face, seulement
        const tx = mx + nx * (vn / this.v) * 1.35, tz = mz + nz * (vn / this.v) * 1.35;
        this.yaw = Math.atan2(tx, tz);
        this._bump(1 - 0.4 * clamp(vn / this.v, 0, 1), o.k === 'arbre' ? 'timber' : 'hit');
      } else if (!this.air && q < o.r + 7 && Math.abs(st) < 0.1 && this.v > 5) {
        // un coup de carre pour l'éviter
        const al = -(ox * mx + oz * mz), side = ox * mz - oz * mx;
        if (al > 0.5 && Math.abs(side) < o.r + 1.1) this.yaw += (side >= 0 ? 1 : -1) * 2 * dt;
      }
      if (q < o.r + 1.7 && q > rr && this.v > 11 && !pack && !o.seen && this.shave <= 0) { o.seen = 1; this.shave = 0.6; this.coins += 2; this._hit(); this.msg('FRÔLÉ ! +2 🪙', 'cyan'); sfx('gate', this.combo); }
    });

    // murs du village : on glisse le long, on n'entre pas dedans
    const wall = this.Y - h1 < 7 && this._wall(this.X, this.Z, 0.7);
    if (wall) {
      const s4 = [[this.X - wall.x0 + 0.7, -1, 0], [wall.x1 + 0.7 - this.X, 1, 0], [this.Z - wall.z0 + 0.7, 0, -1], [wall.z1 + 0.7 - this.Z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
      this.X += s4[1] * s4[0];
      this.Z += s4[2] * s4[0];
      const vn = mx * s4[1] + mz * s4[2];
      if (vn < 0) { this.yaw = Math.atan2(mx - s4[1] * vn * 1.15, mz - s4[2] * vn * 1.15); this._bump(0.8, 'hit'); }
    }

    // objets de la piste
    for (const it of this.items) {
      if (!it.on) continue;
      if (it.type === 'gate') {
        if (it.d <= this.d) {
          it.on = false;
          if (it.d > prevD && Math.abs(it.off - this.off) < it.r) { this.gatesOk++; this._hit(it); this.v += 1.6; sfx('gate', this.combo); } else this._miss(on);
        }
        continue;
      }
      if (Math.abs(it.d - this.d) > 9) continue;
      const q = Math.hypot(it.pos.x - this.X, it.pos.z - this.Z);
      if (it.type === 'coin') {
        if (q < it.r + 0.75 && this.y < 2.6) { it.on = false; this.coins += 1 + Math.min(4, Math.floor(this.combo / 5)); sfx('coin2', this.coins); this.g.world.fx.sparkle(it.pos.x, it.pos.y + 1.2, it.pos.z); }
        continue;
      }
      if (q > it.r + 0.6) continue;
      if (it.type === 'boost' && !this.air) { it.on = false; this.boost = 1.5; this.msg('TURBO !', 'cyan'); sfx('boost'); }
      else if (it.type === 'ramp' && !this.air) { it.on = false; this.vy = Math.max(this.vG, -9) + 5 + this.v * 0.32; this._takeoff(); sfx('jump'); }
      else if (it.type === 'gift') { it.on = false; it.mesh.visible = false; this.coins += 15; this.msg('+15 🪙 CADEAU !', 'gold'); this.g.world.fx.confetti(it.pos.x, it.pos.y + 2, it.pos.z, 40); sfx('win'); }
      else if (['snowman', 'rock', 'log'].includes(it.type) && this.inv <= 0 && this.crash <= 0 && this.y < (it.type === 'log' ? 0.9 : 1.6)) {
        it.on = false;
        if (it.type === 'snowman') { it.mesh.visible = false; this.g.world.fx.puff(it.pos.x, it.pos.y + 1, it.pos.z, 36, 1.2, 6); this.coins++; this.msg('POUF ! +1 🪙', ''); this._bump(0.9, 'hit', true); }
        else if (it.type === 'log') { this.vy = Math.max(this.vG, -9) + 4.2; this._takeoff(); this._bump(0.9, 'hit', true); } // le tronc fait décoller
        else if (this.v > 23) this._crash();
        else { this.yaw += (it.off > this.off ? 1 : -1) * 0.5; this._bump(0.72, 'hit'); }
      }
    }
    // autres skieurs : on se bouscule, personne ne tombe
    if (this.inv <= 0 && this.crash <= 0 && this.y < 1.4) {
      for (const v of this.g.sim.list) {
        if (v.action?.t !== 'ski' || v.action.fall > 0 || v.pos.distanceToSquared(this.p.pos) > 1.7) continue;
        v.sat -= 1;
        this.g.bubble(v, '😮');
        const side = (v.pos.x - this.X) * mz - (v.pos.z - this.Z) * mx;
        this.yaw += (side > 0 ? -1 : 1) * 0.4;
        this._bump(0.85, 'hit');
        break;
      }
    }
    // hors-piste : la poudreuse rapporte
    if (!pack && !this.air && this.v > 5) {
      this.wild += this.v * dt;
      if (this.wild - this.wildC > 30) { this.wildC += 30; this.coins += 2; this.points += 8; this.g.world.fx.sparkle(this.X, this.Y + 1.2, this.Z); sfx('coin2', this.coins); }
    }
    if ((this.d >= L - 2.4 && Math.abs(this.off) < hw + 6) || Math.hypot(this.X - s.end.x, this.Z - s.end.z) < hw) { this._finish(); return; }
    if (this.time > 4 && this.Z > Math.max(38, s.end.z + (Math.abs(this.off) < hw + 14 ? 5 : 0))) { this.free = true; this._finish(); return; } // arrivé en bas par un autre chemin

    // gerbes et traces
    if (!this.air && this.crash <= 0) {
      this._addTrack();
      const n = Math.abs(this.steer) * this.v * 0.13 + (pack ? 0 : 2.4) + (brake ? 3 : 0);
      for (let k = 0; k < n; k++) if (Math.random() < 0.7) {
        const sd = Math.sign(this.steer) || (Math.random() < 0.5 ? -1 : 1);
        this.g.world.fx.spray(this.p.pos.x, this.p.pos.y, this.p.pos.z, -Math.cos(this.p.yaw) * sd * 1.4, Math.sin(this.p.yaw) * sd * 1.4);
      }
    }
    if (this.boost > 0) this.g.world.fx.spawn(this.p.pos.x + rand(-0.5, 0.5), this.p.pos.y + rand(0.1, 0.9), this.p.pos.z + rand(-0.5, 0.5), { life: 0.5, s0: 0.7, s1: 0.1, a: 0.9, color: [0.2, 0.9, 1] });

    this.$('k-time').textContent = this.time.toFixed(2).replace('.', ',');
    this.$('k-coins').textContent = this.coins;
    this.$('k-speed').textContent = Math.round(this.v * 5.4);
    this.$('k-bar').style.height = clamp((this.d / L) * 100, 0, 100) + '%';
    this.el.querySelector('.ski-lines').style.opacity = clamp((this.v - 12) / 9, 0, 0.85);
    // repère hors-piste : distance, et de quel côté se trouve la piste
    const far = Math.abs(this.off) - hw, box = this.$('k-off');
    const show = far > 3 && this.time > 2;
    box.classList.toggle('on', show);
    if (show) {
      const i = Math.min(P.n - 1, this.pIdx + 10), px = P.x[i] - this.X, pz = P.z[i] - this.Z, side = px * mz - pz * mx, front = px * mx + pz * mz;
      const t = `🏔️ Hors-piste ${Math.round(this.wild)} m${far > 14 ? ` · piste ${front > Math.abs(side) * 2.2 ? '▲' : side > 0 ? '◀' : '▶'}` : ''}`;
      if (box.textContent !== t) box.textContent = t;
    }
    setWind(this.crash > 0 ? 0 : (this.v - 4) / 30);
  }

  /** porte manquée : une seconde de plus (couper tout droit ne donne pas l'or) */
  _miss(show) {
    this.missed++;
    this.time += 1;
    if (this.combo > 2) this._break();
    if (show) this.msg('Porte ratée · +1 s', 'red small');
  }

  /** petit choc : on vacille, on continue */
  _bump(keep, snd, soft) {
    this.v = Math.max(4, this.v * keep);
    this.inv = Math.max(this.inv, 0.45);
    if (this.wob > 0.2) return;
    this.wob = 0.45;
    this.rig.shake = Math.max(this.rig.shake, soft ? 0.25 : 0.45);
    this.g.world.fx.puff(this.p.pos.x, this.p.pos.y + 0.6, this.p.pos.z, 14, 0.9, 5);
    if (!soft && this.combo > 2) this.combo = Math.ceil(this.combo / 2);
    sfx(snd);
  }

  _hit() {
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.points += 10 * Math.min(10, this.combo);
    const c = this.$('k-combo');
    if (this.combo > 1) {
      c.textContent = `COMBO ×${this.combo}`;
      c.className = 'ski-combo num';
      void c.offsetWidth;
      c.classList.add('go');
    }
  }

  _break() {
    if (this.combo > 2) this.msg('Combo perdu', 'red');
    this.combo = 0;
    this.$('k-combo').className = 'ski-combo num';
    this.$('k-combo').textContent = '';
  }

  /** vraie grosse chute : rare, et on repart tout de suite */
  _crash() {
    this.crash = 0.95;
    this.falls++;
    this.air = false;
    this.Y = heightAt(this.X, this.Z);
    this.y = 0;
    this.spin = this.flip = 0;
    this.flipOn = false;
    this.boost = 0;
    this._break();
    this.rig.shake = 1.1;
    this.msg('GROSSE CHUTE !', 'red');
    sfx('crash');
    this.g.world.fx.puff(this.p.pos.x, this.p.pos.y + 0.6, this.p.pos.z, 40, 1.2, 7);
  }

  /** impact : vitesse à laquelle on rencontre la neige */
  _land(impact = 0) {
    this.Y = heightAt(this.X, this.Z);
    this.y = 0;
    this.air = false;
    this.vG = 0;
    const turns = this.spin / (Math.PI * 2);
    let full = Math.round(turns);
    const rest = Math.abs(turns - full), badFlip = this.flipOn && this.flip < 0.45;
    // figure ratée : on vacille, sans tomber ; seule une énorme chute de haut fait mal
    if (impact > 32 && (rest > 0.2 || badFlip)) { this._crash(); return; }
    if (rest > 0.38 || badFlip) {
      this.spin = this.flip = 0;
      this.flipOn = false;
      this.msg('Presque !', '');
      this._bump(0.75, 'land');
      return;
    }
    let pts = 0, name = '';
    if (full) { pts += Math.abs(full) * 100; name = `${Math.abs(full) * 360}°`; }
    if (this.flipOn) { pts += 160; name += (name ? ' + ' : '') + 'BACKFLIP'; }
    if (!name && this.airT > 1) { pts = 30 + Math.round(this.airT * 20); name = this.airT > 2 ? 'ENVOL GÉANT' : 'GROS SAUT'; }
    this.spin = this.flip = 0;
    this.flipOn = false;
    this.rig.shake = Math.min(0.5, this.airT * 0.3);
    this.g.world.fx.puff(this.p.pos.x, this.p.pos.y, this.p.pos.z, 10, 0.6, 3);
    if (pts) {
      this.points += pts;
      const c = Math.round(pts / 12);
      this.coins += c;
      this.combo += 2;
      this._hit();
      this.boost = Math.max(this.boost, 0.7);
      this.msg(`${name} ! +${c} 🪙`, 'gold');
      sfx('win');
    } else sfx('land');
  }

  /** place le skieur dans le monde */
  _place(dt) {
    const v = this.p;
    const dx = Math.sin(this.yaw), dz = Math.cos(this.yaw);
    const gy = heightAt(this.X, this.Z);
    _p.set(this.X, this.air ? Math.max(this.Y, gy) : gy + this.y, this.Z);
    this.theta = this.steer * 0.5;
    this.dirYaw = this.yaw;
    v.pos.copy(_p);
    v.pos.y += 0.24;
    v.yaw = this.dirYaw - (this.air ? this.spin : 0);
    const h2 = heightAt(_p.x + dx * 2, _p.z + dz * 2);
    v.pitch = this.air ? 0.1 : Math.atan2(_p.y - this.y - h2, 2);
    v.roll = this.air ? 0 : lerp(v.roll, this.steer * 0.62 + (this.wob > 0 ? Math.sin(this.wob * 38) * 0.4 * (this.wob / 0.45) : 0), clamp(dt * 12, 0, 1));
    v.flip = this.flipOn ? -Math.PI * 2 * smoothstep(0, 1, this.flip) : 0;
    if (this.crash <= 0) v.pose = this.state === 'intro' ? 'stand' : this.air ? 'jump' : 'ski';
    if (this.inv > 0 && Math.floor(this.inv * 12) % 2) v.pose = 'hidden';
    this.rig.target.copy(v.pos);
  }

  _camera(dt) {
    const v = this.p;
    const port = view.h > view.w;
    // près de la gare de départ la caméra se rapproche pour ne pas entrer dedans
    const near = smoothstep(0.2, 2.2, this.state === 'run' ? this.time : this.time ? 9 : 0);
    const back = lerp(4.6, port ? 9 : 8, near), up = lerp(port ? 6.4 : 5.2, port ? 4.9 : 3.9, near);
    this.camYaw = this.camYaw === undefined || this.state === 'intro' && this.t < 0.05 ? this.dirYaw : angleLerp(this.camYaw, this.dirYaw, clamp(dt * 4.2, 0, 1));
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    const orbit = this.state === 'end' ? this.t * 0.5 : 0;
    const ox = fx * Math.cos(orbit) - fz * Math.sin(orbit), oz = fz * Math.cos(orbit) + fx * Math.sin(orbit);
    // jamais dans un mur : la caméra se rapproche tant que la place manque
    let room = back;
    if (this.walls.length && v.pos.z > 0) for (let k = 1.5; k < back; k += 0.75) if (this._wall(v.pos.x - ox * k, v.pos.z - oz * k, 0.9)) { room = Math.max(1.5, k - 0.75); break; }
    _q.set(v.pos.x - ox * room, v.pos.y - this.y * 0.5 + up + (back - room) * 0.45 + (this.state === 'end' ? 1.6 : 0), v.pos.z - oz * room);
    _q.y = Math.max(_q.y, heightAt(_q.x, _q.z) + (port ? 4.3 : 3.5));
    this.camPos.lerp(_q, clamp(dt * (this.state === 'run' ? 10 : 3.5), 0, 1));
    const fl = heightAt(this.camPos.x, this.camPos.z) + 2.6;
    if (this.camPos.y < fl) this.camPos.y = fl;
    const ahead = this.state === 'run' ? 8 : 2;
    _q.set(v.pos.x + fx * ahead, heightAt(v.pos.x + fx * ahead, v.pos.z + fz * ahead) + 1.2 + this.y * 0.4, v.pos.z + fz * ahead);
    this.camLook.lerp(_q, clamp(dt * 9, 0, 1));
    this.cam.position.copy(this.camPos);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.camLook);
    this.cam.rotateZ(clamp(-this.steer * 0.05 - this.theta * 0.04, -0.12, 0.12));
    const fov = (port ? 66 : 56) + clamp(this.v, 0, 26) * 0.85 + (this.boost > 0 ? 7 : 0);
    this.cam.fov = lerp(this.cam.fov, this.state === 'run' ? fov : port ? 60 : 50, clamp(dt * 4, 0, 1));
    this.cam.updateProjectionMatrix();
  }

  /** caméra perdue : on la recolle derrière le skieur */
  camReset() {
    this.camYaw = undefined;
    this.cam.fov = 60;
    this.camPos.copy(this.p.pos).y += 8;
    this.camLook.copy(this.p.pos);
  }

  // ────────── fin ──────────
  /** valeur des pièces ramassées */
  _cash() {
    const k = 0.25 * talent('champion'), cash = this.coins * Math.max(1, Math.round(this.g.fairPrice() * 0.055 * (1 + k)));
    this.g._tg('champion', (cash * k) / (1 + k));
    return cash;
  }
  _finish() {
    setWind(0);
    this.state = 'end';
    this.t = 0;
    this.v = 0;
    this.air = false;
    this.y = 0;
    this.flipOn = false;
    this.p.roll = 0;
    const S = this.g.state;
    const id = this.slope.id;
    for (const it of this.items) if (it.type === 'gate' && it.on) { it.on = false; if (!this.free) { this.missed++; this.time += 1; } }
    const T = this.time, free = this.free;
    const medal = free ? 0 : T <= this.par.gold ? 3 : T <= this.par.silver ? 2 : T <= this.par.bronze ? 1 : 0;
    const rec = { ...this.record(id) };
    const better = medal > rec.medal;
    const newBest = !free && (!rec.best || T < rec.best);
    const fair = this.g.fairPrice();
    const cash = this._cash();
    const bonus = better ? Math.round(fair * [0, 5, 10, 20][medal] - fair * [0, 5, 10, 20][rec.medal]) : 0;
    if (newBest) rec.best = +T.toFixed(2);
    if (medal === 3 && rec.medal < 3) this.g.gems(EARN.gold, 'Médaille d’or');
    rec.medal = Math.max(rec.medal, medal);
    if (!free) S.ski[id] = rec;
    if (medal === 3) S.flags.gold = true;
    this.g.count('ski');
    this.g.earn('bonus', cash + bonus);
    this.g.addXp(8 + medal * 7 + this.points * 0.02);
    this.g.checkObjectives();
    this.g.save();
    for (const x of [-4, 0, 4]) this.g.world.fx.confetti(this.p.pos.x + x, this.p.pos.y + 4, this.p.pos.z, 45);
    sfx(medal === 3 ? 'level' : 'win');
    for (const z of this.el.querySelectorAll('.ski-pad, .ski-jump')) z.style.display = 'none';
    this.msg(free ? 'EN BAS !' : 'ARRIVÉE !', 'huge gold');
    setTimeout(() => this.state === 'end' && this._results({ T, medal, newBest, cash, bonus, rec, free }), 1300);
  }

  _results(r) {
    const d = document.createElement('div');
    d.className = 'ski-res';
    d.innerHTML = `<div class="panel"><div class="rays"></div><div class="fit">
      <div class="res-medal">${r.medal ? MEDALS[r.medal] : '🎿'}</div>
      <h2>${r.free ? 'Descente libre !' : r.medal === 3 ? 'Médaille d’or !' : r.medal === 2 ? 'Médaille d’argent' : r.medal === 1 ? 'Médaille de bronze' : 'Piste terminée'}</h2>
      <p class="sub">${this.slope.def.name} · ${r.free || !(this.gatesOk + this.missed) ? `piste ${DIFF[this.slope.def.diff].label.toLowerCase()}` : `portes ${this.gatesOk}/${this.gatesOk + this.missed}${this.missed ? ` · +${this.missed} s` : ''}`}</p>
      <div class="grid num">${r.free || this.wild > 60 ? `<div><b>🏔️ ${Math.round(this.wild)} m</b><small>Hors-piste</small></div>` : ''}${r.free ? '' : `<div><b>${r.T.toFixed(2).replace('.', ',')} s</b><small>${r.newBest ? 'Nouveau record !' : 'Record ' + r.rec.best.toFixed(2).replace('.', ',')}</small></div>`}<div><b>🪙 ${this.coins}</b><small>Pièces</small></div><div><b>×${this.bestCombo}</b><small>Combo max</small></div></div>
      <div class="box"><div class="kv"><span>Pièces</span><b class="num">+${fmtMoney(r.cash)}</b></div>${r.bonus ? `<div class="kv"><span>Prime de médaille</span><b class="num">+${fmtMoney(r.bonus)}</b></div>` : ''}<div class="kv total"><span>Total</span><b class="num good">+${fmtMoney(r.cash + r.bonus)}</b></div></div>
      <div class="obtns"><button class="gbtn green grow again">🔁 Rejouer</button><button class="gbtn blue grow home2">🏔️ Retour</button></div></div></div>`;
    this.el.append(d);
    this.hud._fit(d.querySelector('.fit'), d.querySelector('.panel'), 0.6);
    d.querySelector('.again').addEventListener('click', () => { const id = this.slope.id; sfx('click'); this.quit(true); this.start(id); });
    d.querySelector(".home2").addEventListener('click', () => { sfx('click'); this.quit(); });
  }

  quit(quick = false) {
    if (!this.state) return;
    // on s'arrête en route : les pièces ramassées sont à nous
    if (this.state === 'run' && this.coins > 0) { const c = this._cash(); this.g.earn('bonus', c); this.g.addXp(4); this.hud.toast(`Descente : +${fmtMoney(c)}`, '🎿', 'gold'); }
    this._cleanup();
    const s = this.slope;
    this.cam.fov = this.fov0;
    this.cam.updateProjectionMatrix();
    if (!quick) {
      this.rig.target.copy(s.end);
      this.cam.position.set(s.end.x + 20, s.end.y + 45, s.end.z + 75);
      this.rig.home();
    }
  }

  _cleanup() {
    this.state = null;
    this.camYaw = undefined;
    this.g.frozen = false;
    this.g.state.speed = this.prevSpeed ?? 1;
    this.rig.locked = false;
    this.el.style.display = 'none';
    this.el.innerHTML = '';
    this.hud.setHidden(false);
    if (this.p?.slot >= 0) this.g.world.people.release(this.p.slot);
    if (this.course) {
      this.scene.remove(this.course);
      this.course.traverse((o) => o.geometry?.dispose());
      this.course = null;
    }
    setMusicMode('calm');
    setWind(0);
  }
}

export { MEDALS, SLOPES };
