// Pilote Chrome dans l'émulateur Android : charge le jeu, écoute l'essai automatique, fait les captures et de vrais touchers (adb).
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';

const URL_ = process.argv[2] || 'http://localhost:4173/';
mkdirSync('shots', { recursive: true });
const sh = (c) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 6e7, timeout: 60000 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (t) => { console.log(t); appendFileSync('shots/essai-android.log', t + '\n'); };
const cap = (n) => { try { writeFileSync(`shots/${n}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 6e7, timeout: 60000 })); } catch (e) { out('pas de capture ' + n); } };

sh('adb forward tcp:9222 localabstract:chrome_devtools_remote');
let page;
for (let i = 0; i < 60 && !page; i++) { try { const l = await (await fetch('http://localhost:9222/json')).json(); page = l.find((p) => p.type === 'page' && p.url.startsWith(URL_)) || l.find((p) => p.type === 'page'); } catch { /* pas prêt */ } if (!page) await wait(2000); }
if (!page) { cap('chrome-absent'); throw new Error('Chrome ne répond pas'); }
out('page ' + page.url);
const ws = new WebSocket(page.webSocketDebuggerUrl.replace('127.0.0.1:9222', 'localhost:9222'));
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0, fin = false, queue = [];
const rep = new Map();
const send = (method, params = {}) => new Promise((r) => { const k = ++id; rep.set(k, r); ws.send(JSON.stringify({ id: k, method, params })); });
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) { rep.get(d.id)?.(d.result); rep.delete(d.id); return; }
  if (d.method === 'Runtime.consoleAPICalled') {
    const t = d.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    if (t.includes('[essai]')) { out(t); const c = /CAPTURE (\S+)/.exec(t); if (c) queue.push(c[1]); if (t.includes('[essai] FIN')) fin = true; } else if (d.params.type === 'error' || d.params.type === 'warning') out('console ' + t.slice(0, 200));
  }
  if (d.method === 'Runtime.exceptionThrown') out('EXCEPTION ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300));
};
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: URL_ });
for (let i = 0; i < 700 && !fin; i++) { while (queue.length) cap(String(i).padStart(3, '0') + '-' + queue.shift()); await wait(700); }
out(fin ? 'essai terminé' : 'essai interrompu');
// vrais touchers du système : construire, page suivante en glissant, retour Android
const val = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true }))?.result?.value;
const dpr = await val('devicePixelRatio'), off = await val('[screenX, screenY, outerHeight - innerHeight, innerWidth, innerHeight].join()');
out('fenêtre ' + off + ' dpr ' + dpr + ' plein écran ' + (await val('!!document.fullscreenElement')));
const size = /(\d+)x(\d+)/.exec(sh('adb shell wm size'));
out('écran ' + size[0]);
const at = async (sel) => val(`(()=>{const e=[...document.querySelectorAll('${sel}')].find(x=>x.offsetWidth);if(!e)return null;const r=e.getBoundingClientRect(),h=document.getElementById('hud').getBoundingClientRect().width,k=document.getElementById('hud').contains(e)?innerWidth/h:1;return [(r.left+r.width/2)*k,(r.top+r.height/2)*k].join()})()`);
const tap = async (sel) => { const p = await at(sel); if (!p) { out('absent ' + sel); return; } const [x, y] = p.split(',').map(Number), bar = (await val('outerHeight - innerHeight')) || 0; sh(`adb shell input tap ${Math.round(x * dpr)} ${Math.round((y + (await val('!!document.fullscreenElement') ? 0 : bar)) * dpr)}`); await wait(1500); };
await tap('#b-build'); out('toucher réel Construire → ' + (await val("document.querySelector('.sheet')?.dataset.m"))); cap('reel-construire');
out('pages ' + (await val("document.querySelector('.pager b')?.textContent")));
const W = await val('innerWidth'), H = await val('innerHeight');
sh(`adb shell input swipe ${Math.round(W * 0.55 * dpr)} ${Math.round(H * 0.8 * dpr)} ${Math.round(W * 0.55 * dpr)} ${Math.round(H * 0.45 * dpr)} 250`); await wait(1200);
out('après glissement ' + (await val("document.querySelector('.pager b')?.textContent")));
sh('adb shell input keyevent KEYCODE_BACK'); await wait(1500);
out('retour Android : feuille ouverte ' + (await val("document.querySelector('.sheet').classList.contains('open')")) + ' url ' + (await val('location.pathname')));
cap('reel-retour');
process.exit(fin ? 0 : 1);
