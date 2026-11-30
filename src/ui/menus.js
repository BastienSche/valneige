// Menus complémentaires du HUD : fiches détaillées, options, carte du monde, talents, publicité, défis, terrain et décor.
import * as THREE from 'three';
import { SLOPES, LIFTS, MASSIFS, BUILDINGS, PLOTS, CATS, DIFF, ECON, THEME, TERRAIN, gx, lv, diffOf, xpFor } from '../config.js';
import { signatureOf, STATIONS, ORDER } from '../stations.js';
import { worldArt, worldSky } from './worldart.js';
import { meta, saveMeta, TALENTS, BRANCHES, talent, talentCost, talentOpen, talentNeed, buyTalent } from '../meta.js';
import { COMBOS } from '../advisor.js';
import { CAMPAIGNS, questDef } from '../progress.js';
import { heightAt, slopeAt, normalAt } from '../world/terrain.js';
import { fmtMoney, fmtShort, clamp } from '../util.js';
import { sfx } from '../audio.js';
import { readJournal } from '../journal.js';
import { tricheMondesOn } from '../triche.js'; // triche
import { native, expo, standalone, reload, hostTransfer, transferSeen } from '../native.js';
import { estimate, gainText, gained, gainedAll } from '../skills.js';
import { backups, exportCode, readCode, applyImport, restoreBackup } from '../saves.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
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

/** ce qui change dans un monde */
const worldRows = (st) => kv('🏷️ Prix', fmtMoney(st.cost)) + kv('💶 Clients', `×${st.mult} plus riches`) + kv('👥 Affluence', `×${String(st.crowd).replace('.', ',')}`) + kv('🏗️ Travaux', `×${Math.round(st.mult * st.hard)}`) + kv('⛰️ Relief', `+${Math.round((st.tall - 1) * 100)} %`) + kv('🏠 Bâtisses', `+${Math.round((st.grand - 1) * 100)} %`) + kv('🧐 Exigence', '⭐'.repeat(Math.max(1, Math.round(st.demand / 2)))) + kv('⚠️ Danger', '☠️'.repeat(Math.round(st.danger)));

const INTRO = {
  combe: [['🍄 Champignons lumineux', 'La nuit'], ['🐺 Meutes de loups', 'Ferment une piste'], ['🏔️ Avalanches', 'Plus fréquentes']],
  dunes: [['🐪 Caravanes', 'Clients et pièces'], ['🌪️ Tempêtes de sable', 'Au lieu de la neige']],
  nordlys: [['🐋 Baleines au large', 'Clients ravis'], ['🌌 Aurores boréales', 'Chaque nuit']],
  sucre: [['🍬 Pluies de bonbons', 'Des pièces en plus'], ['🍫 Rivière de chocolat', 'Au sud']],
  brasier: [['🌋 Éruptions', 'Ferment les sommets'], ['🔥 Pluies de cendres', 'Au lieu de la neige']],
  titan: [['🙏 Bénédictions', 'La note monte'], ['⛰️ Le plus haut relief', 'Pistes immenses']],
  lune: [['🪂 Faible pesanteur', 'Sauts sans fin'], ['☄️ Météores', 'Ferment des pistes']],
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
        this._fitTab();
      }
      const rk = this.sheet.querySelector('#f-risk');
      if (rk) {
        const r = this.hazards.risk(id);
        rk.textContent = `${Math.round(r * 100)} %`;
        rk.className = 'num ' + (r > 0.6 ? 'badc' : r > 0.3 ? 'meh' : 'good');
        this.sheet.querySelector('#f-riskm').style.width = r * 100 + '%';
        pg.textContent = r < 0.15 ? '✅ Sécurisée' : `💥 Tir préventif · ${fmtShort(this.hazards.purgeCost())}`;
        pg.classList.toggle('no', r < 0.15);
      }
    };
  },

  /** petit graphique des 7 derniers jours */
  _mini(h, kind) {
    if (!h.length || !h.some((d) => d.r > 0 || d.n > 0)) return '<p class="desc">Le premier jour complet s’affichera ici demain.</p>';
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
    this._nav('terrain', () => this.openTerrain(p));
    const alt = Math.round(1000 + p.y * 5);
    const deg = Math.round((Math.atan(s) * 180) / Math.PI);
    const df = diffOf(s, 1);
    const dir = Math.abs(n.x) > Math.abs(n.z) ? (n.x > 0 ? 'est' : 'ouest') : n.z > 0 ? 'sud' : 'nord';
    const snow = Math.round(clamp(45 + p.y * 0.9, 20, 460) * (G.state.powder ? 1.25 : 1));
    let near = null, nd = 1e9;
    for (const l of Object.values(W.lifts)) { if (!l.built) continue; const d = Math.hypot(l.top.x - p.x, l.top.z - p.z); if (d < nd) { nd = d; near = l; } }
    const title = village ? 'Le village' : inD ? 'Versant skiable' : 'Nature sauvage';
    this._open(`<header><span class="ico">${village ? '🏘️' : inD ? '⛰️' : '🌲'}</span><h2>${title}<div class="mini">${alt} m d’altitude</div></h2>${CLOSE}</header><div class="body">
      ${inD ? `<div class="acts"><button id="t-draw"><i>✏️</i>Tracer une piste</button><button id="t-lift"><i>🚠</i>Installer une remontée</button></div>` : ''}${village ? '<button class="big orange" id="t-build">🏗️ Construire au village</button>' : ''}${!inD && !village ? '<button class="big orange" id="t-massif">🏔️ Agrandir la montagne</button><p class="desc">Hors de ton domaine pour l’instant.</p>' : ''}
      <div class="box">${kv('Pente', `${deg}°`)}<div class="kv"><span>Niveau</span><b style="color:${DIFF[df].color}">● ${DIFF[df].label}</b></div>${kv('Exposition', dir)}${kv('Neige', `${snow} cm`)}${near ? kv('Sommet le plus proche', `${near.def.name} (${Math.round(nd * 6)} m)`) : ''}</div></div>`, 'info');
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
    this._nav('decor' + id, () => this.openDecor(id));
    const got = (S.flags.decor ||= {});
    const prize = ['sapin', 'balloon', 'groomer', 'portique'].includes(key) && got[key] !== S.day;
    const gain = Math.round(G.fairPrice() * 2.5);
    this._open(`<header><span class="ico">${D[0]}</span><h2>${D[1]}</h2>${CLOSE}</header><div class="body">${prize ? `<button class="big num" id="d-get">🎁 Surprise du jour · +${fmtMoney(gain)}</button>` : ''}${key === 'balloon' ? '<button class="big alt" id="d-pub">📣 Faire de la publicité</button>' : ''}${key === 'front' ? '<button class="big alt" id="d-lift">🚠 Installer une remontée</button>' : ''}<p class="desc lead">${D[2]}</p>${rows.length ? `<div class="box">${rows.map(([a, b]) => kv(a, b)).join('')}</div>` : ''}</div>`, 'info');
    this.sheet.querySelector('#d-get')?.addEventListener('click', () => { got[key] = S.day; G.earn('bonus', gain); sfx('win'); this.closeSheet(); this.banner('+' + fmtMoney(gain), D[1], D[0]); });
    this.sheet.querySelector('#d-pub')?.addEventListener('click', () => { sfx('click'); this.openStats(); });
    this.sheet.querySelector('#d-lift')?.addEventListener('click', () => { sfx('click'); this.draw.startLift(); });
  },

  // ────────── transfert et copies de secours ──────────
  /** QR code : la partie passe du Mac à l'iPhone par le réseau local */
  async openPhone() {
    this._nav('phone', () => this.openPhone());
    this._open(`<header><span class="ico">📱</span><h2>Continuer sur l’iPhone</h2>${CLOSE}</header><div class="body"><div class="qr"><p class="desc center">Préparation…</p></div></div>`, 'info');
    const box = this.sheet.querySelector('.qr');
    try {
      this.g.save();
      const r = await fetch('/__partie', { method: 'POST', body: await exportCode(this.g) });
      if (!r.ok) throw 0;
      const { url, qr } = await r.json();
      const n = qr.length;
      box.innerHTML = `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" fill="#fff"/><path fill="#000" d="${qr.map((row, y) => [...row].map((b, x) => (b === '1' ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('')}"/></svg>
        <ol><li>Mets l’iPhone sur le <b>même Wi-Fi</b> que le Mac (ou le Mac sur le partage de connexion de l’iPhone).</li><li>Scanne avec l’<b>appareil photo</b>.</li><li>Touche « Jouer avec cette partie ».</li><li>Plein écran : <b>Partager → Sur l’écran d’accueil</b>, puis ouvre l’icône : elle te repropose ta partie.</li></ol><p class="desc center">📲 Avec <b>Expo Go</b> (« npm run expo ») : pas besoin de ce code, ouvre le jeu et il te propose ta partie.</p><p class="desc center">Valable 20 minutes. Laisse le terminal du jeu ouvert.<br><small>${esc(url)}</small></p>`;
    } catch { box.innerHTML = '<p class="desc center">Le serveur du jeu ne répond pas. Vérifie que « npm run dev » tourne sur ce Mac, ou utilise 📤 Copier.</p>'; }
  },

  /** ouvert depuis le QR code */
  async receive() {
    const asked = new URLSearchParams(location.search).get('partie');
    const code = hostTransfer();
    const k = asked || (standalone && !native && !expo && !this.g.hadSave ? 'recent' : null);
    if (!k && !code) return;
    try {
      let text = code;
      if (!code) {
        const r = await fetch('/__partie?k=' + encodeURIComponent(k));
        if (!r.ok) throw new Error('Ce QR code a expiré, affiches-en un nouveau.');
        text = await r.text();
      }
      const d = await readCode(text);
      const c = d.s[d.m.current] || Object.values(d.s)[0];
      this._modal(`<h2>📱 Ta partie du Mac</h2><p class="sub">Niveau ${c.level} · Jour ${c.day} · ${fmtMoney(c.money)}</p><button class="big ok">Jouer avec cette partie</button><button class="big alt ok2">Non, garder celle d’ici</button>`);
      this.modal.querySelector('.ok').addEventListener('click', () => { transferSeen(); applyImport(this.g, d); });
      this.modal.querySelector('.ok2').addEventListener('click', () => { this.modal.classList.remove('open'); if (code) { transferSeen(); this.welcome(); } else history.replaceState(null, '', location.pathname); });
    } catch (e) { if (code) transferSeen(); if (asked || code) this.toast(e.message || 'Transfert impossible', '📱', 'bad'); }
  },

  async openExport() {
    this._nav('export', () => this.openExport());
    this._open(`<header><span class="ico">📤</span><h2>Copier ma partie</h2>${CLOSE}</header><div class="body"><p class="desc">Ce texte contient toute ta progression : stations, niveau, talents. Colle-le dans Réglages → Coller, sur l’autre appareil.</p><textarea class="code" readonly></textarea><button class="big ok" id="x-c">📋 Copier le texte</button></div>`, 'info');
    const ta = this.sheet.querySelector('textarea'), b = this.sheet.querySelector('#x-c');
    ta.value = await exportCode(this.g);
    b.addEventListener('click', async () => {
      sfx('click');
      let ok = false;
      try { await navigator.clipboard.writeText(ta.value); ok = true; } catch {
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        try { ok = document.execCommand('copy'); } catch { /* copie manuelle */ }
      }
      b.textContent = ok ? '✅ Copié !' : 'Appuie longuement sur le texte pour le copier';
    });
  },

  openImport() {
    this._nav('import', () => this.openImport());
    this._open(`<header><span class="ico">📥</span><h2>Coller une partie</h2>${CLOSE}</header><div class="body"><p class="desc">Colle le texte copié depuis l’autre appareil. Ta partie actuelle est gardée dans les copies de secours.</p><textarea class="code" placeholder="VAL2.…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea><p class="desc center" id="x-m"></p><button class="big ok" id="x-i">Vérifier</button></div>`, 'info');
    const ta = this.sheet.querySelector('textarea'), b = this.sheet.querySelector('#x-i'), m = this.sheet.querySelector('#x-m');
    let data = null;
    ta.addEventListener('input', () => { data = null; b.textContent = 'Vérifier'; m.textContent = ''; });
    b.addEventListener('click', async () => {
      sfx('click');
      if (data) { applyImport(this.g, data); return; }
      try {
        data = await readCode(ta.value);
        const cur = data.s[data.m.current] || Object.values(data.s)[0];
        m.textContent = `Trouvé : ${Object.keys(data.s).length} station${Object.keys(data.s).length > 1 ? 's' : ''}, niveau ${cur.level}, jour ${cur.day}, ${fmtMoney(cur.money)}`;
        b.textContent = 'Remplacer ma partie par celle-ci';
      } catch (e) { m.textContent = '⚠️ ' + (e.message || 'Texte incorrect'); sfx('error'); }
    });
  },

  openJournal() {
    this._nav('journal', () => this.openJournal());
    const L = readJournal().reverse();
    this._open(`<header><span class="ico">🩺</span><h2>Journal</h2>${CLOSE}</header><div class="body"><p class="desc">${L.length ? 'Les anomalies notées par le jeu. Copie ce texte pour les faire corriger.' : 'Rien à signaler : aucune anomalie notée.'}</p>${L.length ? `<textarea class="code" readonly></textarea>` : ''}</div>`, 'info');
    const ta = this.sheet.querySelector('textarea');
    if (ta) ta.value = L.map((x) => `${new Date(x.t).toLocaleString('fr-FR')} ${x.what}\n${x.at}`).join('\n\n');
  },

  openBackups() {
    this._nav('backups', () => this.openBackups());
    const list = backups(this.g.key).slice().reverse();
    this._open(`<header><span class="ico">🕘</span><h2>Copies de secours<div class="mini">${esc(ECON.name)}</div></h2>${CLOSE}</header><div class="body"><p class="desc">${list.length ? 'Touche une copie pour y revenir. Ta partie actuelle est gardée aussi.' : 'Aucune copie pour l’instant : il s’en crée une à chaque jour et à chaque niveau.'}</p><div id="bk"></div></div>`, 'info');
    const box = this.sheet.querySelector('#bk');
    for (const b of list) {
      const e = document.createElement('button');
      e.className = 'card';
      e.innerHTML = `<span class="ico">💾</span><span class="txt"><b class="num">Niveau ${b.level} · Jour ${b.day}</b><p class="num">${fmtMoney(b.money)} · ${new Date(b.t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></span><span class="price">Revenir</span>`;
      e.addEventListener('click', () => {
        sfx('click');
        if (!e.dataset.ok) { e.dataset.ok = 1; e.querySelector('.price').textContent = 'Sûr ?'; return; }
        restoreBackup(this.g, b);
      });
      box.append(e);
    }
  },

  // ────────── talents ──────────
  openTalents() {
    this._nav('talents', () => this.openTalents());
    const S = this.g.state;
    const land = this.land, W = land ? 740 : 360, H = land ? 360 : 800;
    // téléphone couché : l'arbre se lit de gauche à droite
    const X = (t) => (land ? t.y - 40 : t.x), Y = (t) => (land ? t.x : t.y);
    // pistes : du parent vers l'enfant, en courbe
    const links = [];
    for (const id in TALENTS) {
      const t = TALENTS[id];
      for (const p of t.any || (t.req ? [t.req[0]] : [])) {
        const f = TALENTS[p];
        const dy = t.y - f.y, sway = t.any || f.branch === 'top' ? 0 : t.x > f.x ? 26 : -26;
        const pt = (x, y) => (land ? `${y - 40} ${x}` : `${x} ${y}`);
        links.push({ id, p, d: `M${pt(f.x, f.y)} C${pt(f.x - sway, f.y + dy * 0.5)} ${pt(t.x + sway, t.y - dy * 0.5)} ${pt(t.x, t.y)}`, c: BRANCHES[t.branch === 'end' ? f.branch : t.branch].color });
      }
    }
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const starsSvg = Array.from({ length: 46 }, () => `<circle cx="${(rnd() * W).toFixed(0)}" cy="${(rnd() * (land ? 200 : 330)).toFixed(0)}" r="${(0.5 + rnd() * 1.1).toFixed(1)}" opacity="${(0.25 + rnd() * 0.6).toFixed(2)}"/>`).join('');
    const pine = (x, y, k) => `<path d="M${x} ${y - 24 * k}l${9 * k} ${16 * k}h${-4 * k}l${7 * k} ${12 * k}h${-24 * k}l${7 * k} ${-12 * k}h${-4 * k}z"/>`;
    const pines = [[18, 690, 1], [104, 700, 0.8], [256, 702, 0.8], [342, 688, 1], [96, 772, 1.2], [264, 776, 1.2], [26, 786, 1.5], [334, 786, 1.5], [92, 560, 0.6], [270, 556, 0.6], [180, 548, 0.55], [180, 432, 0.45]].map((p) => pine(...p)).join('');
    const summary = Object.keys(BRANCHES).map((b) => { const n = Object.keys(TALENTS).filter((k) => TALENTS[k].branch === b).reduce((x, k) => x + talent(k), 0); return `<span style="--c:${BRANCHES[b].color}">${BRANCHES[b].name}<b class="num">${n}</b></span>`; }).join('');
    this._open(`<header><span class="ico">⭐</span><h2>Compétences<div class="mini">Valables dans toutes tes stations</div></h2><b class="pill num" id="tl-pts"></b>${CLOSE}</header>
      <div class="tl-lvl num"><b>Niv. ${S.level}</b><i class="meter wide"><i style="width:${clamp((S.xp / xpFor(S.level)) * 100, 0, 100)}%"></i></i><span>${Math.floor(S.xp)} / ${xpFor(S.level)} XP</span></div>
      <div class="tl-sum">${summary}</div>
      <div class="tl-tot num"></div>
      <div class="body tree-body"><div class="tree" style="aspect-ratio:${W}/${H}">
        <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
          <defs><linearGradient id="tm1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9f3ff"/><stop offset=".16" stop-color="#9dbbe6"/><stop offset=".5" stop-color="#3f5f9e"/><stop offset="1" stop-color="#1c2f5e"/></linearGradient>
          <linearGradient id="tm2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b7ab8"/><stop offset="1" stop-color="#1a2c58"/></linearGradient>
          <radialGradient id="tmoon"><stop offset="0" stop-color="#fff8dc"/><stop offset=".5" stop-color="#fff1b8" stop-opacity=".5"/><stop offset="1" stop-color="#fff1b8" stop-opacity="0"/></radialGradient></defs>
          ${land ? `<g fill="#fff">${starsSvg}</g><circle cx="640" cy="54" r="62" fill="url(#tmoon)" opacity=".5"/><circle cx="640" cy="54" r="20" fill="#fff6d6"/>
          <path d="M-400 250 L60 120 L130 190 L230 90 L330 180 L430 110 L540 210 L640 150 L1200 250 V700 H-400Z" fill="url(#tm2)" opacity=".55"/>
          <path d="M-400 210 L18 96 L52 66 L84 112 L120 100 L210 168 L300 160 L420 226 L540 238 L660 286 L1200 300 V700 H-400Z" fill="url(#tm1)" opacity=".9"/>
          <path d="M52 66 L84 112 L70 106 L58 122 L46 104 L30 116 L18 96Z" fill="#fff"/>
          <path d="M-400 330 C120 306 240 342 380 324 S620 316 1200 336 V700 H-400Z" fill="#22386c" opacity=".8"/>
          <g fill="#14284f">${[[330, 340, 0.8], [420, 350, 1], [520, 346, 0.8], [600, 356, 1.1], [690, 350, 1], [730, 358, 1.3], [250, 352, 0.7]].map((q) => pine(...q)).join('')}</g>` : `<g fill="#fff">${starsSvg}</g><circle cx="304" cy="62" r="58" fill="url(#tmoon)" opacity=".5"/><circle cx="304" cy="62" r="19" fill="#fff6d6"/>
          <path d="M-20 420 L60 250 L120 330 L200 210 L270 320 L330 240 L400 400 V800 H-20Z" fill="url(#tm2)" opacity=".55"/>
          <path d="M180 44 L238 150 L262 138 L330 300 L420 560 V800 H-60 V560 L30 300 L96 142 L122 156Z" fill="url(#tm1)"/>
          <path d="M180 44 L212 103 L196 118 L186 104 L174 124 L160 106 L148 112Z" fill="#fff"/>
          <path d="M-20 660 C70 630 130 690 180 668 S300 640 380 672 V800 H-20Z" fill="#22386c" opacity=".8"/>
          <g fill="#14284f">${pines}</g>`}
          <g class="tl-links" fill="none" stroke-linecap="round">${links.map((l, i) => `<g data-l="${i}"><path class="a" d="${l.d}" stroke="${l.c}"/><path class="b" d="${l.d}"/></g>`).join('')}</g>
          <g id="tl-ski"></g>
        </svg>
        ${Object.entries(BRANCHES).map(([k, b], i) => `<span class="tl-br" style="--c:${b.color};left:${(land ? [112, 122, 122, 112][i] : [51, 134, 226, 309][i]) / W * 100}%;top:${(land ? [51, 134, 226, 309][i] : [178, 190, 190, 178][i]) / H * 100}%">${b.name}</span>`).join('')}
        ${Object.entries(TALENTS).map(([id, t]) => `<button class="tn ${t.branch}" data-t="${id}" style="left:${(X(t) / W) * 100}%;top:${(Y(t) / H) * 100}%;--c:${BRANCHES[t.branch]?.color || '#ffd93a'}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><circle class="p" cx="32" cy="32" r="28" pathLength="100"/></svg><i>${t.icon}</i><em class="num"></em><u class="num"></u></button>`).join('')}
      </div></div>
      <footer class="tl-foot"><div class="tl-head"><span class="ico"></span><span class="txt"><b></b><p class="why"></p></span><button class="gbtn green num"></button></div><div class="tl-steps"></div><p class="tl-gain num"></p></footer>`, 'talents');
    const tree = this.sheet.querySelector('.tree'), foot = this.sheet.querySelector('.tl-foot');
    const can = (id) => talentOpen(id) && talent(id) < TALENTS[id].max && meta.points >= talentCost(id);
    let cur = Object.keys(TALENTS).find(can) || 'nego';
    const paint = () => {
      this.sheet.querySelector('#tl-pts').textContent = `⭐ ${meta.points}`;
      for (const n of tree.querySelectorAll('.tn')) {
        const id = n.dataset.t, t = TALENTS[id], r = talent(id), open = talentOpen(id);
        n.className = `tn ${t.branch}${r ? ' got' : ''}${r >= t.max ? ' full' : ''}${open ? '' : ' lock'}${can(id) ? ' can' : ''}${id === cur ? ' sel' : ''}`;
        n.querySelector('.p').style.strokeDasharray = `${(r / t.max) * 100} 100`;
        n.querySelector('em').textContent = open ? `${r}/${t.max}` : '🔒';
        const won = id === 'savoir' ? 0 : gained(this.g, id);
        n.querySelector('u').textContent = won >= 1 ? '+' + fmtShort(won) : '';
        n.setAttribute('aria-label', `${t.name}, ${open ? `rang ${r} sur ${t.max}` : 'verrouillé'}`);
      }
      let ski = '';
      links.forEach((l, i) => {
        const g = tree.querySelector(`[data-l="${i}"]`), on = talent(l.id) > 0 && talent(l.p) > 0;
        g.setAttribute('class', on ? 'on' : talentOpen(l.id) && talent(l.p) > 0 ? 'next' : '');
        if (on) ski += `<circle r="3.4" fill="#fff" stroke="#14233d" stroke-width="1.6"><animateMotion dur="${3.2 + (i % 4) * 0.7}s" begin="-${(i * 0.9).toFixed(1)}s" repeatCount="indefinite" path="${l.d}"/></circle>`;
      });
      const box = tree.querySelector('#tl-ski');
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches && box.dataset.n !== ski) { box.dataset.n = ski; box.innerHTML = ski; }
      // détail du talent choisi : visible même s'il est verrouillé
      const t = TALENTS[cur], r = talent(cur), c = talentCost(cur), full = r >= t.max, open = talentOpen(cur);
      foot.style.setProperty('--c', BRANCHES[t.branch]?.color || '#ffd93a');
      foot.querySelector('.ico').textContent = t.icon;
      foot.querySelector('.txt b').textContent = `${t.name} · ${r}/${t.max}`;
      foot.querySelector('.why').textContent = !open ? `🔒 Pour l’ouvrir : ${talentNeed(cur)}` : full ? '🏆 Rang maximum' : meta.points < c ? `Il manque ${c - meta.points} ⭐ (1 par niveau)` : 'Prête à apprendre !';
      const st = [];
      if (r) st.push(['Maintenant', t.txt(r), 'now']);
      if (!full) st.push([r ? 'Rang suivant' : 'Rang 1', t.txt(r + 1), 'next']);
      if (t.max > r + 1) st.push([`Au rang ${t.max}`, t.txt(t.max), 'max']);
      foot.querySelector('.tl-steps').innerHTML = st.map(([a, x, k]) => `<span class="${k}"><small>${a}</small>${esc(x)}</span>`).join('');
      live();
      const b = foot.querySelector('button');
      b.textContent = full ? 'Max' : open ? `${c} ⭐` : '🔒';
      b.disabled = full || !open || meta.points < c;
    };
    // gains suivis en direct
    const live = () => {
      const e = estimate(this.g, cur), won = gainText(this.g, cur);
      const bits = [];
      if (won) bits.push(`💰 <b>${won}</b>`);
      if (e.est >= 1) bits.push(`📈 ${talent(cur) ? 'Rang suivant' : 'Rapporterait'} : <b>+${fmtMoney(e.est)} / jour</b>`);
      if (e.note) bits.push(`💡 ${esc(e.note)}`);
      foot.querySelector('.tl-gain').innerHTML = bits.join('<br>');
      const tot = gainedAll(this.g);
      this.sheet.querySelector('.tl-tot').innerHTML = tot >= 1 ? `💰 Tes compétences t’ont rapporté <b>${fmtMoney(tot)}</b> ici` : '💡 Touche une compétence, même verrouillée, pour voir ce qu’elle rapporte';
    };
    this.live = () => { const now = Date.now(); if (now - (live.t || 0) > 900) { live.t = now; live(); for (const n of tree.querySelectorAll('.tn')) { const w = n.dataset.t === 'savoir' ? 0 : gained(this.g, n.dataset.t); if (w >= 1) n.querySelector('u').textContent = '+' + fmtShort(w); } } };
    for (const n of tree.querySelectorAll('.tn')) n.addEventListener('click', () => { sfx('click'); cur = n.dataset.t; paint(); });
    foot.querySelector('button').addEventListener('click', () => {
      if (!buyTalent(cur)) { sfx('error'); return; }
      sfx('level');
      this.g._applyTalents();
      const n = tree.querySelector(`[data-t="${cur}"]`);
      paint();
      n.classList.remove('pop');
      void n.offsetWidth;
      n.classList.add('pop');
      for (let k = 0; k < 10; k++) {
        const s = document.createElement('span');
        s.className = 'tl-spark';
        s.style.cssText = `left:${n.style.left};top:${n.style.top};--a:${k * 36}deg;--c:${n.style.getPropertyValue('--c')}`;
        tree.append(s);
        setTimeout(() => s.remove(), 700);
      }
      this._lvlBadge();
    });
    paint();
    // on arrive sur le talent à prendre
    const sel = tree.querySelector('.sel'), body = this.sheet.querySelector('.body');
    if (sel && !this._backing) requestAnimationFrame(() => { body.scrollTop = this.land ? 0 : Math.max(0, sel.offsetTop - body.clientHeight * 0.45); });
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
  openMap(tab) {
    this._nav('map', () => this.openMap());
    const G = this.g;
    G.starCount();
    const spots = { neige: ['🎿', 'Front de neige', 8, 30, 22, 120], sommet: ['🏔️', 'Le sommet', TERRAIN.peaks[0][0], 0, TERRAIN.peaks[0][1], 190], ...(THEME.world ? { merveille: ['🗿', 'Les merveilles', -186, 0, 150, 190] } : {}) };
    const areas = [['', '🏠', 'Village'], ...Object.entries(spots).map(([k, v]) => [k, v[0], v[1]]), ...Object.keys(G.world.massifs).map((id) => [id, MASSIFS[id].icon, MASSIFS[id].name])];
    const list = G.starList(), got = list.filter((x) => x[1]).length;
    if (tab != null) (this._tabOf ||= {}).map = tab;
    this._open(`<header><span class="ico">🗺️</span><h2>Carte du monde</h2>${CLOSE}</header><div class="body">
      <section data-tab="🌍 Mondes" data-nofit><div class="worlds"></div><div class="wnav"><button class="wprev" aria-label="Monde précédent">‹</button><div class="wdots"></div><button class="wnext" aria-label="Monde suivant">›</button></div>
      <p class="desc wfoot">💼 Argent commun à tous les mondes.${meta.owned.length > 1 ? ` Tes autres stations te rapportent ${fmtMoney(G.passive() * 60)} par minute.` : ''}</p></section>
      <section data-tab="⭐ Étoiles"><div class="box">${list.map(([t, ok]) => `<div class="kv"><span>${ok ? '⭐' : '▫️'} ${t}</span><b class="${ok ? 'good' : ''}">${ok ? 'Fait' : ''}</b></div>`).join('')}</div>
      <p class="desc">${got >= 3 ? 'Bravo, le monde suivant est ouvert ! Vise les 5 étoiles.' : `Encore ${3 - got} étoile${got < 2 ? 's' : ''} pour ouvrir le monde suivant. Tes anciennes stations continueront de te rapporter.`}</p></section>
      <section data-tab="📍 ${esc(ECON.name)}"><div class="areas wrap">${areas.map(([id, ic, n]) => `<button data-go="${id}">${ic}<small>${esc(n)}</small></button>`).join('')}</div></section></div>`, 'map');
    this.rig.shiftTo = 0;
    this.sheet.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      sfx('click');
      this.closeSheet();
      const M = MASSIFS[b.dataset.go], P = spots[b.dataset.go];
      if (!M && !P) { this.rig.home(); return; }
      const [x, y, z, d] = M ? M.view : [P[2], heightAt(P[2], P[4]), P[4], P[5]];
      this.rig.flyTo(new THREE.Vector3(x, y * 0.8, z), d * (this.h > this.w ? 1.1 : 0.9), { az: b.dataset.go === 'merveille' ? 0.9 : 0.1, polar: 1.02, time: 1.6 });
    }));
    this._worlds();
  },

  /** carrousel des mondes */
  _worlds() {
    const G = this.g, $ = (c) => this.sheet.querySelector(c), box = $('.worlds'), dots = $('.wdots'), prevB = $('.wprev'), nextB = $('.wnext'), test = tricheMondesOn(); // triche
    let start = 0;
    ORDER.forEach((id, k) => {
      const st = STATIONS[id], mine = meta.owned.includes(id), own = mine || test, here = id === ECON.id;
      const prev = ORDER[k - 1], ps = prev ? meta.stats[prev]?.stars || 0 : 5;
      const open = own || (meta.owned.includes(prev) && ps >= 3), n = meta.stats[id]?.stars || 0, rich = G.state.money >= st.cost;
      if (here) start = k;
      const e = el('wcard' + (here ? ' here' : '') + (open || here ? '' : ' locked'), '', 'article');
      const go = here ? '<button class="big grey" disabled>Tu es ici</button>'
        : own ? `<button class="big ok">✈️ Y aller</button>`
          : open ? `<button class="big ok num ${rich ? '' : 'no'}">${fmtMoney(st.cost)}</button>`
            : `<button class="big grey lock">🔒 ${Math.min(3, ps)}/3 ⭐ à ${esc(STATIONS[prev].name)}</button>`;
      const sig = signatureOf(id);
      e.innerHTML = `<div class="wart">${worldArt(id)}<b class="wname">${esc(st.name)}</b>${st.danger >= 1.5 ? `<span class="wdanger">${'☠️'.repeat(Math.round(st.danger))}</span>` : ''}${here ? '<i class="wbadge">📍</i>' : open ? '' : '<i class="wbadge">🔒</i>'}</div>
        <div class="winfo"><p class="wtag">${esc(st.stars)}</p>${mine ? `<p class="wstars">${stars(n)}${meta.stats[id]?.level ? `<span>niv. ${meta.stats[id].level}</span>` : ''}</p>` : `<p class="wdesc">${esc(st.desc)}</p>`}
        <div class="wchips num"><span>💶 ×${st.mult}<small>clients</small></span><span>👥 ×${String(st.crowd).replace('.', ',')}<small>affluence</small></span><span>🏗️ ×${Math.round(st.mult * st.hard)}<small>travaux</small></span></div>
        ${sig.length ? `<p class="wsig">${sig.map((b) => `${b.icon} ${esc(b.name)}`).join(' · ')}</p>` : '<p class="wsig">Là où tout commence</p>'}${go}</div>`;
      e.querySelector('button').addEventListener('click', () => { if (here) return; sfx('click'); if (own) this.travel(id); else if (open) this.askStation(id); else this.toast(`Obtiens 3 étoiles à ${STATIONS[prev].name}`, '🔒', 'bad'); });
      box.append(e);
      const d = el('', '', 'button');
      d.setAttribute('aria-label', st.name);
      d.style.setProperty('--c', st.color);
      d.addEventListener('click', () => { sfx('click'); to(k); });
      dots.append(d);
    });
    const pos = (k) => { const c = box.children[k]; return c.offsetLeft - (box.clientWidth - c.offsetWidth) / 2; };
    const at = () => { let m = 0; for (let k = 1; k < ORDER.length; k++) if (Math.abs(pos(k) - box.scrollLeft) < Math.abs(pos(m) - box.scrollLeft)) m = k; return m; };
    const to = (k, quick) => box.scrollTo({ left: pos(clamp(k, 0, ORDER.length - 1)), behavior: quick ? 'instant' : 'smooth' });
    const mark = () => { const k = at(); [...dots.children].forEach((d, n) => d.classList.toggle('on', n === k)); prevB.disabled = k <= 0; nextB.disabled = k >= ORDER.length - 1; };
    prevB.addEventListener('click', () => { sfx('click'); to(at() - 1); });
    nextB.addEventListener('click', () => { sfx('click'); to(at() + 1); });
    box.addEventListener('scroll', mark, { passive: true });
    box.addEventListener('wheel', (ev) => { if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) { ev.preventDefault(); if (!box._w) { box._w = 1; to(at() + Math.sign(ev.deltaY)); setTimeout(() => { box._w = 0; }, 380); } } }, { passive: false });
    // s'ouvre sur la station où l'on est, ou sur la suivante si elle vient de s'ouvrir
    const nx = ORDER[start + 1];
    const first = nx && !meta.owned.includes(nx) && (meta.stats[ECON.id]?.stars || 0) >= 3 ? start + 1 : start;
    to(first, true);
    mark();
    requestAnimationFrame(() => { if (box.isConnected) { to(first, true); mark(); } });
  },

  /** première arrivée dans un monde : ce qui change ici */
  worldIntro() {
    const st = STATIONS[ECON.id], mix = COMBOS.find((c) => c.id === 'monde');
    this._modal(`<div class="wart hero">${worldArt(ECON.id)}<b class="wname">${esc(st.name)}</b></div><p class="sub">${esc(st.desc)}</p>
      <div class="box">${(INTRO[ECON.id] || []).map(([a, b]) => kv(a, b)).join('')}${signatureOf(ECON.id).map((b) => kv(`${b.icon} ${esc(b.name)}`, `Unique · niv. ${b.unlock}`)).join('')}${mix ? kv(`${mix.icon} ${esc(mix.name)}`, 'Nouvelle synergie') : ''}${kv('💼 Argent commun', fmtMoney(this.g.state.money))}</div>
      <button class="big ok">C’est parti</button>`);
    this.modal.querySelector('.ok').addEventListener('click', () => this.modal.classList.remove('open'));
  },

  askStation(id) {
    const st = STATIONS[id], G = this.g, sig = signatureOf(id);
    const ok = G.state.money >= st.cost;
    this._modal(`<div class="wart hero">${worldArt(id)}<b class="wname">${esc(st.name)}</b></div><p class="sub">${esc(st.desc)}</p><div class="box cells">${worldRows(st)}</div><p class="desc">💼 Ton argent te suit partout. ${esc(ECON.name)} reste à toi et continue de te rapporter.${sig.length ? ` Bâtiments uniques : ${sig.map((b) => `${b.icon} ${esc(b.name)}`).join(', ')}.` : ''}</p><button class="big ok num ${ok ? '' : 'no'}">${ok ? `Acheter · ${fmtMoney(st.cost)}` : `Il manque ${fmtMoney(st.cost - G.state.money)}`}</button><button class="big alt ok2">Plus tard</button>`);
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
    if (this._trip) return;
    this._trip = true;
    const st = STATIONS[id];
    sfx('level');
    this.g.save();
    meta.current = id;
    saveMeta();
    this.g.noSave = true;
    const o = document.createElement('div');
    o.className = 'travel';
    o.style.background = worldSky(id);
    o.innerHTML = `${worldArt(id)}<div><i>✈️</i><h1>${esc(st.name)}</h1><p>${esc(st.stars)}</p></div>`;
    document.getElementById('app').append(o);
    setTimeout(() => reload(), 1500);
  },
};

export function installMenus(HUD) { Object.assign(HUD.prototype, METHODS); }
export { SLOPES, LIFTS, THEME };
