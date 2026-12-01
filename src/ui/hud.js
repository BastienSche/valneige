import * as THREE from 'three';
import { BUILDINGS, PLOTS, LIFTS, SLOPES, MASSIFS, OBJECTIVES, WEATHERS, DIFF, SKILL_LABEL, xpFor, lv, gx } from '../config.js';
import { REV_LABEL } from '../game.js';
import { fmtMoney, fmtShort, fmtTime, clamp, pick } from '../util.js';
import { allTiles } from '../clear.js';
import { tricheOn, tricheToggle, tricheNiveau, tricheNivOn, tricheMondes, tricheMondesOn, niveau, testVisible, fauxPaiement, faussesPubs, basculeFaux } from '../triche.js'; // triche
import { setVolumes, songTitle, sfx } from '../audio.js';
import { canVibrate, setHaptics, isIOS, standalone, clearSave, reload, expo, native, hostTransfer, view, canFull, inFull, goFull, leaveFull } from '../native.js';
import { meta, META_KEY, saveKey } from '../meta.js';
import { ORDER } from '../stations.js';
import { installMenus } from './menus.js';
import { lockTag, installBuild } from './build.js';
import { installShop } from './shop.js';
import { Pager } from './pager.js';
import { addGems } from '../shop/bank.js'; // triche
import { advise, CAT_LABEL } from '../advisor.js';
import { questDef } from '../progress.js';
import { ECON, UNLOCK } from '../config.js';

const el = (cls, html = '', tag = 'div') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const _p = new THREE.Vector3();

export class HUD {
  constructor(game, rig, camera) {
    this.g = game;
    this.rig = rig;
    this.cam = camera;
    this.root = document.getElementById('hud');
    this.pinsEl = document.getElementById('pins');
    this.flEl = document.getElementById('floaters');
    this.tab = 'village';
    this.sel = null;
    this.mode = null;
    this.t = 0;
    this.moneyAgg = new Map();
    this.floaters = [];
    this.bubbles = [];
    this._build();
    this._events();
    this._makePins();
    this._shopInit();
    this._lvlBadge();
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !this.ski?.active) this.back(); });
  }

  /** touche Échap ou bouton retour d'Android : vrai si quelque chose a été fermé */
  back() {
    if (this.ski?.active) this.ski.quit();
    else if (this.draw?.active) this.draw.cancel();
    else if (this.place?.active) this.place.cancel();
    else if (this.axe?.active) this.axe.cancel();
    else if (this.modal.classList.contains('open')) return true;
    else if (this.sheet.classList.contains('open')) this.goBack();
    else return false;
    return true;
  }

  // ────────── structure ──────────
  _build() {
    const top = el('top');
    top.innerHTML = `
      <div>
        <button class="lvlb" id="h-lvl" aria-label="Niveau de la station"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/><circle class="p" id="h-xp" cx="22" cy="22" r="19" pathLength="100"/></svg><b class="num" id="h-ln"></b></button>
        <div class="chip money num">💰 <span class="mm"><b id="h-money"></b><span class="rate" id="h-rate"></span></span></div>
        <button class="chip stat num" id="h-rating" aria-label="Note de la station"></button>
        <button class="chip stat num" id="h-vis" aria-label="Visiteurs"></button>
        <button class="chip gem num" id="h-gem" aria-label="Gemmes">💎 <b></b><i>＋</i></button>
      </div>
      <div>
        <div class="chip day num" id="h-day"></div>
        <div class="speed" role="group" aria-label="Vitesse">
          <button data-s="0" aria-label="Pause">❚❚</button><button data-s="1">×1</button><button data-s="2">×2</button><button data-s="4">×4</button>
        </div>
      </div>
      <div><button class="goal" id="h-goal"></button><div class="boost num" id="h-boost"></div></div>`;
    this.root.append(top);

    this.bottom = el('bottom');
    this.bottom.innerHTML = `
      <button id="b-goals" class="c-gold"><i>🎯</i><small>Objectifs</small><span class="badge" id="b-gbadge"></span></button>
      <button id="b-ski" class="c-blue"><i>🎮</i><small>Skier</small></button>
      <button id="b-build" class="main"><i>🏗️</i><small>Construire</small><span class="badge" id="b-badge"></span></button>
      <button id="b-stats" class="c-green"><i>📊</i><small>Bilan</small></button>
      <button id="b-shop" class="c-pink"><i>🛒</i><small>Boutique</small><span class="badge" id="b-sbadge"></span></button>
      <button id="b-set" class="c-grey"><i>⚙️</i><small>Réglages</small></button>`;
    this.side = el('side');
    this.side.innerHTML = '<button id="b-adv" aria-label="Conseils et combos">💡<span class="badge" id="b-abadge"></span></button><button id="b-map" aria-label="Carte du monde">🗺️</button><button id="b-draw" aria-label="Tracer une piste">✏️</button><button id="b-home" aria-label="Revenir au village">🏠</button>';
    this.root.append(this.side);
    this.bannerEl = el('banner');
    this.root.append(this.bannerEl);
    this.tip = el('tip');
    this.flash = el('flash');
    document.getElementById('app').append(this.tip, this.flash);
    this.root.append(this.bottom);
    this.toasts = el('toasts');
    this.root.append(this.toasts);
    this.sheet = el('sheet');
    this.pager = new Pager(this.sheet);
    this.root.append(this.sheet);
    this.modal = el('modal');
    this.root.append(this.modal);

    const $ = (id) => this.root.querySelector('#' + id);
    this.$ = $;
    const on = (id, fn) => $(id).addEventListener('click', () => { sfx('click'); fn(); });
    on('b-build', () => this.openBuild());
    on('b-goals', () => this.openGoals());
    on('b-stats', () => this.openStats());
    on('b-home', () => { this.closeSheet(); this.rig.follow = null; this.rig.home(); });
    on('b-draw', () => this.draw.startSlope());
    on('b-ski', () => this.openSki());
    on('h-lvl', () => this.openTalents());
    on('b-map', () => this.openMap());
    on('b-adv', () => this.openAdvice());
    on('b-set', () => this.openSettings());
    on('b-shop', () => this.openShop());
    on('h-goal', () => this.openGoals());
    on('h-rating', () => this.openStats());
    on('h-vis', () => this.openStats());
    this.root.querySelectorAll('.speed button').forEach((b) => b.addEventListener('click', () => {
      if (+b.dataset.s === 4 && !this.g.can('speed4')) { sfx('error'); this.toast(`Vitesse ×4 au niveau ${UNLOCK.tool.speed4}`, '🔒', 'bad'); return; }
      sfx('click');
      this.g.state.speed = +b.dataset.s;
      this._speedUI();
    }));
    this._speedUI();
  }

  /** ce que débloque chaque niveau : les prochains d'abord */
  _unlockHtml() {
    const g = this.g, cur = g.lvlAll(), rows = [];
    for (let n = 2; n <= 30; n++) { const L = g.unlocksAt(n); if (L.length) rows.push([n, L]); }
    const next = rows.filter(([n]) => n > cur), done = rows.filter(([n]) => n <= cur);
    const row = ([n, L]) => `<div class="unlrow"><b class="num">Niv. ${n}</b><div>${L.map(([ic, t]) => `<span>${ic} ${esc(t)}</span>`).join('')}</div></div>`;
    const mini = ([n, L]) => `<span class="unlmini${n <= cur ? ' ok' : ''}"><b class="num">${n <= cur ? '✔' : ''}${n}</b>${L.map(([ic]) => ic).join('')}</span>`;
    // les trois prochains niveaux en clair, la suite et l'acquis en icônes : tout tient sur un écran
    return `${next.length ? next.slice(0, 3).map(row).join('') : '<p class="desc center">Tout est débloqué !</p>'}${next.length > 3 ? `<div class="sec">Plus tard</div><div class="unlminis">${next.slice(3).map(mini).join('')}</div>` : ''}${done.length ? `<div class="sec">Déjà débloqué</div><div class="unlminis">${done.map(mini).join('')}</div>` : ''}`;
  }

  /** nouveautés débloquées par le niveau, quand le joueur n'est pas occupé */
  _showNews() {
    if (this.modal.classList.contains('open') || this.ski?.active || this.draw?.active || this.place?.active || this.axe?.active || this.sheet.classList.contains('open')) { this._newsT = 0.6; return; }
    const n = Math.max(...this.news), list = this.news.flatMap((k) => this.g.unlocksAt(k));
    this.news = [];
    if (!list.length) return;
    this._modal(`<h2>⭐ Niveau ${n}</h2><p class="sub">Nouveau dans ta station</p><div class="unl">${list.map(([ic, t]) => `<div><i>${ic}</i><b>${esc(t)}</b></div>`).join('')}</div><button class="big ok">Super !</button>`);
    sfx('level');
  }

  _speedUI() {
    this.root.querySelectorAll('.speed button').forEach((b) => {
      b.classList.toggle('on', +b.dataset.s === this.g.state.speed);
      if (b.dataset.s === '4') { const ok = this.g.can('speed4'); b.classList.toggle('lock', !ok); b.textContent = ok ? '×4' : '🔒'; }
    });
  }

  _events() {
    const g = this.g;
    g.on('toast', (m, i, k) => this.toast(m, i, k));
    g.on('money', (ent, amt) => {
      const a = this.moneyAgg.get(ent) || { sum: 0, t: 0 };
      a.sum += amt;
      this.moneyAgg.set(ent, a);
    });
    g.on('bubble', (v, e) => this._bubble(v, e));
    g.on('stale', () => {
      this._modal('<h2>👀 Partie ouverte ailleurs</h2><p class="sub">Un autre onglet joue cette partie et a avancé depuis. Pour ne rien perdre, cet onglet ne sauvegarde plus.</p><button class="big ok">Reprendre la partie ici</button>');
      this.modal.querySelector('.ok').addEventListener('click', () => reload());
    });
    g.on('combo', (c, st) => {
      this.banner(`COMBO ${'★'.repeat(st)}`, `${c.name} : +${c.pct * st} % ${c.cats.map((k) => CAT_LABEL[k]).join(', ').replace(/, ([^,]*)$/, ' et $1')}`, c.icon, 'gold');
      sfx('combo');
      g.addXp(20 * st);
      this.extras?.fireworks(4);
    });
    g.on('sold', (name, gain) => { this.banner('+' + fmtMoney(gain), name + ' vendu', '💸', 'gold'); this._refreshPins(); });
    g.on('cleared', (q) => this.banner(`${q.trees} arbre${q.trees > 1 ? 's' : ''} coupé${q.trees > 1 ? 's' : ''}`, `${q.n} parcelle${q.n > 1 ? 's' : ''} à bâtir · bois +${fmtShort(q.wood)}`, '🪓', 'gold'));
    g.on('quest', (q, r) => this.toast(`Défi réussi : ${questDef(q.id).txt(q.n, fmtMoney)} · +${fmtMoney(r)}`, '🏅', 'gold'));
    g.on('levelup', (n, rank, gift, up) => { (this.news ||= []).push(...Array.from({ length: up }, (_, k) => n - up + 1 + k)); this._newsT = 2.4; this._speedUI(); this._lvlBadge(); this.banner(`NIVEAU ${n}`, `${rank} · +${fmtMoney(gift)}`, '⭐', 'gold'); this.extras?.fireworks(10); this._flash(); });
    g.on('created', (kind, id) => this._addPin(kind, id));
    g.on('massif', (id) => {
      const M = MASSIFS[id];
      this.closeSheet();
      const [x, y, z, d] = M.view;
      this.rig.flyTo(new THREE.Vector3(x, y * 0.55, z + 30), d * (this.h > this.w ? 1.35 : 1.05), { az: 0.12, polar: 1.05, time: 1.6 });
      this.rig.quake = 5.4;
      this._flash();
      this.banner('LA TERRE TREMBLE', M.name + ' surgit !', M.icon, 'gold');
    });
    g.on('massifDone', (id) => {
      const M = MASSIFS[id];
      this.rig.quake = 0;
      this.rig.setBounds(g.world.bounds());
      this._refreshPins();
      this.banner(M.name, M.hub ? 'Nouveau massif ouvert !' : 'Ta montagne s’agrandit !', '🎉', 'gold');
      this.extras?.fireworks(14);
      if (M.hub) setTimeout(() => this.toast('Installe des remontées depuis le plateau 🚠', '💡', 'gold'), 3200);
    });
    g.on('removed', (kind, id) => { this.pins = this.pins.filter((p) => { if (p.kind === kind && p.id === id) { p.el.remove(); return false; } return true; }); this.closeSheet(); });
    g.on('objective', (o) => this.toast(`Objectif atteint : ${o.text} · +${fmtMoney(o.reward)}`, '🎯', 'gold'));
    g.on('report', (r) => this.report(r));
    g.on('built', (kind, id) => { this._refreshPins(); this.closeSheet(); this._focus(kind, id, true); const i = g.info(kind, id); this.rig.shake = 0.8; this.banner(i.name, kind === 'slope' ? 'Nouvelle piste ouverte !' : kind === 'lift' ? 'Nouvelle remontée !' : 'Construction terminée !', i.icon); });
    g.on('upgraded', (kind, id, L) => {
      // amélioré par un ouvrier : ni secousse ni message, et la fiche ouverte ne change pas
      if (!g.auto) { this.toast(`${g.info(kind, id).name} passe niveau ${L}`, '⬆️'); this.rig.shake = 0.45; this.hl?.set(null); }
      if (this.sel?.kind === kind && this.sel.id === id) this.select(kind, id, true);
      else if (!g.auto && this.sel) this.select(kind, id, true);
    });
    g.on('newday', () => {
      const w = WEATHERS[g.state.weather];
      this.toast(`Jour ${g.state.day} · ${w.label}${g.state.powder ? ' · poudreuse fraîche !' : ''}`, w.icon);
    });
  }

  resize() {
    this.w = view.w;
    this.h = view.h;
    // taille de l'interface : plus compacte sur téléphone, réglable
    const phone = Math.min(this.w, this.h) <= 500;
    const auto = !phone ? 1 : this.w > this.h ? clamp(this.h / 430, 0.7, 0.9) : clamp(this.h / 850, 0.76, 0.92);
    this.ui = auto * (this.g.state.settings.ui || 1);
    document.documentElement.style.setProperty('--ui', this.ui.toFixed(3));
    this.land = this.w > this.h && this.h <= 560; // téléphone couché : panneaux sur le côté
    this.wide = this.land || (this.w >= 800 && this.h > 560); // ordinateur : mêmes grands panneaux
    if (this.sheet?.classList.contains('open')) this._shift();
    else if (this.rig) this.rig.shiftTo = this.rig.shiftXTo = 0;
    if (this.sheet?.classList.contains('open')) this._fitTab();
    if (this.modal?.classList.contains('open')) this._fitModal();
  }

  toast(msg, icon = '', kind = '') {
    const t = el('toast ' + kind, `${icon} ${esc(msg)}`);
    this.toasts.append(t);
    while (this.toasts.children.length > 2) this.toasts.firstChild.remove();
    setTimeout(() => { t.style.opacity = 0; }, 2600);
    setTimeout(() => t.remove(), 3000);
  }

  // ────────── repères 3D ──────────
  _makePins() {
    this.pins = [];
    this._mkPin = (kind, id, pos) => {
      const p = el('pin', '', 'button');
      p.style.display = 'none';
      p.addEventListener('click', (e) => { e.stopPropagation(); sfx('click'); this.select(kind, id); });
      this.pinsEl.append(p);
      p.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.hover(kind, id); });
      p.addEventListener('pointerleave', () => this.hover(null));
      this.pins.push({ kind, id, el: p, pos, mode: '' });
    };
    this._plotPin = (p) => this._mkPin('plot', p.id, () => _p.copy(this.g.world.plots[p.id].pos).setY(this.g.world.plots[p.id].pos.y + (this.g.state.plots[p.id] ? this.g.world.plots[p.id].height + 1.5 : 4.5)));
    for (const p of PLOTS) this._plotPin(p);
    for (const id in LIFTS) this._addPin('lift', id, true);
    for (const id in SLOPES) this._addPin('slope', id, true);
    // pièces à ramasser (pourboires), cadeaux, Yéti
    this.tipPins = new Map();
    this.specials = new Map();
    this._refreshPins();
  }

  _addPin(kind, id, quiet) {
    if (kind === 'plot') this._plotPin(PLOTS.find((p) => p.id === id));
    else if (kind === 'lift') this._mkPin('lift', id, () => { const l = this.g.world.lifts[id]; return _p.copy(l.base).setY(l.base.y + (l.built ? l.T.stationH + 6 : 5)); });
    else this._mkPin('slope', id, () => { const s = this.g.world.slopes[id]; return _p.copy(s.mid).setY(s.mid.y + 4); });
    if (!quiet) this._refreshPins();
  }

  /** ramasse les pourboires d'un élément ; vrai s'il y en avait */
  grabTip(ent) {
    const g = this.g;
    if (!ent || (g.tips?.get(ent) || 0) < g.tipMin()) return false;
    const got = g.collectTip(ent);
    if (!got) return false;
    sfx('coin2', 4);
    this.flyCoins(_p.copy(ent.pos).setY(ent.pos.y + (ent.height || 6) + 2), 6);
    const f = el('fl num tipgain', '+' + fmtMoney(got));
    this.flEl.append(f);
    this.floaters.push({ el: f, pos: ent.pos.clone().setY(ent.pos.y + (ent.height || 6) + 2), t: 0 });
    return true;
  }

  _updateTips() {
    const g = this.g;
    const s = this._ts || (this._ts = new THREE.Vector3());
    const busy = this.sheet.classList.contains('open') || this.hidden;
    for (const [ent, n] of g.tips || []) {
      let p = this.tipPins.get(ent);
      if (n >= g.tipMin()) {
        if (!p) {
          const e = el('coinpin', '🪙', 'button');
          e.setAttribute('aria-label', 'Ramasser les pourboires');
          e.addEventListener('click', (ev) => { ev.stopPropagation(); this.grabTip(ent); });
          this.pinsEl.append(e);
          p = { el: e };
          this.tipPins.set(ent, p);
        }
        const w = _p.copy(ent.pos).setY(ent.pos.y + (ent.height || 6) + 2.4);
        const ok = !busy && this._project(w, s) && this.cam.position.distanceTo(w) < 420;
        p.el.style.display = ok ? '' : 'none';
        if (ok) p.el.style.transform = `translate(${(s.x + 19).toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
      } else if (p) {
        p.el.remove();
        this.tipPins.delete(ent);
      }
    }
    // repères spéciaux, collés au bord de l'écran s'ils sont hors champ
    const X = this.extras;
    if (!X) return;
    const live = new Map();
    if (this.hazards) for (const id in this.g.state.risk) if (this.g.state.risk[id] > 0.6 && this.g.world.slopes[id]?.open) live.set('risk' + id, { pos: this.g.world.slopes[id].mid, icon: '⚠️', act: () => this.select('slope', id), h: 5, cls: 'danger' });
    for (const gf of X.gifts) live.set(gf.id, { pos: gf.m.position, icon: '🎁', act: () => X.openGift(gf), h: 6 });
    if (X.yeti && !X.yeti.flee) live.set('yeti', { pos: X.ym.position, icon: '🦍', act: () => X.hitYeti(), h: 8, cls: 'danger' });
    for (const [k, p] of this.specials) if (!live.has(k)) { p.el.remove(); this.specials.delete(k); }
    for (const [k, o] of live) {
      let p = this.specials.get(k);
      if (!p) {
        const e = el('spin ' + (o.cls || ''), o.icon, 'button');
        p = { el: e, act: o.act, edge: false };
        e.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (p.edge) { this.closeSheet(); this.rig.follow = null; this.rig.flyTo(o.pos.clone(), 95, { polar: 1.1 }); sfx('click'); }
          else p.act();
        });
        this.pinsEl.append(e);
        this.specials.set(k, p);
      }
      _p.copy(o.pos).setY(o.pos.y + o.h);
      s.copy(_p).project(this.cam);
      const behind = s.z > 1;
      let x = (s.x * 0.5 + 0.5) * this.w, y = (-s.y * 0.5 + 0.5) * this.h;
      if (behind) { x = this.w - x; y = this.h * 0.8; }
      const cx = clamp(x, 34, this.w - (y > this.h * 0.4 ? 76 : 34)), cy = this.land ? clamp(y, 120, this.h - 90) : clamp(y, 190, this.h - 130);
      p.edge = behind || Math.abs(cx - x) > 1 || Math.abs(cy - y) > 1;
      p.el.classList.toggle('edge', p.edge);
      p.el.style.display = busy ? 'none' : '';
      p.el.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  // ────────── surbrillance & infobulle ──────────
  _objects(kind, id) {
    const W = this.g.world;
    if (kind === 'plot') { const e = W.plots[id]; return [e.group, e.marker, e.ghost?.visible ? e.ghost : null].filter(Boolean); }
    if (kind === 'lift') { const l = W.lifts[id]; return l ? [l.built ? l.group : l.ghost].filter(Boolean) : []; }
    if (kind === 'slope') { const x = W.slopes[id]; return x ? [x.built ? x.group : x.ghost].filter(Boolean) : []; }
    if (kind === 'yeti') return [this.extras.ym];
    if (kind === 'gift') return [id].filter(Boolean);
    return [];
  }

  hover(kind, id = null, x = 0, y = 0) {
    const key = kind ? kind + ':' + (id?.uuid || id) : null;
    if (key !== this.hoverKey) {
      const old = this.hoverSel;
      if (old?.kind === 'plot') this.g.world.plots[old.id]?.showGhost(this.sel?.kind === 'plot' && this.sel.id === old.id);
      this.hoverKey = key;
      this.hoverSel = kind ? { kind, id } : null;
      if (kind === 'plot' && !this.g.state.plots[id]) this.g.world.plots[id].showGhost(true);
      if (kind) sfx('hover');
      this._tipHtml();
    }
    document.getElementById('scene').style.cursor = kind ? 'pointer' : 'grab';
    if (x && kind) {
      this.tip.style.transform = `translate(${clamp(x + 16, 6, this.w - 220)}px, ${clamp(y + 18, 6, this.h - 90)}px)`;
      this.tip.classList.add('on');
    } else this.tip.classList.remove('on');
  }

  _tipHtml() {
    const h = this.hoverSel;
    if (!h) return;
    const g = this.g;
    let html = '';
    if (h.kind === 'visitor') html = `<b>${esc(this._vname(h.id))}</b><span>${SKILL_LABEL[h.id.skill]} · ${this._mood(h.id)}</span>`;
    else if (h.kind === 'yeti') html = '<b>🦍 Le Yéti</b><span>Frappe !</span>';
    else if (h.kind === 'gift') html = '<b>🎁 Cadeau surprise</b><span>Ouvre-le</span>';
    else if (h.kind === 'decor') html = '<b>👀 Curiosité</b><span>Touche pour en savoir plus</span>';
    else {
      const i = g.info(h.kind, h.id);
      html = `<b>${i.icon} ${esc(i.name)}</b><span>${i.level ? `Niveau ${i.level}${i.upCost != null ? ` · améliorer ${fmtMoney(i.upCost)}` : ' · max'}` : i.reqOk ? `À construire · ${fmtMoney(i.cost)}` : `🔒 ${esc(i.need)}`}</span>`;
    }
    this.tip.innerHTML = html;
  }

  _applyHighlight() {
    if (!this.hl) return;
    const t = this.hoverSel || this.press || (this.sel && this.sheet.classList.contains('open') ? this.sel : null);
    if (!t || this.hidden || t.kind === 'visitor' || t.kind === 'decor' || t.kind === 'massif') { this.hl.set(null); }
    else {
      let col = '#ffd23a';
      if (t.kind === 'yeti') col = '#ff4040';
      else if (t.kind === 'gift') col = '#ff6bd6';
      else {
        const i = this.g.info(t.kind, t.id);
        if (!i.level) col = !i.reqOk ? '#ff6a5a' : this.g.state.money >= i.cost ? '#45ff97' : '#ffae3a';
      }
      const o = this._objects(t.kind, t.id);
      this.hl.set(t.kind + ':' + (t.id?.uuid || t.id) + ':' + o.map((x) => x.id).join(), o, col);
    }
    // anneau sous un visiteur
    const v = (this.hoverSel?.kind === 'visitor' && this.hoverSel.id) || this.rig.follow;
    if (!this.ring) {
      this.ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.4, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffd23a' }));
      cone.position.y = 3.9;
      this.ring.add(cone);
      this.g.world.scene.add(this.ring);
    }
    this.ring.visible = !!v && v.alive && v.pose !== 'hidden' && !this.hidden;
    if (this.ring.visible) {
      this.ring.position.copy(v.pos).y += 0.35;
      this.ring.rotation.y += 0.05;
    }
  }

  // ────────── visiteurs ──────────
  _vname(v) {
    const N = ['Léa', 'Hugo', 'Inès', 'Noé', 'Jade', 'Tom', 'Zoé', 'Sacha', 'Lina', 'Max', 'Nina', 'Théo', 'Alix', 'Milo', 'Chloé', 'Axel', 'Rose', 'Enzo', 'Lou', 'Oscar', 'Maya', 'Léon', 'Iris', 'Gabin'];
    return N[v.id % N.length];
  }
  _mood(v) { return v.sat > 78 ? '😍 ravi' : v.sat > 58 ? '😊 content' : v.sat > 40 ? '😐 moyen' : '😡 fâché'; }
  _doing(v) {
    const a = v.action;
    if (!a) return 'réfléchit';
    if (a.t === 'ski') return 'descend ' + a.slope.def.name;
    if (a.t === 'ride') return 'monte en ' + a.lift.T.label.toLowerCase();
    if (a.t === 'liftQueue') return 'attend la remontée';
    if (a.t === 'facility') return (a.phase === 'serve' ? 'profite : ' : 'fait la queue : ') + a.f.def.name;
    return v.leaving ? 'rentre' : 'se promène';
  }

  nearestVisitor(x, y, r) {
    let best = null, bd = r;
    const s = this._vs || (this._vs = new THREE.Vector3());
    for (const v of this.g.sim.list) {
      if (v.pose === 'hidden') continue;
      _p.copy(v.pos).y += 1.2;
      if (this.cam.position.distanceToSquared(_p) > 150 * 150) continue;
      if (!this._project(_p, s)) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  selectVisitor(v) {
    this._nav('visitor' + v.id, () => { if (!v.alive) throw 0; this.selectVisitor(v); });
    this.sel = null;
    this._open(`<header><span class="ico">⛷️</span><h2>${esc(this._vname(v))}<div class="mini">${SKILL_LABEL[v.skill]}</div></h2><button class="close" aria-label="Fermer">✕</button></header><div class="body"><div class="grid num" id="v-l"></div><div class="box" id="v-b"></div><button class="big alt" id="v-f">🎥 Suivre</button></div>`, 'info');
    const f = this.sheet.querySelector('#v-f');
    f.addEventListener('click', () => { sfx('click'); this.rig.follow = v; this.closeSheet(); this.rig.flyTo(v.pos.clone(), 24, { polar: 1.2, time: 0.8 }); });
    this.live = () => {
      if (!v.alive) { this.closeSheet(); return; }
      this.sheet.querySelector('#v-l').innerHTML = `<div><b>${this._mood(v).split(' ')[0]} ${Math.round(clamp(v.sat, 0, 100))} %</b><small>Humeur</small></div><div><b>${v.runsDone}</b><small>Descentes</small></div><div><b>${fmtMoney(v.spent)}</b><small>Dépensé</small></div>`;
      this.sheet.querySelector('#v-b').innerHTML = `<div class="kv"><span>En ce moment</span><b>${esc(this._doing(v))}</b></div><div class="kv"><span>Faim</span><b>${this._bar(v.hunger)}</b></div><div class="kv"><span>Envie pressante</span><b>${this._bar(v.bladder)}</b></div>`;
    };
    this.live();
  }
  _bar(n) { const k = clamp(n, 0, 100); return `<i class="meter"><i style="width:${k}%;background:${k > 70 ? '#e5483a' : k > 45 ? '#f5a623' : '#27b868'}"></i></i>`; }

  // ────────── effets d'interface ──────────
  setHidden(on) {
    this.hidden = on;
    this.root.classList.toggle('off', on);
    this.pinsEl.classList.toggle('off', on);
    this.flEl.classList.toggle('off', on);
    if (on) this.hover(null);
  }

  banner(title, sub = '', icon = '', cls = '') {
    const b = this.bannerEl;
    b.className = 'banner ' + cls;
    b.innerHTML = `<div class="rays"></div><div class="rib"><span>${icon}</span><div><b>${esc(title)}</b><small>${esc(sub)}</small></div></div>`;
    void b.offsetWidth;
    b.classList.add('go');
  }

  _flash() {
    this.flash.classList.remove('go');
    void this.flash.offsetWidth;
    this.flash.classList.add('go');
  }

  flyCoins(world, n = 6) {
    const s = this._cs || (this._cs = new THREE.Vector3());
    if (!this._project(world, s)) return;
    const t = this._px(this.$('h-money'));
    for (let i = 0; i < n; i++) {
      const e = el('flycoin', '🪙');
      this.flEl.append(e);
      const ang = Math.random() * 6.28, r = 24 + Math.random() * 38;
      e.animate([
        { transform: `translate(${s.x}px, ${s.y}px) translate(-50%,-50%) scale(0.4)` },
        { transform: `translate(${s.x + Math.cos(ang) * r}px, ${s.y + Math.sin(ang) * r}px) translate(-50%,-50%) scale(1.15)`, offset: 0.3 },
        { transform: `translate(${t.left + 6}px, ${t.top + 10}px) translate(-50%,-50%) scale(0.7)` },
      ], { duration: 650 + i * 55, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => {
        e.remove();
        const c = this.$('h-money').closest('.chip');
        c.classList.remove('pulse');
        void c.offsetWidth;
        c.classList.add('pulse');
      };
    }
  }

  /** propose de tracer une piste depuis une nouvelle remontée */
  askDraw(id) {
    if (!LIFTS[id] || this.draw.active) return;
    this._modal(`<h2>✏️ Et les pistes ?</h2><p class="sub">${esc(LIFTS[id].name)} attend ses premières descentes.</p><button class="big ok go">Tracer une piste</button><button class="big alt ok2">Plus tard</button>`);
    this.modal.querySelector('.go').addEventListener('click', () => this.draw.startSlope(id));
    this.modal.querySelector('.ok2').addEventListener('click', () => this.modal.classList.remove('open'));
  }

  // ─── skier ───
  openSki() {
    this._nav('ski', () => this.openSki());
    const g = this.g;
    const M = ['▫️', '🥉', '🥈', '🥇'];
    this._open('<header><span class="ico">🎮</span><h2>Quelle piste veux-tu skier ?</h2><button class="close" aria-label="Fermer">✕</button></header><div class="body duo"></div>', 'ski');
    const body = this.sheet.querySelector('.body');
    const ids = Object.keys(g.state.slopes).filter((id) => g.world.slopes[id]?.built);
    for (const id of ids) {
      const i = g.info('slope', id);
      const rec = this.ski.record(id);
      const c = el('card', '', 'button');
      c.innerHTML = `<span class="ico">${M[rec.medal] === '▫️' ? i.icon : M[rec.medal]}</span><span class="txt"><b>${esc(i.name)}</b><p>${rec.best ? `Record : ${rec.best.toFixed(2).replace('.', ',')} s` : 'Jamais skiée'}</p><span class="tag" style="background:${DIFF[i.def.diff].color};color:#fff">${DIFF[i.def.diff].label}</span></span><span class="price">SKIER</span>`;
      c.addEventListener('click', () => { sfx('click'); this.ski.start(id); });
      this._cardHover(c, 'slope', id);
      body.append(c);
    }
  }

  _cardHover(c, kind, id) {
    c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.hover(kind, id); });
    c.addEventListener('pointerleave', () => this.hover(null));
  }

  _refreshPins() {
    const g = this.g;
    let buyable = 0;
    // améliorations conseillées d'abord, puis une seule par type de bâtiment
    const now = Date.now();
    if (!this._advT || now - this._advT > 4000) { this._advT = now; const list = advise(g); this._adv = new Set(list.filter((o) => o.ok && o.act.t === 'sel').map((o) => o.act.kind + ':' + o.act.id)); this.$('b-abadge').textContent = list.filter((o) => o.ok && o.score >= 80).length || ''; }
    const kinds = new Set(), recent = g.state.recent || [];
    const typeOf = (p) => (p.kind === 'plot' ? g.world.plots[p.id]?.type : p.kind + p.id);
    const ups = this.pins.map((p) => [p, g.info(p.kind, p.id).upCost]).filter((x) => x[1] != null && x[1] <= g.state.money && g.info(x[0].kind, x[0].id).level < Math.max(5, niveau(g.state)))
      .sort((a, b) => this._adv.has(b[0].kind + ':' + b[0].id) - this._adv.has(a[0].kind + ':' + a[0].id) || recent.filter((k) => k === typeOf(a[0])).length - recent.filter((k) => k === typeOf(b[0])).length || a[1] - b[1])
      .filter(([p]) => { const t = typeOf(p); if (kinds.has(t)) return false; kinds.add(t); return true; }).slice(0, 4).map((x) => x[0]);
    const buys = this.pins.map((p) => [p, g.info(p.kind, p.id)]).filter(([, i]) => !i.level && i.reqOk && i.cost > 0 && i.cost <= g.state.money).sort((a, b) => b[1].cost - a[1].cost).slice(0, 4).map((x) => x[0]);
    for (const p of this.pins) {
      const i = g.info(p.kind, p.id);
      const can = g.state.money >= (i.level ? i.upCost : i.cost);
      let mode = '';
      if (!i.level) {
        if (i.reqOk && !(p.kind === 'plot' && g.world.plots[p.id]?.blocked)) {
          if (can) buyable++;
          if (this.mode === 'build') mode = can ? 'buy' : 'buy poor';
          else if (can && buys.includes(p)) mode = 'buy';
        }
      } else if (ups.includes(p)) {
        mode = 'up';
        if (this.mode === 'build') mode = '';
      }
      if (mode !== p.mode) {
        p.mode = mode;
        p.el.className = 'pin ' + mode;
        if (mode === 'up') p.el.innerHTML = '⬆️';
        else if (mode) p.el.innerHTML = `${i.icon}<small class="num">${fmtMoney(i.cost)}</small>`;
        p.el.style.display = mode ? '' : 'none';
      }
    }
    const b = this.$('b-badge');
    b.textContent = buyable || '';
  }

  _project(v, out) {
    out.copy(v).project(this.cam);
    const ok = out.z < 1 && Math.abs(out.x) < 1.15 && Math.abs(out.y) < 1.15;
    out.x = (out.x * 0.5 + 0.5) * this.w;
    out.y = (-out.y * 0.5 + 0.5) * this.h;
    return ok;
  }

  _updatePins() {
    if (this.hidden) return;
    const s = this._ps || (this._ps = new THREE.Vector3());
    const busy = this.sheet.classList.contains('open') && this.mode !== 'build';
    const dist = this.rig.distance;
    for (const p of this.pins) {
      if (!p.mode) continue;
      const w = p.pos();
      const near = this.cam.position.distanceTo(w);
      const ok = !busy && this._project(w, s) && (p.mode !== 'up' || near < 260) && (this.mode === 'build' || dist < 430);
      p.el.style.visibility = ok ? 'visible' : 'hidden';
      if (ok) p.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  // ────────── textes flottants & bulles ──────────
  _flushMoney(dt) {
    for (const [ent, a] of this.moneyAgg) {
      a.t -= dt;
      if (a.sum > 0 && a.t <= 0) {
        a.t = 1.1;
        const e = el('fl num', '+' + fmtMoney(a.sum));
        a.sum = 0;
        this.flEl.append(e);
        this.floaters.push({ el: e, pos: ent.pos.clone().setY(ent.pos.y + (ent.height || 6) + 0.5), t: 0 });
      }
    }
    const s = this._fs || (this._fs = new THREE.Vector3());
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      if (f.t > 1.5) { f.el.remove(); this.floaters.splice(i, 1); continue; }
      const ok = this._project(f.pos, s) && this.cam.position.distanceTo(f.pos) < 330;
      f.el.style.display = ok ? '' : 'none';
      if (ok) {
        f.el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - f.t * 34).toFixed(1)}px) translate(-50%, -100%)`;
        f.el.style.opacity = String(Math.min(1, (1.5 - f.t) * 2));
      }
    }
  }

  _bubble(v, emoji) {
    if (this.bubbles.length > 16) return;
    if (this.cam.position.distanceTo(v.pos) > 210) return;
    const e = el('bb', emoji);
    this.flEl.append(e);
    this.bubbles.push({ el: e, v, t: 0 });
  }

  _updateBubbles(dt) {
    const s = this._bs || (this._bs = new THREE.Vector3());
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.t += dt;
      if (b.t > 2.2 || !b.v.alive) { b.el.remove(); this.bubbles.splice(i, 1); continue; }
      const ok = this._project(_p.copy(b.v.pos).setY(b.v.pos.y + 3.2), s);
      b.el.style.display = ok ? '' : 'none';
      if (ok) {
        const k = Math.min(1, b.t * 6);
        b.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%) scale(${k})`;
      }
    }
  }

  // ────────── boucle ──────────
  update(dt) {
    this._updatePins();
    this._updateTips();
    this._applyHighlight();
    this._flushMoney(dt);
    this._updateBubbles(dt);
    if (this._late && !this._hands() && !this.modal.classList.contains('open')) { const r = this._late; this._late = null; this.report(r); }
    if (this.news?.length && (this._newsT -= dt) < 0) this._showNews();
    this.t += dt;
    if (this.t < 0.16) return;
    this.t = 0;
    const g = this.g, S = g.state;
    const $ = this.$;
    // compteur animé
    this.shown = this.shown === undefined ? S.money : this.shown + (S.money - this.shown) * 0.45;
    if (Math.abs(this.shown - S.money) < 2) this.shown = S.money;
    $('h-money').textContent = fmtMoney(this.shown);
    $('h-ln').textContent = tricheNivOn() ? '∞' : S.level; // triche
    $('h-xp').style.strokeDashoffset = 100 - clamp((S.xp / xpFor(S.level)) * 100, 0, 100);
    $('h-boost').textContent = S.boost > 0 ? `⚡ ×2 · ${Math.ceil(S.boost)} s` : '';
    $('h-money').closest('.chip').classList.toggle('neg', S.money < 0);
    const inc = g.incomePerMin();
    $('h-rate').textContent = inc > 0 ? `+${fmtShort(inc)}/min` : '';
    $('h-rating').innerHTML = `⭐ ${S.rating.toFixed(1).replace('.', ',')}`;
    $('h-vis').innerHTML = `⛷️ ${g.sim.count}<small>/${g.capacity()}</small>`;
    const w = WEATHERS[S.weather];
    $('h-day').innerHTML = `${g.isNight ? '🌙' : w.icon} <span>Jour ${S.day}</span> <b class="clock">${fmtTime(S.minutes)}</b>`;
    const next = OBJECTIVES.find((o) => !S.objectives.includes(o.id));
    $('h-goal').innerHTML = next ? `🎯 <span>${esc(next.text)}</span> <b class="num">+${fmtMoney(next.reward)}</b>` : '🏆 <span>Tous les objectifs sont atteints !</span>';
    this._refreshPins();
    const mt = fmtMoney(this.g.state.money);
    document.querySelectorAll('[data-money]').forEach((e) => { if (e.textContent !== mt) e.textContent = mt; });
    if (this.live) this.live();
  }

  // ────────── panneaux ──────────
  /**
   * Historique des menus : à appeler au début de chaque écran.
   * @param key  identifiant de l'écran (le même écran rafraîchi ne s'empile pas)
   * @param again  rouvre cet écran
   */
  _nav(key, again) {
    const open = this.sheet.classList.contains('open');
    const top = open ? this.pager.page : 0;
    this._scroll = 0;
    if (!this._backing) {
      if (!open || !this.navCur) this.navStack = [];
      else if (this.navCur.key === key) this._scroll = top;
      else {
        this.navCur.scroll = top;
        const i = this.navStack.findIndex((x) => x.key === key);
        if (i >= 0) this.navStack.length = i;
        else this.navStack.push(this.navCur);
        if (this.navStack.length > 10) this.navStack.shift();
      }
    }
    this.navCur = { key, again, scroll: 0 };
  }

  /** position à l'écran ; selon le moteur, les mesures sous un « zoom » CSS sont déjà converties (Android) ou non (iPhone) */
  _px(e) {
    const r = e.getBoundingClientRect(), h = this.root.getBoundingClientRect().width, k = h ? this.w / h : 1;
    return { left: r.left * k, top: r.top * k, width: r.width * k, height: r.height * k };
  }

  /** laisse visible ce qu'on regarde, au-dessus ou à côté du panneau */
  _shift() {
    const b = this._px(this.sheet);
    this.rig.shiftTo = this.h > this.w ? Math.min(0.34, (b.height / this.h) * 0.46) : 0;
    this.rig.shiftXTo = this.land ? Math.min(0.3, (b.width / this.w) * 0.5) * (b.width > this.w * 0.9 ? 0 : b.width > this.w * 0.62 ? 0.4 : 1) : 0;
  }

  _reopen(p) {
    this._backing = true;
    try { p.again(); } catch { this._backing = false; return false; }
    this._backing = false;
    const b = this.sheet.querySelector('.body');
    if (b && this.sheet.classList.contains('open')) this.pager.go(p.scroll);
    return true;
  }

  /** revient à l'écran précédent (ou ferme s'il n'y en a pas) */
  goBack() {
    for (;;) {
      const p = this.navStack?.pop();
      if (!p) { this.closeSheet(); return; }
      if (this._reopen(p)) return;
    }
  }

  /** mémorise l'écran ouvert avant de passer en mode tracé ou placement ; renvoie de quoi y revenir */
  keepNav() {
    if (!this.sheet.classList.contains('open') || !this.navCur) return null;
    const cur = { ...this.navCur, scroll: this.pager.page };
    const stack = [...(this.navStack || [])];
    return () => { this.navStack = stack; if (!this._reopen(cur)) this.goBack(); };
  }

  _open(html, mode) {
    this._clearGhost();
    this.mode = mode;
    this.sheet.innerHTML = html;
    this.sheet.classList.add('open');
    this.sheet.classList.toggle('night', mode === 'talents');
    this.sheet.classList.toggle('tall', mode === 'map');
    this.sheet.dataset.m = mode || '';
    if (this.navStack?.length) {
      const b = el('back', '', 'button');
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>';
      b.setAttribute('aria-label', 'Retour');
      b.addEventListener('click', () => { sfx('click'); this.goBack(); });
      this.sheet.querySelector('header')?.prepend(b);
    }
    this.pager.attach();
    this._tabs();
    const body = this.sheet.querySelector('.body');
    const keep = this._scroll;
    if (body && keep) queueMicrotask(() => this.pager.go(keep));
    this.bottom.classList.add('hide');
    this.live = null;
    this._shift();
    const c = this.sheet.querySelector('.close');
    if (c) c.addEventListener('click', () => { sfx('click'); this.closeSheet(); });
    this._refreshPins();
  }

  /** onglets d'un panneau : un écran par <section data-tab>, sans défilement */
  _tabs() {
    const secs = [...this.sheet.querySelectorAll('.body > section[data-tab]')];
    this.sheet.querySelector('.ptabs')?.remove();
    if (secs.length < 2) { queueMicrotask(() => this._fitPlain()); return; }
    const key = this.navCur?.key || this.mode, body = this.sheet.querySelector('.body');
    this._tabOf ||= {};
    const bar = el('ptabs');
    bar.setAttribute('role', 'tablist');
    const show = (n) => {
      this._tabOf[key] = n;
      secs.forEach((s, k) => { s.hidden = k !== n; });
      [...bar.children].forEach((b, k) => { b.classList.toggle('on', k === n); b.setAttribute('aria-selected', k === n); });
      this.pager.page = 0;
      this._fitTab();
    };
    secs.forEach((s, k) => {
      const b = el('', '', 'button');
      b.setAttribute('role', 'tab');
      const [ic, ...t] = s.dataset.tab.split(' ');
      b.innerHTML = `<i>${ic}</i>${esc(t.join(' '))}`;
      b.addEventListener('click', () => { sfx('click'); show(k); });
      bar.append(b);
    });
    body.before(bar);
    show(Math.min(this._tabOf[key] || 0, secs.length - 1));
    queueMicrotask(() => this._fitTab());
  }

  /** réduit un peu l'onglet s'il dépasse de l'écran */
  _fitTab() {
    const body = this.sheet.querySelector('.body'), s = body?.querySelector('section[data-tab]:not([hidden])');
    if (s && !('nofit' in s.dataset)) this._fit(s, body, 0.77);
    this._more();
  }
  /** fiche sans onglets qui dépasse à peine : on la réduit d'un bloc (les vraies listes, elles, défilent) */
  _fitPlain() {
    const b = this.sheet.querySelector('.body');
    if (!b || !b.clientHeight || ['build', 'advice', 'talents', 'shop'].includes(this.mode)) return;
    const k = b.scrollHeight / b.clientHeight;
    if (k > 1.004 && k < 1.3 && !b.querySelector('.fitw')) {
      const w = el('fitw');
      w.append(...b.childNodes);
      b.append(w);
      this._fit(w, b, 0.8);
    }
    this._more();
  }
  _fit(x, box, min) {
    let z = 1;
    x.style.zoom = '';
    for (let k = 0; k < 4 && z > min && box.clientHeight && box.scrollHeight > box.clientHeight + 1; k++) {
      z = Math.max(min, (z * box.clientHeight * 0.985) / box.scrollHeight);
      x.style.zoom = z;
    }
  }
  /** ce qui dépasse passe en pages */
  _more() { this.pager.update(); }

  closeSheet() {
    this.sheet.classList.remove('more');
    this.navStack = [];
    this.navCur = null;
    this._clearGhost();
    this.sheet.classList.remove('open');
    this.bottom.classList.remove('hide');
    this.rig.shiftTo = this.rig.shiftXTo = 0;
    this.mode = null;
    this.sel = null;
    this.live = null;
    this._refreshPins();
  }

  _clearGhost() {
    this.g.world.ghostMassif(null, false);
    for (const id in SLOPES) this.g.world.slopes[id].showGhost(false);
    for (const id in LIFTS) this.g.world.lifts[id].showGhost(false);
    for (const p of PLOTS) if (!(this.hoverSel?.kind === 'plot' && this.hoverSel.id === p.id)) this.g.world.plots[p.id].showGhost(false);
  }

  _focus(kind, id, built = false) {
    const W = this.g.world;
    const port = this.h > this.w;
    if (kind === 'plot') {
      const e = W.plots[id];
      const d = { hotel: 74, parking: 84, spa: 62 }[e.type] || 52;
      const az = e.plot.face > 0 ? 0.45 : Math.PI - 0.45;
      this.rig.flyTo(e.pos.clone().setY(e.pos.y + 4), d * (port ? 1.3 : 1), { az, polar: 1.08 });
    } else if (kind === 'lift') {
      const l = W.lifts[id];
      const mid = l.base.clone().lerp(l.top, built ? 0.45 : 0.4);
      this.rig.flyTo(mid, l.flatLen * (port ? 1.05 : 0.8) + 60, { az: 0.5, polar: 1.02, time: 1.5 });
    } else {
      const s = W.slopes[id];
      this.rig.flyTo(s.mid.clone(), s.length * (port ? 0.8 : 0.62) + 50, { az: s.mid.x > 0 ? 0.4 : -0.4, polar: 0.95, time: 1.5 });
    }
  }

  // ─── massifs ───
  _fillMassifs() {
    const g = this.g;
    const body = this.sheet.querySelector('.body');
    body.innerHTML = '';
    const left = allTiles().filter((k) => !g.state.clear[k]).length, n = Object.keys(g.state.clear).length;
    const axOk = g.can('axe');
    const ax = el('card hero axe' + (axOk ? '' : ' locked'), '', 'button');
    ax.innerHTML = `<span class="ico">🪓</span><span class="txt"><b>Couper la forêt</b><p>Choisis des parcelles au sol : les arbres tombent, le bois est vendu et tu peux y bâtir.</p><span class="tags num"><span class="tag">${n} parcelle${n > 1 ? 's' : ''} à toi</span>${left ? '' : '<span class="tag">Tout est défriché</span>'}</span></span><span class="price${axOk ? '' : ' no'}">${axOk ? 'GO' : `🔒 Niv. ${UNLOCK.tool.axe}`}</span>`;
    ax.addEventListener('click', () => { sfx('click'); this.axe.start(); });
    body.append(ax);
    body.insertAdjacentHTML('beforeend', '<div class="sec">🏔️ La montagne</div>');
    for (const id in MASSIFS) {
      const i = g.massifInfo(id);
      const can = g.state.money >= i.cost;
      const c = el('card massif' + (i.level ? ' own' : i.reqOk ? '' : ' locked'), '', 'button');
      const right = i.level ? '<span class="price done">✔ À toi</span>' : i.reqOk ? `<span class="price num ${can ? '' : 'no'}">${fmtMoney(i.cost)}</span>` : `<span class="price no lk">🔒<small>${esc(lockTag(i.need))}</small></span>`;
      c.innerHTML = `<span class="ico">${i.icon}</span><span class="txt"><b>${esc(i.name)}</b><p>${esc(!i.level && !i.reqOk ? 'Nécessite : ' + i.need : i.desc)}</p>${i.reqOk && !i.level ? `<span class="tag">+${i.def.appeal} attractivité</span> <span class="tag">+${i.def.slopes} pistes</span> <span class="tag">+${i.def.skiers} skieurs</span>` : ''}</span>${right}`;
      c.addEventListener('click', () => { sfx('click'); this.selectMassif(id); });
      body.append(c);
    }
    this.live = null;
  }

  selectMassif(id) {
    this._nav('massif' + id, () => this.selectMassif(id));
    const g = this.g;
    const i = g.massifInfo(id);
    const M = i.def;
    const top = Math.max(...M.peaks.map((p) => p[4]));
    const mine = Object.values(LIFTS).filter((l) => l.massif === id || l.from === 'l' + id).length;
    const runs = Object.values(SLOPES).filter((s) => s.lift === 'l' + id || LIFTS[s.lift]?.from === 'l' + id).length;
    const rows = i.level
      ? [['Remontées', mine], ['Pistes', runs], ['Attractivité', '+' + M.appeal], ['Skieurs en plus', '+' + M.skiers]]
      : [['Altitude gagnée', `+${Math.round(top * 5)} m`], ['Attractivité', '+' + M.appeal], ['Pistes en plus', '+' + M.slopes], ['Remontées en plus', '+' + M.lifts], ['Skieurs en plus', '+' + M.skiers], ...(M.hub ? [['Offerts', M.liftName + ', ' + M.runName]] : [])];
    let html = `<header><span class="ico">${i.icon}</span><h2>${esc(i.name)}</h2><button class="close" aria-label="Fermer">✕</button></header><div class="body">`;
    if (i.level) html += M.hub ? '<button class="big orange" id="m-lift">🚠 Installer une remontée ici</button><button class="big alt" id="m-slope">✏️ Tracer une piste</button>' : '<button class="big alt" id="m-slope">✏️ Tracer une piste</button>';
    else html += i.reqOk ? '<button class="big num" id="m-buy"></button>' : `<button class="big no">🔒 Nécessite : ${esc(i.need)}</button>`;
    html += `<p class="desc lead">${esc(i.desc)}</p><div class="box">${rows.map(([a, b]) => `<div class="kv"><span>${a}</span><b class="num">${esc(b)}</b></div>`).join('')}</div>`;
    this._open(html + '</div>', 'info');
    this.sel = { kind: 'massif', id };
    if (!i.level) g.world.ghostMassif(id, true);
    const [x, y, z, d] = M.view;
    this.rig.flyTo(new THREE.Vector3(x, y * (i.level ? 0.9 : 0.6), z), d * (this.h > this.w ? 1.15 : 0.9), { az: x < -50 ? -0.25 : x > 50 ? 0.25 : 0.05, polar: 1.02, time: 1.5 });
    const q = (s) => this.sheet.querySelector(s);
    q('#m-buy')?.addEventListener('click', () => { if (!g.buyMassif(id)) this.live?.(); });
    q('#m-lift')?.addEventListener('click', () => { sfx('click'); this.rig.target.set(M.hub[0], y, M.hub[1]); this.draw.startLift(); });
    q('#m-slope')?.addEventListener('click', () => { sfx('click'); if (M.hub) this.rig.target.set(M.hub[0], y, M.hub[1]); this.draw.startSlope(); });
    this.live = () => {
      const b = q('#m-buy');
      if (b) { b.textContent = `${M.hub ? 'Faire surgir' : 'Agrandir'} · ${fmtMoney(i.cost)}`; b.classList.toggle('no', g.state.money < i.cost); }
    };
    this.live();
  }

  _liveCells(kind, id, i) {
    const g = this.g, W = g.world;
    if (kind === 'lift') {
      const l = W.lifts[id];
      return [['En file', l.queue.length], ['À bord', l.riderCount], ['Montées auj.', l.servedToday]];
    }
    if (kind === 'slope') {
      const s = W.slopes[id];
      return [['Skieurs', s.skiers], ['Descentes auj.', s.ridesToday || 0], ['Difficulté', DIFF[i.def.diff].label]];
    }
    const f = g.facilities[id];
    if (f) return [['En file', f.queue.length], ['Clients auj.', f.today.clients], f.def.price || f.kind === 'ticket' ? ['Recettes auj.', fmtMoney(f.today.revenue)] : ['Places', f.slots.length]];
    if (i.def.kind === 'lodging') return [['Lits', g.beds(id)], ['Réservés', g.reserved[id] || 0], ['Prix / nuit', fmtMoney(g.nightPrice(id))]];
    if (i.def.kind === 'parking') return [['Visiteurs', g.sim.count], ['Capacité', g.capacity()], ['Refusés auj.', g.state.today.refused]];
    return [['Attractivité', '+' + gx(i.def.appeal, i.level)], ['Entretien', fmtMoney(g.upkeepOf('plot', id))], ['Niveau', i.level]];
  }

  _hold(b, fn) {
    let t = null, iv = null;
    const stop = () => { clearTimeout(t); clearInterval(iv); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); t = setTimeout(() => { iv = setInterval(fn, 80); }, 380); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
  }

  // ─── objectifs ───
  openGoals() {
    this._nav('goals', () => this.openGoals());
    const S = this.g.state;
    const done = (o) => S.objectives.includes(o.id);
    const todo = OBJECTIVES.filter((o) => !done(o)), fini = OBJECTIVES.filter(done);
    const row = (o) => `<div class="card slim ${done(o) ? 'locked' : ''}"><span class="ico">${done(o) ? '✅' : '🎯'}</span><span class="txt"><b>${esc(o.text)}</b></span><span class="price num ${done(o) ? 'done' : ''}">+${fmtShort(o.reward)}</span></div>`;
    this._open(`<header><span class="ico">🎯</span><h2>Objectifs · ${S.objectives.length}/${OBJECTIVES.length}</h2><button class="close" aria-label="Fermer">✕</button></header>
      <div class="body"><section data-tab="🎯 À faire">${todo.slice(0, this.wide ? 10 : 6).map(row).join('') || '<p class="desc center">Bravo, tout est fait !</p>'}${todo.length > (this.wide ? 10 : 6) ? `<p class="desc center">et ${todo.length - (this.wide ? 10 : 6)} autres ensuite</p>` : ''}</section><section data-tab="🔥 Défis">${this._questHtml()}</section><section data-tab="🔓 Niveaux">${this._unlockHtml()}</section><section data-tab="✅ Réussis">${fini.map(row).join('') || '<p class="desc center">Rien pour l’instant.</p>'}</section></div>`, 'goals');
  }

  // ─── bilan ───
  openStats() {
    this._nav('stats', () => this.openStats());
    const g = this.g, S = g.state;
    this._open('<header><span class="ico">📊</span><h2>Bilan de la station</h2><button class="close" aria-label="Fermer">✕</button></header><div class="body"><section data-tab="📊 Station" id="st0"></section><section data-tab="💶 Recettes" id="st1"></section><section data-tab="📣 Publicité" id="st2"></section><section data-tab="🏆 Records" id="st3"></section></div>', 'stats');
    const last = [];
    this.live = () => {
      const rev = Object.entries(S.today.revenue).sort((a, b) => b[1] - a[1]);
      const tot = rev.reduce((a, b) => a + b[1], 0);
      const sat = S.today.satN ? Math.round(S.today.satSum / S.today.satN) : null;
      const html = [`
        <div class="grid num"><div><b>⭐ ${S.rating.toFixed(2).replace('.', ',')}</b><small>Note</small></div><div><b>${Math.round(g.appeal())}</b><small>Attractivité</small></div><div><b>${fmtMoney(g.fairPrice())}</b><small>Forfait juste</small></div></div>
        <div class="grid num"><div><b>${S.today.visitors}</b><small>Visiteurs auj.</small></div><div><b>${sat == null ? '–' : sat + ' %'}</b><small>Satisfaction</small></div><div><b>${S.today.refused}</b><small>Refusés (complet)</small></div></div>
        <div class="rankbox"><b>Niveau ${S.level} · ${g.rank()}</b><i class="meter wide"><i style="width:${clamp((S.xp / xpFor(S.level)) * 100, 0, 100)}%"></i></i><small>${Math.floor(S.xp)} / ${xpFor(S.level)} XP</small></div>`, `
        <div class="profit"><span>Aujourd’hui</span><b class="num ${tot - g.upkeep() >= 0 ? 'good' : 'badc'}">${fmtMoney(tot - g.upkeep())}</b></div>
        <div class="box cells">${rev.map(([k, n]) => `<div class="kv"><span>${REV_LABEL[k] || k}</span><b class="num">${fmtShort(n)}</b></div>`).join('') || '<div class="kv"><span>Pas encore de recettes</span></div>'}<div class="kv"><span>🔧 Entretien (19 h)</span><b class="num badc">-${fmtShort(g.upkeep())}</b></div></div>`, this._campHtml(), `
        <div class="sec">Bénéfice des derniers jours</div>${this._chart()}
        <div class="box"><div class="kv"><span>Meilleur bénéfice</span><b class="num">${fmtMoney(S.totals.bestProfit)}</b></div><div class="kv"><span>Visiteurs en un jour</span><b class="num">${S.totals.bestVisitors}</b></div><div class="kv"><span>Visiteurs au total</span><b class="num">${S.totals.visitors}</b></div></div>`];
      let ch = false;
      html.forEach((h, k) => { if (h !== last[k]) { last[k] = h; ch = true; this.sheet.querySelector('#st' + k).innerHTML = h; } });
      if (ch) {
        this._fitTab();
        this.sheet.querySelectorAll('[data-camp]').forEach((b) => b.addEventListener('click', () => { if (g.startCamp(b.dataset.camp)) this.banner('PUBLICITÉ LANCÉE', 'Les visiteurs arrivent !', '📣', 'gold'); this.live?.(); }));
      }
    };
    this.live();
  }

  _chart() {
    const h = this.g.state.history.slice(-10);
    if (!h.length) return '<p class="desc">Le premier bilan tombe ce soir à 19:00.</p>';
    const max = Math.max(...h.map((d) => Math.abs(d.profit)), 1);
    const W = 340, H = 130, n = h.length, bw = Math.min(26, (W / n) * 0.62);
    const bars = h.map((d, i) => {
      const x = ((i + 0.5) * W) / n;
      const bh = Math.max(2, (Math.abs(d.profit) / max) * 84);
      return `<rect x="${x - bw / 2}" y="${104 - bh}" width="${bw}" height="${bh}" rx="5" fill="${d.profit >= 0 ? '#1f9d57' : '#d8443a'}"/><text x="${x}" y="${98 - bh}" font-size="10" font-weight="700" text-anchor="middle" fill="#14233d">${d.profit >= 1000 || d.profit <= -1000 ? (d.profit / 1000).toFixed(1).replace('.', ',') + 'k' : Math.round(d.profit)}</text><text x="${x}" y="122" font-size="10" text-anchor="middle" fill="#5a6b86">J${d.day}</text>`;
    }).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bénéfice par jour">${bars}</svg>`;
  }

  // ─── réglages ───
  openSettings() {
    this._nav('settings', () => this.openSettings());
    const S = this.g.state;
    this._open(`<header><span class="ico">⚙️</span><h2>Réglages</h2><button class="close" aria-label="Fermer">✕</button></header>
      <div class="body"><section data-tab="🎮 Jeu">
        <div class="sec">Nom de la station</div>
        <input class="field" id="o-name" maxlength="14" value="${esc(S.name)}" autocomplete="off" enterkeyhint="done" />
        <div class="row2"><button class="big alt" id="o-q"></button><button class="big alt" id="o-ui"></button></div>${canVibrate ? '<button class="big alt" id="o-v"></button>' : ''}</section><section data-tab="🎵 Son">
        ${[['music', '🎵 Musique'], ['fx', '🔔 Effets'], ['amb', '🌬️ Ambiance']].map(([k, t]) => `<div class="optrow volrow"><span>${t}</span><div class="seg" data-vol="${k}">${['Coupé', 'Bas', 'Moyen', 'Fort'].map((l, n) => `<button data-n="${n}">${l}</button>`).join('')}</div></div>`).join('')}
        <p class="desc center" id="o-song"></p></section><section data-tab="👆 Aide">
        ${canFull ? '<button class="big alt" id="o-full"></button>' : ''}${isIOS && !standalone ? '<div class="sec">Plein écran</div><div class="box"><div class="kv"><span>📲 Safari</span><b>Partager → Écran d’accueil</b></div></div>' : ''}
        <div class="sec">Commandes</div>
        <div class="box"><div class="kv"><span>Un doigt</span><b>Se déplacer</b></div><div class="kv"><span>Deux doigts</span><b>Zoomer, tourner</b></div><div class="kv"><span>Toucher un skieur</span><b>Le suivre</b></div><div class="kv"><span>Toucher un élément</span><b>Voir et améliorer</b></div><div class="kv"><span>Ski : ◀ ▶ ensemble</span><b>Freiner</b></div><div class="kv"><span>Souris</span><b>Gauche, droite, molette</b></div></div></section><section data-tab="💾 Partie">
        <p class="desc">${expo || native ? 'Ta partie est gardée dans cette application. Pour continuer ailleurs, copie-la ici et colle-la là-bas.' : 'La sauvegarde est rangée par adresse et par navigateur. Pour continuer ailleurs (iPhone, autre port), copie ta partie ici et colle-la là-bas.'}</p>
        ${location.hostname === 'localhost' && !standalone ? '<button class="big orange" id="o-tel">📱 Continuer sur mon iPhone</button>' : ''}<div class="row2"><button class="big alt" id="o-exp">📤 Copier</button><button class="big alt" id="o-imp">📥 Coller</button></div><div class="row2"><button class="big alt" id="o-bak">🕘 Secours</button><button class="big alt" id="o-log">🩺 Journal</button></div>
        <button class="big warn" id="o-reset">Recommencer cette station</button>${meta.owned.length > 1 || meta.points || Object.keys(meta.talents).length ? '<button class="big warn" id="o-all">Tout recommencer (stations et talents)</button>' : ''}</section>${testVisible() ? '<section data-tab="🧪 Test">' : '<div hidden>'}
        <p class="desc">Pour essayer le jeu librement. Ta vraie progression est gardée de côté : coupe un bouton pour la retrouver.</p>
        <div class="row2"><button class="big alt" id="o-triche"></button><button class="big alt" id="o-niv"></button></div><button class="big alt" id="o-mondes"></button><div class="row2"><button class="big alt" id="o-pay"></button><button class="big alt" id="o-pub"></button></div><button class="big alt" id="o-gem">🧪 +500 💎</button>${testVisible() ? '</section>' : '</div>'}
      </div>`, 'settings');
    const q = (id) => this.sheet.querySelector('#' + id);
    const ui = () => {
      const V = (S.settings.vol ||= { music: 2, fx: 2, amb: 2 });
      this.sheet.querySelectorAll('[data-vol]').forEach((g) => [...g.children].forEach((b) => b.classList.toggle('on', +b.dataset.n === V[g.dataset.vol])));
      q('o-song').textContent = V.music && songTitle() ? `♫ ${songTitle()}` : '';
      q('o-q').textContent = S.settings.quality === 'high' ? '✨ Qualité haute' : '⚡ Qualité basse';
      q('o-ui').textContent = '🔎 Interface ' + ({ 0.85: 'petite', 1: 'normale', 1.15: 'grande' }[S.settings.ui || 1]);
      q('o-niv').textContent = `🧪 Niveau ∞ : ${tricheNivOn() ? 'activé' : 'coupé'}`; // triche
      q('o-niv').classList.toggle('orange', !!tricheNivOn()); // triche
      if (q('o-full')) q('o-full').textContent = inFull() ? '🗗 Quitter le plein écran' : '⛶ Plein écran';
      q('o-mondes').textContent = `🧪 Accès à tous les mondes : ${tricheMondesOn() ? 'activé' : 'coupé'}`; // triche
      q('o-mondes').classList.toggle('orange', tricheMondesOn()); // triche
      q('o-pay').textContent = `🧪 Faux achats : ${fauxPaiement() ? 'oui' : 'non'}`; q('o-pay').classList.toggle('orange', fauxPaiement()); // triche
      q('o-pub').textContent = `🧪 Fausses pubs : ${faussesPubs() ? 'oui' : 'non'}`; q('o-pub').classList.toggle('orange', faussesPubs()); // triche
      q('o-triche').textContent = `🧪 Argent ∞ : ${tricheOn(S) ? 'activé' : 'coupé'}`; // triche
      q('o-triche').classList.toggle('orange', tricheOn(S)); // triche
      if (canVibrate) q('o-v').textContent = S.settings.haptics ? '📳 Vibrations' : '📴 Sans vibration';
    };
    ui();
    this.sheet.querySelectorAll('[data-vol] button').forEach((b) => b.addEventListener('click', () => { S.settings.vol[b.parentNode.dataset.vol] = +b.dataset.n; setVolumes(S.settings.vol); this.g.save(); sfx('click'); ui(); }));
    q('o-q').addEventListener('click', () => { S.settings.quality = S.settings.quality === 'high' ? 'low' : 'high'; this.onQuality?.(); sfx('click'); ui(); });
    q('o-ui').addEventListener('click', () => { const L = [0.85, 1, 1.15]; S.settings.ui = L[(L.indexOf(S.settings.ui || 1) + 1) % 3]; this.resize(); this.g.save(); sfx('click'); ui(); });
    q('o-v')?.addEventListener('click', () => { S.settings.haptics = !S.settings.haptics; setHaptics(S.settings.haptics); sfx('click'); ui(); });
    q('o-name').addEventListener('change', (e) => {
      S.name = e.target.value.trim() || 'Valneige';
      this.g.world.setName(S.name);
      this.g.save();
      e.target.blur();
    });
    q('o-tel')?.addEventListener('click', () => { sfx('click'); this.openPhone(); });
    q('o-exp').addEventListener('click', () => { sfx('click'); this.openExport(); });
    q('o-imp').addEventListener('click', () => { sfx('click'); this.openImport(); });
    q('o-bak').addEventListener('click', () => { sfx('click'); this.openBackups(); });
    q('o-log').addEventListener('click', () => { sfx('click'); this.openJournal(); });
    q('o-niv').addEventListener('click', () => { tricheNiveau(this.g); sfx(tricheNivOn() ? 'win' : 'click'); ui(); this._speedUI(); this.toast(tricheNivOn() ? 'Niveau illimité activé' : `Retour au niveau ${S.level}`, '🧪', 'gold'); this._refreshPins(); }); // triche
    q('o-full')?.addEventListener('click', () => { sfx('click'); (inFull() ? leaveFull() : goFull()).then(ui); }); // Android, navigateur
    q('o-pay').addEventListener('click', () => { basculeFaux('fauxPay'); sfx('click'); ui(); }); // triche
    q('o-pub').addEventListener('click', () => { basculeFaux('faussesPubs'); sfx('click'); ui(); }); // triche
    q('o-gem').addEventListener('click', () => { addGems(500); sfx('win'); this.toast('+500 💎', '🧪', 'gold'); }); // triche
    q('o-mondes').addEventListener('click', () => { tricheMondes(); sfx(tricheMondesOn() ? 'win' : 'click'); ui(); this.toast(tricheMondesOn() ? 'Tous les mondes sont ouverts : Carte 🗺️' : 'Mondes normaux', '🧪', 'gold'); }); // triche
    q('o-triche').addEventListener('click', () => { tricheToggle(this.g); this.shown = S.money; sfx(tricheOn(S) ? 'win' : 'click'); ui(); this.toast(tricheOn(S) ? 'Argent illimité activé' : 'Argent normal rendu', '🧪', 'gold'); this._refreshPins(); }); // triche
    let armed = false;
    q('o-reset').addEventListener('click', (e) => {
      if (!armed) { armed = true; e.target.textContent = 'Tout effacer ? Touche encore pour confirmer'; return; }
      this.g.reset();
    });
    let armed2 = false;
    q('o-all')?.addEventListener('click', (e) => {
      if (!armed2) { armed2 = true; e.target.textContent = 'Vraiment tout effacer ? Touche encore'; return; }
      this.g.noSave = true;
      Promise.all([META_KEY, ...ORDER.map(saveKey)].map(clearSave)).finally(() => reload());
    });
  }

  // ─── modales ───
  /** une fenêtre tient toujours entière à l'écran */
  _fitModal() {
    const p = this.modal.querySelector('.panel'), f = p?.querySelector('.fit');
    if (f) this._fit(f, p, 0.6);
  }
  _modal(html) {
    this.modal.innerHTML = `<div class="panel"><div class="fit">${html}</div></div>`;
    this.modal.classList.add('open');
    this._fitModal();
    this.modal.querySelector('.ok').addEventListener('click', () => { sfx('click'); this.modal.classList.remove('open'); });
  }

  /** le joueur skie, trace ou place : les fenêtres attendent */
  _hands() { return this.ski?.active || this.draw?.active || this.place?.active || this.axe?.active; }
  report(r) {
    if (this._hands()) { this._late = r; return; }
    const rows = Object.entries(r.breakdown).filter(([k, n]) => k !== 'bonus' && n >= 1).sort((a, b) => b[1] - a[1]);
    // trois conseils au plus, le plus utile d'abord
    const tips = [...(r.refused > 3 ? [['🅿️', 'Station pleine : agrandis le parking', `${r.refused} refusés`]] : []), ...r.complaints.map((c) => ['💬', c.tip, `${c.n} avis`])].slice(0, 3);
    this._modal(`
      <h2>${r.best ? '🏆' : '🌙'} Bilan du jour ${r.day}</h2>
      <p class="sub">« ${esc(r.praise)} »</p>
      <div class="grid num"><div><b>${r.visitors}</b><small>Visiteurs</small></div><div><b>${r.sat} %</b><small>Satisfaction</small></div><div><b>⭐ ${r.rating.toFixed(1).replace('.', ',')}</b><small>Note</small></div></div>
      <div class="profit"><span>Bénéfice</span><b class="num ${r.profit >= 0 ? 'good' : 'badc'}">${r.profit >= 0 ? '+' : ''}${fmtMoney(r.profit)}</b></div>
      <div class="box cells">${rows.map(([k, n]) => `<div class="kv"><span>${REV_LABEL[k] || k}</span><b class="num">${fmtShort(n)}</b></div>`).join('')}<div class="kv"><span>🔧 Entretien</span><b class="num badc">-${fmtShort(r.upkeep)}</b></div></div>
      ${tips.map(([ic, t, n]) => `<div class="rtip"><span>${ic}</span><b>${esc(t)}</b><small class="num">${n}</small></div>`).join('')}
      <button class="big ok">Jour suivant</button>`);
    this.modal.firstElementChild.classList.add('report');
    this._fitModal();
    const plus = Math.round(r.profit * 0.5);
    if (plus > 0) this._adButton('jour', `+50 % du bénéfice · ${fmtMoney(plus)}`, () => { this.g.earn('bonus', plus); this.g.save(); return '+' + fmtMoney(plus); });
    this.modal.querySelector('.ok').addEventListener('click', () => this._dayBreak(r.day));
  }

  welcome() {
    const g = this.g;
    if (g.repaired?.length) {
      const L = { money: 'argent', rating: 'note', day: 'jour', minutes: 'heure', ticketPrice: 'prix du forfait', xp: 'expérience', level: 'niveau' };
      const txt = g.repaired.map((k) => L[k] || k).join(', ');
      setTimeout(() => this.toast(`Partie réparée : ${txt}`, '🛠️', 'gold'), 4200);
      g.repaired = null;
    }
    if (g.offline) {
      const h = Math.floor(g.offline.secs / 3600), m = Math.floor((g.offline.secs % 3600) / 60);
      this._modal(`<h2>👋 Bon retour !</h2><p class="sub">Absence : ${h ? h + ' h ' : ''}${m} min</p><div class="box"><div class="kv total"><span>Recettes hors ligne</span><b class="num good">+${fmtMoney(g.offline.gain)}</b></div></div><button class="big ok">Encaisser</button>`);
      const off = g.offline.gain;
      this._adButton('retour', `Doubler · +${fmtMoney(off)}`, () => { g.earn('bonus', off); g.save(); return '+' + fmtMoney(off); });
    } else if (!g.state.intro && !new URLSearchParams(location.search).has('partie') && !hostTransfer()) {
      g.state.intro = true;
      setTimeout(() => ECON.id !== 'valneige' ? this.worldIntro() : this._modal(`<h2>🏔️ Bienvenue à ${esc(g.state.name)}</h2><p class="sub">Ta petite station ouvre ses portes.</p>
        <div class="box">
          <div class="kv"><span>🎟️ Vends des forfaits</span><b>+ de skieurs</b></div>
          <div class="kv"><span>⬆️ Touche un bâtiment</span><b>Améliorer</b></div>
          <div class="kv"><span>✏️ Trace tes pistes</span><b>Au doigt</b></div>
          <div class="kv"><span>🎮 Skie-les toi-même</span><b>Médailles</b></div>
          <div class="kv"><span>🏗️ Construis</span><b>Chalets, télécabine</b></div>
          <div class="kv"><span>⭐ Soigne la note</span><b>+ de monde, + cher</b></div>
          ${isIOS && !standalone ? '<div class="kv"><span>📲 Plein écran</span><b>Partager → Écran d’accueil</b></div>' : ''}
        </div><button class="big ok">C’est parti</button>`), 3400);
    }
  }
}

installMenus(HUD);
installBuild(HUD);
installShop(HUD);
export { BUILDINGS };
