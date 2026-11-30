import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { transfert } from './scripts/transfert.mjs';

// Service worker généré à la compilation : le jeu installé depuis Safari marche hors ligne.
function offline() {
  return {
    name: 'valneige-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = [...Object.keys(bundle).filter((f) => !f.endsWith('.woff')), ...readdirSync('public').filter((f) => !f.startsWith('.'))];
      const v = createHash('sha1').update(files.join('|') + Object.values(bundle).map((b) => b.code || String(b.source || '')).join('')).digest('hex').slice(0, 10);
      const list = JSON.stringify(['./', ...files.filter((f) => f !== 'index.html').map((f) => './' + f)]);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const V = 'valneige-${v}';
const FILES = ${list};
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('valneige-') && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  if (q.mode === 'navigate') e.respondWith(fetch(q).catch(() => caches.match('./')));
  else e.respondWith(caches.match(q).then((r) => r || fetch(q)));
});
`,
      });
    },
  };
}

export default defineConfig({
  base: './',
  // port fixe : la sauvegarde dépend de l'adresse, il ne faut jamais en changer en silence
  server: { host: true, port: 5173, strictPort: true, allowedHosts: ['.local'], watch: { ignored: ['**/ios/**', '**/dist/**', '**/expo-app/**'] } },
  preview: { host: true, port: 4173, strictPort: true, allowedHosts: ['.local'] },
  plugins: [offline(), transfert()],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
});
