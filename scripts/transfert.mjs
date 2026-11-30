// Passe une partie du Mac à l'iPhone par le réseau local (serveur Vite, dev et preview).
// La partie reste en mémoire 20 minutes, protégée par un jeton aléatoire ; seul ce Mac peut la déposer.
import { createRequire } from 'node:module';
import { networkInterfaces } from 'node:os';
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const require = createRequire(import.meta.url);
const QRCode = require('qrcode-terminal/vendor/QRCode');
const LEVEL = require('qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel');
const store = new Map();

export function lanHost() {
  const v4 = Object.entries(networkInterfaces()).flatMap(([n, l]) => l.filter((i) => i.family === 'IPv4' && !i.internal && !/^(169\.254|192\.0\.0)\./.test(i.address)).map((i) => ({ n, ip: i.address })));
  const ip = (v4.find((i) => i.n === 'en0') || v4[0])?.ip;
  if (ip) return ip;
  // partage de connexion de l'iPhone (réseau IPv6) : on passe par le nom Bonjour du Mac
  try { return execSync('scutil --get LocalHostName').toString().trim() + '.local'; } catch { return null; }
}

function handler(req, res, next) {
  const u = new URL(req.url, 'http://x');
  if (u.pathname !== '/__partie') { next(); return; }
  const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  if (req.method === 'POST') {
    const from = req.socket.remoteAddress || '';
    const origin = req.headers.origin || '';
    if (!/^(::1|127\.|::ffff:127\.)/.test(from) || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) { send(403, '{}'); return; }
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 600000) req.destroy(); });
    req.on('end', () => {
      if (!/^VAL[12]\.[A-Za-z0-9+/=]+$/.test(data)) { send(400, '{}'); return; }
      const host = lanHost();
      if (!host) { send(503, '{}'); return; }
      const k = randomBytes(6).toString('hex');
      store.clear();
      store.set(k, { data, t: Date.now() });
      const url = `http://${host}:${req.socket.localPort}/?partie=${k}`;
      const q = new QRCode(-1, LEVEL.L);
      q.addData(url);
      q.make();
      send(200, JSON.stringify({ url, qr: q.modules.map((r) => r.map((b) => (b ? 1 : 0)).join('')) }));
    });
    return;
  }
  const ip = req.socket.remoteAddress || '';
  const k = u.searchParams.get('k') || '';
  // « recent » : l'icône de l'écran d'accueil du téléphone qui vient d'utiliser le QR code
  // « expo » : l'application Expo Go du réseau local, pendant les 20 minutes qui suivent « Continuer sur mon iPhone »
  const e = k === 'recent' ? [...store.values()].find((x) => x.ip && x.ip === ip) : k === 'expo' ? [...store.values()][0] : store.get(k);
  if (!e || Date.now() - e.t > 20 * 60000) { send(404, '', 'text/plain'); return; }
  if (k !== 'expo') e.ip = ip;
  send(200, e.data, 'text/plain');
}

export function transfert() {
  return { name: 'valneige-transfert', configureServer(s) { s.middlewares.use(handler); }, configurePreviewServer(s) { s.middlewares.use(handler); } };
}
