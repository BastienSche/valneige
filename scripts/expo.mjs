// Le jeu sur le téléphone avec Expo Go : compile tout dans un seul fichier, puis lance Expo avec son QR code.
//   npm run expo              même Wi-Fi que le Mac
//   npm run expo -- --tunnel  Wi-Fi qui bloque les appareils entre eux (passe par Internet)
//   npm run expo -- --build   prépare seulement les fichiers
import { build } from 'vite';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanHost } from './transfert.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, 'expo-app');
const args = process.argv.slice(2);

// ───── un seul fichier : code, styles et polices ─────
const out = mkdtempSync(join(tmpdir(), 'valneige-'));
try {
  await build({
    root,
    configFile: false,
    logLevel: 'error',
    base: './',
    publicDir: false,
    // --public : version à partager · --store : version des magasins (sans test ni paiement)
    define: { 'import.meta.env.VITE_PUBLIC': JSON.stringify(args.includes('--public') || args.includes('--store') ? '1' : ''), 'import.meta.env.VITE_STORE': JSON.stringify(args.includes('--store') ? '1' : '') },
    plugins: [{ name: 'woff2', enforce: 'pre', transform: (c, id) => (id.endsWith('.css') ? c.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, '') : null) }],
    build: { outDir: out, emptyOutDir: true, target: 'es2020', assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 9999, rollupOptions: { output: { inlineDynamicImports: true } } },
  });
  const files = readdirSync(join(out, 'assets'));
  const text = (ext) => files.filter((f) => f.endsWith(ext)).map((f) => readFileSync(join(out, 'assets', f), 'utf8')).join('\n');
  const js = text('.js').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const svg = (f) => `url("data:image/svg+xml;base64,${readFileSync(join(root, 'public', f)).toString('base64')}")`;
  const css = text('.css').replace(/url\(["']?\.?\/([\w-]+\.svg)["']?\)/g, (_, f) => svg(f)).replace(/<\/style/gi, '<\\/style');
  const html = readFileSync(join(out, 'index.html'), 'utf8')
    .replace(/<script[^>]*src=[^>]*><\/script>/g, '')
    .replace(/<link[^>]*>/g, '')
    .replace('</head>', () => `<style>${css}</style></head>`)
    .replace('</body>', () => `<!--EXPO--><script type="module">${js}</script></body>`);
  if (/url\(["']?\.?\//.test(css) || /(src|href)=["']\.?\//.test(html.slice(0, 2000))) throw new Error('un fichier externe est resté dans la page');
  writeFileSync(join(app, 'game.js'), `// Généré par scripts/expo.mjs, ne pas modifier.\nexport default ${JSON.stringify(html).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')};\n`);
  if (args.includes('--html')) writeFileSync(join(app, 'game.html'), html);
  console.log(`✔ Jeu compilé (${(html.length / 1e6).toFixed(2)} Mo)`);
} finally { rmSync(out, { recursive: true, force: true }); }
if (args.includes('--build')) process.exit(0);

// ───── Expo ─────
if (!existsSync(join(app, 'node_modules', 'expo'))) {
  console.log('Première fois : installation d’Expo (quelques minutes)…');
  const r = spawnSync('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: app, stdio: 'inherit' });
  if (r.status) process.exit(r.status);
}
const host = lanHost();
console.log(`
  📱 1. Installe « Expo Go » sur l’iPhone (App Store, gratuit).
     2. Mets l’iPhone et le Mac sur le même Wi-Fi.
     3. Scanne le QR code ci-dessous avec l’appareil photo de l’iPhone.
     Ta partie du Mac : lance aussi « npm run dev », ouvre le jeu, Réglages → 📱 Continuer sur mon iPhone.
`);
const p = spawn('npx', ['expo', 'start', '--go', ...(args.includes('--dev') ? [] : ['--no-dev', '--minify']), ...args.filter((a) => a !== '--dev')], {
  cwd: app,
  stdio: 'inherit',
  env: { ...process.env, EXPO_NO_TELEMETRY: '1', ...(host && !args.includes('--tunnel') ? { REACT_NATIVE_PACKAGER_HOSTNAME: host } : {}) },
});
p.on('exit', (c) => process.exit(c ?? 0));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => p.kill(s));
