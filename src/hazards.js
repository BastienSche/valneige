import { works } from './shop/bank.js';
import * as THREE from 'three';
import { ECON, THEME, DIFF, T_OPEN, T_CLOSE } from './config.js';
import { heightAt } from './world/terrain.js';
import { talent } from './meta.js';
import { fmtMoney, rand, pick, clamp } from './util.js';
import { sfx } from './audio.js';

const RISKY = { red: 0.35, black: 1, extreme: 1.5 };

/** Dangers de la montagne : avalanches, éruptions. */
export class Hazards {
  constructor(game, hud) {
    this.g = game;
    this.hud = hud;
    this.slides = [];
    this.erupt = 0;
    this.eruptAt = null;
    this.acc = 0;
    game.on('newday', () => this.newDay());
    if (THEME.lava) this._crater();
  }

  risk(id) { return this.g.state.risk[id] || 0; }
  exposed(s) { return !!RISKY[s.def.diff] && s.built && s.path.drop > 45; }

  /** le manteau neigeux se charge chaque nuit */
  newDay() {
    const S = this.g.state;
    this.todayN = 0;
    const snow = S.powder ? 0.36 : S.weather === 'snow' ? 0.2 : 0.08;
    for (const s of Object.values(this.g.world.slopes)) {
      s.shut = 0;
      if (!this.exposed(s)) continue;
      const add = snow * RISKY[s.def.diff] * (0.2 + ECON.danger * 0.35) * rand(0.6, 1.2) * Math.max(0.1, 1 - talent('nivo') * 0.14);
      S.risk[s.id] = clamp(this.risk(s.id) + add, 0, 1);
      if (talent('nivo') >= 5 && this.risk(s.id) > 0.4) S.risk[s.id] = 0.05;
    }
    const hot = Object.values(this.g.world.slopes).filter((s) => s.built && this.risk(s.id) > 0.6);
    if (hot.length) setTimeout(() => this.hud.toast(`Risque d’avalanche : ${hot.map((s) => s.def.name).slice(0, 2).join(', ')}`, '⚠️', 'bad'), 2600);
    this.eventAt = THEME.event && Math.random() < 0.65 ? rand(T_OPEN + 50, T_CLOSE - 70) : null;
    this.eruptAt = THEME.lava && Math.random() < 0.55 ? rand(T_OPEN + 40, T_CLOSE - 60) : null;
  }

  purgeCost() { return Math.round(this.g.fairPrice() * 7); }

  /** déclenchement préventif */
  purge(id) {
    const G = this.g, s = G.world.slopes[id], c = this.purgeCost();
    if (this.risk(id) < 0.15) { G.toast('Cette piste est déjà sûre', '✅'); return false; }
    if (this.slides.length) { G.toast('Une avalanche est en cours', '❄️', 'bad'); return false; }
    if (G.state.money < c) { sfx('error'); G.toast('Pas assez d’argent', '💰', 'bad'); return false; }
    G.state.money -= c;
    G.state.risk[id] = 0;
    s.shut = 12;
    G.addXp(10);
    this._start(s, true);
    this.hud.banner('TIR PRÉVENTIF', s.def.name + ' sécurisée', '💥', 'gold');
    return true;
  }

  avalanche(s) {
    const G = this.g;
    this.todayN = (this.todayN || 0) + 1;
    const rescue = Math.min(5, G.bestLevel('secours'));
    G.state.risk[s.id] = 0.08;
    s.shut = 50 - rescue * 4;
    G.state.rating = clamp(G.state.rating - 0.05 * (1 - Math.min(5, rescue) * 0.14), 0.3, 5);
    this._start(s, false);
    this.hud.banner('AVALANCHE !', s.def.name + ' fermée', '❄️', 'bad');
  }

  /** le joueur n'est occupé à rien : on peut déplacer la caméra */
  _free() { const H = this.hud; return !H.ski.active && !H.draw.active && !H.place?.active && !H.axe?.active && !H.sheet.classList.contains('open') && !H.modal.classList.contains('open'); }

  _start(s, safe) {
    sfx('quake');
    this.hud.rig.quake = 2.6;
    this.slides.push({ s, d: 2, safe, t: 0 });
    const cam = this.hud.rig;
    if (safe || this._free()) {
      cam.flyTo(s.mid.clone(), Math.max(120, s.length * 0.75), { az: s.mid.x > 0 ? 0.4 : -0.4, polar: 0.98, time: 1 });
    }
  }

  // ────────── volcan ──────────
  _crater() {
    const [x, z] = THEME.lava;
    const y = heightAt(x, z);
    this.lava = new THREE.Mesh(new THREE.CircleGeometry(19, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ff6a1a', emissive: '#ff3c00', emissiveIntensity: 1.6, roughness: 1 }));
    this.lava.position.set(x, y + 5, z);
    this.g.world.scene.add(this.lava);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.g.world.fx.uniforms.uMap.value, color: '#ff5a1a', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    glow.scale.set(130, 90, 1);
    glow.position.set(x, y + 26, z);
    this.g.world.scene.add(glow);
    this.glow = glow;
    const em = [];
    for (let k = 0; k < 3; k++) em.push({ type: 'smoke', x: x + rand(-8, 8), y: y + 8, z: z + rand(-8, 8) });
    this.g.world.fx.setEmitters('crater', em);
    // coulées sur l'arrière
  }

  eruption() {
    const G = this.g;
    this.erupt = 11;
    sfx('quake');
    this.hud.rig.quake = 5;
    this.hud.banner('ÉRUPTION !', 'Le volcan se réveille', '🌋', 'bad');
    const top = Object.values(G.world.slopes).filter((s) => s.open && s.start.y > 60).sort((a, b) => b.start.y - a.start.y);
    if (top[0]) top[0].shut = 35;
    for (const v of G.sim.list) v.sat += 2.5; // quel spectacle !
    const [x, z] = THEME.lava;
    if (this._free()) this.hud.rig.flyTo(new THREE.Vector3(x, heightAt(x, z), z), 250, { az: 0.2, polar: 1.12, time: 1.4 });
  }

  /** évènement propre au monde */
  worldEvent() {
    const G = this.g, S = G.state, fx = G.world.fx, fair = G.fairPrice();
    const open = Object.values(G.world.slopes).filter((s) => s.open);
    const all = (n) => { for (const v of G.sim.list) v.sat += n; };
    const near = () => { const s = pick(open); return s ? s.mid : G.hud?.rig?.target || new THREE.Vector3(); };
    switch (THEME.event) {
      case 'wolves': { const s = pick(open); if (!s) return; s.shut = 20; all(-1.5); this.hud.banner('MEUTE DE LOUPS', `${s.def.name} fermée le temps qu’ils passent`, '🐺', 'bad'); sfx('roar'); break; }
      case 'caravan': { let n = 0; for (let k = 0; k < 24; k++) if (G.sim.count < G.capacity() + 24 && G.sim.spawn()) n++; G.earn('bonus', Math.round(fair * 14)); this.hud.banner('CARAVANE', `${n} voyageurs arrivent, bourses pleines`, '🐪', 'gold'); sfx('win'); break; }
      case 'whales': all(4); this.hud.banner('BALEINES AU LARGE', 'Tout le monde s’émerveille', '🐋', 'gold'); sfx('win'); break;
      case 'candy': { const gain = Math.round(fair * 22); G.earn('bonus', gain); all(3); for (let k = 0; k < 7; k++) { const p = near(); fx.confetti(p.x + rand(-25, 25), p.y + 30, p.z + rand(-25, 25), 45); } this.hud.banner('PLUIE DE BONBONS', '+' + fmtMoney(gain), '🍬', 'gold'); sfx('win'); break; }
      case 'monks': S.rating = clamp(S.rating + 0.06, 0.3, 5); all(3); this.hud.banner('BÉNÉDICTION', 'Les moines descendent du temple', '🙏', 'gold'); sfx('win'); break;
      case 'meteor': { for (let k = 0; k < 2; k++) { const s = pick(open); if (!s) break; s.shut = 16; for (let q = 0; q < 3; q++) fx.burst(s.mid.x + rand(-14, 14), s.mid.y + 6, s.mid.z + rand(-14, 14), [1, 0.55, 0.15], 60, 16); } this.hud.rig.quake = 2.4; all(1.5); this.hud.banner('PLUIE DE MÉTÉORES', 'Pistes touchées fermées un moment', '☄️', 'bad'); sfx('boom'); break; }
    }
  }

  // ────────── boucle ──────────
  update(dt) {
    const G = this.g, S = G.state, fx = G.world.fx;
    const mins = S.speed ? (dt * S.speed) / 0.5 : 0;
    const quick = works('nina') ? 3 : 1; // l'équipe de Nina
    for (const s of Object.values(G.world.slopes)) if (s.shut > 0) { s.shut -= mins * quick; if (s.shut <= 0 && s.built) G.toast(`${s.def.name} rouvre`, '✅'); }
    this.acc += mins;
    if (this.acc > 2 && G.liftsOpen && (this.todayN || 0) < Math.ceil(ECON.danger) && !this.slides.length && !this.hud.ski.active) {
      const m = this.acc;
      this.acc = 0;
      for (const s of Object.values(G.world.slopes)) {
        const r = this.risk(s.id);
        if (r < 0.55 || !s.open) continue;
        if (Math.random() < (r - 0.5) * 0.0042 * m * Math.sqrt(ECON.danger)) { this.avalanche(s); break; }
      }
    }
    if (mins && G.liftsOpen && !this.slides.length && !this.hud.ski.active) {
      if (this.eventAt && S.minutes > this.eventAt) { this.eventAt = null; this.worldEvent(); }
      if (this.eruptAt && S.minutes > this.eruptAt) { this.eruptAt = null; this.eruption(); }
    }
    const p = this._p || (this._p = new THREE.Vector3());
    for (const a of this.slides) {
      a.t += dt;
      a.d += dt * (24 + a.d * 0.05);
      const hw = a.s.def.width / 2 + 4;
      for (let k = 0; k < 9; k++) {
        a.s.path.sample(clamp(a.d - rand(0, 16), 0, a.s.length), rand(-hw, hw), p);
        fx.spawn(p.x, p.y + rand(0.5, 3), p.z, { vx: rand(-5, 5), vy: rand(2, 9), vz: rand(-5, 5), life: rand(0.8, 1.8), s0: rand(3, 5), s1: rand(8, 15), a: 0.75, grav: -5, drag: 0.8 });
      }
      for (const v of G.sim.list) {
        const act = v.action;
        if (act?.t !== 'ski' || act.slope !== a.s || act.caught === a) continue;
        if (act.d < a.d && act.d > a.d - 20) {
          act.caught = a;
          act.fall = a.safe ? 1.2 : 4.5;
          v.sat -= a.safe ? 1 : 14;
          G.bubble(v, a.safe ? '😮' : '😱');
          fx.puff(v.pos.x, v.pos.y, v.pos.z, 14, 2, 5);
        }
      }
    }
    this.slides = this.slides.filter((a) => a.d < a.s.length);
    if (this.lava) {
      const t = performance.now() * 0.001;
      this.lava.material.emissiveIntensity = 1.3 + Math.sin(t * 2.1) * 0.35 + (this.erupt > 0 ? 1.2 : 0);
      this.glow.material.opacity = 0.3 + Math.sin(t * 1.3) * 0.06 + G.world.sky.night * 0.35 + (this.erupt > 0 ? 0.3 : 0);
      if (this.erupt > 0) {
        this.erupt -= dt;
        const [x, z] = THEME.lava;
        const y = heightAt(x, z) + 8;
        for (let k = 0; k < 12; k++) fx.spawn(x + rand(-6, 6), y, z + rand(-6, 6), { vx: rand(-13, 13), vy: rand(22, 46), vz: rand(-13, 13), life: rand(1.6, 3), s0: rand(1.6, 3.4), s1: 0.8, a: 1, grav: -19, drag: 0.1, color: pick([[1, 0.42, 0.08], [1, 0.75, 0.2], [0.9, 0.2, 0.05]]) });
        for (let k = 0; k < 3; k++) fx.spawn(x + rand(-9, 9), y + 6, z + rand(-9, 9), { vx: rand(2, 6), vy: rand(9, 16), vz: rand(-3, 3), life: rand(2.5, 4), s0: 7, s1: 24, a: 0.5, drag: 0.3, color: [0.24, 0.2, 0.21] });
      }
    }
  }
}
export { DIFF };
