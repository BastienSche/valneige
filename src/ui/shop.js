// Boutique : offres, ouvriers, monnaie, gemmes et bonus gratuits. Fenêtres de faux paiement et de fausse pub pour les tests.
import { WORKERS, MONEY, BOOSTS, PRODUCTS, REWARDS, EARN, price } from '../shop/catalog.js';
import { bank, onBank, addGems, spendGems, owns, works, trialLeft, hire, pauseWorker, tryWorker, bought, grant, giftReady, giftNext, takeGift, seasonOn, seasonDays, seasonReady, takeSeason, adsLeft } from '../shop/bank.js';
import { buy, restore, canPay, payMode, workerSku, productOf, setFakePay } from '../shop/pay.js';
import { canReward, rewarded, betweenDays, setFakeAd, adMode } from '../shop/ads.js';
import { STORE } from '../edition.js';
import { dayProfit, niceMoney } from '../workers.js';
import { clamp, fmtMoney, fmtShort, pick } from '../util.js';
import { sfx } from '../audio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const TABS = [['offres', '⭐', 'Offres'], ['ouvriers', '👷', 'Ouvriers'], ['monnaie', '💰', 'Monnaie'], ['gemmes', '💎', 'Gemmes'], ['gratuit', '🎁', 'Gratuit']];
// version des magasins sans paiement branché : ni prix en euros, ni vidéos
const euros = () => !STORE || canPay();
const videos = () => !STORE || bank.noads || adMode() !== 'aucun';
const tabs = () => TABS.filter(([k]) => euros() || (k !== 'offres' && k !== 'gemmes'));
const gemTab = () => (euros() ? 'gemmes' : 'gratuit');
const left = (ms) => { const m = Math.ceil(ms / 60e3); return m > 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m} min`; };

const METHODS = {
  // ────────── gemmes : compteur et annonces ──────────
  _shopInit() {
    const chip = this.$('h-gem');
    const paint = () => {
      chip.querySelector('b').textContent = bank.gems;
      const n = (giftReady() ? 1 : 0) + (seasonReady() ? 1 : 0);
      const b = this.$('b-sbadge');
      if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; }
      if (this.mode === 'shop' && this.sheet.classList.contains('open')) this._shopSoon();
    };
    onBank(paint);
    paint();
    chip.addEventListener('click', () => { sfx('click'); this.openShop(gemTab()); });
    this.g.on('gems', (n, why) => {
      this.toast(`+${n} 💎 ${why}`, '', 'gold');
      sfx('gem');
      chip.classList.remove('pulse');
      void chip.offsetWidth;
      chip.classList.add('pulse');
    });
    setFakePay((sku, p) => this._fakePay(sku, p));
    setFakeAd((kind) => this._fakeAd(kind));
  },

  /** petit mot d'un ouvrier, là où il travaille */
  workerSay(icon, pos, txt) {
    if (!pos || this.ski?.active) return;
    const f = el('fl num worker', `${icon} ${esc(txt)}`);
    this.flEl.append(f);
    const p = pos.clone();
    p.y += 9;
    this.floaters.push({ el: f, pos: p, t: 0 });
  },

  // ────────── boutique ──────────
  openShop(tab) {
    this._nav('shop', () => this.openShop());
    this.stab = tab || this.stab || tabs()[0][0];
    if (!tabs().some(([k]) => k === this.stab)) this.stab = tabs()[0][0];
    this.sel = null;
    this._open(`<header><span class="ico">🛒</span><h2>Boutique</h2><b class="pill num" data-gem></b><b class="pill num" data-money></b><button class="close" aria-label="Fermer">✕</button></header>
      <div class="tabs shoptabs">${tabs().map(([k, ic, t]) => `<button data-t="${k}"><i>${ic}</i>${t}<em></em></button>`).join('')}</div><div class="body shop"></div>`, 'shop');
    this.sheet.querySelectorAll('.shoptabs button').forEach((b) => b.addEventListener('click', () => { sfx('click'); this.stab = b.dataset.t; this._fillShop(); }));
    this._fillShop();
  },
  _shopSoon() {
    if (this._ss) return;
    this._ss = true;
    queueMicrotask(() => { this._ss = false; if (this.mode === 'shop' && this.sheet.classList.contains('open')) this._fillShop(true); });
  },

  _fillShop(keep) {
    const body = this.sheet.querySelector('.body.shop');
    if (!body) return;
    this.pager.page = keep ? this.pager.page : 0;
    this.sheet.querySelectorAll('.shoptabs button').forEach((b) => {
      b.classList.toggle('on', b.dataset.t === this.stab);
      b.querySelector('em').textContent = b.dataset.t === 'gratuit' ? (giftReady() ? 1 : 0) + (seasonReady() ? 1 : 0) || '' : '';
    });
    const pills = () => { const a = this.sheet.querySelector('[data-gem]'), m = this.sheet.querySelector('[data-money]'); if (a) a.textContent = '💎 ' + bank.gems; if (m) m.textContent = fmtShort(this.g.state.money); };
    pills();
    this.live = pills;
    body.innerHTML = '';
    body.dataset.tab = this.stab;
    ({ offres: () => this._shopOffers(body), ouvriers: () => this._shopWorkers(body), monnaie: () => this._shopMoney(body), gemmes: () => this._shopGems(body), gratuit: () => this._shopFree(body) })[this.stab]();
    if (payMode() === 'simulé' && this.stab !== 'gratuit') body.insertAdjacentHTML('afterbegin', '<p class="desc faux">🧪 Paiements simulés : aucun argent réel n’est débité.</p>');
    this._more();
  },

  /** carte : icône, nom, texte, et un ou deux boutons { t, go, cls } */
  _scard(o) {
    const c = el('scard' + (o.cls ? ' ' + o.cls : ''));
    if (o.color) c.style.setProperty('--c', o.color);
    c.innerHTML = `${o.tag ? `<em class="stag">${esc(o.tag)}</em>` : ''}<span class="sico">${o.icon}</span><span class="stxt"><b>${esc(o.name)}</b>${o.desc ? `<p>${esc(o.desc)}</p>` : ''}${o.extra || ''}</span><span class="sbtns"></span>`;
    const box = c.querySelector('.sbtns');
    for (const b of o.btns || []) {
      const e = el('sbtn num ' + (b.cls || ''), b.t, 'button');
      if (b.off) e.classList.add('off');
      e.addEventListener('click', () => { sfx(b.off ? 'error' : 'click'); b.go?.(); });
      box.append(e);
    }
    return c;
  },
  _eurBtn(sku) { return { t: price(productOf(sku)), cls: 'eur', go: () => this._checkout(sku) }; },
  _gemBtn(n, go) { return { t: `💎 ${n}`, cls: 'gem', off: bank.gems < n, go: () => this._spend(n, go) }; },

  /** dépense de gemmes ; au-dessus de 100, on demande confirmation */
  _spend(n, go, what = '') {
    if (bank.gems < n) { this.toast(`Il manque ${n - bank.gems} 💎`, '💎', 'bad'); this.stab = gemTab(); if (this.mode === 'shop') this._fillShop(); return; }
    const doIt = () => { if (spendGems(n)) { go(); this.g.save(); } };
    if (n < 100) { doIt(); return; }
    this._modal(`<h2>💎 ${n}</h2><p class="sub">${esc(what || 'Confirmer cet achat ?')}</p><button class="big ok">Confirmer</button><button class="big alt ok2">Annuler</button>`);
    this.modal.querySelector('.ok').addEventListener('click', doIt);
    this.modal.querySelector('.ok2').addEventListener('click', () => this.modal.classList.remove('open'));
  },

  /** ce que contient un produit, ligne par ligne */
  _contents(sku) {
    const p = productOf(sku), w = sku.startsWith('ouvrier_') ? [sku.replace('ouvrier_', '')] : p.workers || [], rows = [];
    if (p.gems) rows.push(['💎 Gemmes', `+${p.gems}`]);
    for (const id of w) rows.push([`${WORKERS[id].icon} ${WORKERS[id].name}`, owns(id) ? 'Déjà dans ton équipe' : WORKERS[id].job]);
    if (p.days) rows.push(['💰 Argent de la station', '+' + fmtMoney(niceMoney(dayProfit(this.g) * p.days))]);
    if (p.daily) rows.push(['🎿 Chaque jour', `+${p.daily} 💎`], ['📅 Durée', '30 jours, sans renouvellement']);
    if (p.noads) rows.push(['🚫 Pubs entre les jours', 'Retirées'], ['🎬 Bonus vidéo', 'Sans regarder']);
    return rows;
  },
  /** page de commande : le contenu, le prix, puis le paiement */
  _checkout(sku) {
    const p = productOf(sku), rows = this._contents(sku);
    const apart = sku === 'equipe' ? Object.keys(WORKERS).reduce((a, id) => a + productOf(workerSku(id)).eur, 0) : 0;
    const per = p.gems && p.kind === 'c' ? `${((p.eur / p.gems) * 100).toFixed(2).replace('.', ',')} € les 100 💎` : '';
    this._modal(`<div class="order"><span class="sico">${p.icon}</span><h2>${esc(p.name)}</h2>${p.desc ? `<p class="sub">${esc(p.desc)}</p>` : ''}
      <div class="box${rows.length > 3 ? ' duo' : ''}">${rows.map(([a, v]) => `<div class="kv"><span>${a}</span><b class="num">${esc(v)}</b></div>`).join('')}${apart ? `<div class="kv"><span>Achetés séparément</span><b class="num">${apart.toFixed(2).replace('.', ',')} €</b></div>` : ''}${per ? `<div class="kv"><span>Soit</span><b class="num">${per}</b></div>` : ''}<div class="kv total"><span>Total</span><b class="num">${price(p)}</b></div></div>
      <p class="desc legal">${p.kind === 'c' ? 'Gemmes ajoutées tout de suite.' : p.kind === 's' ? 'Un seul paiement, aucun abonnement.' : 'Un seul paiement, gardé pour toujours dans tous les mondes.'}</p>
      <div class="obtns"><button class="big ok">Payer · ${price(p)}</button><button class="big alt ok2">Annuler</button></div></div>`);
    this.modal.querySelector('.ok2').addEventListener('click', () => this.modal.classList.remove('open'));
    this.modal.querySelector('.ok').addEventListener('click', () => (canPay() ? this._buy(sku) : this._payStop(sku)));
  },
  /** le parcours s'arrête ici tant qu'aucun magasin n'est branché : rien n'est demandé, rien n'est débité */
  _payStop(sku) {
    const p = productOf(sku);
    this._modal(`<div class="order"><span class="sico">🔒</span><h2>Paiement pas encore ouvert</h2><p class="sub">${esc(p.name)} · ${price(p)}</p>
      <div class="box"><div class="kv"><span>💳 Somme débitée</span><b class="num">0,00 €</b></div><div class="kv"><span>🛒 Les achats</span><b>Arrivent bientôt</b></div></div>
      <p class="desc legal">En attendant, les gemmes se gagnent en jouant : niveaux, objectifs, médailles, cadeau du jour.</p>
      <div class="obtns"><button class="big ok">Gagner des gemmes</button><button class="big alt ok2">Retour à la boutique</button></div></div>`);
    this.modal.querySelector('.ok').addEventListener('click', () => this.openShop('gratuit'));
    this.modal.querySelector('.ok2').addEventListener('click', () => this.modal.classList.remove('open'));
  },
  async _buy(sku) {
    const r = await buy(sku);
    if (!r?.ok) { if (r?.reason && r.reason !== 'annulé') this.toast(r.reason === 'refusé' ? 'Paiement refusé' : 'Achat impossible : ' + r.reason, '💳', 'bad'); return; }
    this._deliver(sku, r.ref);
  },
  _deliver(sku, ref) {
    const name = productOf(sku)?.name;
    const p = grant(sku, ref);
    if (!p) return;
    if (p.days) this.g.earn('bonus', niceMoney(dayProfit(this.g) * p.days));
    this.g.save();
    sfx('buy');
    this.extras?.fireworks(5);
    this._modal(`<h2>🎉 Merci !</h2><p class="sub">${esc(name)}</p><div class="box">${p.gems ? `<div class="kv"><span>💎 Gemmes</span><b class="num good">+${p.gems}</b></div>` : ''}${(p.workers || []).map((w) => `<div class="kv"><span>${WORKERS[w].icon} ${esc(WORKERS[w].name)}</span><b>${esc(WORKERS[w].job)}</b></div>`).join('')}${p.noads ? '<div class="kv"><span>🚫 Pubs entre les jours</span><b>Retirées</b></div>' : ''}${p.days30 ? `<div class="kv"><span>🎿 Carte de saison</span><b>${seasonDays()} jours</b></div>` : ''}${p.days ? '<div class="kv"><span>💰 Argent</span><b>Versé</b></div>' : ''}</div><button class="big ok">Super !</button>`);
  },

  // ─── onglets ───
  _shopOffers(body) {
    for (const sku of ['depart', 'equipe', 'carte', 'sanspub']) {
      const p = PRODUCTS[sku], done = (p.kind === 'u' && bought(sku)) || (sku === 'equipe' && Object.keys(WORKERS).every(owns));
      const run = sku === 'carte' && seasonOn();
      body.append(this._scard({ ...p, cls: 'xl' + (p.best ? ' best' : '') + (done ? ' done' : ''), tag: done ? 'Acheté' : run ? `Encore ${seasonDays()} j` : p.tag, extra: sku === 'equipe' ? `<span class="wkrow">${Object.values(WORKERS).map((w) => w.icon).join(' ')}</span><span class="sper num">Séparément : ${Object.keys(WORKERS).reduce((a, id) => a + productOf(workerSku(id)).eur, 0).toFixed(2).replace('.', ',')} €</span>` : '', btns: done ? [{ t: '✔', off: true }] : [this._eurBtn(sku)] }));
    }
    body.insertAdjacentHTML('beforeend', '<p class="desc shopnote">Tout se gagne aussi en jouant. Les achats valent dans tous les mondes et restent après une remise à zéro.</p>');
    const r = el('linkbtn', '↩︎ Restaurer mes achats', 'button');
    r.addEventListener('click', async () => { sfx('click'); const l = await restore(); for (const s of l) if (!bought(s)) grant(s, 'restauration ' + s); this.toast(l.length ? `${l.length} achat${l.length > 1 ? 's' : ''} retrouvé${l.length > 1 ? 's' : ''}` : 'Aucun achat à restaurer', '↩︎'); });
    body.append(r);
  },

  _shopWorkers(body) {
    for (const id in WORKERS) {
      const w = WORKERS[id], mine = owns(id), tr = trialLeft(id), on = works(id), d = bank.done[id];
      const stat = d?.n ? `<span class="sstat num">${d.n} ${esc(w.unit)}${d.n > 1 ? (w.unit.includes(' ') ? '' : 's') : ''}${d.m >= 1 ? ` · +${fmtShort(d.m)}` : ''}</span>` : '';
      const btns = mine || tr ? [{ t: on ? '🟢 Actif' : '⏸ En pause', cls: on ? 'on' : 'off2', go: () => { pauseWorker(id, on); } }] : [this._gemBtn(w.gem, () => { hire(id); this._hired(id); }), ...(euros() ? [this._eurBtn(workerSku(id))] : [])];
      if (!mine && tr) btns.push(this._gemBtn(w.gem, () => { hire(id); this._hired(id); }));
      body.append(this._scard({ icon: w.icon, name: `${w.name} · ${w.job}`, desc: w.desc, color: w.color, cls: 'worker row' + (mine ? ' mine' : ''), tag: mine ? 'Embauché' : tr ? `Essai ${left(tr)}` : '', extra: stat, btns }));
    }
  },
  _hired(id) {
    const w = WORKERS[id];
    sfx('buy');
    this.extras?.fireworks(3);
    this.banner(`${w.name} EST LÀ !`, w.job, w.icon, 'gold');
  },

  _shopMoney(body) {
    const G = this.g;
    body.insertAdjacentHTML('beforeend', '<div class="sec">Argent de la station</div>');
    for (const m of MONEY) {
      const n = niceMoney(dayProfit(G) * m.days);
      body.append(this._scard({ ...m, cls: 'row', name: fmtMoney(n), desc: `${m.name} · ${m.days} jour${m.days > 1 ? 's' : ''} de bénéfices`, btns: [this._gemBtn(m.gem, () => { G.earn('bonus', n); sfx('coin2'); this.banner('+' + fmtMoney(n), m.name, m.icon, 'gold'); })] }));
    }
    body.insertAdjacentHTML('beforeend', '<div class="sec">Coups de pouce</div>');
    for (const b of BOOSTS) body.append(this._scard({ ...b, cls: 'row', btns: [this._gemBtn(b.gem, () => this._boost(b.id))] }));
  },
  _boost(id, minutes = 10) {
    const G = this.g, S = G.state;
    if (id === 'x2') { S.boost = Math.min(3600, S.boost + minutes * 60); this.banner('RECETTES ×2', `Pendant ${minutes} minutes`, '⚡', 'gold'); sfx('boost'); }
    else if (id === 'bus') { let n = 0; for (let k = 0; k < 40; k++) if (G.sim.count < G.capacity() + 40 && G.sim.spawn()) n++; this.banner(`+${n} SKIEURS`, 'Les cars arrivent', '🚌', 'gold'); sfx('win'); }
    else if (id === 'poudre') { S.nextWeather = 'snow'; this.banner('POUDREUSE', 'Il neigera cette nuit', '❄️', 'gold'); sfx('win'); }
    else if (id === 'star') { S.rating = clamp(S.rating + 0.3, 0.3, 5); this.banner('PASSAGE À LA TÉLÉ', 'Note +0,3', '📺', 'gold'); sfx('win'); }
  },

  _shopGems(body) {
    for (const sku in PRODUCTS) if (PRODUCTS[sku].gems && PRODUCTS[sku].kind === 'c') { const p = PRODUCTS[sku]; body.append(this._scard({ ...p, icon: '💎'.repeat(Math.min(3, 1 + Math.floor(p.gems / 900))), cls: 'gempack' + (p.best ? ' best' : ''), extra: `<span class="sper num">${((p.eur / p.gems) * 100).toFixed(2).replace('.', ',')} € les 100</span>`, btns: [this._eurBtn(sku)] })); }
    this._gemWays(body);
  },

  _gemWays(body) {
    body.insertAdjacentHTML('beforeend', `<div class="sec">En gagner en jouant</div><div class="box cells gemway"><div class="kv"><span>⬆️ Niveau de station</span><b class="num">+${EARN.level}</b></div><div class="kv"><span>🎯 Objectif</span><b class="num">+${EARN.objective}</b></div><div class="kv"><span>🥇 Médaille d’or</span><b class="num">+${EARN.gold}</b></div><div class="kv"><span>🔗 Combo complet</span><b class="num">+${EARN.combo}</b></div><div class="kv"><span>⭐ Étoile du monde</span><b class="num">+${EARN.star}</b></div><div class="kv"><span>🎁 Cadeau du jour</span><b class="num">+${EARN.daily[0]} à ${EARN.daily.at(-1)}</b></div></div>`);
  },

  _shopFree(body) {
    const gift = giftReady(), n = giftNext();
    body.append(this._scard({ icon: '🎁', name: 'Cadeau du jour', desc: gift ? 'Reviens chaque jour : il grossit.' : 'Déjà pris. À demain !', cls: gift ? 'best' : '', tag: gift ? '' : 'Pris', btns: [gift ? { t: `+${n} 💎`, cls: 'free', go: () => { const k = takeGift(); if (k) { sfx('win'); this.banner(`+${k} GEMMES`, 'Cadeau du jour', '🎁', 'gold'); } } } : { t: '✔', off: true }] }));
    if (seasonOn()) body.append(this._scard({ icon: '🎿', name: 'Carte de saison', desc: `Encore ${seasonDays()} jours`, btns: [seasonReady() ? { t: `+${PRODUCTS.carte.daily} 💎`, cls: 'free', go: () => { const k = takeSeason(); if (k) { sfx('win'); this.banner(`+${k} GEMMES`, 'Carte de saison', '🎿', 'gold'); } } } : { t: '✔', off: true }] }));
    if (!euros()) this._gemWays(body);
    for (const id in REWARDS) {
      const r = REWARDS[id];
      if (r.hidden || !videos()) continue;
      const k = adsLeft(id), ok = canReward(id);
      body.append(this._scard({ ...r, tag: k ? `${k} aujourd’hui` : 'Demain', btns: [{ t: bank.noads ? 'Prendre' : '🎬 Regarder', cls: 'ad', off: !ok, go: () => (ok ? this._reward(id) : this.toast(k ? 'Les vidéos arrivent bientôt' : 'C’est fini pour aujourd’hui', '🎬')) }] }));
    }
  },
  async _reward(id) {
    if (!(await rewarded(id))) return;
    if (id === 'gemmes') { addGems(5); sfx('win'); this.banner('+5 GEMMES', 'Merci !', '💎', 'gold'); }
    else if (id === 'x2') this._boost('x2', 4);
    else if (id === 'essai') {
      const w = pick(Object.keys(WORKERS).filter((x) => !owns(x) && !trialLeft(x)));
      if (!w) { addGems(10); this.banner('+10 GEMMES', 'Ton équipe est déjà complète', '💎', 'gold'); return; }
      tryWorker(w, 15);
      this._hired(w);
    }
  },

  // ────────── bonus vidéo dans les bilans ──────────
  /** ajoute un bouton « vidéo » au-dessus du bouton de fermeture d'une fenêtre */
  _adButton(id, label, done) {
    if (!canReward(id)) return;
    const b = el('big adb num', `${bank.noads ? '🎁' : '🎬'} ${label}`, 'button');
    this.modal.querySelector('.ok').before(b);
    b.addEventListener('click', async () => {
      sfx('click');
      b.disabled = true;
      if (await rewarded(id)) { b.textContent = '✔ ' + done(); sfx('win'); b.classList.add('got'); } else b.disabled = false;
    });
    this._fitModal();
  },
  /** pause pub entre deux jours (rare, jamais pour les acheteurs) */
  async _dayBreak(day) { await betweenDays(day); },

  // ────────── simulateurs (tests) ──────────
  _fakePay(sku, p) {
    return new Promise((res) => {
      const o = el('fauxpay', `<div class="fauxbox"><em>🧪 PAIEMENT SIMULÉ</em><span class="sico">${p.icon}</span><b>${esc(p.name)}</b><span class="num fauxprix">${price(p)}</span><p>Aucun argent n’est débité, aucune carte n’est demandée.</p><button class="big ok" data-r="ok">Payer (faux)</button><div class="row2"><button class="big alt" data-r="non">Simuler un refus</button><button class="big grey" data-r="stop">Annuler</button></div></div>`);
      document.getElementById('app').append(o);
      o.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
        sfx('click');
        const r = b.dataset.r;
        if (r === 'ok') { o.querySelector('.fauxbox').innerHTML = '<span class="sico sablier">⏳</span><b>Traitement…</b>'; setTimeout(() => { o.remove(); res({ ok: true, ref: 'faux-' + sku + '-' + Date.now() }); }, 700); return; }
        o.remove();
        res({ ok: false, reason: r === 'non' ? 'refusé' : 'annulé' });
      }));
    });
  },
  _fakeAd(kind) {
    return new Promise((res) => {
      const ad = pick([['🥾', 'Bottes Chaudes', 'Tes orteils te diront merci.'], ['🧀', 'Fromagerie du Pic', 'Une raclette, vite !'], ['🧤', 'Moufles & Cie', 'Deux achetées, deux offertes.'], ['☕', 'Choco Minute', 'Le chocolat chaud qui fume.']]);
      const o = el('fauxad', `<div class="fauxbox"><em>🧪 PUB SIMULÉE</em><span class="sico">${ad[0]}</span><b>${ad[1]}</b><p>${ad[2]}</p><div class="adbar"><i></i></div><button class="big grey" data-x>Fermer (sans récompense)</button></div>`);
      document.getElementById('app').append(o);
      let t = kind === 'rewarded' ? 5 : 3, done = false;
      const bar = o.querySelector('.adbar i'), x = o.querySelector('[data-x]'), T = t;
      if (kind !== 'rewarded') x.textContent = `Passer dans ${t} s`;
      const end = (ok) => { if (done) return; done = true; clearInterval(iv); o.remove(); res(ok); };
      const iv = setInterval(() => {
        t -= 0.1;
        bar.style.width = (100 * (1 - t / T)).toFixed(0) + '%';
        if (kind !== 'rewarded') x.textContent = t > 0 ? `Passer dans ${Math.ceil(t)} s` : 'Fermer ✕';
        if (t <= 0) { clearInterval(iv); if (kind === 'rewarded') { x.textContent = '🎁 Prendre la récompense'; x.className = 'big ok'; } }
      }, 100);
      x.addEventListener('click', () => { if (kind === 'rewarded') end(t <= 0); else if (t <= 0) end(true); });
    });
  },
};

export function installShop(HUD) { Object.assign(HUD.prototype, METHODS); }
