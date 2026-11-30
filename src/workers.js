// Les ouvriers : une fois embauchés, ils travaillent seuls. Chacun peut être mis en pause dans la boutique.

import { ECON } from './config.js';
import { fmtShort } from './util.js';
import { works, worked, flushBank } from './shop/bank.js';
import { WORKERS } from './shop/catalog.js';
import { hush } from './audio.js';

export class Staff {
  constructor(game, hud, extras, hazards) {
    this.g = game;
    this.hud = hud;
    this.x = extras;
    this.hz = hazards;
    this.t = {};
    this.seen = new Map(); // pistes fermées suivies par Nina
    game.staff = this;
    game.on('newday', () => this.morning());
  }

  /** vrai toutes les n secondes */
  _every(k, n, dt) {
    this.t[k] = (this.t[k] ?? Math.random() * n) + dt;
    if (this.t[k] < n) return false;
    this.t[k] = 0;
    return true;
  }
  busy() { const H = this.hud; return H.ski?.active || H.draw?.active || H.place?.active || H.axe?.active; }
  /** petit mot de l'ouvrier à l'endroit où il travaille */
  say(id, pos, txt) { this.hud.workerSay?.(WORKERS[id].icon, pos, txt); }

  update(dt) {
    const G = this.g, S = G.state;
    if (this._every('flush', 20, dt)) flushBank();
    if (S.speed === 0) return;

    // Léa : pourboires et cadeaux
    if (works('lea') && this._every('lea', 1.6, dt)) {
      let best = null, bn = 0;
      for (const [ent, n] of G.tips || []) if (n >= G.tipMin() && n > bn) { best = ent; bn = n; }
      if (best) {
        const got = G.collectTip(best);
        if (got) { worked('lea', 1, got); this.say('lea', best.pos, '+' + fmtShort(got)); }
      }
      const gf = this.x.gifts.find((x) => x.landed && x.t > 11);
      if (gf) { worked('lea', 1); hush(() => this.x.openGift(gf)); }
    }

    // Bjorn : le yéti
    const y = this.x.yeti;
    if (works('bjorn') && y && !y.flee && y.t > 4 && this._every('bjorn', 2, dt)) {
      const hp = y.hp, before = S.today.revenue.bonus || 0;
      const shake = this.hud.rig.shake;
      hush(() => this.x.hitYeti());
      this.hud.rig.shake = shake;
      if (y.hp < hp) this.say('bjorn', this.x.ym.position, '💥');
      if (y.flee) worked('bjorn', 1, Math.max(0, (S.today.revenue.bonus || 0) - before));
    }

    // Marcel : une piste qui devient dangereuse en journée est purgée sans la fermer
    if (works('marcel') && this._every('marcel', 3, dt)) {
      const cost = this.hz.purgeCost() * 0.6;
      for (const s of Object.values(G.world.slopes)) {
        if (!this.hz.exposed(s) || this.hz.risk(s.id) <= 0.5 || S.money < cost) continue;
        S.money -= cost;
        S.risk[s.id] = 0.05;
        worked('marcel');
        this.say('marcel', s.mid, 'Sécurisée');
      }
    }

    // Nina : on compte les pistes qu'elle fait rouvrir (l'accélération est dans hazards)
    if (works('nina') && this._every('nina', 1, dt)) {
      for (const s of Object.values(G.world.slopes)) {
        if (s.shut > 0) this.seen.set(s.id, 1);
        else if (this.seen.delete(s.id)) { worked('nina'); this.say('nina', s.mid, 'Piste ouverte'); }
      }
    }

    // Rosa : une amélioration de temps en temps, jamais plus du cinquième de la caisse
    if (works('rosa') && !this.busy() && this._every('rosa', 14, dt)) {
      let best = null;
      for (const [k, list] of [['plot', S.plots], ['lift', S.lifts], ['slope', S.slopes]]) for (const id in list) {
        if (!list[id] || list[id] >= 5 || G.opt(k, id).closed) continue;
        const i = G.info(k, id);
        if (i.upCost != null && i.upCost <= S.money * 0.2 && i.upCost < (best?.upCost ?? Infinity)) best = i;
      }
      G.auto = true;
      const done = best && hush(() => G.upgrade(best.kind, best.id));
      G.auto = false;
      if (done) {
        worked('rosa');
        const e = best.kind === 'plot' ? G.world.plots[best.id] : best.kind === 'lift' ? G.world.lifts[best.id] : G.world.slopes[best.id];
        const p = e?.pos || e?.base || e?.mid;
        if (p) this.say('rosa', p, `${best.name} niv. ${best.level + 1}`);
      }
    }
  }

  /** chaque matin */
  morning() {
    const G = this.g, S = G.state;
    if (works('marcel')) {
      let n = 0;
      const cost = this.hz.purgeCost() * 0.6; // il ne déclenche que ce qu'il faut
      for (const s of Object.values(G.world.slopes)) {
        if (!this.hz.exposed(s) || this.hz.risk(s.id) < 0.3 || S.money < cost) continue;
        S.money -= cost;
        S.risk[s.id] = 0.05;
        n++;
      }
      if (n) { worked('marcel', n); setTimeout(() => this.hud.toast(`Marcel a sécurisé ${n} piste${n > 1 ? 's' : ''}`, '🧨', 'gold'), 2200); }
    }
    if (works('sofia')) {
      const p = Math.round(G.fairPrice());
      if (Math.abs(p - S.ticketPrice) >= Math.max(1, ECON.mult)) {
        G.setTicketPrice(p);
        worked('sofia');
        setTimeout(() => this.hud.toast(`Sofia règle le forfait à ${fmtShort(S.ticketPrice)}`, '🎟️', 'gold'), 3000);
      }
    }
  }
}

/** bénéfice moyen d'une journée, jamais nul : sert à chiffrer l'argent de la boutique */
export function dayProfit(g) {
  const H = g.state.history.slice(-3).map((h) => h.profit).filter((x) => x > 0);
  const avg = H.length ? H.reduce((a, b) => a + b, 0) / H.length : 0;
  return Math.max(avg, 1500 * ECON.mult * Math.min(3, 0.8 + g.state.level * 0.1));
}
export const niceMoney = (n) => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.round(n / p) * p; };

