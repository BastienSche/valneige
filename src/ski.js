import { EARN } from './shop/catalog.js';
import { view } from './native.js';
import * as THREE from 'three';
import { THEME, SLOPES, DIFF } from './config.js';
import { Builder } from './world/builder.js';
import { MAT, makeSign } from './world/materials.js';
import { heightAt } from './world/terrain.js';
import { talent } from './meta.js';
import { clamp, lerp, angleLerp, mulberry32, rand, fmtMoney, smoothstep } from './util.js';
import { sfx, setMusicMode, setWind } from './audio.js';

const MEDALS = ['', '🥉', '🥈', '🥇'];
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Vitesse visée selon la pente. */
export const targetSpeed = (grade) => 6.9 + 12.4 * clamp(grade, 0, 0.8);

/** Mode « je skie » : descente arcade à la 3ᵉ personne sur n'importe quelle piste. */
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
    let t = 0;
    const P = slope.path;
    for (let i = 1; i < P.n; i++) t += (P.cum[i] - P.cum[i - 1]) / targetSpeed(P.gradeAt(P.cum[i - 1]));
    return { gold: t * 1.05 + 0.5, silver: t * 1.28 + 1, bronze: t * 1.7 + 2 };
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
    this.keys.l = this.keys.r = 0;
    this.touch.clear();
    const look = { jacket: new THREE.Color('#ff3d3d'), pants: new THREE.Color('#1b2340'), hat: new THREE.Color('#ffd23a'), skin: new THREE.Color('#f3cfb3'), skis: new THREE.Color('#ffd23a') };
    this.p = { slot: this.g.world.people.alloc(look), pos: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, pose: 'stand', phase: 0, size: 1.22, hasGear: true, onSnow: true, flip: 0 };
    if (this.p.slot < 0) { this._cleanup(); this.hud.toast('La station est trop pleine pour skier', '⛷️', 'bad'); return; }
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
      const o = (k % 2 ? 1 : -1) * hw * (0.35 + rnd() * 0.4);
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
        z.setPointerCapture?.(e.pointerId);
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
      this.vy = 5.4;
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
  }

  // ────────── boucle ──────────
  update(dt, time) {
    if (!this.state) return;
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
    this._place(dt);
    this._camera(dt);
    this._coinMatrices(time);
    if (this.boostMat) this.boostMat.opacity = 0.6 + Math.sin(time * 9) * 0.3;
    this.g.world.people.write(this.p);
  }

  _run(dt, time) {
    const s = this.slope, L = s.length;
    this.time += dt;
    let st = this.keys.r - this.keys.l;
    for (const k of this.touch.values()) st += k === 'r' ? 1 : -1;
    st = clamp(st, -1, 1);
    this.steer = lerp(this.steer, st, clamp(dt * 11, 0, 1));
    const grade = s.path.gradeAt(this.d);
    const hw = s.def.width / 2;
    const offp = Math.abs(this.off) > hw;

    if (this.crash > 0) {
      this.crash -= dt;
      this.v = Math.max(0.6, this.v - 14 * dt);
      this.p.pose = 'fall';
      this.p.phase += dt * 9;
      if (this.crash <= 0) { this.v = 3.5; this.inv = 1.6; this.theta = 0; }
    } else {
      let vt = targetSpeed(grade) * (1 - 0.3 * Math.abs(this.theta)) * (offp && !this.air ? 0.5 : 1);
      if (this.boost > 0) { this.boost -= dt; vt *= 1.5; }
      this.v += (vt - this.v) * clamp(dt * (this.boost > 0 ? 4 : 1.25), 0, 1);
      if (!this.air) {
        this.theta += this.steer * 2.9 * dt;
        this.theta -= this.theta * (Math.abs(st) > 0.1 ? 0.7 : 3.2) * dt;
        this.theta = clamp(this.theta, -1.05, 1.05);
      } else {
        this.spin += this.steer * 8.2 * dt;
        if (this.flipOn) this.flip = Math.min(1, this.flip + dt / 0.72);
      }
    }
    const prevD = this.d;
    this.d += this.v * Math.cos(this.theta) * dt;
    this.off += this.v * Math.sin(this.theta) * dt;
    // force centrifuge dans les virages de la piste
    const [i] = s.path._idx(this.d);
    const j = Math.min(s.path.n - 1, i + 3);
    const curl = s.path.tx[i] * s.path.tz[j] - s.path.tz[i] * s.path.tx[j];
    if (!this.air) this.off -= clamp(curl, -0.4, 0.4) * this.v * 0.75 * dt;
    const lim = hw + 3.4;
    if (Math.abs(this.off) > lim) {
      this.off = Math.sign(this.off) * lim;
      this.theta *= -0.35;
      if (this.v > 7 && this.crash <= 0) { this.v *= 0.72; this.rig.shake = 0.5; sfx('hit'); this._break(); }
    }
    // saut
    if (this.air) {
      this.airT += dt;
      this.vy -= 13.5 * (THEME.gravity || 1) * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) this._land();
    } else this.y = 0;
    if (s.moguls.length && !this.air && this.d > 11 && this.d < L - 11) this.y = Math.abs(Math.sin(this.d * 1.96)) * 0.35;
    this.inv = Math.max(0, this.inv - dt);

    // collisions
    for (const it of this.items) {
      if (!it.on) continue;
      const cross = it.d > prevD - 0.4 && it.d <= this.d + 0.4;
      if (it.type === 'gate') {
        if (cross && it.d > prevD && it.d <= this.d) {
          it.on = false;
          if (Math.abs(it.off - this.off) < it.r) {
            this.gatesOk++;
            this._hit(it);
            this.v += 1.6;
            sfx('gate', this.combo);
          } else this._break();
        }
        continue;
      }
      if (it.type === 'coin') {
        if (Math.abs(it.d - this.d) < 1.3 && Math.abs(it.off - this.off) < it.r + 0.35 && this.y < 2.4) {
          it.on = false;
          this.coins += 1 + Math.min(4, Math.floor(this.combo / 5));
          sfx('coin2', this.coins);
          this.g.world.fx.sparkle(it.pos.x, it.pos.y + 1.2, it.pos.z);
        }
        continue;
      }
      if (Math.abs(it.d - this.d) > 1.5 || Math.abs(it.off - this.off) > it.r) continue;
      if (it.type === 'boost' && !this.air) {
        it.on = false;
        this.boost = 1.5;
        this.msg('TURBO !', 'cyan');
        sfx('boost');
      } else if (it.type === 'ramp' && !this.air) {
        it.on = false;
        this.vy = 5 + this.v * 0.32;
        this._takeoff();
        sfx('jump');
      } else if (it.type === 'gift') {
        it.on = false;
        it.mesh.visible = false;
        this.coins += 15;
        this.msg('+15 🪙 CADEAU !', 'gold');
        this.g.world.fx.confetti(it.pos.x, it.pos.y + 2, it.pos.z, 40);
        sfx('win');
      } else if (['snowman', 'rock', 'log'].includes(it.type) && this.inv <= 0 && this.crash <= 0 && this.y < (it.type === 'log' ? 0.9 : 1.6)) {
        it.on = false;
        if (it.type === 'snowman') {
          it.mesh.visible = false;
          this.g.world.fx.puff(it.pos.x, it.pos.y + 1, it.pos.z, 36, 1.2, 6);
          this.v *= 0.55;
          this.rig.shake = 0.6;
          this.msg('POUF !', '');
          sfx('hit');
          this._break();
        } else this._crash();
      }
    }
    // autres skieurs
    if (this.inv <= 0 && this.crash <= 0 && this.y < 1.4) {
      for (const v of this.g.sim.list) {
        if (v.action?.t !== 'ski' || v.action.slope !== s || v.action.fall > 0) continue;
        if (v.pos.distanceToSquared(this.p.pos) < 1.7) {
          v.action.fall = 2.2;
          v.sat -= 3;
          this.g.bubble(v, '😡');
          this._crash();
          break;
        }
      }
    }
    if (this.d >= L - 2.4) this._finish();

    // gerbes et traces
    if (!this.air && this.crash <= 0) {
      this._addTrack();
      const n = Math.abs(this.theta) * this.v * 0.14 + (offp ? 2 : 0);
      for (let k = 0; k < n; k++) if (Math.random() < 0.7) {
        const sd = Math.sign(this.theta) || 1;
        this.g.world.fx.spray(this.p.pos.x, this.p.pos.y, this.p.pos.z, -Math.cos(this.p.yaw) * sd * 1.4, Math.sin(this.p.yaw) * sd * 1.4);
      }
    }
    if (this.boost > 0) this.g.world.fx.spawn(this.p.pos.x + rand(-0.5, 0.5), this.p.pos.y + rand(0.1, 0.9), this.p.pos.z + rand(-0.5, 0.5), { life: 0.5, s0: 0.7, s1: 0.1, a: 0.9, color: [0.2, 0.9, 1] });

    this.$('k-time').textContent = this.time.toFixed(2).replace('.', ',');
    this.$('k-coins').textContent = this.coins;
    this.$('k-speed').textContent = Math.round(this.v * 5.4);
    this.$('k-bar').style.height = clamp((this.d / L) * 100, 0, 100) + '%';
    this.el.querySelector('.ski-lines').style.opacity = clamp((this.v - 12) / 9, 0, 0.85);
    setWind(0.1 + this.v * 0.016);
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

  _crash() {
    this.crash = 1.15;
    this.air = false;
    this.y = 0;
    this.spin = this.flip = 0;
    this.boost = 0;
    this._break();
    this.rig.shake = 1.1;
    this.msg('AÏE !', 'red');
    sfx('crash');
    this.g.world.fx.puff(this.p.pos.x, this.p.pos.y + 0.6, this.p.pos.z, 40, 1.2, 7);
  }

  _land() {
    this.y = 0;
    this.air = false;
    const turns = this.spin / (Math.PI * 2);
    const full = Math.round(turns);
    const rest = Math.abs(turns - full);
    const badFlip = this.flipOn && this.flip < 0.8;
    if (rest > 0.24 || badFlip) { this._crash(); return; }
    let pts = 0, name = '';
    if (full) { pts += Math.abs(full) * 100; name = `${Math.abs(full) * 360}°`; }
    if (this.flipOn) { pts += 160; name += (name ? ' + ' : '') + 'BACKFLIP'; }
    if (!name && this.airT > 1) { pts = 30; name = 'GROS SAUT'; }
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
    const s = this.slope, v = this.p;
    s.path.sample(this.d, this.off, _p);
    const [i] = s.path._idx(this.d);
    const tx = s.path.tx[i], tz = s.path.tz[i];
    const c = Math.cos(this.theta), sn = Math.sin(this.theta);
    const dx = tx * c - tz * sn, dz = tz * c + tx * sn;
    this.dirYaw = Math.atan2(dx, dz);
    v.pos.copy(_p);
    v.pos.y += 0.24 + this.y;
    v.yaw = this.dirYaw - (this.air ? this.spin : 0);
    const h2 = heightAt(_p.x + dx * 2, _p.z + dz * 2);
    v.pitch = this.air ? 0.1 : Math.atan2(_p.y - h2, 2);
    v.roll = this.air ? 0 : lerp(v.roll, this.steer * 0.5 + this.theta * 0.25, clamp(dt * 12, 0, 1));
    v.flip = this.flipOn ? -Math.PI * 2 * smoothstep(0, 1, this.flip) : 0;
    if (this.crash <= 0) v.pose = this.state === 'intro' ? 'stand' : this.air ? 'jump' : 'ski';
    if (this.inv > 0 && Math.floor(this.inv * 12) % 2) v.pose = 'hidden';
    this.rig.target.copy(v.pos);
  }

  _camera(dt) {
    const v = this.p;
    const port = view.h > view.w;
    // près de la gare de départ la caméra se rapproche pour ne pas entrer dedans
    const near = smoothstep(5, 24, this.d);
    const back = lerp(4.6, port ? 9 : 8, near), up = lerp(port ? 6.4 : 5.2, port ? 4.9 : 3.9, near);
    this.camYaw = this.camYaw === undefined || this.state === 'intro' && this.t < 0.05 ? this.dirYaw : angleLerp(this.camYaw, this.dirYaw, clamp(dt * 4.2, 0, 1));
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    const orbit = this.state === 'end' ? this.t * 0.5 : 0;
    const ox = fx * Math.cos(orbit) - fz * Math.sin(orbit), oz = fz * Math.cos(orbit) + fx * Math.sin(orbit);
    _q.set(v.pos.x - ox * back, v.pos.y - this.y * 0.5 + up, v.pos.z - oz * back);
    _q.y = Math.max(_q.y, heightAt(_q.x, _q.z) + (port ? 4.3 : 3.5));
    this.camPos.lerp(_q, clamp(dt * (this.state === 'run' ? 9 : 3.5), 0, 1));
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

  // ────────── fin ──────────
  _finish() {
    this.state = 'end';
    this.t = 0;
    this.v = 0;
    this.air = false;
    this.y = 0;
    this.flipOn = false;
    this.p.roll = 0;
    const S = this.g.state;
    const id = this.slope.id;
    const T = this.time;
    const medal = T <= this.par.gold ? 3 : T <= this.par.silver ? 2 : T <= this.par.bronze ? 1 : 0;
    const rec = { ...this.record(id) };
    const better = medal > rec.medal;
    const newBest = !rec.best || T < rec.best;
    const fair = this.g.fairPrice();
    const coinVal = Math.max(1, Math.round(fair * 0.055 * (1 + 0.25 * talent('champion'))));
    const cash = this.coins * coinVal;
    const ck = 0.25 * talent('champion');
    this.g._tg('champion', (cash * ck) / (1 + ck));
    const bonus = better ? Math.round(fair * [0, 5, 10, 20][medal] - fair * [0, 5, 10, 20][rec.medal]) : 0;
    if (newBest) rec.best = +T.toFixed(2);
    if (medal === 3 && rec.medal < 3) this.g.gems(EARN.gold, 'Médaille d’or');
    rec.medal = Math.max(rec.medal, medal);
    S.ski[id] = rec;
    if (medal === 3) S.flags.gold = true;
    this.g.count('ski');
    this.g.earn('bonus', cash + bonus);
    this.g.addXp(8 + medal * 7 + this.points * 0.02);
    this.g.checkObjectives();
    this.g.save();
    for (const x of [-4, 0, 4]) this.g.world.fx.confetti(this.p.pos.x + x, this.p.pos.y + 4, this.p.pos.z, 45);
    sfx(medal === 3 ? 'level' : 'win');
    for (const z of this.el.querySelectorAll('.ski-pad, .ski-jump')) z.style.display = 'none';
    this.msg('ARRIVÉE !', 'huge gold');
    setTimeout(() => this.state === 'end' && this._results({ T, medal, newBest, cash, bonus, rec }), 1300);
  }

  _results(r) {
    const d = document.createElement('div');
    d.className = 'ski-res';
    d.innerHTML = `<div class="panel"><div class="rays"></div>
      <div class="res-medal">${r.medal ? MEDALS[r.medal] : '🎿'}</div>
      <h2>${r.medal === 3 ? 'Médaille d’or !' : r.medal === 2 ? 'Médaille d’argent' : r.medal === 1 ? 'Médaille de bronze' : 'Piste terminée'}</h2>
      <p class="sub">${this.slope.def.name} · piste ${DIFF[this.slope.def.diff].label.toLowerCase()}</p>
      <div class="grid num"><div><b>${r.T.toFixed(2).replace('.', ',')} s</b><small>${r.newBest ? 'Nouveau record !' : 'Record ' + r.rec.best.toFixed(2).replace('.', ',')}</small></div><div><b>🪙 ${this.coins}</b><small>Pièces</small></div><div><b>×${this.bestCombo}</b><small>Combo max</small></div></div>
      <div class="box"><div class="kv"><span>Pièces</span><b class="num">+${fmtMoney(r.cash)}</b></div>${r.bonus ? `<div class="kv"><span>Prime de médaille</span><b class="num">+${fmtMoney(r.bonus)}</b></div>` : ''}<div class="kv total"><span>Total</span><b class="num good">+${fmtMoney(r.cash + r.bonus)}</b></div></div>
      <button class="gbtn green grow again">🔁 Rejouer</button><button class="gbtn blue grow back">🏔️ Retour à la station</button></div>`;
    this.el.append(d);
    d.querySelector('.again').addEventListener('click', () => { const id = this.slope.id; sfx('click'); this.quit(true); this.start(id); });
    d.querySelector('.back').addEventListener('click', () => { sfx('click'); this.quit(); });
  }

  quit(quick = false) {
    if (!this.state) return;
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
    setWind(0.08);
  }
}

export { MEDALS, SLOPES };
