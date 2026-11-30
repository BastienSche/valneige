// Copies de secours et transfert de partie (d'un onglet, d'un port ou d'un appareil à l'autre).
import { meta, META_KEY, saveKey } from './meta.js';
import { storeSave } from './native.js';

const KEEP = 8;
const bakKey = (key) => key + '.bak';
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

export function backups(key) {
  try { return JSON.parse(read(bakKey(key)) || '[]'); } catch { return []; }
}

/** garde une copie ; la meilleure partie n'est jamais effacée */
export function backup(key, json, why) {
  let s;
  try { s = JSON.parse(json); } catch { return; }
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
  const raw = new TextEncoder().encode(JSON.stringify({ v: 1, t: Date.now(), m: meta, s }));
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
  Object.assign(meta, d.m);
  storeSave(META_KEY, JSON.stringify(meta));
  location.replace(location.pathname);
}

export function restoreBackup(game, b) {
  game.backupNow('avant restauration');
  game.noSave = true;
  storeSave(game.key, JSON.stringify({ ...JSON.parse(b.json), savedAt: Date.now(), sid: '' }));
  location.reload();
}
