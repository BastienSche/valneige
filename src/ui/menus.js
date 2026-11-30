// Menus complémentaires du HUD : fiches détaillées, options, carte du monde, talents, publicité, défis, terrain et décor.
import * as THREE from 'three';
import { SLOPES, LIFTS, MASSIFS, BUILDINGS, PLOTS, CATS, DISTRICTS, DIFF, ECON, THEME, gx, lv, diffOf, xpFor } from '../config.js';
import { STATIONS, ORDER } from '../stations.js';
import { meta, saveMeta, TALENTS, talent, talentCost, buyTalent } from '../meta.js';
import { CAMPAIGNS, questDef } from '../progress.js';
import { heightAt, slopeAt, normalAt } from '../world/terrain.js';
import { fmtMoney, clamp } from '../util.js';
import { sfx } from '../audio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CLOSE = '<button class="close" aria-label="Fermer">✕</button>';
const kv = (a, b, cls = '') => `<div class="kv"><span>${a}</span><b class="num ${cls}">${esc(b)}</b></div>`;
const stars = (n) => `<span class="stars" role="img" aria-label="${n} étoiles sur 5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;

const DECOR = {
  sapin: ['🎄', 'Le grand sapin', 'Décoré par tout le village. Les enfants viennent y déposer leurs vœux.'],
  portique: ['🏔️', 'Le portique d’entrée', 'La première chose que voient tes visiteurs en arrivant.'],
  bus: ['🚌', 'L’arrêt de bus', 'La navette amène les skieurs sans voiture.'],
  route: ['🚗', 'La route de la vallée', 'Plus il y a de monde, plus ça roule. Pense au parking !'],
  front: ['🎿', 'Le front de neige', 'Le cœur de la station : toutes les remontées du village partent d’ici.'],
  balloon: ['🎈', 'La montgolfière', 'Elle survole la station par beau temps. Une belle publicité !'],
  groomer: ['🚜', 'La dameuse', 'Toute la nuit, elle prépare des pistes parfaites.'],
  hub: ['⛺', 'Le plateau d’altitude', 'Skieurs, remontées et refuge se retrouvent ici.'],
};

const METHODS = {
  // ────────── fiche : rendement et options ──────────
  _ficheExtra(kind, id, i) {
    return `<div class="sec">Rendement</div><div class="box" id="f-yield"></div><div id="f-chart"></div>
      <div class="sec">Options</div><div id="f-opts">${this._options(kind, id).map((o) => `<div class="optrow"><span>${o.label}</span><div class="seg" data-k="${o.k}">${o.v.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('')}</div><small></small></div>`).join('')}</div>
      ${kind === 'slope' && this.hazards?.exposed(this.g.world.slopes[id]) ? '<div class="sec">Sécurité</div><div class="box"><div class="kv"><span>❄️ Risque d’avalanche</span><b class="num" id="f-risk"></b></div><i class="meter wide risk"><i id="f-riskm"></i></i></div><button class="big warn" id="f-purge"></button>' : ''}`;
  },

  _options(kind, id) {
    const out = [];
    const G = this.g;
    if (kind === 'plot') {
      const d = G.world.plots[id].def;
      if (d.kind !== 'ticket' && d.kind !== 'passive' && d.kind !== 'parking') out.push({ k: 'closed', label: 'État', def: 0, v: [[0, '🟢 Ouvert'], [1, '🔴 Fermé']], help: { 0: 'Accueille les visiteurs', 1: 'Fermé : entretien réduit, plus d’attractivité' } });
      if (d.price) out.push({ k: 'price', label: 'Prix', def: 1, v: [[0.7, '-30 %'], [0.85, '-15 %'], [1, 'Normal'], [1.25, '+25 %'], [1.6, '+60 %']], help: { 0.7: 'Visiteurs ravis, petite marge', 0.85: 'Bon rapport qualité-prix', 1: 'Prix habituel', 1.25: 'Plus de marge, un peu d’humeur en moins', 1.6: 'Très cher : certains refuseront' } });
      if (d.kind === 'toilet' || d.kind === 'parking') {
        const u = (d.kind === 'parking' ? 2 : 1) * ECON.mult;
        out.push({ k: 'fee', label: 'Tarif', def: 0, v: [0, 1, 2, 4].map((n) => [n, n ? fmtMoney(n * u) : 'Gratuit']), help: { 0: 'Apprécié par tous', 1: 'Petite recette', 2: 'Les visiteurs râlent un peu', 4: 'Très impopulaire' } });
      }
    } else if (kind === 'lift') {
      out.push({ k: 'closed', label: 'État', def: 0, v: [[0, '🟢 Ouverte'], [1, '🔴 Fermée']], help: { 0: 'En service', 1: 'À l’arrêt : entretien réduit' } });
      out.push({ k: 'mode', label: 'Vitesse', def: 0, v: [[-1, '🌿 Éco'], [0, 'Normale'], [1, '🚀 Turbo']], help: { '-1': 'Vitesse -25 %, entretien -35 %', 0: 'Vitesse normale', 1: 'Vitesse +30 %, entretien +60 %' } });
    } else {
      out.push({ k: 'closed', label: 'État', def: 0, v: [[0, '🟢 Ouverte'], [1, '🔴 Fermée']], help: { 0: 'Ouverte aux skieurs', 1: 'Fermée au public' } });
      out.push({ k: 'groom', label: 'Damage', def: 0, v: [[-1, 'Naturel'], [0, 'Quotidien'], [1, '💎 Premium']], help: { '-1': 'Plaisir -10 %, plus de chutes, moins cher', 0: 'Damée chaque nuit', 1: 'Plaisir +12 %, moins de chutes, coût doublé' } });
      out.push({ k: 'access', label: 'Accès', def: 0, v: [[0, 'Tous'], [1, 'Confirmés'], [2, 'Experts']], help: { 0: 'Ouverte à tous', 1: 'Interdite aux débutants', 2: 'Réservée aux experts : moins d’accidents' } });
    }
    return out;
  },

  _bindFiche(kind, id) {
    const G = this.g;
    const opts = this._options(kind, id);
    const paint = () => {
      const cur = G.opt(kind, id);
      for (const o of opts) {
        const seg = this.sheet.querySelector(`.seg[data-k="${o.k}"]`);
        if (!seg) continue;
        const val = cur[o.k] ?? o.def;
        seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.v === +val));
        seg.parentElement.querySelector('small').textContent = o.help[val] || '';
      }
    };
    for (const o of opts) this.sheet.querySelectorAll(`.seg[data-k="${o.k}"] button`).forEach((b) => b.addEventListener('click', () => { sfx('click'); G.setOpt(kind, id, o.k, +b.dataset.v); paint(); this.live?.(); }));
    paint();
    const pg = this.sheet.querySelector('#f-purge');
    pg?.addEventListener('click', () => { if (this.hazards.purge(id)) this.closeSheet(); });
    let last = '';
    return () => {
      const y = G.yieldOf(kind, id);
      const html = y.rows.map(([a, b, c]) => kv(a, b, c || '')).join('');
      if (html !== last) {
        last = html;
        const box = this.sheet.querySelector('#f-yield');
        if (box) box.innerHTML = html;
        const ch = this.sheet.querySelector('#f-chart');
        if (ch) ch.innerHTML = this._mini(y.hist, kind);
      }
      const rk = this.sheet.querySelector('#f-risk');
      if (rk) {
        const r = this.hazards.risk(id);
        rk.textContent = `${Math.round(r * 100)} %`;
        rk.className = 'num ' + (r > 0.6 ? 'badc' : r > 0.3 ? 'meh' : 'good');
        this.sheet.querySelector('#f-riskm').style.width = r * 100 + '%';
        pg.textContent = r < 0.15 ? '✅ Piste sécurisée' : `💥 Tir préventif · ${fmtMoney(this.hazards.purgeCost())}`;
        pg.classList.toggle('no', r < 0.15);
      }
    };
  },

  /** petit graphique des 7 derniers jours */
  _mini(h, kind) {
    if (!h.length) return '<p class="desc">Le premier jour complet s’affichera ici demain.</p>';
    const money = h.some((d) => d.r > 0);
    const v = h.map((d) => (money ? d.r : d.n));
    const max = Math.max(...v, 1);
    const W = 340, H = 92, bw = 30;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${money ? 'Recettes' : 'Fréquentation'} des derniers jours">${v.map((n, k) => {
      const x = ((k + 0.5) * W) / 7, bh = Math.max(3, (n / max) * 58);
      return `<rect x="${x - bw / 2}" y="${74 - bh}" width="${bw}" height="${bh}" rx="6" fill="${k === v.length - 1 ? '#ff6b35' : '#3f7ad6'}"/><text x="${x}" y="${69 - bh}" font-size="10" font-weight="700" text-anchor="middle" fill="#14233d">${money ? fmtMoney(n).replace(' €', '') : n}</text><text x="${x}" y="88" font-size="9.5" text-anchor="middle" fill="#5a6b86">${k === v.length - 1 ? 'hier' : `-${v.length - k} j`}</text>`;
    }).join('')}</svg>`;
  },

  /** jours pour rembourser la prochaine amélioration */
  _payback(kind, id, i) {
    const h = this.g.state.hist[kind + ':' + id];
    if (!h?.length || i.upCost == null || kind !== 'plot' || !i.def.price) return '';
    const avg = h.reduce((a, d) => a + d.r, 0) / h.length;
    const L = i.level, N = L + 1;
    const k = (gx(i.def.price, N) / gx(i.def.price, L)) * (i.def.slots && N <= 5 ? lv(i.def.slots, N) / lv(i.def.slots, L) : i.def.capacity ? gx(i.def.capacity, N, 1.07) / gx(i.def.capacity, L, 1.07) : 1);
    const gain = avg * (k - 1);
    if (gain < 1) return '';
    const d = Math.ceil(i.upCost / gain);
    return kv('Rentabilisé en', d > 99 ? 'plus de 99 jours' : `environ ${d} jour${d > 1 ? 's' : ''}`);
  },

  // ────────── catalogue de la ville ──────────
  _fillTown() {
    const g = this.g;
    const body = this.sheet.querySelector('.body');
    body.innerHTML = '<p class="desc">Choisis un bâtiment, puis pose-le où tu veux.</p>';
    const card = (html, fn, cls = '') => { const c = document.createElement('button'); c.className = 'card ' + cls; c.innerHTML = html; c.addEventListener('click', () => { sfx('click'); fn(); }); body.append(c); return c; };
    for (const cat in CATS) {
      body.insertAdjacentHTML('beforeend', `<div class="sec">${CATS[cat]}</div>`);
      const types = Object.keys(BUILDINGS).filter((t) => BUILDINGS[t].cat === cat).map((t) => g.typeInfo(t)).sort((a, b) => b.reqOk - a.reqOk || a.cost - b.cost);
      for (const i of types) {
        const need = i.reqOk ? '' : LIFTS[i.req.lift]?.name || '';
        const ap = i.def.appeal[0];
        card(`<span class="ico">${i.icon}</span><span class="txt"><b>${esc(i.name)}${i.count ? ` <em class="cnt num">×${i.count}</em>` : ''}</b><p>${esc(i.reqOk ? i.desc : 'Nécessite : ' + need)}</p>${i.reqOk ? `<span class="tag">+${ap} attractivité</span>${i.def.capacity ? ` <span class="tag">${i.def.capacity[0]} ${i.def.kind === 'lodging' ? 'lits' : 'places'}</span>` : ''}${i.def.price ? ` <span class="tag">${fmtMoney(i.def.price[0])}</span>` : ''}` : ''}</span><span class="price num ${!i.reqOk ? 'no' : g.state.money >= i.cost ? '' : 'no'}">${i.reqOk ? fmtMoney(i.cost) : '🔒'}</span>`,
          () => {
            if (!i.reqOk) { this.toast('Nécessite : ' + need, '🔒', 'bad'); return; }
            if (g.state.money < i.cost) { sfx('error'); this.toast(`Il manque ${fmtMoney(i.cost - g.state.money)}`, '💰', 'bad'); return; }
            const l = i.lot, e = l && g.world.plots[l.id];
            this.place.start(i.type, null, e ? { x: e.pos.x, z: e.pos.z, rot: e.rot } : null);
          }, i.reqOk ? '' : 'locked');
      }
    }
    const mine = PLOTS.filter((p) => g.state.plots[p.id] && BUILDINGS[p.type].kind !== 'deco');
    body.insertAdjacentHTML('beforeend', '<div class="sec">🏘️ Déjà construits</div>');
    for (const p of mine) {
      const i = g.info('plot', p.id);
      card(`<span class="ico">${i.icon}</span><span class="txt"><b>${esc(i.name)}</b><p>${i.upCost != null ? 'Améliorer · ' + fmtMoney(i.upCost) : 'Niveau maximum'}</p></span><span class="price done num">${i.level > 5 ? '★ ' + (i.level - 5) : 'Niv. ' + i.level}</span>`, () => this.select('plot', p.id));
    }
    const mtn = PLOTS.filter((p) => p.mountain && !g.state.plots[p.id]);
    if (mtn.length) body.insertAdjacentHTML('beforeend', '<div class="sec">🏔️ En altitude</div>');
    for (const p of mtn) {
      const i = g.info('plot', p.id);
      card(`<span class="ico">${i.icon}</span><span class="txt"><b>${esc(i.name)}</b><p>${esc(i.reqOk ? i.desc : 'Nécessite : ' + (LIFTS[i.req.lift]?.name || ''))}</p></span><span class="price num ${i.reqOk && g.state.money >= i.cost ? '' : 'no'}">${i.reqOk ? fmtMoney(i.cost) : '🔒'}</span>`, () => this.select('plot', p.id), i.reqOk ? '' : 'locked');
    }
    this.live = null;
  },

  _fillDistricts(body) {
    const g = this.g;
    body.insertAdjacentHTML('beforeend', '<div class="sec">🏘️ La ville</div>');
    for (const id in DISTRICTS) {
      const i = g.districtInfo(id), D = i.def;
      const c = document.createElement('button');
      c.className = 'card massif' + (i.own ? ' own' : i.reqOk ? '' : ' locked');
      c.innerHTML = `<span class="ico">${D.icon}</span><span class="txt"><b>${esc(D.name)}</b><p>${esc(i.own || i.reqOk ? D.desc : 'Nécessite : ' + i.need)}</p>${!i.own && i.reqOk ? `<span class="tag">+${D.appeal} attractivité</span>` : ''}</span>${i.own ? '<span class="price done">✔ À toi</span>' : `<span class="price num ${i.reqOk && g.state.money >= i.cost ? '' : 'no'}">${i.reqOk ? fmtMoney(i.cost) : '🔒'}</span>`}`;
      c.addEventListener('click', () => {
        sfx('click');
        if (i.own) { this.closeSheet(); this.rig.flyTo(new THREE.Vector3(D.view[0], 4, D.view[1]), 190, { az: 0.1, polar: 0.95, time: 1.2 }); } else g.buyDistrict(id);
      });
      body.append(c);
    }
  },

  /** enchaîner plusieurs décorations */
  askAgain(type, rot) {
    if (this._again) return;
    this._again = setTimeout(() => { this._again = null; if (!this.draw.active && !this.ski.active && !this.mode) { const t = this.place; t.start(type); t.rot = rot; t._move(); } }, 700);
  },

  // ────────── terrain et décor ──────────
  openTerrain(p) {
    const G = this.g, W = G.world;
    const s = slopeAt(p.x, p.z);
    const n = normalAt(p.x, p.z, new THREE.Vector3());
    const inD = W.inDomain(p.x, p.z);
    const village = G.townRects().some(([a, b, c, d]) => p.x > a && p.x < c && p.z > b && p.z < d);
    const front = p.z > 6 && p.z <= 44 && Math.abs(p.x - 10) < 165;
    if (front) { this.openDecor('front'); return; }
    const alt = Math.round(1000 + p.y * 5);
    const deg = Math.round((Math.atan(s) * 180) / Math.PI);
    const df = diffOf(s, 1);
    const dir = Math.abs(n.x) > Math.abs(n.z) ? (n.x > 0 ? 'est' : 'ouest') : n.z > 0 ? 'sud' : 'nord';
    const snow = Math.round(clamp(45 + p.y * 0.9, 20, 460) * (G.state.powder ? 1.25 : 1));
    let near = null, nd = 1e9;
    for (const l of Object.values(W.lifts)) { if (!l.built) continue; const d = Math.hypot(l.top.x - p.x, l.top.z - p.z); if (d < nd) { nd = d; near = l; } }
    const title = village ? 'Le village' : inD ? 'Versant skiable' : 'Nature sauvage';
    this._open(`<header><span class="ico">${village ? '🏘️' : inD ? '⛰️' : '🌲'}</span><h2>${title}<div class="mini">${alt} m d’altitude</div></h2>${CLOSE}</header><div class="body">
      <div class="box">${kv('Pente', `${deg}°`)}<div class="kv"><span>Niveau</span><b style="color:${DIFF[df].color}">● ${DIFF[df].label}</b></div>${kv('Exposition', dir)}${kv('Neige', `${snow} cm`)}${near ? kv('Sommet le plus proche', `${near.def.name} (${Math.round(nd * 6)} m)`) : ''}</div>
      ${!inD && !village ? '<p class="desc">Hors de ton domaine. Agrandis la montagne pour construire ici !</p><button class="big orange" id="t-massif">🏔️ Voir les massifs</button>' : ''}
      ${inD ? `<button class="big alt" id="t-draw">✏️ Tracer une piste</button><button class="big alt" id="t-lift">🚠 Installer une remontée</button>` : ''}
      ${village ? '<button class="big orange" id="t-build">🏗️ Construire au village</button>' : ''}</div>`, 'info');
    this.rig.shiftTo = 0;
    const on = (k, f) => this.sheet.querySelector(k)?.addEventListener('click', () => { sfx('click'); f(); });
    on('#t-massif', () => { this.tab = 'massif'; this.openBuild(); });
    on('#t-build', () => { this.tab = 'village'; this.openBuild(); });
    on('#t-draw', () => this.draw.startSlope(near?.id));
    on('#t-lift', () => this.draw.startLift());
  },

  openDecor(id) {
    const G = this.g, S = G.state;
    const [key, sub] = id.split(':');
    const D = DECOR[key];
    const rows = [];
    if (key === 'route') rows.push(['Visiteurs venus aujourd’hui', S.today.visitors], ['Refusés', S.today.refused], ['Capacité', G.capacity()]);
    if (key === 'portique') rows.push(['Station', S.name], ['Note', '⭐ ' + S.rating.toFixed(1).replace('.', ',')], ['Prix du forfait', fmtMoney(S.ticketPrice)], ['Jour', S.day]);
    if (key === 'bus') rows.push(['Arrivées par minute', (G.arrivalRate() * 60).toFixed(1).replace('.', ',')]);
    if (key === 'front') rows.push(['Remontées au départ', Object.values(G.world.lifts).filter((l) => l.built && !l.def.from).length], ['Skieurs en file', Object.values(G.world.lifts).reduce((a, l) => a + l.queue.length, 0)], ['Pistes ouvertes', Object.values(G.world.slopes).filter((s) => s.open).length]);
    if (key === 'groomer') rows.push(['Pistes à damer', Object.keys(S.slopes).length], ['En damage Premium', Object.keys(S.slopes).filter((k) => G.opt('slope', k).groom === 1).length]);
    if (key === 'balloon') rows.push(['Campagne en cours', S.camp ? CAMPAIGNS[S.camp.id].name : 'aucune']);
    if (key === 'hub') { this.selectMassif(sub); return; }
    const got = (S.flags.decor ||= {});
    const prize = ['sapin', 'balloon', 'groomer', 'portique'].includes(key) && got[key] !== S.day;
    const gain = Math.round(G.fairPrice() * 2.5);
    this._open(`<header><span class="ico">${D[0]}</span><h2>${D[1]}</h2>${CLOSE}</header><div class="body"><p class="desc">${D[2]}</p>${rows.length ? `<div class="box">${rows.map(([a, b]) => kv(a, b)).join('')}</div>` : ''}
      ${prize ? `<button class="big num" id="d-get">🎁 Surprise du jour · +${fmtMoney(gain)}</button>` : ''}${key === 'balloon' ? '<button class="big alt" id="d-pub">📣 Faire de la publicité</button>' : ''}${key === 'front' ? '<button class="big alt" id="d-lift">🚠 Installer une remontée</button>' : ''}</div>`, 'info');
    this.sheet.querySelector('#d-get')?.addEventListener('click', () => { got[key] = S.day; G.earn('bonus', gain); sfx('win'); this.closeSheet(); this.banner('+' + fmtMoney(gain), D[1], D[0]); });
    this.sheet.querySelector('#d-pub')?.addEventListener('click', () => { sfx('click'); this.openStats(); });
    this.sheet.querySelector('#d-lift')?.addEventListener('click', () => { sfx('click'); this.draw.startLift(); });
  },

  // ────────── talents ──────────
  openTalents() {
    const S = this.g.state;
    this._open(`<header><span class="ico">⭐</span><h2>Talents<div class="mini">Valables dans toutes tes stations</div></h2><b class="pill num" id="tl-pts"></b>${CLOSE}</header><div class="body"><div class="rankbox"><b>Niveau ${S.level} · ${this.g.rank()}</b><i class="meter wide"><i style="width:${clamp((S.xp / xpFor(S.level)) * 100, 0, 100)}%"></i></i><small>Chaque niveau rapporte un point de talent</small></div><div id="tl"></div></div>`, 'talents');
    const fill = () => {
      this.sheet.querySelector('#tl-pts').textContent = `${meta.points} point${meta.points > 1 ? 's' : ''}`;
      const box = this.sheet.querySelector('#tl');
      box.innerHTML = '';
      for (const id in TALENTS) {
        const t = TALENTS[id], r = talent(id), c = talentCost(id), full = r >= t.max;
        const e = document.createElement('button');
        e.className = 'card talent' + (full ? ' own' : '');
        e.innerHTML = `<span class="ico">${t.icon}</span><span class="txt"><b>${t.name} <em class="num">${r}/${t.max}</em></b><p>${r ? t.txt(r) : t.txt(1)}${r && !full ? ` → ${t.txt(r + 1)}` : ''}</p></span><span class="price num ${full ? 'done' : meta.points >= c ? '' : 'no'}">${full ? 'Max' : `${c} ⭐`}</span>`;
        e.addEventListener('click', () => {
          if (!buyTalent(id)) { sfx('error'); return; }
          sfx('win');
          this.g._applyTalents();
          fill();
          this._lvlBadge();
        });
        box.append(e);
      }
    };
    fill();
  },
  _lvlBadge() { this.$('h-lvl')?.classList.toggle('pts', meta.points > 0); },

  // ────────── publicité (dans le bilan) et défis (dans les objectifs) ──────────
  _campHtml() {
    const G = this.g, S = G.state;
    if (S.camp) { const c = CAMPAIGNS[S.camp.id]; return `<div class="card own"><span class="ico">${c.icon}</span><span class="txt"><b>${c.name} en cours</b><p>${c.desc}</p></span><span class="price done num">${S.camp.days} j</span></div>`; }
    return Object.entries(CAMPAIGNS).map(([id, c]) => `<button class="card" data-camp="${id}"><span class="ico">${c.icon}</span><span class="txt"><b>${c.name}</b><p>${c.desc}</p></span><span class="price num ${S.money >= G.campCost(id) ? '' : 'no'}">${fmtMoney(G.campCost(id))}</span></button>`).join('');
  },
  _questHtml() {
    const G = this.g;
    return (G.state.quests || []).map((q) => {
      const d = questDef(q.id), v = d.val(G), k = clamp(v / q.n, 0, 1);
      return `<div class="card ${q.done ? 'own' : ''}"><span class="ico">${q.done ? '✅' : d.icon}</span><span class="txt"><b>${esc(d.txt(q.n, fmtMoney))}</b><i class="meter wide"><i style="width:${k * 100}%"></i></i></span><span class="price num ${q.done ? 'done' : ''}">+${fmtMoney(G.questReward(q))}</span></div>`;
    }).join('');
  },

  // ────────── carte du monde ──────────
  openMap() {
    const G = this.g;
    G.starCount();
    const areas = [['', '🏠', 'Village'], ...Object.keys(G.world.massifs).map((id) => [id, MASSIFS[id].icon, MASSIFS[id].name])];
    const list = G.starList();
    this._open(`<header><span class="ico">🗺️</span><h2>Carte du monde</h2>${CLOSE}</header><div class="body">
      <div class="sec">Voir dans ${esc(ECON.name)}</div><div class="areas">${areas.map(([id, ic, n]) => `<button data-go="${id}">${ic}<small>${esc(n)}</small></button>`).join('')}</div>
      <div class="sec">Étoiles de ${esc(ECON.name)} ${stars(list.filter((x) => x[1]).length)}</div>
      <div class="box">${list.map(([t, ok]) => `<div class="kv"><span>${ok ? '⭐' : '▫️'} ${t}</span><b class="${ok ? 'good' : ''}">${ok ? 'Fait' : ''}</b></div>`).join('')}</div>
      <div class="sec">Stations</div><div id="wm"></div>
      ${meta.owned.length > 1 ? `<p class="desc">Tes autres stations te rapportent ${fmtMoney(G.passive() * 60)} par minute ici.</p>` : '<p class="desc">Obtiens 3 étoiles pour ouvrir la station suivante. Tes anciennes stations continueront de te rapporter de l’argent.</p>'}</div>`, 'map');
    this.rig.shiftTo = 0;
    this.sheet.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      sfx('click');
      this.closeSheet();
      const M = MASSIFS[b.dataset.go];
      if (!M) { this.rig.home(); return; }
      const [x, y, z, d] = M.view;
      this.rig.flyTo(new THREE.Vector3(x, y * 0.8, z), d * (this.h > this.w ? 1.1 : 0.9), { az: 0.1, polar: 1.02, time: 1.6 });
    }));
    const box = this.sheet.querySelector('#wm');
    ORDER.forEach((id, k) => {
      const st = STATIONS[id], own = meta.owned.includes(id), here = id === ECON.id;
      const prev = ORDER[k - 1];
      const ps = prev ? meta.stats[prev]?.stars || 0 : 5;
      const open = own || (meta.owned.includes(prev) && ps >= 3);
      const n = meta.stats[id]?.stars || 0;
      const e = document.createElement('button');
      e.className = 'card station' + (here ? ' own' : open ? '' : ' locked');
      e.style.setProperty('--c', st.color);
      const right = here ? '<span class="price done">Tu es ici</span>' : own ? '<span class="price">✈️ Y aller</span>' : open ? `<span class="price num ${G.state.money >= st.cost ? '' : 'no'}">${fmtMoney(st.cost)}</span>` : '<span class="price no">🔒</span>';
      const info = own ? `${stars(n)}${meta.stats[id]?.level ? ` · niv. ${meta.stats[id].level}` : ''}` : open ? esc(st.desc) : `3 étoiles à ${esc(STATIONS[prev].name)}`;
      e.innerHTML = `<span class="ico">${st.icon}</span><span class="txt"><b>${esc(st.name)}</b><p>${own || open ? esc(st.stars) + ' · ' : ''}${'☠️'.repeat(Math.round(st.danger))} </p><p>${info}</p></span>${right}`;
      e.addEventListener('click', () => { sfx('click'); if (here) return; if (own) this.travel(id); else if (open) this.askStation(id); else this.toast(`Obtiens 3 étoiles à ${STATIONS[prev].name}`, '🔒', 'bad'); });
      box.append(e);
    });
  },

  askStation(id) {
    const st = STATIONS[id], G = this.g;
    const ok = G.state.money >= st.cost;
    this._modal(`<h2>${st.icon} ${esc(st.name)}</h2><p class="sub">${esc(st.desc)}</p><div class="box">${kv('Prix', fmtMoney(st.cost))}${kv('Danger', '☠️'.repeat(Math.round(st.danger)))}${kv('Montants du jeu', `×${st.mult.toLocaleString('fr-FR')}`)}${kv('Montagnes', `+${Math.round((st.tall - 1) * 100)} % de hauteur`)}</div><p class="desc">${esc(ECON.name)} reste à toi et te rapporte de l’argent. Tu pourras revenir quand tu veux.</p><button class="big ok num ${ok ? '' : 'no'}">${ok ? 'Acheter et partir' : `Il manque ${fmtMoney(st.cost - G.state.money)}`}</button><button class="big alt ok2">Plus tard</button>`);
    this.modal.querySelector('.ok2').addEventListener('click', () => this.modal.classList.remove('open'));
    if (ok) this.modal.querySelector('.ok').addEventListener('click', () => {
      G.state.money -= st.cost;
      meta.owned.push(id);
      meta.points += 3;
      saveMeta();
      this.travel(id);
    });
  },

  travel(id) {
    const st = STATIONS[id];
    sfx('level');
    this.g.save();
    meta.current = id;
    saveMeta();
    this.g.noSave = true;
    const o = document.createElement('div');
    o.className = 'travel';
    o.innerHTML = `<div><i>✈️</i><h1>${esc(st.name)}</h1><p>${esc(st.stars)}</p></div>`;
    document.getElementById('app').append(o);
    setTimeout(() => location.reload(), 1300);
  },
};

export function installMenus(HUD) { Object.assign(HUD.prototype, METHODS); }
export { SLOPES, LIFTS, THEME };
