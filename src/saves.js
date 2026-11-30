// Copies de secours et transfert de partie (d'un onglet, d'un port ou d'un appareil à l'autre).
import { meta, META_KEY, saveKey } from './meta.js';
import { bank, mergeBank } from './shop/bank.js';
import { storeSave, reload } from './native.js';
import { note } from './journal.js';

const KEEP = 8;
const bakKey = (key) => key + '.bak';
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

export function backups(key) {
  try { return JSON.parse(read(bakKey(key)) || '[]'); } catch { return []; }
}

// ───────── santé d'une partie ─────────
// Un nombre invalide (NaN) devient « null » dans la sauvegarde, puis 0 au chargement : on le repère et on le remplace.
const VITAL = ['money', 'day', 'minutes', 'rating', 'ticketPrice', 'xp', 'level'];
const ok = Number.isFinite;
export const healthy = (s) => VITAL.every((k) => ok(s[k]));
const clean = (o) => { for (const k in o) if (o[k] === null || (typeof o[k] === 'number' && !ok(o[k]))) delete o[k]; };

/** remplace les valeurs abîmées par celles de la dernière bonne copie ; renvoie ce qui a été réparé */
export function repair(S, fresh, key) {
  const done = [];
  const list = backups(key).map((b) => { try { return JSON.parse(b.json); } catch { return null; } });
  const good = [...list].reverse().find((s) => s && healthy(s) && s.day <= (ok(S.day) ? S.day : 1e9)) || null;
  for (const k of VITAL) if (!ok(S[k])) { S[k] = good ? good[k] : k === 'money' ? Math.max(fresh.money, S.history?.at(-1)?.profit || 0) : fresh[k]; done.push(k); }
  // déjà rechargée après l'incident : la note est repartie de zéro, l'argent aussi
  if (good && S.rating < 1 && good.rating >= 2 && S.day - good.day <= 5) { S.rating = good.rating; if (!done.includes('rating')) done.push('rating'); if (S.money < good.money) { S.money = good.money; done.push('money'); } }
  // l'incident est passé dans les copies : on rend l'argent d'avant, une seule fois
  const bad = list.findLastIndex((s) => s && !healthy(s));
  if (bad >= 0) {
    const before = list.slice(0, bad).reverse().find((s) => s && healthy(s));
    if (before && !done.includes('money') && S.money < before.money) { S.money += before.money; done.push('money'); }
    try { localStorage.setItem(bakKey(key), JSON.stringify(backups(key).filter((_, i) => list[i] && healthy(list[i])))); } catch { /* rien */ }
  }
  if (done.includes('money')) S.totals.earned = Math.max(ok(S.totals.earned) ? S.totals.earned : 0, good?.totals?.earned || 0);
  for (const k of ['speed', 'boost', 'savedAt']) if (!ok(S[k])) S[k] = k === 'savedAt' ? Date.now() : fresh[k];
  for (const k in fresh.totals) if (!ok(S.totals[k])) S.totals[k] = good?.totals?.[k] || 0;
  for (const k of ['visitors', 'refused', 'tickets', 'satSum', 'satN', 'peak', 'guests']) if (!ok(S.today[k])) S.today[k] = 0;
  for (const o of [S.today.revenue, S.today.q, S.today.tg, S.today.complaints, S.tg, S.sg, S.risk, S.guests, S.plots, S.lifts, S.slopes]) clean(o || {});
  for (const id in S.guests) if (!S.plots[id]) delete S.guests[id];
  for (const id in S.opt) clean(S.opt[id]);
  for (const id in S.hist) S.hist[id] = S.hist[id].filter((h) => ok(h.r) && ok(h.n));
  S.history = S.history.filter((h) => ok(h.profit) && ok(h.revenue));
  if (S.catHist) S.catHist.forEach(clean);
  const sane = (d) => d && ok(d.cost) && (d.pts ? d.pts.every((p) => ok(p[0]) && ok(p[1])) : ok(d.base?.[0]) && ok(d.top?.[0]));
  for (const k of ['slopes', 'lifts']) {
    const out = S.custom[k].filter((d) => !sane(d));
    if (!out.length) continue;
    S.custom[k] = S.custom[k].filter(sane);
    for (const d of out) { delete S[k][d.id]; delete S.opt[`${k.slice(0, -1)}:${d.id}`]; done.push(d.name); }
  }
  if (done.length) note('Partie réparée : ' + done.join(', '));
  return done;
}

/** garde une copie ; la meilleure partie n'est jamais effacée */
export function backup(key, json, why) {
  let s;
  try { s = JSON.parse(json); } catch { return; }
  if (!healthy(s)) return; // une partie abîmée ne remplace jamais une bonne copie
  const list = backups(key);
  const last = list[list.length - 1];
  if (last && last.day === s.day && last.level === s.level && why === 'auto') return;
  list.push({ t: Date.now(), day: s.day, level: s.level, money: Math.round(s.money), why, json });
  while (list.length > KEEP) {
    let best = 0;
    list.forEach((b, i) => { if (b.level * 1000 + b.day > list[best].level * 1000 + list[best].day) best = i; });
    const drop = list.findIndex((_, i) => i !== best);
    list.splice(drop, 1);
  }
  for (;;) {
    try { localStorage.setItem(bakKey(key), JSON.stringify(list)); return; } catch {
      if (list.length < 2) return;
      list.shift(); // stockage plein : on allège
    }
  }
}

// ───────── transfert ─────────
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function pipe(u8, stream) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); }

/** toute la progression (stations, talents) en un texte à copier */
export async function exportCode(game) {
  const s = {};
  for (const id of meta.owned) {
    const raw = id === game.station ? JSON.stringify(game.state) : read(saveKey(id));
    if (raw) s[id] = JSON.parse(raw);
  }
  const raw = new TextEncoder().encode(JSON.stringify({ v: 1, t: Date.now(), m: meta, s, a: bank }));
  if ('CompressionStream' in window) return 'VAL2.' + b64(await pipe(raw, new CompressionStream('deflate-raw')));
  return 'VAL1.' + b64(raw);
}

/** lit un texte exporté ; lève une erreur lisible s'il est incorrect */
export async function readCode(text) {
  const t = text.replace(/\s+/g, '');
  const m = /^VAL([12])\.([A-Za-z0-9+/=]+)$/.exec(t);
  if (!m) throw new Error('Ce texte n’est pas une partie Valneige');
  let u8 = un64(m[2]);
  if (m[1] === '2') u8 = await pipe(u8, new DecompressionStream('deflate-raw'));
  const d = JSON.parse(new TextDecoder().decode(u8));
  if (d?.v !== 1 || !d.s || !d.m || !Object.values(d.s).every((x) => x?.v === 1)) throw new Error('Partie illisible');
  return d;
}

export function applyImport(game, d) {
  game.backupNow('import');
  game.noSave = true;
  const now = Date.now();
  for (const id in d.s) storeSave(saveKey(id), JSON.stringify({ ...d.s[id], savedAt: now, sid: '' }));
  Object.assign(meta, { wallet: null, eco: 0, triche: undefined, tricheNiv: undefined }, d.m);
  mergeBank(d.a);
  storeSave(META_KEY, JSON.stringify(meta));
  reload(true);
}

export function restoreBackup(game, b) {
  game.backupNow('avant restauration');
  game.noSave = true;
  const old = JSON.parse(b.json);
  storeSave(game.key, JSON.stringify({ ...old, savedAt: Date.now(), sid: '' }));
  // l'argent de la copie redevient l'argent commun
  const vrai = meta.triche ? meta.triche.avant : meta.wallet; // triche
  Object.assign(meta, { wallet: null, triche: undefined });
  if (old.money > 4e15) meta.wallet = vrai; // copie faite pendant l'argent illimité (triche)
  else if (old.eco === 2) meta.wallet = old.money;
  else meta.eco = 0;
  storeSave(META_KEY, JSON.stringify(meta));
  reload();
}
