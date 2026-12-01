// Menu Construire : catalogue avec quantités, accès direct à ce qu'on possède, améliorations rapides.
import { view } from '../native.js';
import { UNLOCK, BUILDINGS, PLOTS, LIFTS, SLOPES, MASSIFS, CATS, DIFF, ECON, lv } from '../config.js';
import { fmtMoney, fmtShort } from '../util.js';
import { sfx } from '../audio.js';
import { COMBOS, CAT_LABEL, starsOf, stepFor, comboGain, combosFor, advise, goldGate } from '../advisor.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CAT_ICON = { service: '🎟️', food: '🍽️', lodging: '🛏️', fun: '🎳', deco: '⛲', all: '✨' };
const CAT_SHORT = { all: 'Tout', service: 'Services', food: 'Restos', lodging: 'Hôtels', fun: 'Loisirs', deco: 'Déco' };
/** « Niv. 5 » si c'est une question de niveau, sinon ce qui manque */
export const lockTag = (need) => { const m = /niveau (\d+)/.exec(need); return m ? `Niv. ${m[1]}` : need; };
const lvl = (n) => (n > 5 ? `★ ${n - 5}` : `Niv. ${n}`);

const METHODS = {
  openBuild() {
    this._nav('build', () => this.openBuild());
    this.sel = null;
    this.bview ||= 'new';
    this.bcat ||= Math.min(view.w, view.h) <= 500 ? 'service' : 'all';
    this._open(`
      <header><span class="ico">🏗️</span><h2>Construire</h2><b class="pill num" data-money></b><button class="close" aria-label="Fermer">✕</button></header>
      <div class="tabs four">${[['village', '🏘️', 'Village'], ['lift', '🚠', 'Remontées'], ['slope', '⛷️', 'Pistes'], ['massif', '🏔️', 'Agrandir']].map(([k, ic, t]) => `<button data-t="${k}"><i>${ic}</i>${t}<em class="num"></em></button>`).join('')}</div>
      <div class="bsub"></div><div class="body"></div>`, 'build');
    this.sheet.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.tab = b.dataset.t; this._fillBuild(); }));
    this._fillBuild();
  },

  /** tout ce que le joueur possède dans un onglet */
  _mine(tab) {
    const g = this.g, S = g.state;
    if (tab === 'village') return PLOTS.filter((p) => S.plots[p.id]).map((p) => g.info('plot', p.id));
    if (tab === 'lift') return Object.keys(S.lifts).map((id) => g.info('lift', id));
    if (tab === 'slope') return Object.keys(S.slopes).map((id) => g.info('slope', id));
    return Object.keys(S.massifs);
  },

  _fillBuild(keep = 0) {
    this.pager.page = keep;
    const g = this.g;
    const tab = this.tab;
    this.sheet.querySelectorAll('.tabs button').forEach((b) => {
      b.classList.toggle('on', b.dataset.t === tab);
      b.querySelector('em').textContent = this._mine(b.dataset.t).length || '';
    });
    const sub = this.sheet.querySelector('.bsub'), body = this.sheet.querySelector('.body');
    sub.innerHTML = '';
    body.innerHTML = '';
    this.live = null;
    this.sheet.dataset.tb = tab !== 'massif' && this.bview === 'mine' ? 'mine' : tab;
    body.classList.toggle('one', tab === 'village' && this.bview === 'new' && this.bcat !== 'all');
    if (tab === 'massif') { this._fillMassifs(); return; }
    const mine = this._mine(tab).filter((i) => i.def.kind !== 'deco');
    const ups = mine.filter((i) => i.upCost != null && i.upCost <= g.state.money).length;
    sub.innerHTML = `<div class="seg big2"><button data-v="new" class="${this.bview === 'new' ? 'on' : ''}">${tab === 'village' ? '🏗️ À construire' : tab === 'lift' ? '➕ Nouvelles' : '✏️ Nouvelles'}</button><button data-v="mine" class="${this.bview === 'mine' ? 'on' : ''}">🔑 ${tab === 'village' ? 'Mes bâtiments' : tab === 'lift' ? 'Mes remontées' : 'Mes pistes'}<b class="num">${mine.length}</b>${ups ? `<u class="num" title="Améliorations possibles">⬆️ ${ups}</u>` : ''}</button></div>${tab === 'village' ? `<div class="cats">${Object.keys(CAT_ICON).map((c) => `<button data-c="${c}" class="${this.bcat === c ? 'on' : ''}">${CAT_ICON[c]}<small>${CAT_SHORT[c]}</small></button>`).join('')}</div>` : ''}`;
    sub.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.bview = b.dataset.v; this._fillBuild(); }));
    sub.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.bcat = b.dataset.c; this._fillBuild(); }));
    if (this.bview === 'mine') this._fillMine(body, mine);
    else if (tab === 'village') this._fillTown(body);
    else this._fillDomain(body, tab);
    this.pager.update();
    // les prix passent au vert dès qu'on a de quoi payer
    let last = -1;
    this.live = () => {
      const m = g.state.money;
      if (Math.abs(m - last) < 1) return;
      last = m;
      body.querySelectorAll('[data-cost]').forEach((e) => e.classList.toggle('no', +e.dataset.cost > m));
    };
    this.live();
  },

  // ────────── ce que je possède ──────────
  /** chiffres clés d'un élément, en une ligne */
  _glance(i) {
    const g = this.g, W = g.world;
    if (i.kind === 'lift') { const l = W.lifts[i.id]; return `${l.servedToday} montées · ${Math.round(l.throughput())}/min${l.closed ? ' · fermée' : ''}`; }
    if (i.kind === 'slope') { const s = W.slopes[i.id]; return `${s.ridesToday || 0} descentes · ${DIFF[i.def.diff].label.toLowerCase()}${s.closed ? ' · fermée' : s.shut > 0 ? ' · avalanche' : ''}`; }
    const f = g.facilities[i.id], d = i.def;
    if (f) return `${f.today.clients} clients${f.today.revenue ? ' · ' + fmtShort(f.today.revenue) : ''}${f.closed ? ' · fermé' : ''}`;
    if (d.kind === 'lodging') return `${g.state.guests[i.id] || 0} / ${g.beds(i.id)} lits · ${fmtShort(g.nightPrice(i.id))} la nuit`;
    if (d.kind === 'parking') return `${g.sim.count} / ${g.capacity()} visiteurs`;
    return `+${lv(d.appeal, i.level)} attractivité`;
  },

  _fillMine(body, list) {
    const g = this.g;
    if (this.tab === 'village' && this.bcat !== 'all') list = list.filter((i) => i.def.cat === this.bcat || (this.bcat === 'food' && i.def.mountain));
    const row = (i) => {
      const c = document.createElement('div');
      c.className = 'bcard mine';
      const dots = i.level > 5 ? `<span class="goldlvl num">★ ${i.level - 5}</span>` : `<span class="lvl">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= i.level ? 'on' : ''}"></i>`).join('')}</span>`;
      c.innerHTML = `<button class="go"><span class="ico">${i.icon}</span><span class="txt"><b>${esc(i.name)}</b>${dots}<p class="num">${esc(this._glance(i))}</p></span></button>${i.upCost != null ? `<button class="price up num" data-cost="${i.upCost}" aria-label="Améliorer ${esc(i.name)}">⬆️<small>${fmtShort(i.upCost)}</small></button>` : '<span class="price done">Max</span>'}`;
      c.querySelector('.go').addEventListener('click', () => { sfx('click'); this.select(i.kind, i.id); });
      c.querySelector('.up')?.addEventListener('click', () => {
        const top = this.pager.page;
        if (g.upgrade(i.kind, i.id)) this._fillBuild(top);
      });
      this._cardHover(c, i.kind, i.id);
      body.append(c);
    };
    const total = list.reduce((a, i) => a + (g.upkeepOf(i.kind, i.id) || 0), 0);
    if (list.length) body.insertAdjacentHTML('beforeend', `<div class="bsum num"><span>${list.length} ${this.tab === 'village' ? 'bâtiment' : this.tab === 'lift' ? 'remontée' : 'piste'}${list.length > 1 ? 's' : ''}</span><span>Entretien ${fmtShort(total)} / jour</span></div>`);
    const groups = this.tab === 'village' ? Object.keys(CATS).map((c) => [CATS[c], list.filter((i) => (i.def.cat || (i.def.mountain ? 'food' : '')) === c)]) : this.tab === 'lift' ? [['', list]] : Object.keys(DIFF).map((d) => [`<i style="color:${DIFF[d].color}">●</i> Pistes ${DIFF[d].label.toLowerCase()}s`, list.filter((i) => i.def.diff === d)]);
    for (const [t, l] of groups) {
      if (!l.length) continue;
      if (t) body.insertAdjacentHTML('beforeend', `<div class="sec">${t}<b class="num">${l.length}</b></div>`);
      l.sort((a, b) => a.name.localeCompare(b.name) || b.level - a.level).forEach(row);
    }
    if (this.tab === 'village' && (this.bcat === 'all' || this.bcat === 'deco')) {
      const by = new Map();
      for (const p of PLOTS) if (g.state.plots[p.id] && BUILDINGS[p.type].kind === 'deco') by.set(p.type, [...(by.get(p.type) || []), p.id]);
      if (by.size) body.insertAdjacentHTML('beforeend', `<div class="sec">${CATS.deco}<b class="num">${[...by.values()].reduce((a, x) => a + x.length, 0)}</b></div>`);
      for (const [type, ids] of by) {
        const d = BUILDINGS[type];
        const c = document.createElement('div');
        c.className = 'bcard';
        c.innerHTML = `<span class="ico">${d.icon}<em class="num">${ids.length}</em></span><span class="txt"><b>${esc(d.name)}</b><p>+${d.appeal[0]} attractivité chacun</p></span>${this._pills(ids.map((id) => ({ id, t: `n° ${ids.indexOf(id) + 1}` })))}`;
        this._bindPills(c, 'plot');
        body.append(c);
      }
    }
    if (!body.querySelector('.bcard')) body.insertAdjacentHTML('beforeend', '<p class="desc center">Rien ici pour l’instant.</p>');
  },

  // ────────── conseils et combos ──────────
  /** ouvre l'endroit concerné ; c'est le joueur qui décide et qui achète */
  _show(act) {
    const g = this.g;
    sfx('click');
    const spot = (find) => {
      const e = [...this.sheet.querySelectorAll('.bcard, .card')].find(find);
      if (!e) return;
      this.pager.update();
      this.pager.show(e);
      e.classList.add('flash1');
    };
    if (act.t === 'place') {
      this.tab = 'village';
      this.bview = 'new';
      this.bcat = BUILDINGS[act.type].cat;
      this.openBuild();
      spot((e) => e.dataset.type === act.type);
    } else if (act.t === 'sel') this.select(act.kind, act.id);
    else if (act.t === 'slope' || act.t === 'lift') { this.tab = act.t; this.bview = 'new'; this.openBuild(); spot((e) => e.classList.contains('hero')); } else if (act.t === 'massif') this.selectMassif(act.id);
    else if (act.t === 'axe') this.axe.start();
    else if (act.t === 'tab') { this.tab = act.tab; this.openBuild(); } else if (act.t === 'price') this.select('plot', g.idsOf('billetterie')[0]);
    else if (act.t === 'talents') this.openTalents();
    else if (act.t === 'stats') this.openStats();
    else if (act.t === 'map') this.openMap();
  },

  openAdvice(at = 'todo') {
    this._nav('advice', () => this.openAdvice(this.atab));
    this.sel = null;
    this.atab = at;
    this._open(`<header><span class="ico">💡</span><h2>Conseils</h2><b class="pill num" data-money>${fmtMoney(this.g.state.money)}</b><button class="close" aria-label="Fermer">✕</button></header>
      <div class="bsub"><div class="seg big2"><button data-a="todo">💡 Idées</button><button data-a="combo">🔗 Combos<b class="num"></b></button></div></div><div class="body"></div>`, 'advice');
    this.sheet.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.atab = b.dataset.a; this._fillAdvice(); }));
    this._fillAdvice();
  },

  _fillAdvice() {
    const g = this.g, S = g.state;
    const body = this.sheet.querySelector('.body');
    body.innerHTML = '';
    body.classList.toggle('cmbv', this.atab === 'combo' && this.wide);
    const n = COMBOS.reduce((a, c) => a + (g.comboStars[c.id] || 0), 0);
    this.sheet.querySelectorAll('[data-a]').forEach((b) => b.classList.toggle('on', b.dataset.a === this.atab));
    this.sheet.querySelector('[data-a=combo] b').textContent = `${n} ★`;
    if (this.atab === 'combo') { this._fillCombos(body); return; }
    const list = advise(g);
    body.insertAdjacentHTML('beforeend', '<p class="desc">Des idées pour progresser. C’est toi qui décides !</p>');
    list.forEach((o, k) => {
      const c = document.createElement('button');
      c.className = 'bcard adv' + (o.ok ? '' : ' poor');
      c.innerHTML = `<span class="ico">${o.icon}<em class="num">${k + 1}</em></span><span class="txt"><b>${esc(o.title)}</b><p>${esc(o.why)}</p>${o.gain ? `<span class="tags num"><span class="tag">📈 ${esc(o.gain)}</span></span>` : ''}</span><span class="see num">${o.cost ? `<b data-cost="${o.cost}">${fmtShort(o.cost)}</b>` : ''}<small>Voir ›</small></span>${o.ok ? '' : `<span class="prog num"><i><i style="width:${Math.min(100, (S.money / o.cost) * 100)}%"></i></i><b>${Math.floor((S.money / o.cost) * 100)} %</b><small>il manque ${fmtShort(o.cost - S.money)}</small></span>`}`;
      c.addEventListener('click', () => this._show(o.act));
      body.append(c);
    });
    // les idées les plus utiles, sans avoir à défiler
    for (let k = list.length; k > 2 && body.scrollHeight > body.clientHeight + 2; k--) body.lastElementChild.remove();
    this._more();
    if (!list.length) body.insertAdjacentHTML('beforeend', '<p class="desc center">Tout va bien ! Continue à gagner de l’argent.</p>');
    let last = -1, t0 = Date.now();
    const sig = () => advise(g).map((o) => o.key + o.ok).join();
    const cur = sig();
    this.live = () => {
      const m = S.money;
      if (Math.abs(m - last) >= 1) { last = m; body.querySelectorAll('[data-cost]').forEach((x) => x.classList.toggle('no', +x.dataset.cost > m)); }
      // les idées se mettent à jour toutes seules, sans bouger sous le doigt
      if (Date.now() - t0 > 6000) { t0 = Date.now(); if (!this.pager.page && sig() !== cur) this._fillAdvice(); }
    };
    this.live();
  },

  _fillCombos(body) {
    const g = this.g, S = g.state;
    const act = Object.entries(g.comboMul).filter(([, v]) => v > 0);
    const tot = Object.values(S.sg || {}).reduce((a, x) => a + x, 0);
    let last = -1;
    this.live = null;
    const order = [...COMBOS].map((c) => {
      const st = g.comboStars[c.id] ?? starsOf(g, c);
      const need = Math.min(2, st);
      const k = c.parts.reduce((a, p) => a + Math.min(1, p.val(g) / p.need[need]), 0) / c.parts.length;
      return { c, st, k: st >= 3 ? -1 : k };
    }).sort((a, b) => (a.st >= 3) - (b.st >= 3) || (b.c.id === 'monde') - (a.c.id === 'monde') || b.k - a.k || b.st - a.st);
    const cats = (c) => c.cats.map((x) => CAT_LABEL[x]).join(', ').replace(/, ([^,]*)$/, ' et $1');
    const card = ({ c, st }) => {
      const e = document.createElement('div');
      e.className = 'bcard combo' + (c.id === 'monde' ? ' sig' : '') + (st ? ' on' : '') + (st >= 3 ? ' max' : '');
      e.dataset.combo = c.id;
      const lvlN = Math.min(2, st);
      const eur = comboGain(g, c);
      const parts = c.parts.map((p, k) => {
        const v = p.val(g), need = p.need[lvlN], ok = v >= need, stp = ok || st >= 3 ? null : stepFor(g, p);
        return `<div class="part${ok ? ' ok' : ''}"><span>${p.icon}</span><div><b>${esc(p.label)}</b><i><i style="width:${Math.min(100, (v / need) * 100)}%"></i></i></div><em class="num">${Math.min(v, need)} / ${need}</em>${stp ? `<button class="num" data-p="${k}"><span>${esc(stp.label.length > 20 ? stp.label.slice(0, 19) + '…' : stp.label)}</span>${stp.cost && stp.cost < Infinity ? `<small data-cost="${stp.cost}">${fmtShort(stp.cost)}</small>` : stp.hint ? `<small>${esc(stp.hint)}</small>` : ''}</button>` : ok ? '<u>✔</u>' : ''}</div>`;
      }).join('');
      e.innerHTML = `<span class="ico">${c.icon}</span><span class="txt"><b>${esc(c.name)} <span class="stars">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span></b><p>${st ? `<strong>+${c.pct * st} % ${cats(c)}</strong>${S.sg?.[c.id] >= 1 ? ` · ${fmtShort(S.sg[c.id])} gagnés` : ''}` : esc(c.tip)}</p>${st < 3 ? `<span class="tags num"><span class="tag">${'★'.repeat(st + 1)} : +${c.pct * (st + 1)} % ${cats(c)}${eur >= 2 ? ` ≈ +${fmtShort(eur)} / jour` : ''}</span></span>` : '<span class="tags"><span class="tag">🏆 Combo au maximum</span></span>'}</span>${st < 3 ? `<div class="parts">${parts}</div>` : ''}`;
      e.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { const stp = stepFor(g, c.parts[+b.dataset.p]); if (stp) this._show(stp.act); }));
      return e;
    };
    if (this.wide) {
      // écran large : toutes les tuiles d'un côté, le combo choisi de l'autre
      body.innerHTML = '<div class="pgside cmbd"></div><div class="pgroot cmbs"></div>';
      const [side, list] = body.children;
      const mine = () => { const e = document.createElement('div'); e.className = 'bcard combo cmine'; e.innerHTML = `<span class="ico">🎁</span><span class="txt"><b>Tes bonus</b><p>${act.length ? (tot >= 1 ? `<strong>${fmtMoney(tot)} gagnés grâce aux combos</strong>` : 'Actifs en permanence') : 'Associe les bons éléments pour gagner des bonus permanents.'}</p></span>${act.length ? `<div class="cbon num">${act.sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span>${CAT_LABEL[k]}<b>+${Math.round(v * 100)} %</b></span>`).join('')}</div>` : ''}`; return e; };
      const show = (id) => {
        this.comboSel = id;
        const o = order.find((x) => x.c.id === id);
        side.style.zoom = '';
        side.replaceChildren(o ? card(o) : mine());
        list.querySelectorAll('.ctile').forEach((t) => t.classList.toggle('sel', t.dataset.combo === id));
        last = -1;
        this.live?.();
      };
      const tile = (id, icon, name, cls, sub, w) => {
        const t = document.createElement('button');
        t.className = 'ctile ' + cls;
        t.dataset.combo = id;
        t.innerHTML = `<span>${icon}</span><b>${esc(name)}</b><em>${sub}</em>${w === null ? '' : `<i><i style="width:${w}%"></i></i>`}`;
        t.addEventListener('click', () => { sfx('click'); show(id); this.pager?.update(); });
        list.append(t);
      };
      tile('_', '🎁', 'Tes bonus', 'cmine', `${act.length} actif${act.length > 1 ? 's' : ''}`, null);
      for (const { c, st, k } of order) tile(c.id, c.icon, c.name, (st ? 'on' : '') + (st >= 3 ? ' max' : ''), `<span class="stars">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span>`, st >= 3 ? null : Math.round(Math.min(1, k) * 100));
      show(this.comboSel === '_' || order.some((x) => x.c.id === this.comboSel) ? this.comboSel : order[0].c.id);
    } else {
      body.insertAdjacentHTML('beforeend', `<div class="cmb-sum num">${act.length ? act.map(([k, v]) => `<span>${CAT_LABEL[k]} <b>+${Math.round(v * 100)} %</b></span>`).join('') : '<span>Associe les bons éléments pour gagner des bonus permanents</span>'}${tot >= 1 ? `<u>💰 ${fmtMoney(tot)} gagnés grâce aux combos</u>` : ''}</div>`);
      for (const o of order) body.append(card(o));
    }
    this.live = () => { const m = S.money; if (Math.abs(m - last) < 1) return; last = m; body.querySelectorAll('[data-cost]').forEach((x) => x.classList.toggle('no', +x.dataset.cost > m)); };
    this.live();
  },

  // ────────── fiche d'un élément : actions en haut, détails en bas ──────────
  select(kind, id, stay = false) {
    if (kind === 'massif') { this.selectMassif(id); return; }
    this._nav(kind + ':' + id, () => this.select(kind, id));
    const g = this.g, W = g.world, S = g.state;
    const i = g.info(kind, id);
    this.sel = { kind, id };
    const d = i.def;
    const lvlHtml = i.level > 5 ? `<em class="goldlvl num">★ Niveau d’or ${i.level - 5}</em>` : [1, 2, 3, 4, 5].map((k) => `<i class="${k <= i.level ? 'on' : ''}"></i>`).join('');
    let h = `<header><span class="ico">${i.icon}</span><h2>${esc(i.name)}${i.level ? `<div class="lvl" role="img" aria-label="Niveau ${i.level}">${lvlHtml}</div>` : ''}</h2><b class="pill num" data-money>${fmtMoney(S.money)}</b><button class="close" aria-label="Fermer">✕</button></header><div class="body fiche">`;
    const type = kind === 'plot' ? W.plots[id].type : null;
    const isDeco = d.kind === 'deco';
    const free = kind === 'plot' && !W.plots[id].plot.mountain;
    const links = kind === 'plot' ? COMBOS.filter((c) => c.parts.some((p) => p.kind === 'b' && p.types.includes(type))) : [];
    if (!i.level) {
      const rows = [];
      if (kind === 'lift') {
        const x = W.lifts[id];
        rows.push(['Débit', `${Math.round(x.throughput(1))} skieurs/min`], ['Longueur', `${Math.round(x.up.length * 6)} m`], ['Dénivelé', `${Math.round((x.top.y - x.base.y) * 5)} m`], ['Pistes desservies', d.slopes.map((s) => SLOPES[s].name).join(', ')]);
      }
      if (d.slots) rows.push(['Places', lv(d.slots, 1)]);
      if (d.capacity) rows.push([d.kind === 'lodging' ? 'Lits' : 'Visiteurs en plus', '+' + lv(d.capacity, 1)]);
      if (d.price) rows.push(['Prix', fmtMoney(lv(d.price, 1))]);
      rows.push(['Attractivité', '+' + (kind === 'slope' ? d.appealV ?? DIFF[d.diff].appeal : lv(d.appeal, 1))], ['Entretien / jour', fmtMoney(kind === 'slope' ? 8 * ECON.mult : lv(d.upkeep, 1))]);
      const blocked = kind === 'plot' && W.plots[id].blocked;
      h += i.reqOk && blocked ? `<button class="big num${S.money >= g.typeInfo(type).cost ? '' : ' no'}" id="s-place">📍 Choisir l’endroit · ${fmtMoney(g.typeInfo(type).cost)}</button>` : i.reqOk ? `<button class="big num" id="s-buy"></button>${free ? '<div class="acts"><button id="s-place"><i>📍</i>Choisir un autre endroit</button></div>' : ''}` : `<button class="big no">🔒 Nécessite : ${esc(i.need)}</button>`;
      h += `<p class="desc lead">${esc(i.desc)}</p>${this._links(links)}<div class="box">${rows.map(([a, b]) => `<div class="kv"><span>${a}</span><b class="num">${esc(b)}</b></div>`).join('')}</div>`;
    } else {
      h += '<section data-tab="⚡ Gérer"><div class="grid num" id="s-live"></div>';
      if (kind === 'plot' && d.kind === 'ticket') h += '<div class="stepper"><button id="p-" aria-label="Baisser le prix">−</button><div class="v num"><b id="p-v"></b><small id="p-h"></small></div><button id="p+" aria-label="Augmenter le prix">+</button></div>';
      const gate = i.upCost != null ? goldGate(g, i.level) : 0;
      if (i.upCost != null) h += gate ? `<button class="big no">🔒 Niveau d’or : station niveau ${gate}</button>` : `<button class="big num up2" id="s-up"><span></span><small>${g.upgradeLines(kind, id).slice(0, 3).map(([a, b, c]) => `${a} ${esc(b)} → <b>${esc(c)}</b>`).join(' · ')}</small></button>`;
      else if (!isDeco) h += '<button class="big alt">🏆 Niveau maximum</button>';
      // actions rapides
      const opts = isDeco ? [] : this._options(kind, id);
      const st = opts.find((o) => o.k === 'closed');
      const why = g.sellBlock(kind, id);
      const A = [];
      if (kind === 'slope') A.push('<button id="s-ski" class="hi"><i>🎮</i>Skier</button>');
      if (kind === 'lift') A.push('<button id="s-draw" class="hi"><i>✏️</i>Tracer</button>');
      if (st) A.push('<button id="s-state"></button>');
      if (free) A.push('<button id="s-move"><i>📍</i>Déplacer</button>');
      A.push(why ? `<button id="s-nosell" class="off"><i>🔒</i>Vendre</button>` : `<button id="s-del" class="sell"><i>💸</i>Vendre<small class="num">+${fmtShort(g.sellValue(kind, id))}</small></button>`);
      h += `<div class="acts">${A.join('')}</div>`;
      // sécurité : toujours en vue, juste sous les actions
      if (kind === 'slope' && this.hazards?.exposed(W.slopes[id])) h += '<div class="riskrow"><span>❄️ Avalanche <b class="num" id="f-risk"></b><i class="meter wide risk"><i id="f-riskm"></i></i></span><button class="big warn num" id="f-purge"></button></div>';
      const seg = opts.filter((o) => o.k !== 'closed');
      h += seg.map((o) => `<div class="optrow"><span>${o.label}<small></small></span><div class="seg" data-k="${o.k}">${o.v.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('')}</div></div>`).join('');
      // détails
      h += `${this._links(links)}</section>`;
      h += `${isDeco ? '' : '<section data-tab="📊 Rendement"><div id="f-chart"></div><div class="box cells" id="f-yield"></div></section>'}<section data-tab="ℹ️ Infos">`;
      if (i.upCost != null) h += `<div class="sec">⬆️ ${i.level >= 5 ? `Niveau d’or ${i.level - 4}` : `Niveau ${i.level + 1}`}</div><div class="box">${g.upgradeLines(kind, id).map(([a, b, c]) => `<div class="kv"><span>${a}</span><b class="num">${esc(b)} <span class="up">→ ${esc(c)}</span></b></div>`).join('')}${this._payback(kind, id, i)}</div>`;
      h += `<p class="desc">${esc(i.desc)}</p></section>`;
    }
    this._open(h + '</div>', 'info');
    const q = (x) => this.sheet.querySelector(x);
    const on = (x, fn) => q(x)?.addEventListener('click', () => { sfx('click'); fn(); });
    if (!i.level) {
      if (kind === 'slope') W.slopes[id].showGhost(true);
      if (kind === 'lift') { W.lifts[id].showGhost(true); for (const s of LIFTS[id].slopes) if (SLOPES[s].bundled) W.slopes[s].showGhost(true); }
      if (kind === 'plot') W.plots[id].showGhost(true);
    }
    const buy = q('#s-buy'), up = q('#s-up'), del = q('#s-del'), state = q('#s-state');
    buy?.addEventListener('click', () => g.buy(kind, id));
    up?.addEventListener('click', () => g.upgrade(kind, id));
    on('#s-ski', () => this.ski.start(id));
    on('#s-draw', () => this.draw.startSlope(id));
    on('#s-move', () => this.place.start(type, id));
    on('#s-place', () => { const e = W.plots[id]; this.place.start(e.type, null, { x: e.pos.x, z: e.pos.z, rot: e.rot }); });
    on('#s-nosell', () => this.toast(g.sellBlock(kind, id) || 'Vente impossible', '🔒', 'bad'));
    del?.addEventListener('click', () => {
      if (!del.dataset.ok) { sfx('click'); del.dataset.ok = 1; del.classList.add('sure'); del.innerHTML = `<i>⚠️</i>Confirmer<small class="num">+${fmtShort(g.sellValue(kind, id))}</small>`; return; }
      if (g.sell(kind, id)) this.goBack();
    });
    const paintState = () => { const c = !!g.opt(kind, id).closed; state.className = c ? 'closed' : 'open'; state.innerHTML = `<i>${c ? '🔴' : '🟢'}</i>${c ? 'Fermé' : 'Ouvert'}`; };
    if (state) { paintState(); state.addEventListener('click', () => { sfx('click'); g.setOpt(kind, id, 'closed', g.opt(kind, id).closed ? 0 : 1); paintState(); this.live?.(); }); }
    this._bindLinks();
    const fiche = i.level && !isDeco ? this._bindFiche(kind, id) : null;
    const pm = q('#p-');
    if (pm) {
      const step = (k) => { sfx('click'); g.setTicketPrice(S.ticketPrice + k * Math.max(1, Math.round(g.fairPrice() / 60))); this.live(); };
      this._hold(pm, () => step(-1));
      this._hold(q('#p\\+'), () => step(1));
    }
    this.live = () => {
      fiche?.();
      if (buy) { buy.className = 'big num' + (S.money >= i.cost ? '' : ' no'); buy.textContent = i.cost ? `Construire · ${fmtMoney(i.cost)}` : 'Ouvrir gratuitement'; }
      if (up) { up.classList.toggle('no', S.money < i.upCost); up.firstElementChild.textContent = S.money >= i.upCost ? `⬆️ Améliorer · ${fmtMoney(i.upCost)}` : `Améliorer · ${fmtMoney(i.upCost)} (manque ${fmtShort(i.upCost - S.money)})`; }
      const live = q('#s-live');
      if (live) live.innerHTML = this._liveCells(kind, id, i).map(([a, b]) => `<div><b>${b}</b><small>${a}</small></div>`).join('');
      const pv = q('#p-v');
      if (pv) {
        pv.textContent = fmtMoney(S.ticketPrice);
        const r = S.ticketPrice / g.fairPrice(), x = q('#p-h');
        x.textContent = r < 0.75 ? 'Très bon marché : la foule arrive' : r < 0.98 ? 'Prix attractif' : r < 1.12 ? 'Prix juste' : r < 1.35 ? 'Un peu cher' : 'Trop cher, on fuit !';
        x.className = r < 1.12 ? 'good' : r < 1.35 ? 'meh' : 'badc';
      }
    };
    this.live();
    this._fitTab();
    if (!stay && !(kind === 'plot' && W.plots[id].blocked)) this._focus(kind, id);
  },

  /** combos dont fait partie un bâtiment */
  _links(list) {
    const g = this.g;
    return list.length ? `<div class="links">${list.map((c) => { const st = g.comboStars[c.id] || 0; return `<button data-combo="${c.id}">${c.icon} ${esc(c.name)} <span class="stars">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span></button>`; }).join('')}</div>` : '';
  },
  _bindLinks() {
    this.sheet.querySelectorAll('.links [data-combo]').forEach((b) => b.addEventListener('click', () => {
      sfx('click');
      this.openAdvice('combo');
      const e = this.sheet.querySelector(`.combo[data-combo="${b.dataset.combo}"]`);
      if (e) { this.pager.update(); this.pager.show(e); e.classList.add('flash1'); }
    }));
  },

  // ────────── pastilles d'accès ──────────
  _pills(list) {
    return `<div class="own">${list.slice(0, 12).map((x) => `<button data-own="${x.id}" class="num${x.up ? ' up' : ''}">${x.t}${x.s ? `<u>${x.s}</u>` : ''}${x.up ? '<i>⬆️</i>' : ''}</button>`).join('')}${list.length > 12 ? `<span>+${list.length - 12}</span>` : ''}</div>`;
  },
  _bindPills(c, kind) {
    c.querySelectorAll('[data-own]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); sfx('click'); this.select(kind, b.dataset.own); }));
  },

  // ────────── catalogue de la ville ──────────
  _fillTown(body) {
    const g = this.g, S = g.state;
    const cats = this.bcat === 'all' ? Object.keys(CATS) : [this.bcat];
    const hot = new Set(advise(g).filter((o) => o.act.t === 'place').map((o) => o.act.type));
    for (const cat of cats) {
      // conseillés, puis ce qu'on n'a pas, puis le reste ; ce qui est complet passe en bas
      const rank = (i) => (i.def.own && !i.full ? -1 : !i.reqOk ? 5 : i.full ? 4 : hot.has(i.type) ? 0 : !i.count ? 1 : 2);
      const types = Object.keys(BUILDINGS).filter((t) => BUILDINGS[t].cat === cat).map((t) => g.typeInfo(t)).sort((a, b) => rank(a) - rank(b) || (a.reqOk ? 0 : a.unlock - b.unlock) || a.cost - b.cost);
      // on montre les deux prochains déblocages, les autres restent à découvrir
      const lock = types.filter((i) => !i.reqOk && !i.def.own), hide = new Set(lock.slice(2).map((i) => i.type));
      const have = types.reduce((a, i) => a + i.count, 0);
      body.insertAdjacentHTML('beforeend', `<div class="sec">${CATS[cat]}${have ? `<b class="num">${have}</b>` : ''}</div>`);
      for (const i of types) {
        if (hide.has(i.type)) continue;
        const need = i.need;
        const ids = g.idsOf(i.type);
        const d = i.def;
        const c = document.createElement('div');
        c.dataset.type = i.type;
        c.className = 'bcard' + (i.reqOk ? '' : ' locked') + (i.full ? ' full' : i.count ? ' has' : '') + (hot.has(i.type) ? ' hot' : '') + (d.own ? ' sig' : '');
        const link = i.reqOk && !i.full ? combosFor(g, i.type)[0] : null;
        const tags = [`💖 +${d.appeal[0]}`, d.capacity && `${d.kind === 'lodging' ? '🛏️' : '🅿️'} ${d.capacity[0]}`, d.slots && `👥 ${d.slots[0]}`, d.price && `💶 ${fmtShort(d.price[0])}`].filter(Boolean);
        c.innerHTML = `<span class="ico">${i.icon}${i.count ? `<em class="num">${i.count}</em>` : ''}</span>
          <span class="txt"><b>${esc(i.name)}${d.own ? '<em class="adv uni">✨ Unique</em>' : hot.has(i.type) ? '<em class="adv">🎯 Conseillé</em>' : ''}</b><p>${esc(i.reqOk ? i.desc : '🔒 Nécessite : ' + need)}</p>${i.reqOk ? `<span class="tags num">${tags.map((t) => `<span class="tag">${t}</span>`).join('')}${link ? `<span class="tag lk">🔗<u> ${esc(link.name)}</u></span>` : ''}</span>` : ''}</span>
          ${i.full ? '<span class="price done">Complet</span>' : i.reqOk ? `<button class="price num" data-cost="${i.cost}">${i.count ? '＋ ' : ''}${i.cost ? fmtShort(i.cost) : 'Gratuit'}<small>${i.count ? 'Un de plus' : 'Construire'}</small></button>` : `<span class="price no lk">🔒<small>${esc(lockTag(need))}</small></span>`}
          ${i.reqOk ? `<div class="prog num"><i><i style="width:${Math.min(100, (i.count / i.limit.n) * 100)}%"></i></i><b>${i.count} / ${i.limit.n}</b><small>${i.full ? (i.limit.next ? '🔓 +1 avec ' + esc(i.limit.next) : 'Maximum atteint') : i.limit.n < i.limit.max && i.limit.next ? 'jusqu’à ' + i.limit.max : ''}</small></div>` : ''}
          ${ids.length ? this._pills(ids.map((id, k) => { const n = g.info('plot', id), f = g.facilities[id]; return d.kind === 'deco' ? { id, t: `n° ${k + 1}` } : { id, t: lvl(n.level), s: f?.today.revenue ? fmtShort(f.today.revenue) : '', up: n.upCost != null && n.upCost <= S.money }; })) : ''}`;
        this._bindPills(c, 'plot');
        const buy = () => {
          if (!i.reqOk) { sfx('error'); this.toast('Nécessite : ' + need, '🔒', 'bad'); return; }
          if (i.full) { sfx('error'); this.toast(i.limit.next ? `Un de plus avec ${i.limit.next}` : 'Maximum atteint', '🚧', 'bad'); return; }
          const cost = g.typeInfo(i.type).cost;
          if (S.money < cost) { sfx('error'); this.toast(`Il manque ${fmtMoney(cost - S.money)}`, '💰', 'bad'); return; }
          sfx('click');
          const l = i.lot, e = l && g.world.plots[l.id];
          this.place.start(i.type, null, e ? { x: e.pos.x, z: e.pos.z, rot: e.rot } : null);
        };
        c.querySelector('button.price')?.addEventListener('click', buy);
        // toucher la carte : ouvrir ce qu'on a déjà, sinon construire
        c.querySelector('.txt').addEventListener('click', () => { if (ids.length === 1) { sfx('click'); this.select('plot', ids[0]); } else if (ids.length) { sfx('click'); this.bview = 'mine'; this.bcat = cat; this._fillBuild(); } else buy(); });
        body.append(c);
      }
    }
    const more = cats.reduce((a, c) => a + Math.max(0, Object.keys(BUILDINGS).filter((t) => BUILDINGS[t].cat === c && g.typeInfo(t).need).length - 2), 0);
    if (more) {
      const L = cats.flatMap((c) => Object.keys(BUILDINGS).filter((t) => BUILDINGS[t].cat === c).map((t) => g.typeInfo(t)).filter((i) => i.need).sort((a, b) => a.unlock - b.unlock).slice(2)).sort((a, b) => a.unlock - b.unlock);
      body.insertAdjacentHTML('beforeend', `<div class="sec">🔒 À débloquer<b class="num">${L.length}</b></div><div class="locks num">${L.map((i) => `<span><em>${esc(lockTag(i.need))}</em>${i.icon} ${esc(i.name)}</span>`).join('')}</div>`);
    }
    if (this.bcat === 'all' || this.bcat === 'food') {
      const mtn = PLOTS.filter((p) => p.mountain);
      if (mtn.length) body.insertAdjacentHTML('beforeend', '<div class="sec">🏔️ En altitude</div>');
      for (const p of mtn) this._unique(body, g.info('plot', p.id));
    }
  },

  /** élément à exemplaire unique (remontée, piste ou restaurant prévus) */
  _unique(body, i) {
    const g = this.g;
    const need = i.need;
    let tags = i.level ? '' : `<span class="tag">💖 +${i.kind === 'slope' ? DIFF[i.def.diff].appeal : lv(i.def.appeal, 1)}</span>`;
    if (i.kind === 'lift' && !i.level) {
      const inc = i.def.slopes.filter((s) => SLOPES[s].bundled).map((s) => SLOPES[s].name);
      if (inc.length) tags += `<span class="tag">🎁 ${esc(inc.join(', '))}</span>`;
    }
    const c = document.createElement('div');
    c.className = 'bcard' + (i.level ? ' has' : i.reqOk ? '' : ' locked');
    c.innerHTML = `<button class="go"><span class="ico">${i.icon}</span><span class="txt"><b>${esc(i.name)}</b><p class="num">${esc(i.level ? this._glance(i) : i.reqOk ? i.desc : '🔒 Nécessite : ' + need)}</p>${i.reqOk ? `<span class="tags num">${tags}</span>` : ''}</span></button>${i.level ? `<span class="price done num">${lvl(i.level)}</span>` : i.reqOk ? `<button class="price num" data-cost="${i.cost}">${i.cost ? fmtShort(i.cost) : 'Gratuit'}<small>Voir</small></button>` : `<span class="price no lk">🔒<small>${esc(lockTag(need))}</small></span>`}`;
    c.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.select(i.kind, i.id); }));
    this._cardHover(c, i.kind, i.id);
    body.append(c);
  },

  // ────────── remontées et pistes ──────────
  _fillDomain(body, tab) {
    const g = this.g;
    const sl = tab === 'slope';
    const n = g.customCount(sl ? 'slopes' : 'lifts'), max = sl ? g.maxSlopes() : g.maxLifts();
    const hero = document.createElement('button');
    const open = g.can('draw');
    hero.className = 'card hero' + (open ? '' : ' locked');
    hero.innerHTML = `<span class="ico">✏️</span><span class="txt"><b>${sl ? 'Trace ta propre piste' : 'Installe ta remontée'}</b><p>${sl ? 'Au doigt, d’un sommet vers le village, une piste ou un autre sommet.' : 'Depuis le village, un sommet ou le bord d’une piste.'}</p><span class="tags num"><span class="tag">${n} / ${max} ${sl ? 'tracées' : 'installées'}</span></span></span><span class="price${open ? '' : ' no'}">${open ? 'GO' : `🔒 Niv. ${UNLOCK.tool.draw}`}</span>`;
    hero.addEventListener('click', () => { sfx('click'); if (sl) this.draw.startSlope(); else this.draw.startLift(); });
    body.append(hero);
    const all = Object.keys(sl ? SLOPES : LIFTS).map((id) => g.info(sl ? 'slope' : 'lift', id)).filter((i) => !i.level && !(sl && i.def.bundled)).sort((a, b) => b.reqOk - a.reqOk || a.cost - b.cost);
    if (all.length) body.insertAdjacentHTML('beforeend', `<div class="sec">${sl ? '⛷️ Pistes prévues' : '🚠 Remontées prévues'}<b class="num">${all.length}</b></div>`);
    for (const i of all) this._unique(body, i);
    if (!all.length) body.insertAdjacentHTML('beforeend', `<p class="desc center">${sl ? 'Toutes les pistes prévues sont ouvertes. Trace les tiennes !' : 'Toutes les remontées prévues sont construites. Installe les tiennes !'}</p>`);
  },
};

export function installBuild(HUD) { Object.assign(HUD.prototype, METHODS); }
