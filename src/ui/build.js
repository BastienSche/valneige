// Menu Construire : catalogue avec quantités, accès direct à ce qu'on possède, améliorations rapides.
import { BUILDINGS, PLOTS, LIFTS, SLOPES, MASSIFS, CATS, DIFF, lv } from '../config.js';
import { fmtMoney, fmtShort } from '../util.js';
import { sfx } from '../audio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CAT_ICON = { all: '✨', service: '🎟️', food: '🍽️', lodging: '🛏️', fun: '🎳', deco: '⛲' };
const CAT_SHORT = { all: 'Tout', service: 'Services', food: 'Restos', lodging: 'Hôtels', fun: 'Loisirs', deco: 'Déco' };
const lvl = (n) => (n > 5 ? `★ ${n - 5}` : `Niv. ${n}`);

const METHODS = {
  openBuild() {
    this._nav('build', () => this.openBuild());
    this.sel = null;
    this.bview ||= 'new';
    this.bcat ||= 'all';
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
    return [...Object.keys(S.massifs), ...Object.keys(S.districts)];
  },

  _fillBuild(keep = 0) {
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
    if (tab === 'massif') { this._fillMassifs(); return; }
    const mine = this._mine(tab).filter((i) => i.def.kind !== 'deco');
    const ups = mine.filter((i) => i.upCost != null && i.upCost <= g.state.money).length;
    sub.innerHTML = `<div class="seg big2"><button data-v="new" class="${this.bview === 'new' ? 'on' : ''}">${tab === 'village' ? '🏗️ À construire' : tab === 'lift' ? '➕ Nouvelles' : '✏️ Nouvelles'}</button><button data-v="mine" class="${this.bview === 'mine' ? 'on' : ''}">🔑 ${tab === 'village' ? 'Mes bâtiments' : tab === 'lift' ? 'Mes remontées' : 'Mes pistes'}<b class="num">${mine.length}</b>${ups ? `<u class="num" title="Améliorations possibles">⬆️ ${ups}</u>` : ''}</button></div>${tab === 'village' ? `<div class="cats">${Object.keys(CAT_ICON).map((c) => `<button data-c="${c}" class="${this.bcat === c ? 'on' : ''}">${CAT_ICON[c]}<small>${CAT_SHORT[c]}</small></button>`).join('')}</div>` : ''}`;
    sub.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.bview = b.dataset.v; this._fillBuild(); }));
    sub.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.bcat = b.dataset.c; this._fillBuild(); }));
    if (this.bview === 'mine') this._fillMine(body, mine);
    else if (tab === 'village') this._fillTown(body);
    else this._fillDomain(body, tab);
    if (keep) body.scrollTop = keep;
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
        const top = body.scrollTop;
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
    for (const cat of cats) {
      const types = Object.keys(BUILDINGS).filter((t) => BUILDINGS[t].cat === cat).map((t) => g.typeInfo(t)).sort((a, b) => b.reqOk - a.reqOk || a.cost - b.cost);
      const have = types.reduce((a, i) => a + i.count, 0);
      body.insertAdjacentHTML('beforeend', `<div class="sec">${CATS[cat]}${have ? `<b class="num">${have}</b>` : ''}</div>`);
      for (const i of types) {
        const need = i.reqOk ? '' : LIFTS[i.req.lift]?.name || '';
        const ids = g.idsOf(i.type);
        const d = i.def;
        const c = document.createElement('div');
        c.className = 'bcard' + (i.reqOk ? '' : ' locked') + (i.count ? ' has' : '');
        const tags = [`💖 +${d.appeal[0]}`, d.capacity && `${d.kind === 'lodging' ? '🛏️' : '🅿️'} ${d.capacity[0]}`, d.slots && `👥 ${d.slots[0]}`, d.price && `💶 ${fmtShort(d.price[0])}`].filter(Boolean);
        c.innerHTML = `<span class="ico">${i.icon}${i.count ? `<em class="num">${i.count}</em>` : ''}</span>
          <span class="txt"><b>${esc(i.name)}</b><p>${esc(i.reqOk ? i.desc : '🔒 Nécessite : ' + need)}</p>${i.reqOk ? `<span class="tags num">${tags.map((t) => `<span class="tag">${t}</span>`).join('')}</span>` : ''}</span>
          ${i.reqOk ? `<button class="price num" data-cost="${i.cost}">${i.count ? '＋ ' : ''}${i.cost ? fmtShort(i.cost) : 'Gratuit'}<small>${i.count ? 'Un de plus' : 'Construire'}</small></button>` : '<span class="price no">🔒</span>'}
          ${ids.length ? this._pills(ids.map((id, k) => { const n = g.info('plot', id), f = g.facilities[id]; return d.kind === 'deco' ? { id, t: `n° ${k + 1}` } : { id, t: lvl(n.level), s: f?.today.revenue ? fmtShort(f.today.revenue) : '', up: n.upCost != null && n.upCost <= S.money }; })) : ''}`;
        this._bindPills(c, 'plot');
        const buy = () => {
          if (!i.reqOk) { sfx('error'); this.toast('Nécessite : ' + need, '🔒', 'bad'); return; }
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
    if (this.bcat === 'all' || this.bcat === 'food') {
      const mtn = PLOTS.filter((p) => p.mountain);
      if (mtn.length) body.insertAdjacentHTML('beforeend', '<div class="sec">🏔️ En altitude</div>');
      for (const p of mtn) this._unique(body, g.info('plot', p.id));
    }
  },

  /** élément à exemplaire unique (remontée, piste ou restaurant prévus) */
  _unique(body, i) {
    const g = this.g;
    const need = i.reqOk ? '' : LIFTS[i.req.lift]?.name || MASSIFS[i.req.massif]?.name || '';
    let tags = i.level ? '' : `<span class="tag">💖 +${i.kind === 'slope' ? DIFF[i.def.diff].appeal : lv(i.def.appeal, 1)}</span>`;
    if (i.kind === 'lift' && !i.level) {
      const inc = i.def.slopes.filter((s) => SLOPES[s].bundled).map((s) => SLOPES[s].name);
      if (inc.length) tags += `<span class="tag">🎁 ${esc(inc.join(', '))}</span>`;
    }
    const c = document.createElement('div');
    c.className = 'bcard' + (i.level ? ' has' : i.reqOk ? '' : ' locked');
    c.innerHTML = `<button class="go"><span class="ico">${i.icon}</span><span class="txt"><b>${esc(i.name)}</b><p class="num">${esc(i.level ? this._glance(i) : i.reqOk ? i.desc : '🔒 Nécessite : ' + need)}</p>${i.reqOk ? `<span class="tags num">${tags}</span>` : ''}</span></button>${i.level ? `<span class="price done num">${lvl(i.level)}</span>` : i.reqOk ? `<button class="price num" data-cost="${i.cost}">${i.cost ? fmtShort(i.cost) : 'Gratuit'}<small>Voir</small></button>` : '<span class="price no">🔒</span>'}`;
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
    hero.className = 'card hero';
    hero.innerHTML = `<span class="ico">✏️</span><span class="txt"><b>${sl ? 'Trace ta propre piste' : 'Installe ta remontée'}</b><p>${sl ? 'Au doigt, d’un sommet vers le village, une piste ou un autre sommet.' : 'Depuis le village, un sommet ou le bord d’une piste.'}</p><span class="tags num"><span class="tag">${n} / ${max} ${sl ? 'tracées' : 'installées'}</span></span></span><span class="price">GO</span>`;
    hero.addEventListener('click', () => { sfx('click'); if (sl) this.draw.startSlope(); else this.draw.startLift(); });
    body.append(hero);
    const all = Object.keys(sl ? SLOPES : LIFTS).map((id) => g.info(sl ? 'slope' : 'lift', id)).filter((i) => !i.level && !(sl && i.def.bundled)).sort((a, b) => b.reqOk - a.reqOk || a.cost - b.cost);
    if (all.length) body.insertAdjacentHTML('beforeend', `<div class="sec">${sl ? '⛷️ Pistes prévues' : '🚠 Remontées prévues'}<b class="num">${all.length}</b></div>`);
    for (const i of all) this._unique(body, i);
    if (!all.length) body.insertAdjacentHTML('beforeend', `<p class="desc center">${sl ? 'Toutes les pistes prévues sont ouvertes. Trace les tiennes !' : 'Toutes les remontées prévues sont construites. Installe les tiennes !'}</p>`);
  },
};

export function installBuild(HUD) { Object.assign(HUD.prototype, METHODS); }
