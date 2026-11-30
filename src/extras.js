import * as THREE from 'three';
import { Builder } from './world/builder.js';
import { MAT } from './world/materials.js';
import { heightAt } from './world/terrain.js';
import { rand, pick, clamp, angleLerp, fmtMoney, weightedPick } from './util.js';
import { sfx } from './audio.js';
import { talent } from './meta.js';

const _t = new THREE.Vector3();

/** Surprises : cadeaux parachutés, Yéti, feux d'artifice. */
export class Extras {
  constructor(game, hud) {
    this.g = game;
    this.hud = hud;
    this.scene = game.world.scene;
    this.gifts = [];
    this.giftT = 28;
    this.yetiT = rand(70, 120);
    this.yeti = null;
    this.shots = [];
    this._yetiModel();
  }

  // ────────── cadeaux ──────────
  _giftModel() {
    const b = new Builder();
    b.box(3, 2.6, 3, MAT.red, 0, 1.3, 0);
    b.box(3.15, 0.7, 0.7, MAT.yellow, 0, 2.4, 0);
    b.box(0.7, 2.7, 3.15, MAT.yellow, 0, 1.32, 0);
    b.box(3.15, 2.7, 0.7, MAT.yellow, 0, 1.32, 0);
    b.sphere(0.65, MAT.yellow, 0.6, 3.1, 0);
    b.sphere(0.65, MAT.yellow, -0.6, 3.1, 0);
    const grp = b.build();
    const c = new Builder();
    c.dome(3.6, MAT.white, 0, 7.4, 0, 10);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.cyl(0.04, 0.04, 5.2, 4, MAT.dark, x * 1.7, 5.1, z * 1.7, z * -0.22, 0, x * -0.22);
    for (let k = 0; k < 5; k++) c.box(0.5, 0.1, 7, MAT.orange, 0, 7.45, 0, (k * Math.PI) / 5);
    const chute = c.build({ shadow: false });
    grp.add(chute);
    grp.userData.chute = chute;
    grp.userData.pick = { kind: 'gift', id: 0 };
    return grp;
  }

  dropGift() {
    if (this.gifts.length >= 3) return;
    const m = this._giftModel();
    const x = rand(-85, 95), z = chanceZ();
    m.position.set(x, heightAt(x, z) + 75, z);
    m.rotation.y = rand(6);
    m.userData.pick.ref = m;
    this.scene.add(m);
    this.g.world.pickables.add(m);
    this.gifts.push({ m, y: heightAt(x, z), t: 0, landed: false, pos: m.position, id: 'gift' + Math.random() });
    this.hud.toast('Un cadeau tombe du ciel !', '🎁', 'gold');
  }

  openGift(gift) {
    const G = this.g;
    const p = gift.m.position.clone();
    this._removeGift(gift);
    G.world.fx.confetti(p.x, p.y + 2, p.z, 80);
    sfx('win');
    G.count('gift');
    const fair = G.fairPrice();
    const kind = weightedPick(['cash', 'boost', 'xp', 'bus'], (k) => ({ cash: 4, boost: 3, xp: 2, bus: G.liftsOpen && G.state.minutes < 14 * 60 ? 2 : 0 })[k]);
    if (kind === 'cash') {
      const n = Math.round((fair * rand(8, 18)) / 10) * 10;
      G.earn('bonus', n);
      this.hud.flyCoins(p, 10);
      this.hud.banner('+' + fmtMoney(n), 'Cadeau ouvert', '🎁');
    } else if (kind === 'boost') {
      const sec = Math.round(45 * (1 + 0.25 * talent('fievre')));
      G.state.boost = Math.min(sec * 3, G.state.boost + sec);
      this.hud.banner('RECETTES ×2', `Pendant ${sec} secondes`, '⚡');
    } else if (kind === 'xp') {
      const n = 25 + G.state.level * 6;
      G.addXp(n);
      this.hud.banner(`+${n} XP`, 'Ta station progresse', '✨');
    } else {
      let n = 0;
      for (let i = 0; i < 12; i++) if (G.sim.count < G.capacity() + 12 && G.sim.spawn()) n++;
      this.hud.banner(`+${n} skieurs`, 'Un car de touristes débarque', '🚌');
    }
  }

  _removeGift(gf) {
    this.scene.remove(gf.m);
    this.g.world.pickables.delete(gf.m);
    this.gifts = this.gifts.filter((x) => x !== gf);
  }

  // ────────── Yéti ──────────
  _yetiModel() {
    const b = new Builder();
    b.sphere(1.9, MAT.white, 0, 3.1, 0, 1, 1.2, 0.85);
    b.sphere(1.3, MAT.white, 0, 5.5, 0.1);
    b.sphere(0.85, MAT.teal, 0, 5.4, 0.75, 1, 0.85, 0.6);
    for (const s of [-1, 1]) {
      b.sphere(0.2, MAT.dark, s * 0.34, 5.65, 1.22);
      b.cone(0.22, 0.9, 5, MAT.cream, s * 0.75, 6.4, 0);
      b.box(0.16, 0.34, 0.14, MAT.white, s * 0.28, 5.05, 1.24);
    }
    b.box(0.8, 0.18, 0.1, MAT.dark, 0, 5.16, 1.22);
    b.sphere(0.9, MAT.ice, 0, 3, 1.1, 1, 1.2, 0.6);
    const body = b.build();
    const limb = (x, y, h, r, foot) => {
      const l = new Builder();
      l.sphere(r, MAT.white, 0, -h / 2, 0, 1, h / (r * 1.6), 1);
      l.sphere(r * (foot ? 1.15 : 1), MAT.teal, 0, -h, foot ? 0.3 : 0, 1, 0.7, foot ? 1.4 : 1);
      const g = l.build();
      g.position.set(x, y, 0);
      return g;
    };
    this.limbs = [limb(-1.95, 4.4, 2.6, 0.6), limb(1.95, 4.4, 2.6, 0.6), limb(-0.85, 2, 1.8, 0.7, true), limb(0.85, 2, 1.8, 0.7, true)];
    const grp = new THREE.Group();
    grp.add(body, ...this.limbs);
    grp.userData.pick = { kind: 'yeti', id: 0 };
    this.ym = grp;
  }

  spawnYeti() {
    if (this.yeti) return;
    const bases = Object.values(this.g.world.lifts).map((l) => l.base.x);
    let x = 0;
    for (let k = 0; k < 30; k++) {
      x = rand(-95, 95);
      if (bases.every((b) => Math.abs(b - x) > 13)) break;
    }
    const z = rand(-26, -12);
    this.ym.position.set(x, heightAt(x, z), z);
    this.scene.add(this.ym);
    this.g.world.pickables.add(this.ym);
    this.yeti = { t: 0, hp: 3, hurt: 0, flee: false, tx: x, tz: 36, scared: new Set() };
    sfx('roar');
    this.hud.rig.shake = 0.9;
    this.hud.banner('YÉTI EN VUE !', 'Touche-le 3 fois pour le chasser', '🦍', 'red');
  }

  hitYeti() {
    const y = this.yeti;
    if (!y || y.flee || y.hurt > 0.25) return;
    y.hp--;
    y.hurt = 0.55;
    const p = this.ym.position;
    this.g.world.fx.puff(p.x, p.y + 4, p.z, 26, 1.6, 7);
    this.hud.rig.shake = 0.6;
    if (y.hp > 0) {
      sfx('hit');
      this.hud.toast(`Touché ! Encore ${y.hp}`, '💥');
      y.tx = clamp(p.x + rand(-45, 45), -95, 100);
      y.tz = rand(34, 41);
      return;
    }
    y.flee = true;
    y.tx = p.x;
    y.tz = -60;
    sfx('roar');
    sfx('win');
    const n = Math.round(((this.g.fairPrice() * 26 + 150 * this.g.mult) * (1 + 0.6 * talent('yeti'))) / 10) * 10;
    const yk = 0.6 * talent('yeti');
    this.g._tg('yeti', (n * yk) / (1 + yk));
    this.g.earn('bonus', n);
    this.g.addXp(35);
    this.g.state.flags.yeti = true;
    this.g.checkObjectives();
    this.hud.flyCoins(p.clone().setY(p.y + 4), 14);
    this.g.world.fx.confetti(p.x, p.y + 5, p.z, 90);
    this.hud.banner('YÉTI CHASSÉ !', '+' + fmtMoney(n), '🏆');
  }

  _updateYeti(dt) {
    const y = this.yeti;
    const m = this.ym;
    y.t += dt;
    y.hurt = Math.max(0, y.hurt - dt);
    const dx = y.tx - m.position.x, dz = y.tz - m.position.z;
    const d = Math.hypot(dx, dz);
    const sp = y.flee ? 17 : y.hurt > 0 ? 0 : 6.5;
    if (d > 1) {
      m.position.x += (dx / d) * sp * dt;
      m.position.z += (dz / d) * sp * dt;
      m.rotation.y = angleLerp(m.rotation.y, Math.atan2(dx, dz), clamp(dt * 7, 0, 1));
    } else if (!y.flee) {
      y.tx = clamp(m.position.x + rand(-50, 50), -95, 100);
      y.tz = rand(34, 41);
    }
    const w = y.t * (y.flee ? 15 : 8);
    m.position.y = heightAt(m.position.x, m.position.z) + Math.abs(Math.sin(w)) * 0.35 + (y.hurt > 0 ? Math.sin((y.hurt / 0.55) * Math.PI) * 2.4 : 0);
    this.limbs[0].rotation.x = Math.sin(w) * 0.9 - (y.hurt > 0 ? 2.2 : 0);
    this.limbs[1].rotation.x = -Math.sin(w) * 0.9 - (y.hurt > 0 ? 2.2 : 0);
    this.limbs[2].rotation.x = -Math.sin(w) * 0.6;
    this.limbs[3].rotation.x = Math.sin(w) * 0.6;
    m.rotation.z = Math.sin(w) * 0.06;
    // fait peur aux skieurs
    if (!y.flee) for (const v of this.g.sim.list) {
      if (y.scared.has(v) || v.pose === 'hidden') continue;
      if (Math.abs(v.pos.x - m.position.x) < 11 && Math.abs(v.pos.z - m.position.z) < 11) {
        y.scared.add(v);
        v.sat -= 3;
        this.g.bubble(v, pick(['😱', '🏃', '😨']));
      }
    }
    if ((y.flee && d < 2) || y.t > 60) {
      if (!y.flee) { y.flee = true; y.tz = -60; y.t = 40; return; }
      this.g.world.fx.puff(m.position.x, m.position.y + 2, m.position.z, 30, 2, 5);
      this.scene.remove(m);
      this.g.world.pickables.delete(m);
      this.yeti = null;
      this.yetiT = rand(150, 260);
    }
  }

  // ────────── feux d'artifice ──────────
  fireworks(n = 9) {
    for (let k = 0; k < n; k++) this.shots.push(k * 0.34 + rand(0.15));
  }

  _burst() {
    // toujours dans le champ de vision
    const cam = this.hud.cam;
    const p = _t.set(rand(-0.75, 0.75), rand(0.05, 0.6), 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(rand(85, 130)).add(cam.position);
    const { x, z } = p;
    const y = Math.max(p.y, heightAt(x, z) + 14);
    const c = pick([[1, 0.25, 0.25], [0.25, 0.6, 1], [1, 0.8, 0.2], [0.3, 1, 0.45], [1, 0.4, 0.85], [0.5, 1, 1]]);
    this.g.world.fx.burst(x, y, z, c);
    sfx('boom');
  }

  // ────────── boucle ──────────
  update(dt, playing) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      this.shots[i] -= dt;
      if (this.shots[i] <= 0) { this.shots.splice(i, 1); this._burst(); }
    }
    for (const gf of [...this.gifts]) {
      gf.t += dt;
      const p = gf.m.position;
      if (!gf.landed) {
        p.y -= 8.5 * dt;
        gf.m.rotation.z = Math.sin(gf.t * 1.6) * 0.16;
        if (p.y <= gf.y) {
          p.y = gf.y;
          gf.landed = true;
          gf.m.rotation.z = 0;
          gf.m.userData.chute.visible = false;
          this.g.world.fx.puff(p.x, p.y, p.z, 18, 2, 4);
        }
      } else gf.m.scale.setScalar(1 + Math.sin(gf.t * 5) * 0.06);
      if (gf.t > 75) this._removeGift(gf);
    }
    if (this.yeti && this.g.state.speed > 0) this._updateYeti(dt);
    if (!playing) return;
    const S = this.g.state;
    if (this.g.isNight || S.speed === 0) return;
    this.giftT -= dt;
    if (this.giftT <= 0) { this.giftT = rand(55, 95); this.dropGift(); }
    if (this.g.liftsOpen && S.day >= 2) {
      this.yetiT -= dt;
      if (this.yetiT <= 0 && !this.yeti) this.spawnYeti();
    }
  }
}

function chanceZ() {
  return Math.random() < 0.7 ? rand(12, 40) : rand(60, 110);
}
export { _t };
