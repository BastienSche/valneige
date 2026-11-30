import {
  BUILDINGS, PLOTS, LIFTS, SLOPES, MASSIFS, DIFF, FUN, OBJECTIVES, WEATHERS, SLOPE_LEVELS, LIFT_TYPES,
  T_ARRIVE, T_OPEN, T_CLOSE, T_LAST_ARRIVAL, T_END, T_MORNING, SEC_PER_MIN_DAY, SEC_PER_MIN_NIGHT,
  START_MONEY, START_TICKET, BASE_CAPACITY, lv, gx, slopeQ, goldCost, MAX_LEVEL, ECON, THEME, DISTRICTS, TOWN, footBox, UNLOCK, UNLOCK_TOOL, STYLES, LIFT_KITS, LIFT_NAMES, PISTE_NAMES, MAX_SLOPES, MAX_LIFTS, RANKS, xpFor, diffOf,
} from './config.js';
import { Facility } from './sim/facility.js';
import { VisitorSim } from './sim/visitors.js';
import { clamp, lerp, pick, weightedPick, rand, fmtMoney } from './util.js';
import { heightAt } from './world/terrain.js';
import { storeSave, clearSave, reload } from './native.js';
import { META_KEY, meta, saveMeta, saveKey, talent } from './meta.js';
import { CAMPAIGNS, newQuests, questDef } from './progress.js';
import { smoothRun } from './world/router.js';
import { GroundPath } from './world/paths.js';
import { PlotEntity } from './world/world.js';
import { placeError } from './place.js';
import { tileRect, clearQuote } from './clear.js';
import { backup, backups, healthy, repair } from './saves.js';
import { note } from './journal.js';
import { works, worked, addGems } from './shop/bank.js';
import { EARN } from './shop/catalog.js';
import { tricheTick, niveau } from './triche.js'; // triche
import { convert, convertCost } from './eco.js';
import { limitOf, goldGate, copyWeight, refreshCombos, worldCombos, COMBOS } from './advisor.js';

const OPT0 = {};
const MAX_VISITORS = 340;
export const REV_LABEL = {
  forfaits: '🎟️ Forfaits', restauration: '🍽️ Bars & restaurants', location: '🎿 Location', ecole: '🧑‍🏫 École de ski', loisirs: '🎳 Loisirs', commerce: '🛍️ Boutiques', spa: '♨️ Spa', hebergement: '🛏️ Hébergement', bonus: '🎯 Objectifs', parking: '🅿️ Parking & services', filiales: '🌍 Autres stations',
};

const COMPLAINTS = {
  queue: ['Trop d’attente aux remontées…', 'Améliore ou ajoute une remontée'],
  wait: ['On attend partout, c’est long !', 'Agrandis bar et restaurants'],
  waitTicket: ['La file à la billetterie est interminable.', 'Ajoute des guichets'],
  toilet: ['Impossible de trouver des toilettes libres !', 'Améliore les toilettes'],
  food: ['Rien à manger, on meurt de faim.', 'Ouvre plus de restauration'],
  rental: ['Pas de location de skis ? On est repartis.', 'Construis la location de skis'],
  price: ['Le forfait est beaucoup trop cher.', 'Baisse le prix du forfait'],
  priceF: ['Les prix des services sont abusifs.', 'Baisse les prix dans la fiche du bâtiment'],
  crowd: ['Les pistes sont bondées.', 'Ouvre de nouvelles pistes'],
  safety: ['Je suis tombé et personne n’est venu.', 'Construis un poste de secours'],
  lodging: ['Plus une chambre de libre !', 'Construis chalets ou hôtel'],
};

function newDay() {
  return { visitors: 0, refused: 0, revenue: {}, q: {}, tickets: 0, satSum: 0, satN: 0, complaints: {}, peak: 0, guests: 0 };
}

function freshState() {
  return {
    v: 1, name: ECON.name, money: START_MONEY, day: 1, minutes: T_ARRIVE - 15, speed: 1, ticketPrice: START_TICKET * ECON.mult, rating: 2.6,
    weather: 'sun', nextWeather: 'cloud', powder: false,
    plots: {}, lifts: {}, slopes: {}, guests: {}, today: newDay(), history: [],
    totals: { visitors: 0, earned: 0, bestProfit: 0, bestVisitors: 0, bestRides: 0 },
    objectives: [], opt: {}, hist: {}, risk: {}, camp: null, quests: null, custom: { slopes: [], lifts: [], plots: [], n: 0 }, place: {}, clear: {}, districts: {}, massifs: {}, xp: 0, level: 1, ski: {}, flags: {}, boost: 0, settings: { sound: true, music: true, haptics: true, quality: 'high', ui: 1 }, savedAt: Date.now(), closed: false, intro: false,
  };
}

export class Game {
  constructor(world) {
    this.world = world;
    this.mult = ECON.mult;
    this.key = saveKey(ECON.id);
    this.station = ECON.id;
    this.sid = Math.random().toString(36).slice(2); // cet onglet
    this.lastSeen = 0;
    this.incomeWindow = [];
    this.handlers = {};
    this.comboMul = {};
    this.comboStars = {};
    this.facilities = {};
    this.reserved = {};
    this.park = {}; // parkings du jour : { n, r }
    worldCombos(ECON.id);
    this.state = freshState();
    this.hadSave = false;
    this.load();
    this._wallet();
    this._restore();
    this.sim = new VisitorSim(this);
    this._afterLoad();
    this._objT = 0;
    this._saveT = 0;
  }

  // ────────── évènements ──────────
  on(ev, fn) { (this.handlers[ev] ||= []).push(fn); }
  emit(ev, ...a) { for (const f of this.handlers[ev] || []) f(...a); }
  toast(msg, icon = '', kind = '') { this.emit('toast', msg, icon, kind); }
  bubble(v, e) { this.emit('bubble', v, e); }
  /** gemmes gagnées en jouant */
  gems(n, why) { addGems(n); this.emit('gems', n, why); }
  complain(k) { const c = this.state.today.complaints; c[k] = (c[k] || 0) + 1; }

  // ────────── sauvegarde ──────────
  load() {
    let raw = null;
    try { raw = localStorage.getItem(this.key); } catch { /* stockage indisponible */ }
    if (!raw) return;
    const use = (txt) => {
      const s = JSON.parse(txt);
      if (s.v !== 1) throw new Error('version ' + s.v);
      const f = freshState();
      this.state = { ...f, ...s, today: { ...newDay(), ...s.today }, settings: { ...f.settings, ...s.settings }, totals: { ...f.totals, ...s.totals }, custom: { ...f.custom, ...s.custom } };
      this.repaired = repair(this.state, f, this.key);
      this.hadSave = true;
      this.lastSeen = s.savedAt || 0;
    };
    try {
      use(raw);
      backup(this.key, raw, 'auto');
    } catch (e) {
      // jamais d'écrasement : la partie illisible est mise de côté, on repart de la dernière copie
      console.error('Sauvegarde illisible', e);
      try { localStorage.setItem(this.key + '.illisible', raw); } catch { /* rien */ }
      for (const b of backups(this.key).reverse()) { try { use(b.json); this.rescued = true; break; } catch { /* copie suivante */ } }
    }
  }

  /** vrai si un autre onglet a sauvegardé depuis : on ne doit surtout pas écraser sa partie */
  _overtaken() {
    try {
      const o = JSON.parse(localStorage.getItem(this.key) || 'null');
      return !!o && !!o.sid && o.sid !== this.sid && (o.savedAt || 0) > this.lastSeen;
    } catch { return false; }
  }

  save() {
    if (this.noSave) return;
    if (this._overtaken()) {
      this.noSave = true;
      this.emit('stale');
      return;
    }
    this._health();
    this.lastSeen = this.state.savedAt = Date.now();
    this.state.sid = this.sid;
    storeSave(this.key, JSON.stringify(this.state));
    // l'argent est commun à toutes les stations
    meta.wallet = this.state.money;
    meta.eco = 2;
    saveMeta();
  }

  /** aucune valeur invalide ne part dans la sauvegarde : on reprend la dernière bonne */
  _health() {
    const S = this.state;
    if (healthy(S)) { this._good = { money: S.money, day: S.day, minutes: S.minutes, rating: S.rating, ticketPrice: S.ticketPrice, xp: S.xp, level: S.level, earned: S.totals.earned }; return; }
    const bad = Object.keys(this._good || {}).filter((k) => k !== 'earned' && !Number.isFinite(S[k]));
    note('Valeur invalide : ' + bad.join(', '));
    for (const k of bad) S[k] = this._good[k];
    if (!Number.isFinite(S.totals.earned)) S.totals.earned = this._good?.earned || 0;
  }

  backupNow(why) { backup(this.key, JSON.stringify(this.state), why); }

  /** argent commun : on le reprend en arrivant ; les anciennes parties (un compte par station) sont réunies et converties */
  _wallet() {
    const S = this.state, was = S.eco;
    if (S.triche) { meta.triche = { avant: S.triche.avant * convert(ECON.id, S.eco) }; delete S.triche; }
    if (S.tricheNiv) { meta.tricheNiv = true; delete S.tricheNiv; }
    if (S.eco !== 2) {
      const k = this.hadSave ? convert(ECON.id, S.eco) : 1, c = this.hadSave ? convertCost(ECON.id, S.eco) : 1;
      S.eco = 2;
      if (k !== 1) {
        const all = (o, f) => { for (const x in o || {}) if (Number.isFinite(o[x])) o[x] *= f; };
        S.money *= k;
        S.ticketPrice = Math.max(1, Math.round(S.ticketPrice * k));
        for (const x of ['earned', 'bestProfit']) S.totals[x] *= k;
        for (const h of S.history) for (const x of ['revenue', 'upkeep', 'profit']) h[x] *= k;
        for (const id in S.hist) for (const h of S.hist[id]) h.r *= k;
        all(S.today.revenue, k); all(S.tg, k); all(S.sg, k);
        for (const h of S.catHist || []) all(h, k);
        for (const d of [...S.custom.slopes, ...S.custom.lifts]) { d.cost *= c; d.upgrade = d.upgrade.map((x) => Math.round(x * c)); }
        for (const p of S.custom.plots) if (p.cost) p.cost = Math.round(p.cost * c);
      }
    }
    if (meta.eco !== 2) {
      // on additionne les comptes séparés des stations ; celles déjà réunies partagent le même, compté une fois
      const acc = [{ m: S.money, one: was === 2, t: Infinity }];
      for (const id of meta.owned) {
        if (id === ECON.id) continue;
        try {
          const o = JSON.parse(localStorage.getItem(saveKey(id)) || 'null');
          if (Number.isFinite(o?.money) && !o.triche && o.money < 4e15) acc.push({ m: o.money * convert(id, o.eco), one: o.eco === 2, t: o.savedAt || 0 });
        } catch { /* station illisible */ }
        if (meta.stats[id]) meta.stats[id].profit = (meta.stats[id].profit || 0) * convert(id, 0);
      }
      const last = acc.filter((x) => x.one).sort((x, y) => y.t - x.t)[0];
      const sum = acc.reduce((n, x) => n + (x.one ? 0 : x.m), 0) + (last ? last.m : 0);
      meta.wallet = meta.triche ? S.money : sum;
      meta.eco = 2;
      S.money = meta.wallet;
    } else if (Number.isFinite(meta.wallet)) S.money = meta.wallet;
    // on n'arrive jamais les poches vides dans une nouvelle station
    if (!this.hadSave) S.money = Math.max(S.money, START_MONEY * (ECON.id === 'valneige' ? 1 : ECON.mult * ECON.hard * 2.5));
  }

  reset() {
    if (meta.owned.length < 2) { meta.wallet = null; storeSave(META_KEY, JSON.stringify(meta)); }
    this.backupNow('avant remise à zéro');
    this.noSave = true;
    clearSave(this.key).finally(() => reload());
  }

  _restore() {
    const S = this.state;
    if (!this.hadSave) {
      for (const p of PLOTS) if (p.start) S.plots[p.id] = 1;
      for (const id in LIFTS) if (LIFTS[id].start) S.lifts[id] = 1;
      for (const id in SLOPES) if (SLOPES[id].start) S.slopes[id] = 1;
    }
    const W = this.world;
    for (const id in DISTRICTS) if (S.districts[id]) W.openDistrict(id);
    for (const k in S.clear) W.cutTrees(tileRect(k), true);
    for (const id in S.place) if (W.plots[id]) { const p = S.place[id]; W.plots[id].moveTo(p.x, p.z, p.rot); }
    for (const p of S.custom.plots) this._addPlot(p);
    for (const id in S.plots) { const e = W.plots[id]; if (e && !e.plot.mountain) W.prepare(id, e.type, e.pos.x, e.pos.z, e.rot, false); }
    W.settle();
    for (const id in MASSIFS) if (S.massifs[id]) W.raiseMassif(id, true, () => this._openHub(id));
    for (const d of S.custom.lifts) { LIFTS[d.id] = d; d.slopes = []; W.addLift(d.id); }
    for (const d of S.custom.slopes) { this._registerSlope(d); W.addSlope(d.id); }
    for (const id in S.slopes) W.carveSlope(id, true);
    for (const id in W.slopes) W.slopes[id].reshape();
    for (const id in S.slopes) { W.slopes[id].build(S.slopes[id], true); W.nature.clear('slope:' + id, true); }
    W.nature.ground((x, z) => z < 40);
    for (const id in S.lifts) { W.lifts[id].build(S.lifts[id], true); W.nature.clear('lift:' + id, true); }
    for (const id in S.plots) { W.plots[id].setLevel(S.plots[id], true); this._addFacility(id); }
    if (S.speed === 4 && !this.can('speed4')) S.speed = 2;
    this.refreshMarkers();
    W.ways.rebuild(this);
    W.refreshCannons();
    W.setName(S.name);
  }

  /** recettes gagnées pendant l'absence (jeu fermé ou en arrière-plan). */
  awayGains(secs) {
    const S = this.state;
    const last = S.history[S.history.length - 1];
    const veilleur = works('gaspard');
    secs = clamp(Number.isFinite(secs) ? secs : 0, 0, (veilleur ? 12 : 4) * 3600);
    this.offline = null;
    if (!last || last.profit <= 0 || secs <= 120) return false;
    const gain = Math.round((last.profit / 330) * secs * 0.05 * (1 + 0.3 * talent('nuit')) * (veilleur ? 2 : 1));
    if (gain <= 10) return false;
    if (veilleur) worked('gaspard', 1, gain / 2);
    S.money += gain;
    const nk = 0.3 * talent('nuit');
    this._tg('nuit', (gain * nk) / (1 + nk));
    this.offline = { gain, secs };
    return true;
  }

  _afterLoad() {
    const S = this.state;
    for (const k in S.opt) this.applyOpt(...k.split(':'));
    this._applyTalents();
    S.quests ||= newQuests(this);
    refreshCombos(this);
    this._applyTalents();
    if (!this.hadSave) return;
    this.awayGains((Date.now() - S.savedAt) / 1000);
    // repeuple la station si on revient en pleine journée
    if (S.minutes > T_OPEN && S.minutes < T_CLOSE - 60) {
      const n = Math.min(this.capacity() * 0.6, 8 + this.arrivalRate() * 110, 160);
      const lifts = Object.values(this.world.lifts).filter((l) => l.built);
      for (let i = 0; i < n; i++) {
        const v = this.sim.spawn({ quiet: true });
        if (!v) break;
        S.today.visitors--;
        S.totals.visitors--;
        v.hasTicket = v.hasGear = true;
        v.zone = 'snow';
        const l = pick(lifts.filter((x) => !x.def.from && !x.def.at));
        v.pos.set(l.base.x + rand(-16, 16), 0, rand(34, 41));
        v.pos.y = heightAt(v.pos.x, v.pos.z);
      }
    }
    for (const id in S.guests) this._queueMorning(id, S.minutes < T_ARRIVE ? S.guests[id] : 0);
  }

  _registerSlope(d) {
    SLOPES[d.id] = d;
    const L = LIFTS[d.lift];
    if (L && !L.slopes.includes(d.id)) L.slopes.push(d.id);
  }

  // ────────── tracé libre ──────────
  customCount(kind) { return this.state.custom[kind].length; }
  freeName(list, used) {
    const free = list.filter((n) => !used.includes(n));
    return free.length ? pick(free) : `${pick(list)} ${this.state.custom.n + 1}`;
  }
  maxSlopes() { return Math.round(MAX_SLOPES * (0.6 + 0.4 * ECON.crowd)) + this.ownedMassifs().reduce((a, m) => a + m.slopes, 0); }
  maxLifts() { return Math.round(MAX_LIFTS * ECON.crowd) + this.ownedMassifs().reduce((a, m) => a + m.lifts, 0); }
  ownedMassifs() { return Object.keys(this.state.massifs).map((id) => MASSIFS[id]); }

  // ────────── massifs ──────────
  massifInfo(id) {
    const M = MASSIFS[id];
    const need = this.needOf('massif', id, M.req), reqOk = !need;
    return { kind: 'massif', id, def: M, name: M.name, icon: M.icon, desc: M.desc, level: this.state.massifs[id] ? 1 : 0, max: 1, cost: Math.round(M.cost * this.disc()), req: M.req, reqOk, need, upCost: null };
  }

  buyMassif(id) {
    const S = this.state;
    const i = this.massifInfo(id);
    if (i.level || this.world.growing) return false;
    if (!i.reqOk) { this.emit('sfx', 'error'); this.toast(`Nécessite : ${i.need}`, '🔒', 'bad'); return false; }
    if (S.money < i.cost) { this.emit('sfx', 'error'); this.toast(`Il manque ${fmtMoney(i.cost - S.money)}`, '💰', 'bad'); return false; }
    this._spend(i.cost);
    S.massifs[id] = { at: S.day };
    this.save();
    this.emit('sfx', 'quake');
    this.emit('massif', id);
    this.world.raiseMassif(id, false, () => {
      this._openHub(id);
      this._applyTalents();
      this.count('built');
      this.addXp(30 + this._sq(i.cost) * 1.2);
      this.refreshMarkers();
      this.emit('sfx', 'level');
      this.emit('massifDone', id);
      this.checkObjectives();
      this.save();
    });
    return true;
  }

  /** plateau d'altitude : téléphérique d'accès, piste de retour, emplacement de refuge */
  _openHub(id) {
    const M = MASSIFS[id], S = this.state, W = this.world;
    const live = !!this.sim;
    if (!M.hub) return;
    const lid = 'l' + id, sid = 's' + id, pid = 'r' + id;
    const e = ECON.mult * ECON.hard;
    const k = M.cost / e / 60000;
    LIFTS[lid] = {
      name: M.liftName, type: 'telepherique', icon: '🚡', desc: `Relie ${M.from ? 'le plateau voisin' : 'le village'} au plateau : ${M.name}. Installe ensuite tes remontées depuis le plateau !`,
      base: M.base, top: M.hub, from: M.from, cost: M.cost, slopes: [sid], color: M.color, massif: id,
      T: { speed: [15, 16.5, 18, 20, 22], capacity: [40, 55, 70, 90, 110], dwell: [8, 7, 6.5, 6, 5.5] },
      upgrade: [0.35, 0.8, 1.6, 3].map((x) => Math.round((x * 45000 * e * Math.sqrt(k)) / 500) * 500), appeal: [26, 31, 37, 45, 55], upkeep: [700, 850, 1050, 1300, 1600].map((x) => x * ECON.mult),
    };
    W.addLift(lid);
    // piste de retour : calculée une fois, puis mémorisée dans la sauvegarde
    const rec = S.massifs[id];
    const l = W.lifts[lid];
    if (!rec.pts) {
      const run = W.findDescent(M.hub[0], M.hub[1] + (M.to ? -10 : 10), { to: M.to }) || [[M.hub[0], M.hub[1] + 10], [M.hub[0] * 0.8, -200], [M.hub[0] * 0.5, 38]];
      rec.pts = smoothRun([[M.hub[0], M.hub[1] + (M.to ? -8 : 9)], ...run.slice(2)], 12, 6).map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]);
    }
    const p = new GroundPath(rec.pts);
    let flat = 0;
    for (let i = 1; i < p.n; i++) flat += Math.hypot(p.x[i] - p.x[i - 1], p.z[i] - p.z[i - 1]);
    const diff = diffOf(p.drop, flat);
    SLOPES[sid] = {
      name: M.runName, diff, lift: lid, to: M.to, bundled: true, cost: 0, width: 13, appealV: Math.round(DIFF[diff].appeal * 1.5),
      upgrade: [0.12, 0.3, 0.65, 1.3].map((x) => Math.round((x * 45000 * e * Math.sqrt(k)) / 500) * 500), pts: rec.pts,
    };
    W.addSlope(sid);
    if (!PLOTS.some((x) => x.id === pid)) PLOTS.push({ id: pid, type: 'refuge', x: M.refuge[0], z: M.refuge[1], face: 1, mountain: lid, name: M.refugeName, mul: Math.sqrt(k) });
    W.plots[pid] = new PlotEntity(W, PLOTS.find((x) => x.id === pid));
    if (S.place[pid]) { const p = S.place[pid]; W.flattenAt(p.x, p.z, 13); W.plots[pid].moveTo(p.x, p.z, p.rot); }
    S.lifts[lid] ||= 1;
    S.slopes[sid] ||= 1;
    if (!live) return; // chargement : _restore construit tout
    this.sim.bindLift(lid);
    l.build(1, false);
    W.nature.clear('lift:' + lid);
    this._openSlope(sid);
    this.emit('created', 'lift', lid);
    this.emit('created', 'slope', sid);
    this.emit('created', 'plot', pid);
  }

  pisteName() { return this.freeName(PISTE_NAMES, Object.values(SLOPES).map((s) => s.name)); }

  slopeQuote(path, style) {
    let flat = 0;
    for (let i = 1; i < path.n; i++) flat += Math.hypot(path.x[i] - path.x[i - 1], path.z[i] - path.z[i - 1]);
    const diff = diffOf(path.drop, flat);
    const rate = { green: 8, blue: 11, red: 15, black: 20, extreme: 28 }[diff];
    const cost = Math.round((path.length * rate * STYLES[style].mul * (1 + 0.1 * this.customCount('slopes')) * this.disc() * ECON.mult * ECON.hard) / 50) * 50;
    const appeal = Math.round(DIFF[diff].appeal * clamp(path.length / 170, 0.5, 1.35)) + STYLES[style].appeal;
    return { diff, cost, appeal, length: path.length, drop: path.drop };
  }

  buildCustomSlope({ name, lift, to, join, pts, style, width, quote }) {
    const S = this.state;
    if (this.customCount('slopes') >= this.maxSlopes()) { this.toast('Nombre maximum de pistes atteint', '🚫', 'bad'); return null; }
    if (S.money < quote.cost) { this.emit('sfx', 'error'); this.toast(`Il manque ${fmtMoney(quote.cost - S.money)}`, '💰', 'bad'); return null; }
    this._spend(quote.cost);
    this._note('newslope');
    const id = 'c' + ++S.custom.n;
    const u = quote.cost;
    const d = {
      id, custom: true, name, diff: quote.diff, style, lift, to: to || undefined, join: join || undefined, cost: quote.cost, width, appealV: quote.appeal,
      upgrade: [0.5, 1.3, 2.8, 6].map((k) => Math.round((u * k) / 50) * 50), pts: pts.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]),
    };
    S.custom.slopes.push(d);
    this._registerSlope(d);
    this.world.addSlope(id);
    this._openSlope(id);
    this.count('built');
    this.addXp(14 + this._sq(quote.cost) * 0.9);
    S.flags.drew = true;
    this.emit('sfx', 'build');
    this.refreshMarkers();
    this.emit('created', 'slope', id);
    this.emit('built', 'slope', id);
    this.checkObjectives();
    this.save();
    return id;
  }

  liftQuote(type, base, top) {
    const K = LIFT_KITS[type];
    const len = Math.hypot(top.x - base.x, top.z - base.z);
    const cost = Math.round((K.base + len * K.perUnit) * (1 + 0.22 * this.customCount('lifts')) * this.disc() / 100) * 100;
    const err = len > K.max ? `Trop long pour un ${K.label.toLowerCase()}` : len < 34 ? 'Trop court' : top.y - base.y < 7 ? 'Le sommet doit être plus haut' : null;
    return { cost, len, drop: top.y - base.y, err };
  }

  buildCustomLift({ type, base, top, from, at, quote }) {
    const S = this.state;
    if (this.customCount('lifts') >= this.maxLifts()) { this.toast('Nombre maximum de remontées atteint', '🚫', 'bad'); return null; }
    if (S.money < quote.cost) { this.emit('sfx', 'error'); this.toast(`Il manque ${fmtMoney(quote.cost - S.money)}`, '💰', 'bad'); return null; }
    this._spend(quote.cost);
    const K = LIFT_KITS[type];
    this._note('newlift');
    const id = 'l' + ++S.custom.n;
    const d = {
      id, custom: true, name: `${K.label} ${this.freeName(LIFT_NAMES, Object.values(LIFTS).map((l) => l.name.split(' ').slice(1).join(' ')))}`,
      type, icon: K.icon, desc: `${K.label} installé par tes soins. Trace des pistes depuis son sommet !`,
      base: [+base.x.toFixed(1), +base.z.toFixed(1)], top: [+top.x.toFixed(1), +top.z.toFixed(1)], from: from || undefined, at: at || undefined, cost: quote.cost, slopes: [],
      upgrade: [0.75, 2, 4.5, 10].map((k) => Math.round((quote.cost * k) / 100) * 100), appeal: K.appeal, upkeep: K.upkeep, color: K.color,
    };
    S.custom.lifts.push(d);
    LIFTS[id] = d;
    this.world.addLift(id);
    this.sim.bindLift(id);
    S.lifts[id] = 1;
    this.world.lifts[id].build(1, false);
    this.world.nature.clear('lift:' + id);
    this.applyOpt('lift', id);
    this.count('built');
    this.addXp(20 + this._sq(quote.cost) * 1.1);
    this.emit('sfx', 'build');
    this.emit('created', 'lift', id);
    this.emit('built', 'lift', id);
    this.checkObjectives();
    this.save();
    return id;
  }

  // ────────── expérience ──────────
  addXp(n) {
    const S = this.state;
    if (!Number.isFinite(n)) { note('Expérience invalide'); return; }
    S.xp += n * (1 + 0.07 * talent('savoir'));
    this._tg('savoir', n * 0.07 * talent('savoir'));
    let up = 0;
    while (S.xp >= xpFor(S.level)) {
      S.xp -= xpFor(S.level);
      S.level++;
      up++;
    }
    if (up) {
      const gift = Math.round((300 * ECON.mult * Math.pow(S.level, 1.45)) / 50) * 50;
      meta.points += up + (S.level % 5 === 0 ? 1 : 0);
      saveMeta();
      this.backupNow('auto');
      this.earn('bonus', gift);
      this.refreshMarkers();
      this.gems(EARN.level * up, 'Niveau gagné');
      this.emit('levelup', S.level, this.rank(), gift, up);
      this.emit('sfx', 'level');
      this.save();
    }
  }
  rank(level = this.state.level) { return RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 2))]; }

  _addFacility(id) {
    const e = this.world.plots[id];
    const k = e.def.kind;
    if (['ticket', 'food', 'toilet', 'rental', 'school', 'spa', 'fun', 'shop'].includes(k)) {
      if (this.facilities[id]) this.facilities[id].refresh();
      else this.facilities[id] = new Facility(e);
    }
  }

  /** un terrain d'altitude à vendre traversé par une piste est déplacé à côté */
  _freeMountain() {
    const S = this.state, W = this.world;
    const hit = (x, z, m) => Object.values(W.slopes).some((s) => s.built && s.path.distanceTo(x, z) < s.def.width / 2 + m);
    for (const p of PLOTS) {
      if (!p.mountain || S.plots[p.id]) continue;
      const e = W.plots[p.id];
      if (!e || !hit(p.x, p.z, 11)) { if (e) e.blocked = false; continue; }
      const L = W.lifts[p.mountain];
      let best = null;
      for (let r = 6; r < 96 && !best; r += 5) for (let k = 0; k < 20 && !best; k++) {
        const a = (k / 20) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (!W.inDomain(x, z) || hit(x, z, 14)) continue;
        if (Object.values(W.lifts).some((l) => Math.hypot(l.top.x - x, l.top.z - z) < 22 || Math.hypot(l.base.x - x, l.base.z - z) < 20)) continue;
        if (PLOTS.some((o) => o.mountain && o !== p && Math.hypot(o.x - x, o.z - z) < 30)) continue;
        const y = heightAt(x, z);
        let dy = 0;
        for (let q = 0; q < 8; q++) dy = Math.max(dy, Math.abs(heightAt(x + Math.cos(q * 0.785) * 13, z + Math.sin(q * 0.785) * 13) - y));
        if (dy > 8 || (L && Math.abs(y - L.top.y) > 45)) continue;
        best = { x: Math.round(x), z: Math.round(z) };
      }
      e.blocked = !best;
      if (!best) continue;
      W.flattenAt(best.x, best.z, 13);
      W.nature.clearZone((x, z) => Math.hypot(x - best.x, z - best.z) < 15, false);
      e.showMarker(false);
      e.moveTo(best.x, best.z, e.rot);
      S.place[p.id] = { ...S.place[p.id], x: best.x, z: best.z, rot: e.rot };
    }
  }

  refreshMarkers() {
    this.townChanged();
    this._freeMountain();
    for (const p of PLOTS) {
      const e = this.world.plots[p.id];
      const free = !this.state.plots[p.id] && !this.needOf('plot', p.type, BUILDINGS[p.type].req);
      // emplacement prévu mais déjà occupé par un autre bâtiment
      if (!p.mountain) e.blocked = !this.state.plots[p.id] && !!placeError(this, p.type, p.x, p.z, e.rot, p.id);
      if (e.blocked) e.showGhost(false);
      e.showMarker(free && !e.blocked);
    }
  }

  // ────────── ville ──────────
  townRects() { return [...TOWN, ...Object.keys(this.state.districts).flatMap((id) => DISTRICTS[id].rects), ...Object.keys(this.state.clear).map(tileRect)]; }
  /** terrain constructible et emprises bâties, gardés en mémoire tant que rien ne change */
  town() {
    if (this._town) return this._town;
    const boxes = [];
    for (const p of PLOTS) {
      if (!this.state.plots[p.id] || p.mountain) continue;
      const F = footBox(p.type, this.world.plots[p.id].rot);
      boxes.push({ id: p.id, deco: BUILDINGS[p.type].kind === 'deco', x0: p.x + F[0], x1: p.x + F[1], z0: p.z + F[2], z1: p.z + F[3] });
    }
    return (this._town = { rects: this.townRects(), boxes });
  }
  townChanged() { this._town = null; this._mm = {}; }
  idsOf(type) { return PLOTS.filter((p) => p.type === type && this.state.plots[p.id]).map((p) => p.id); }
  bestLevel(type) { return this.idsOf(type).reduce((a, id) => Math.max(a, this.opt('plot', id).closed ? 0 : this.state.plots[id]), 0); }
  /** établissement ouvert le moins chargé d'un type de service */
  best(kind) {
    let b = null, bw = 1e9;
    for (const id in this.facilities) {
      const f = this.facilities[id];
      if (f.kind !== kind || f.closed || f.mountain) continue;
      const w = f.estWait + f.queue.length * 0.4;
      if (w < bw) { bw = w; b = f; }
    }
    return b;
  }
  /**
   * Établissement choisi par un visiteur : les moins remplis et les plus proches d'abord, avec une part de hasard.
   * Les gens en chemin comptent, pour que tout le monde n'aille pas au même endroit.
   */
  pickFacility(list, v, taste = null) {
    return weightedPick(list, (f) => {
      const d = v ? Math.hypot(f.door.x - v.pos.x, f.door.z - v.pos.z) : 0;
      return ((taste ? taste(f) : 1) * Math.sqrt(f.slots.length)) / (1 + f.load * 1.5) ** 2.2 / (1 + d / 110);
    });
  }
  choose(kind, v) {
    return this.pickFacility(Object.values(this.facilities).filter((f) => f.kind === kind && !f.closed && !f.mountain), v);
  }
  typeInfo(type) {
    const d = BUILDINGS[type], n = this.idsOf(type).length, L = limitOf(this, type);
    const lot = PLOTS.find((p) => p.type === type && !p.mountain && !this.state.plots[p.id] && !p.custom);
    const mul = d.kind === 'deco' ? 1 + 0.06 * n : 1 + 0.5 * n;
    return { type, def: d, name: d.name, icon: d.icon, desc: d.desc, count: n, mul, cost: Math.round((d.cost || (n ? d.upgrade[0] * 2.5 : 0)) * mul * this.disc()), need: this.needOf('plot', type, d.req), reqOk: !this.needOf('plot', type, d.req), unlock: this.unlockOf('plot', type), req: d.req, lot: lot || null, limit: L, full: n >= L.n };
  }
  mountainPlots(type) { return PLOTS.filter((p) => p.type === type && p.mountain).map((p) => p.id); }
  /** mémorise les derniers achats, pour varier les conseils */
  _note(key) { const r = (this.state.recent ||= []); r.push(key); if (r.length > 6) r.shift(); }
  _addPlot(p) {
    const q = { ...p, custom: true, face: 1 };
    PLOTS.push(q);
    this.world.plots[p.id] = new PlotEntity(this.world, q);
    return q;
  }
  buyPlaced(type, x, z, rot) {
    const S = this.state, W = this.world, i = this.typeInfo(type);
    if (i.full) { this.emit('sfx', 'error'); this.toast(`Limite atteinte : ${i.limit.n} ${i.name}${i.limit.next ? ' · prochain : ' + i.limit.next : ''}`, '🚧', 'bad'); return null; }
    if (!i.reqOk || S.money < i.cost || placeError(this, type, x, z, rot)) { this.emit('sfx', 'error'); return null; }
    this._note(type);
    this._spend(i.cost);
    let id = i.lot ? i.lot.id : 'b' + ++S.custom.n;
    W.prepare(id, type, x, z, rot);
    if (i.lot) {
      S.place[id] = { x, z, rot, mul: i.mul };
      W.plots[id].moveTo(x, z, rot);
    } else {
      const p = { id, type, x, z, rot, mul: i.mul, cost: i.cost };
      S.custom.plots.push(p);
      this._addPlot(p);
      this.emit('created', 'plot', id);
    }
    S.plots[id] = 1;
    W.plots[id].setLevel(1, false);
    this._addFacility(id);
    this.refreshMarkers();
    W.ways.rebuild(this, id);
    this.applyOpt('plot', id);
    this.count('built');
    this.addXp(i.def.kind === 'deco' ? 4 : 10 + this._sq(i.cost) * 0.9);
    this.emit('sfx', 'build');
    this.emit('built', 'plot', id);
    this.checkObjectives();
    this.save();
    return id;
  }
  _evict(id) { const f = this.facilities[id]; if (f) this.sim.release((v, a) => a.f === f); }
  moveBuilding(id, x, z, rot) {
    const S = this.state, W = this.world, e = W.plots[id];
    this._evict(id);
    W.prepare(id, e.type, x, z, rot);
    e.moveTo(x, z, rot);
    const c = S.custom.plots.find((p) => p.id === id);
    if (c) Object.assign(c, { x, z, rot });
    else S.place[id] = { ...S.place[id], x, z, rot };
    this._addFacility(id);
    this.applyOpt('plot', id);
    this.refreshMarkers();
    W.ways.rebuild(this, id);
    W.fx.puff(x, e.pos.y, z, 40, 8, 7);
    this.emit('sfx', 'build');
    this.save();
  }
  // ────────── défrichage ──────────
  /** parcelles gagnées sur la forêt (les quartiers des anciennes parties comptent pour 8) */
  land() { return Object.keys(this.state.clear).length + 8 * Object.keys(this.state.districts).length; }
  /** coupe la forêt des parcelles : elles deviennent constructibles, le bois est vendu */
  clearTiles(keys) {
    const S = this.state, q = clearQuote(this, keys);
    if (!q.n || S.money < q.cost) { this.emit('sfx', 'error'); this.toast(`Il manque ${fmtMoney(q.cost - S.money)}`, '🪓', 'bad'); return false; }
    this._spend(q.cost);
    for (const k of keys) { S.clear[k] = 1; this.world.cutTrees(tileRect(k), false); }
    this.townChanged();
    if (q.wood) this.earn('bonus', q.wood);
    this.count('built');
    this.addXp(6 * q.n);
    this.emit('sfx', 'chop');
    this.emit('cleared', q);
    this.refreshMarkers();
    this.checkObjectives();
    this.save();
    return true;
  }

  // ────────── revente ──────────
  /** 50 % de tout ce qui a été investi */
  sellValue(kind, id) {
    const S = this.state;
    const L = kind === 'plot' ? S.plots[id] : kind === 'lift' ? S.lifts[id] : S.slopes[id];
    const i = this.info(kind, id);
    let n = i.cost || 0;
    const up = i.def.upgrade, mul = kind === 'plot' ? i.mult || 1 : 1;
    if (up) for (let k = 1; k < L; k++) n += goldCost(up, k) * mul;
    return Math.round(n * 0.5);
  }
  /** raison empêchant la vente, ou null */
  sellBlock(kind, id) {
    const S = this.state;
    if (kind === 'plot' && BUILDINGS[this.world.plots[id].type].kind === 'ticket' && this.idsOf('billetterie').length < 2) return 'Il faut garder une billetterie';
    if (kind === 'lift') {
      if (LIFTS[id].massif) return 'Ce téléphérique appartient au massif';
      const r = PLOTS.find((p) => p.mountain === id && S.plots[p.id]);
      if (r) return `Vends d’abord ${this.info('plot', r.id).name}`;
      if (Object.keys(S.lifts).length < 2) return 'Il faut garder une remontée';
      const up = Object.keys(S.lifts).find((k) => LIFTS[k].from === id);
      if (up) return `Vends d’abord ${LIFTS[up].name}`;
      for (const sl of LIFTS[id].slopes) if (S.slopes[sl]) { const why = this.sellBlock('slope', sl); if (why) return why; }
      const to = Object.keys(S.slopes).find((k) => SLOPES[k].to === id);
      if (to) return `Vends d’abord la piste ${SLOPES[to].name}`;
    }
    if (kind === 'slope') {
      const l = Object.keys(S.lifts).find((k) => LIFTS[k].at?.slope === id);
      if (l) return `Vends d’abord ${LIFTS[l].name}`;
      const j = Object.keys(S.slopes).find((k) => SLOPES[k].join?.slope === id);
      if (j) return `La piste ${SLOPES[j].name} y arrive`;
    }
    if (kind === 'slope' && SLOPES[id].lift && LIFTS[SLOPES[id].lift]?.massif && SLOPES[id].bundled) return 'C’est la piste de retour du massif';
    return null;
  }
  sell(kind, id) {
    const S = this.state, W = this.world;
    const why = this.sellBlock(kind, id);
    if (why) { this.emit('sfx', 'error'); this.toast(why, '⚠️', 'bad'); return false; }
    let gain = this.sellValue(kind, id);
    const name = this.info(kind, id).name;
    if (kind === 'lift') {
      for (const s of [...LIFTS[id].slopes]) if (S.slopes[s]) { gain += this.sellValue('slope', s); this._dropSlope(s); }
      this.sim.release((v, a) => a.lift?.id === id);
      for (const v of this.sim.list) if (v.zone === 'top:' + id || (v.action?.t === 'ride' && v.action.lift.id === id)) { v.action = null; v.plan = []; v.zone = 'snow'; v.pos.set(clamp(v.pos.x, -100, 120), 0, 40); v.pos.y = heightAt(v.pos.x, v.pos.z); }
      delete S.lifts[id];
      if (LIFTS[id].custom) {
        W.removeLift(id);
        delete LIFTS[id];
        S.custom.lifts = S.custom.lifts.filter((x) => x.id !== id);
        this.emit('removed', 'lift', id);
      } else W.lifts[id].unbuild();
    } else if (kind === 'slope') this._dropSlope(id);
    else {
      this._evict(id);
      const e = W.plots[id];
      W.fx.puff(e.pos.x, e.pos.y, e.pos.z, 50, 8, 8);
      delete this.facilities[id];
      delete S.plots[id];
      delete S.guests[id];
      delete this.reserved[id];
      this.tips?.delete(e);
      e.clear();
      if (e.plot.custom) {
        S.custom.plots = S.custom.plots.filter((p) => p.id !== id);
        PLOTS.splice(PLOTS.indexOf(e.plot), 1);
        delete W.plots[id];
        this.emit('removed', 'plot', id);
      } else delete S.place[id];
      if (e.type === 'parking') W.refreshCarSpots();
      if (!e.plot.mountain) W.drop(id);
      W.ways.rebuild(this);
    }
    delete S.opt[kind + ':' + id];
    S.money += gain;
    this.refreshMarkers();
    this.emit('sold', name, gain);
    this.emit('sfx', 'coin2', 5);
    this.save();
    return true;
  }
  _dropSlope(id) {
    const S = this.state, W = this.world;
    this.sim.release((v, a) => a.slope?.id === id);
    delete S.slopes[id];
    delete S.risk[id];
    if (SLOPES[id].custom) {
      const L = LIFTS[SLOPES[id].lift];
      if (L) L.slopes = L.slopes.filter((x) => x !== id);
      W.removeSlope(id);
      delete SLOPES[id];
      S.custom.slopes = S.custom.slopes.filter((x) => x.id !== id);
      this.emit('removed', 'slope', id);
    } else {
      W.slopes[id].unbuild();
      W.fx.setEmitters('cannon:' + id, null);
    }
  }

  // ────────── options de chaque élément ──────────
  opt(kind, id) { return this.state.opt[kind + ':' + id] || OPT0; }
  setOpt(kind, id, k, v) {
    (this.state.opt[kind + ':' + id] ||= {})[k] = v;
    this.applyOpt(kind, id);
    this.save();
  }
  applyOpt(kind, id) {
    const o = this.opt(kind, id), W = this.world;
    if (kind === 'lift' && W.lifts[id]) {
      W.lifts[id].closed = !!o.closed;
      W.lifts[id].speedMul = [0.75, 1, 1.3][(o.mode || 0) + 1] * (1 + 0.04 * talent('mecano')) * (1 + (this.comboMul.lift || 0));
    } else if (kind === 'slope' && W.slopes[id]) Object.assign(W.slopes[id], { closed: !!o.closed, groom: o.groom || 0, access: o.access || 0 });
    else if (this.facilities[id]) Object.assign(this.facilities[id], { closed: !!o.closed, priceMul: o.price || 1 });
  }
  _applyTalents() { for (const id in this.world.lifts) this.applyOpt('lift', id); }
  disc() { return 1 - 0.03 * talent('archi'); }
  _sq(cost) { return Math.sqrt(cost / (ECON.mult * ECON.hard)); }
  count(k, n = 1) { const q = (this.state.today.q ||= {}); q[k] = (q[k] || 0) + n; }

  // ────────── publicité & défis ──────────
  campCost(id) { return Math.round(this.fairPrice() * CAMPAIGNS[id].price * (0.5 + this.capacity() / 120)); }
  startCamp(id) {
    const S = this.state, c = this.campCost(id);
    if (S.camp || S.money < c) { this.emit('sfx', 'error'); this.toast(S.camp ? 'Une campagne est déjà en cours' : `Il manque ${fmtMoney(c - S.money)}`, '📣', 'bad'); return false; }
    S.money -= c;
    S.camp = { id, days: CAMPAIGNS[id].days };
    this.emit('sfx', 'win');
    this.addXp(12);
    this.save();
    return true;
  }
  questReward(q) { return Math.round(this.fairPrice() * (18 + this.state.level * 3)); }
  checkQuests() {
    for (const q of this.state.quests || []) {
      if (q.done || questDef(q.id).val(this) < q.n) continue;
      q.done = true;
      const r = this.questReward(q);
      this.earn('bonus', r);
      this.addXp(30 + this.state.level * 2);
      this.emit('quest', q, r);
      this.emit('sfx', 'win');
    }
  }

  // ────────── étoiles de station ──────────
  /** affluence du monde : elle monte avec le niveau, pour ne pas noyer une station qui débute */
  crowd() { return 1 + (ECON.crowd - 1) * clamp((this.state.level - 1) / 7, 0.15, 1); }
  /** exigence des clients : elle grandit avec la réputation de la station */
  demand() { return ECON.demand * clamp((this.state.level - 1) / 9, 0.2, 1); }

  starList() {
    const S = this.state;
    return [
      ['Atteindre le niveau 8', S.level >= 8],
      ['Construire le téléphérique', !!S.lifts.telepherique],
      ['Obtenir une note de 4★', S.rating >= 4],
      ['Ouvrir 12 pistes', Object.keys(S.slopes).length >= 12],
      ['Faire surgir un massif géant', !!S.massifs.geant],
    ];
  }
  starCount() {
    const st = (meta.stats[ECON.id] ||= {});
    const was = st.stars || 0;
    st.stars = Math.max(was, this.starList().filter((x) => x[1]).length);
    if (st.stars > was && this.ready) this.gems(EARN.star * (st.stars - was), 'Étoile du monde');
    return st.stars;
  }
  /** revenus des autres stations (€ de la station courante par seconde réelle) */
  passive() {
    let n = 0;
    for (const id of meta.owned) if (id !== ECON.id) n += Math.max(0, meta.stats[id]?.profit || 0);
    return (n / 330) * 0.25 * (1 + 0.3 * talent('nuit'));
  }

  // ────────── rendement ──────────
  _ride(list, key) { return list.reduce((a, x) => a + (x[key] || 0), 0); }
  /** lignes de rendement affichées dans la fiche */
  yieldOf(kind, id) {
    const S = this.state, W = this.world;
    const H = S.hist[kind + ':' + id] || [];
    const last = H[H.length - 1];
    const avg = H.length ? H.reduce((a, h) => a + h.r, 0) / H.length : null;
    const rows = [];
    const pct = (x) => Math.round(x * 100) + ' %';
    const open = clamp((S.minutes - T_OPEN) / (T_CLOSE - T_OPEN), 0, 1);
    if (kind === 'plot') {
      const e = W.plots[id], d = e.def, f = this.facilities[id];
      const up = this.upkeepOf('plot', id);
      if (f) {
        const t = f.today;
        rows.push(['Clients aujourd’hui', t.clients], ['Clients hier', last ? last.n : '–']);
        if (t.revenue || f.price || f.kind === 'ticket') rows.push(['Recettes aujourd’hui', fmtMoney(t.revenue)], ['Recettes hier', last ? fmtMoney(last.r) : '–'], ['Moyenne 7 jours', avg === null ? '–' : fmtMoney(avg)], ['Panier moyen', t.clients ? fmtMoney(t.revenue / t.clients) : '–']);
        rows.push(['Occupation', pct(f.slots.filter((s) => s.occ).length / Math.max(1, f.slots.length))], ['Attente estimée', `${Math.round(f.estWait)} s`]);
        rows.push(['Entretien / jour', fmtMoney(up)]);
        if (f.price || f.kind === 'ticket') { const net = t.revenue - up; rows.push(['Bénéfice du jour', fmtMoney(net), net >= 0 ? 'good' : 'badc']); }
      } else if (d.kind === 'lodging') {
        const n = S.guests[id] || 0, beds = this.beds(id);
        rows.push(['Lits occupés', `${n} / ${beds}`], ['Remplissage hier', last ? pct(last.n / Math.max(1, beds)) : '–'], ['Nuits encaissées', fmtMoney(n * this.nightPrice(id))], ['Recettes hier', last ? fmtMoney(last.r) : '–'], ['Moyenne 7 jours', avg === null ? '–' : fmtMoney(avg)], ['Entretien / jour', fmtMoney(up)]);
      } else if (d.kind === 'parking') {
        rows.push(['Présents', `${this.sim.count} / ${this.capacity()}`], ['Refusés aujourd’hui', S.today.refused], ['Voitures aujourd’hui', this.park[id]?.n || 0], ['Parking payé auj.', fmtMoney(this.park[id]?.r || 0)], ['Entretien / jour', fmtMoney(up)]);
      } else {
        rows.push(['Secours aujourd’hui', S.today.q?.rescue || 0], ['Temps de secours', `${Math.max(0.8, 2.6 - Math.min(5, e.level) * 0.25).toFixed(1).replace('.', ',')} s`], ['Entretien / jour', fmtMoney(up)]);
      }
      rows.push(['Attractivité', '+' + gx(d.appeal, Math.max(1, e.level))]);
    } else if (kind === 'lift') {
      const l = W.lifts[id], up = this.upkeepOf('lift', id);
      const tot = Object.values(W.lifts).reduce((a, x) => a + x.servedToday, 0);
      const est = tot ? (S.today.revenue.forfaits || 0) * (l.servedToday / tot) : 0;
      const max = l.throughput() * open * ((T_CLOSE - T_OPEN) * SEC_PER_MIN_DAY / 60);
      rows.push(['Montées aujourd’hui', l.servedToday], ['Montées hier', last ? last.n : '–'], ['Débit maximum', `${Math.round(l.throughput())} / min`], ['Utilisation', max > 1 ? pct(Math.min(1, l.servedToday / max)) : '–'], ['Attente estimée', `${Math.round(l.queueWait)} s`], ['Part des forfaits', fmtMoney(est)], ['Entretien / jour', fmtMoney(up)], ['Coût par montée', l.servedToday ? fmtMoney(up / l.servedToday) : '–'], ['Longueur', `${Math.round(l.up.length * 6)} m`], ['Dénivelé', `${Math.round((l.top.y - l.base.y) * 5)} m`], ['Attractivité', '+' + gx(LIFTS[id].appeal, Math.max(1, l.level))]);
    } else {
      const s = W.slopes[id], d = SLOPES[id], up = this.upkeepOf('slope', id);
      const tot = Object.values(W.slopes).reduce((a, x) => a + (x.ridesToday || 0), 0);
      const est = tot ? (S.today.revenue.forfaits || 0) * ((s.ridesToday || 0) / tot) : 0;
      const fun = FUN[d.diff].map((x) => clamp(x * s.quality, 0, 2));
      const face = (x) => (x > 0.9 ? '😍' : x > 0.55 ? '🙂' : x > 0.25 ? '😐' : '😨');
      rows.push(['Descentes aujourd’hui', s.ridesToday || 0], ['Descentes hier', last ? last.n : '–'], ['Affluence', pct(s.skiers / Math.max(9, s.length / 8))], ['Plaisir débutants', `${face(fun[0])} ${pct(Math.max(0, fun[0]))}`], ['Plaisir moyens', `${face(fun[1])} ${pct(fun[1])}`], ['Plaisir experts', `${face(fun[2])} ${pct(fun[2])}`], ['Chutes aujourd’hui', s.fallsToday || 0], ['Part des forfaits', fmtMoney(est)], ['Entretien / jour', fmtMoney(up)], ['Longueur', `${Math.round(s.length * 6)} m`], ['Dénivelé', `${Math.round(s.path.drop * 5)} m`], ['Attractivité', '+' + Math.round((d.appealV ?? DIFF[d.diff].appeal) * slopeQ(Math.max(1, s.level)))]);
    }
    return { rows, hist: H };
  }
  upkeepOf(kind, id) {
    const S = this.state, o = this.opt(kind, id), t = 1 - 0.04 * talent('econome');
    if (kind === 'plot') return Math.round(gx(this.world.plots[id].def.upkeep, S.plots[id] || 1, 1.09) * t * (o.closed ? 0.3 : 1));
    if (kind === 'lift') return Math.round(gx(LIFTS[id].upkeep, S.lifts[id] || 1, 1.09) * t * (o.closed ? 0.25 : [0.65, 1, 1.6][(o.mode || 0) + 1]));
    return Math.round(8 * ECON.mult * (S.slopes[id] || 1) * t * (o.closed ? 0.2 : [0.4, 1, 2.2][(o.groom || 0) + 1]));
  }
  nightPrice(id) { return Math.round(gx(this.world.plots[id].def.price, this.state.plots[id]) * (this.opt('plot', id).price || 1)); }

  // ────────── formules ──────────
  builtSlopes() { return Object.values(this.world.slopes).filter((s) => s.built); }
  buildingAppeal() { return this._memo('ba', () => this._buildingAppeal()); }
  _buildingAppeal() {
    let a = 0;
    // le deuxième exemplaire identique attire moins que le premier
    const by = {};
    for (const id in this.state.plots) if (!this.opt('plot', id).closed) (by[this.world.plots[id].type] ||= []).push(gx(this.world.plots[id].def.appeal, this.state.plots[id]));
    for (const t in by) by[t].sort((x, y) => y - x).forEach((x, k) => { a += x * copyWeight(k); });
    return a;
  }
  /** résultat gardé 0,4 s : ces formules parcourent toute la station */
  _memo(k, f) {
    const c = (this._mm ||= {}), t = performance.now();
    if (!c[k] || t - c[k].t > 400) c[k] = { t, v: f() };
    return c[k].v;
  }
  appeal() { return this._memo('appeal', () => this._appeal()); }
  _appeal() {
    let a = this.buildingAppeal() + this.ownedMassifs().reduce((n, m) => n + m.appeal, 0) + Object.keys(this.state.districts).reduce((n, id) => n + DISTRICTS[id].appeal, 0) + 0.6 * Object.keys(this.state.clear).length;
    for (const id in this.state.lifts) if (!this.opt('lift', id).closed) a += gx(LIFTS[id].appeal, this.state.lifts[id]);
    for (const id in this.state.slopes) if (!this.opt('slope', id).closed) a += (SLOPES[id].appealV ?? DIFF[SLOPES[id].diff].appeal) * slopeQ(this.state.slopes[id]);
    return a * (1 + (this.comboMul.appeal || 0));
  }
  fairPrice() { return (6 + 3.2 * Math.sqrt(this.appeal())) * (0.85 + this.state.rating * 0.055) * ECON.mult; }
  beds(id) {
    const e = this.world.plots[id];
    return e.def.kind === 'lodging' && !this.opt('plot', id).closed ? gx(e.def.capacity, this.state.plots[id], 1.07) : 0;
  }
  totalBeds() { return Object.keys(this.state.plots).reduce((n, id) => n + this.beds(id), 0); }
  hasLodging() { return this.totalBeds() > 0; }
  capacity() { return this._memo('cap', () => this._capacity()); }
  _capacity() {
    const pk = this.idsOf('parking').reduce((a, id) => a + gx(BUILDINGS.parking.capacity, this.state.plots[id], 1.05), 0);
    const ms = this.ownedMassifs().reduce((a, m) => a + m.skiers, 0) + 10 * talent('place');
    return Math.min(Math.round(MAX_VISITORS * ECON.crowd) + ms, 630, Math.round(BASE_CAPACITY * this.crowd()) + pk + ms + Math.round(this.totalBeds() * 0.6));
  }
  arrivalRate() {
    const S = this.state;
    const t = S.minutes;
    if (t < T_ARRIVE - 10 || t > T_LAST_ARRIVAL) return 0;
    const tod = t < 11 * 60 ? 1.35 : t < 14 * 60 ? 0.9 : 0.4;
    const price = clamp(Math.pow(this.fairPrice() / Math.max(1, S.ticketPrice), 1.4), 0.12, 1.35);
    const tour = this.idsOf('office').reduce((a, id) => a + 0.04 * Math.min(10, S.plots[id]), 0);
    const pub = (1 + Math.min(1, tour)) * (S.camp ? CAMPAIGNS[S.camp.id].mul : 1) * (1 + 0.05 * talent('renom'));
    return this.crowd() * pub * (1 + (this.comboMul.arrivals || 0)) * (0.1 + this.appeal() * 0.0055) * (0.4 + 0.22 * S.rating) * price * WEATHERS[S.weather].arrivals * (S.powder ? 1.2 : 1) * tod;
  }
  upkeep() {
    let u = 0;
    for (const id in this.state.plots) u += this.upkeepOf('plot', id);
    for (const id in this.state.lifts) u += this.upkeepOf('lift', id);
    for (const id in this.state.slopes) u += this.upkeepOf('slope', id);
    return u;
  }

  // ────────── déblocages ──────────
  /** meilleur niveau atteint, toutes stations confondues */
  lvlAll() {
    // l'expérience acquise ailleurs ouvre les bases (jusqu'au niveau 6), le reste se gagne ici
    const away = Math.max(0, ...Object.keys(meta.stats).filter((k) => k !== ECON.id).map((k) => meta.stats[k].level || 0));
    return Math.max(niveau(this.state), Math.min(6, away));
  }
  can(tool) { return this.lvlAll() >= UNLOCK.tool[tool]; }
  unlockOf(kind, key) {
    if (kind === 'plot') return UNLOCK.plot[key] || 1;
    if (kind === 'massif') return UNLOCK.massif[key] || 1;
    const d = kind === 'lift' ? LIFTS[key] : SLOPES[key];
    if (!d || d.custom || d.massif || d.bundled) return 1;
    return (kind === 'lift' ? UNLOCK.lift[d.type] : UNLOCK.slope[d.diff]) || 1;
  }
  /** ce qui manque pour construire : « niveau 4 », un nom de remontée, les deux… ou rien */
  needOf(kind, key, req) {
    const n = this.unlockOf(kind, key), out = [];
    if (this.lvlAll() < n) out.push(`niveau ${n}`);
    if (!this.reqOk(req)) out.push((req.massif && !this.state.massifs[req.massif] ? MASSIFS[req.massif]?.name : LIFTS[req.lift]?.name) || 'plus tard');
    return out.join(' + ');
  }
  /** nouveautés d'un niveau : [icône, nom] */
  unlocksAt(n) {
    const out = [];
    for (const k in UNLOCK_TOOL) if (UNLOCK.tool[k] === n) out.push(UNLOCK_TOOL[k]);
    for (const t in UNLOCK.plot) if (UNLOCK.plot[t] === n && BUILDINGS[t]) out.push([BUILDINGS[t].icon, BUILDINGS[t].name]);
    for (const id in LIFTS) if (this.unlockOf('lift', id) === n && n > 1) out.push([LIFTS[id].icon, LIFTS[id].name]);
    for (const d in UNLOCK.slope) if (UNLOCK.slope[d] === n && n > 1) out.push(['⛷️', `Pistes ${DIFF[d].label.toLowerCase()}s`]);
    for (const k in UNLOCK.kit) if (UNLOCK.kit[k] === n) out.push(['🚠', `${LIFT_KITS[k].label} à installer`]);
    for (const k in UNLOCK.style) if (UNLOCK.style[k] === n) out.push([STYLES[k].icon, `Style ${STYLES[k].label}`]);
    for (const id in UNLOCK.massif) if (UNLOCK.massif[id] === n && MASSIFS[id]) out.push([MASSIFS[id].icon, MASSIFS[id].name]);
    return out;
  }
  reqOk(req) { return !req || ((!req.lift || !!this.state.lifts[req.lift]) && (!req.massif || !!this.state.massifs[req.massif])); }

  // ────────── achats ──────────
  info(kind, id) {
    const S = this.state;
    if (kind === 'massif') return this.massifInfo(id);
    if (kind === 'plot') {
      const p = PLOTS.find((x) => x.id === id);
      const d = BUILDINGS[p.type];
      const level = S.plots[id] || 0;
      const idx = this.world.plots[id].variant;
      const mult = p.mul || S.place[id]?.mul || (d.kind === 'lodging' && p.type === 'chalet' ? 1 + idx * 0.6 : 1);
      const name = p.type === 'chalet' ? `${d.name} ${['des Mélèzes', 'du Torrent', 'de l’Ours', 'des Étoiles', 'du Renard', 'des Cimes', 'du Lac', 'de la Marmotte'][idx % 8]}` : p.name || d.name;
      return { kind, id, def: d, name, icon: d.icon, desc: d.desc, level, mult, max: d.upgrade ? 5 : 1, cost: p.cost || Math.round(d.cost * mult * this.disc()), req: d.req, need: this.needOf('plot', p.type, d.req), reqOk: !this.needOf('plot', p.type, d.req), upCost: d.upgrade && level && level < MAX_LEVEL ? Math.round(goldCost(d.upgrade, level) * mult * this.disc()) : null };
    }
    if (kind === 'lift') {
      const d = LIFTS[id];
      const level = S.lifts[id] || 0;
      return { kind, id, def: d, name: d.name, icon: d.icon, desc: d.desc, level, max: 5, cost: Math.round(d.cost * this.disc()), req: d.req, need: this.needOf('lift', id, d.req), reqOk: !this.needOf('lift', id, d.req), unlock: this.unlockOf('lift', id), upCost: level && level < MAX_LEVEL ? Math.round(goldCost(d.upgrade, level) * this.disc()) : null };
    }
    const d = SLOPES[id];
    const level = S.slopes[id] || 0;
    const req = { lift: d.lift };
    const ic = { green: '🟢', blue: '🔵', red: '🔴', black: '⚫', park: '🟠', extreme: '☠️' }[d.diff];
    return { kind, id, def: d, name: d.name, icon: ic, desc: `${d.style && d.style !== 'classic' ? STYLES[d.style].label + ' · ' : ''}Piste ${DIFF[d.diff].label.toLowerCase()} · ${Math.round(this.world.slopes[id].length * 6)} m · dénivelé ${Math.round(this.world.slopes[id].path.drop * 5)} m`, level, max: 5, cost: Math.round(d.cost * this.disc()), req, need: this.needOf('slope', id, req), reqOk: !this.needOf('slope', id, req), unlock: this.unlockOf('slope', id), upCost: level && level < MAX_LEVEL ? Math.round(goldCost(d.upgrade, level) * this.disc()) : null };
  }

  /** nouveautés au niveau suivant : [libellé, avant, après] */
  upgradeLines(kind, id) {
    const i = this.info(kind, id);
    const L = i.level, N = L + 1;
    const out = [];
    const d = i.def;
    if (kind === 'slope') {
      const fr = (x) => '×' + x.toFixed(2).replace('.', ',');
      out.push(['Plaisir', fr(slopeQ(L)), fr(slopeQ(N))]);
      if (N <= 5) out.push(['Équipement', SLOPE_LEVELS[L - 1], SLOPE_LEVELS[N - 1]]);
      return out;
    }
    if (kind === 'lift') {
      const l = this.world.lifts[id];
      const T = l.T;
      out.push(['Débit', `${Math.round(l.throughput(L))}/min`, `${Math.round(l.throughput(N))}/min`]);
      const s = T.seats || T.capacity;
      if (lv(s, L) !== lv(s, N)) out.push(['Places', lv(s, L), lv(s, N)]);
      if (N <= 5) out.push(['Vitesse', lv(T.speed, L), lv(T.speed, N)]);
    }
    if (d.slots && N <= 5) out.push([d.kind === 'ticket' ? 'Guichets' : 'Places', lv(d.slots, L), lv(d.slots, N)]);
    if (N <= 5 && (d.kind === 'ticket' || d.kind === 'toilet')) out.push(['Temps de service', `${lv(d.time, L)} s`, `${lv(d.time, N)} s`]);
    const cr = d.kind === 'lodging' ? 1.07 : 1.05;
    if (d.capacity) out.push([d.kind === 'lodging' ? 'Lits' : 'Capacité', gx(d.capacity, L, cr), gx(d.capacity, N, cr)]);
    if (d.price) out.push([d.kind === 'lodging' ? 'Prix / nuit' : 'Prix', fmtMoney(gx(d.price, L)), fmtMoney(gx(d.price, N))]);
    if (d.appeal) out.push(['Attractivité', gx(d.appeal, L), gx(d.appeal, N)]);
    if (d.upkeep) out.push(['Entretien / jour', fmtMoney(gx(d.upkeep, L, 1.09)), fmtMoney(gx(d.upkeep, N, 1.09))]);
    const fr = (x) => String(x).replace(/(\d)\.(\d)/g, '$1,$2'); // virgule décimale
    return out.map(([a, b, c]) => [a, fr(b), fr(c)]);
  }

  buy(kind, id) {
    const i = this.info(kind, id);
    const S = this.state;
    if (i.level > 0) return false;
    if (kind === 'plot') {
      const e = this.world.plots[id];
      if (!e.plot.mountain && placeError(this, e.type, e.pos.x, e.pos.z, e.rot, id)) { this.emit('sfx', 'error'); this.toast('Cet emplacement est occupé, choisis-en un autre', '📍', 'bad'); return false; }
    }
    if (!i.reqOk) { this.emit('sfx', 'error'); this.toast(`Nécessite : ${i.need}`, '🔒', 'bad'); return false; }
    if (S.money < i.cost) { this.emit('sfx', 'error'); this.toast(`Il manque ${fmtMoney(i.cost - S.money)}`, '💰', 'bad'); return false; }
    this._spend(i.cost);
    const W = this.world;
    this._note(kind === 'plot' ? W.plots[id].type : kind + id);
    if (kind === 'plot') {
      S.plots[id] = 1;
      if (!W.plots[id].plot.mountain) { const e = W.plots[id]; W.prepare(id, e.type, e.pos.x, e.pos.z, e.rot); }
      W.plots[id].setLevel(1, false);
      this._addFacility(id);
      W.ways.rebuild(this, id);
    } else if (kind === 'lift') {
      S.lifts[id] = 1;
      W.lifts[id].showGhost(false);
      W.lifts[id].build(1, false);
      W.nature.clear('lift:' + id);
      for (const sid of LIFTS[id].slopes) if (SLOPES[sid].bundled) this._openSlope(sid);
      for (const n of W.lifts[id].nodes) {
        const x = W.lifts[id].base.x + W.lifts[id].dir.x * n.d, z = W.lifts[id].base.z + W.lifts[id].dir.z * n.d;
        W.fx.puff(x, heightAt(x, z), z, 10, 3, 4);
      }
    } else this._openSlope(id);
    this.refreshMarkers();
    this.applyOpt(kind, id);
    this.count('built');
    this.addXp(10 + this._sq(i.cost) * 0.9);
    this.emit('sfx', 'build');
    this.emit('built', kind, id);
    this.checkObjectives();
    this.save();
    return true;
  }

  _openSlope(id) {
    this.state.slopes[id] = 1;
    this.world.slopes[id].showGhost(false);
    this.world.carveSlope(id);
    this.world.slopes[id].build(1, false);
    this.world.nature.clear('slope:' + id);
  }

  upgrade(kind, id) {
    const i = this.info(kind, id);
    const S = this.state;
    if (!i.level || i.upCost == null) return false;
    const gate = goldGate(this, i.level);
    if (gate) { this.emit('sfx', 'error'); this.toast(`Niveau d’or : station niveau ${gate} nécessaire`, '🔒', 'bad'); return false; }
    if (S.money < i.upCost) { this.emit('sfx', 'error'); this.toast(`Il manque ${fmtMoney(i.upCost - S.money)}`, '💰', 'bad'); return false; }
    this._spend(i.upCost);
    const L = i.level + 1;
    const W = this.world;
    this._note(kind === 'plot' ? W.plots[id].type : kind + id);
    if (kind === 'plot') {
      S.plots[id] = L;
      const d = W.plots[id].door.clone();
      W.plots[id].setLevel(L, false);
      this._addFacility(id);
      if (d.distanceToSquared(W.plots[id].door) > 0.3) W.ways.rebuild(this); // la porte a bougé
    } else if (kind === 'lift') {
      S.lifts[id] = L;
      W.lifts[id].upgrade(L);
      W.fx.puff(W.lifts[id].base.x, W.lifts[id].base.y, W.lifts[id].base.z, 40, 8, 7);
      W.fx.confetti(W.lifts[id].base.x, W.lifts[id].base.y + 9, W.lifts[id].base.z, 50);
    } else {
      S.slopes[id] = L;
      W.slopes[id].upgrade(L);
      W.refreshCannons();
      W.fx.confetti(W.slopes[id].mid.x, W.slopes[id].mid.y + 5, W.slopes[id].mid.z, 50);
    }
    this.applyOpt(kind, id);
    this.count('up');
    this.addXp(8 + this._sq(i.upCost) * 0.7);
    this.emit('sfx', 'build');
    this.emit('upgraded', kind, id, L);
    this.checkObjectives();
    this.save();
    return true;
  }

  setTicketPrice(p) { if (Number.isFinite(p)) this.state.ticketPrice = clamp(Math.round(p), 5 * ECON.mult, 900 * ECON.mult); }

  /** gain réel dû à une compétence */
  _tg(id, n) {
    if (!(n > 0)) return;
    const S = this.state, T = (S.tg ||= {}), D = (S.today.tg ||= {});
    T[id] = (T[id] || 0) + n;
    D[id] = (D[id] || 0) + n;
  }
  _spend(c) {
    if (!Number.isFinite(c)) { note('Dépense invalide'); return; }
    this.state.money -= c;
    const r = talent('archi');
    if (r) this._tg('archi', (c / this.disc()) * 0.03 * r);
  }

  earn(cat, amount, ent = null) {
    const S = this.state;
    if (!Number.isFinite(amount)) { note('Recette invalide : ' + cat); return; }
    const trade = cat !== 'bonus' && cat !== 'filiales';
    if (S.boost > 0 && trade) amount *= 2;
    if (trade) {
      const plus = (id, k) => { const n = amount * k * talent(id); this._tg(id, n); return n; };
      if (cat === 'restauration') amount += plus('chef', 0.06);
      else if (cat === 'hebergement') amount += plus('hote', 0.06);
      const cm = this.comboMul[cat] || 0;
      if (cm) {
        const T = (S.sg ||= {});
        for (const c of COMBOS) if (c.cats.includes(cat) && this.comboStars[c.id]) T[c.id] = (T[c.id] || 0) + amount * (c.pct / 100) * this.comboStars[c.id];
        amount *= 1 + cm;
      }
      amount += plus('nego', 0.04);
      amount += plus('legende', 0.2);
      if (cat === 'forfaits') { const r = talent('renom'); this._tg('renom', amount * (0.05 * r) / (1 + 0.05 * r)); }
    }
    if (ent?.id && trade) this.addTip(ent, amount * 0.07 * (1 + 0.25 * talent('charme')));
    S.money += amount;
    S.totals.earned += amount;
    S.today.revenue[cat] = (S.today.revenue[cat] || 0) + amount;
    this.incomeWindow.push([performance.now(), amount]);
    if (ent) this.emit('money', ent, amount);
  }

  // pourboires : à ramasser en touchant la pièce
  addTip(ent, n) {
    this.tips ||= new Map();
    this.tips.set(ent, Math.min(this.tipCap(), (this.tips.get(ent) || 0) + n));
  }
  tipMin() { return Math.max(6 * ECON.mult, this.state.ticketPrice * 0.5); }
  tipCap() { return this.tipMin() * 14; }
  collectTip(ent, auto = false) {
    const n = Math.round(this.tips?.get(ent) || 0);
    if (n <= 0) return 0;
    this.tips.set(ent, 0);
    this.count('tips');
    const ch = 0.25 * talent('charme');
    this._tg('charme', (n * ch) / (1 + ch));
    if (auto) this._tg('majordome', n);
    this.earn('bonus', n);
    this.addXp(1);
    return n;
  }

  incomePerMin() {
    const now = performance.now();
    while (this.incomeWindow.length && now - this.incomeWindow[0][0] > 60000) this.incomeWindow.shift();
    return this.incomeWindow.reduce((a, b) => a + b[1], 0);
  }

  // ────────── hébergement & avis ──────────
  findLodging() {
    const opts = Object.keys(this.state.plots).filter((id) => this.beds(id) > (this.reserved[id] || 0));
    // les établissements les plus vides d'abord, quelle que soit leur taille
    const id = weightedPick(opts, (x) => { const b = this.beds(x), f = b - (this.reserved[x] || 0); return Math.sqrt(b) * (f / b) ** 1.6; });
    return id ? { id, door: this.world.plots[id].door } : null;
  }
  reserveLodging(id) { this.reserved[id] = (this.reserved[id] || 0) + 1; }
  /** faux si l'hébergement a été vendu ou fermé entre-temps */
  lodgeVisitor(v, id) {
    const e = this.world.plots[id];
    if (!e || !this.state.plots[id] || !this.beds(id)) return false;
    const price = this.nightPrice(id);
    const ratio = this.opt('plot', id).price || 1;
    v.sat -= (ratio - 1) * 8;
    this.earn('hebergement', price, e);
    this.state.guests[id] = (this.state.guests[id] || 0) + 1;
    this.state.today.guests++;
    v.sat += 3 + Math.min(9, this.state.plots[id]);
    return true;
  }

  recordReview(v) {
    const S = this.state;
    if (!Number.isFinite(v.sat)) { note('Satisfaction invalide'); return; }
    const sat = clamp(v.sat - this.demand(), 0, 100); // clients plus exigeants
    S.today.satSum += sat;
    S.today.satN++;
    S.rating = clamp(lerp(S.rating, sat / 20, 0.03), 0.3, 5);
    this.addXp(0.6);
  }

  // ────────── objectifs ──────────
  objectiveDone(id) {
    const S = this.state;
    switch (id) {
      case 'v20': return S.totals.visitors >= 20;
      case 'bar2': return (S.plots.bar || 0) >= 2;
      case 'rental': return this.idsOf('location').length > 0;
      case 'chalet': return this.idsOf('chalet').length > 0;
      case 'rating3': return S.rating >= 3;
      case 'telesiege': case 'telecabine': case 'telepherique': return !!S.lifts[id];
      case 'epaules': case 'geant': case 'dragon': return !!S.massifs[id];
      case 'park': return !!S.slopes.snowpark;
      case 'day3k': return Object.values(S.today.revenue).reduce((a, b) => a + b, 0) - (S.today.revenue.bonus || 0) >= 3000 * ECON.mult;
      case 'v100': return S.today.visitors >= 100;
      case 'restoAlt': return !!S.plots.restoAlt;
      case 'rating4': return S.rating >= 4;
      case 'hotel': return this.idsOf('hotel').length > 0;
      case 'slopes8': return Object.keys(S.slopes).length >= 8;
      case 'slopes16': return Object.keys(S.slopes).length >= 16;
      case 'draw1': return !!S.flags.drew;
      case 'ski1': return !!S.flags.skied;
      case 'gold1': return !!S.flags.gold;
      case 'yeti': return !!S.flags.yeti;
      case 'v300': return S.today.visitors >= 300;
      case 'rating47': return S.rating >= 4.7;
      case 'monde': return this.comboStars.monde >= 1;
      case 'monde3': return this.comboStars.monde >= 3;
    }
    if (id.startsWith('sig_')) return this.idsOf(id.slice(4)).length > 0;
    return false;
  }

  checkObjectives() {
    for (const o of OBJECTIVES) {
      if (this.state.objectives.includes(o.id)) continue;
      if (this.objectiveDone(o.id)) {
        this.state.objectives.push(o.id);
        this.earn('bonus', o.reward);
        this.addXp(25);
        this.emit('sfx', 'win');
        this.gems(EARN.objective, 'Objectif');
        this.emit('objective', o);
      }
    }
  }

  // ────────── temps ──────────
  _endOfDay() {
    const S = this.state;
    this.sim.flushAll();
    this._archive();
    const revenue = Object.entries(S.today.revenue).filter(([k]) => k !== 'bonus' && k !== 'filiales').reduce((a, [, b]) => a + b, 0);
    const upkeep = this.upkeep();
    const er = 0.04 * talent('econome');
    if (er) this._tg('econome', (upkeep / (1 - er)) * er);
    S.money -= upkeep;
    const profit = revenue - upkeep;
    const sat = S.today.satN ? S.today.satSum / S.today.satN : 0;
    const rec = { day: S.day, revenue, upkeep, profit, visitors: S.today.visitors, sat: Math.round(sat), rating: +S.rating.toFixed(2), weather: S.weather };
    S.history.push(rec);
    if (S.history.length > 30) S.history.shift();
    const best = profit > S.totals.bestProfit && S.day > 1;
    S.totals.bestProfit = Math.max(S.totals.bestProfit, profit);
    S.totals.bestVisitors = Math.max(S.totals.bestVisitors, S.today.visitors);
    S.totals.bestRides = Math.max(S.totals.bestRides || 0, Object.values(this.world.slopes).reduce((a, s) => a + (s.ridesToday || 0), 0));
    Object.assign((meta.stats[ECON.id] ||= {}), { profit, level: S.level, rating: +S.rating.toFixed(2), day: S.day, at: Date.now() });
    this.starCount();
    saveMeta();
    S.lastComplaints = { ...S.today.complaints };
    S.lastRefused = S.today.refused;
    (S.catHist ||= []).push({ ...S.today.revenue });
    if (S.catHist.length > 3) S.catHist.shift();
    if (S.camp && --S.camp.days <= 0) { S.camp = null; this.toast('La campagne de pub est terminée', '📣'); }
    const top = Object.entries(S.today.complaints).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => ({ text: COMPLAINTS[k][0], tip: COMPLAINTS[k][1], n }));
    const praise = sat > 78 ? 'Une station de rêve, on revient l’an prochain !' : sat > 64 ? 'Très bonne journée sur les pistes.' : sat > 50 ? 'Sympa, mais il manque encore des choses.' : 'Bof… on s’attendait à mieux.';
    this.emit('report', { ...rec, breakdown: { ...S.today.revenue }, complaints: top, praise, refused: S.today.refused, guests: S.today.guests, best, bonus: S.today.revenue.bonus || 0 });
    this.emit('sfx', 'day');
    // demain
    S.powder = S.weather === 'snow';
    S.weather = S.nextWeather;
    S.nextWeather = weightedPick(['sun', 'cloud', 'snow', 'fog'], (w) => THEME.weather[w]);
    S.closed = true;
    this.save();
  }

  /** mémorise le rendement du jour de chaque élément (7 jours) */
  _archive() {
    const S = this.state;
    const put = (k, r, n) => { const h = (S.hist[k] ||= []); h.push({ r: Math.round(r), n }); if (h.length > 7) h.shift(); };
    for (const id in S.plots) {
      const f = this.facilities[id];
      if (f) put('plot:' + id, f.today.revenue, f.today.clients);
      else if (this.world.plots[id].def.kind === 'lodging') put('plot:' + id, (S.guests[id] || 0) * this.nightPrice(id), S.guests[id] || 0);
      else if (this.world.plots[id].def.kind === 'parking') put('plot:' + id, this.park[id]?.r || 0, this.park[id]?.n || 0);
    }
    const tl = Object.values(this.world.lifts).reduce((a, x) => a + x.servedToday, 0) || 1, fo = S.today.revenue.forfaits || 0;
    for (const id in S.lifts) put('lift:' + id, (fo * this.world.lifts[id].servedToday) / tl, this.world.lifts[id].servedToday);
    const ts = Object.values(this.world.slopes).reduce((a, x) => a + (x.ridesToday || 0), 0) || 1;
    for (const id in S.slopes) put('slope:' + id, (fo * (this.world.slopes[id].ridesToday || 0)) / ts, this.world.slopes[id].ridesToday || 0);
  }

  _queueMorning(id, n) {
    const door = this.world.plots[id]?.door;
    for (let i = 0; i < n; i++) if (door) this.sim.morningGuests.push(door);
  }

  _newDay() {
    const S = this.state;
    S.day++;
    S.today = newDay();
    this.park = {};
    S.quests = newQuests(this);
    S.closed = false;
    this.reserved = {};
    for (const id in S.guests) this._queueMorning(id, S.guests[id]);
    this.sim.morningGuests.sort(() => Math.random() - 0.5);
    S.guests = {};
    for (const id in this.facilities) this.facilities[id].today = { clients: 0, revenue: 0 };
    for (const id in this.world.lifts) this.world.lifts[id].servedToday = 0;
    for (const id in this.world.slopes) this.world.slopes[id].ridesToday = this.world.slopes[id].fallsToday = 0;
    this.emit('newday');
    this.save();
    this.backupNow('auto');
  }

  get hour() { return this.state.minutes / 60; }
  get isNight() { return this.state.minutes >= T_END || this.state.minutes < T_MORNING; }
  get liftsOpen() { return this.state.minutes >= T_OPEN && this.state.minutes < T_CLOSE; }

  update(realDt) {
    const S = this.state;
    tricheTick(S); // triche
    const total = realDt * S.speed;
    let left = total;
    while (left > 1e-5) {
      const dt = Math.min(left, 0.06);
      left -= dt;
      this._step(dt, realDt * (dt / total));
    }
    if (S.speed === 0) for (const id in this.world.lifts) this.world.lifts[id].update(0, 0, false);
    this._objT += realDt;
    if (this._objT > 1) {
      this._objT = 0;
      if (refreshCombos(this)) this._applyTalents();
      this.checkObjectives();
      this.checkQuests();
      const pa = this.passive();
      if (pa > 0 && S.speed > 0) { const k = 0.3 * talent('nuit'); this._tg('nuit', (pa * k) / (1 + k)); this.earn('filiales', pa); }
      if (talent('majordome')) for (const [ent, n] of this.tips || []) if (n >= this.tipMin()) this.collectTip(ent, true);
      S.today.peak = Math.max(S.today.peak, this.sim.count);
    }
    this._saveT += realDt;
    if (this._saveT > 8) { this._saveT = 0; this.save(); }
  }

  _step(dt, rdt) {
    const S = this.state;
    const night = this.isNight;
    if (!this.frozen) S.minutes += dt / (night ? SEC_PER_MIN_NIGHT : SEC_PER_MIN_DAY);
    if (S.boost > 0) S.boost = Math.max(0, S.boost - rdt); // en temps réel, quelle que soit la vitesse
    if (!S.closed && S.minutes >= T_END) this._endOfDay();
    if (S.minutes >= 1440) { S.minutes -= 1440; this._newDay(); }
    const open = this.liftsOpen;
    for (const id in this.world.lifts) {
      const l = this.world.lifts[id];
      l.running = S.minutes >= T_OPEN - 10 && S.minutes < T_CLOSE + 5;
      l.update(dt, rdt, open);
    }
    this.sim.update(dt);
  }
}
