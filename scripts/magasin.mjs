// Applications des magasins (App Store, Google Play), fabriquées dans le cloud par Expo (EAS Build).
//   npm run magasin -- android            fichier .aab pour Google Play
//   npm run magasin -- ios                version iPhone et iPad (la première fois : connexion Apple, à taper soi-même)
//   npm run magasin -- ios --envoyer      … puis envoi automatique vers App Store Connect
// Le jeu y est compilé sans outil de test ni paiement (--store), puis la version de développement est remise.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, 'expo-app');
const args = process.argv.slice(2);
const platform = args.find((a) => a === 'android' || a === 'ios');
if (!platform) { console.log('Préciser android ou ios : npm run magasin -- android'); process.exit(1); }
const run = (cmd, a, opt = {}) => spawnSync(cmd, a, { stdio: 'inherit', ...opt }).status;

if (run('node', [join(root, 'scripts/expo.mjs'), '--build', '--store'])) process.exit(1);
let code = 1;
try {
  const eas = ['--yes', 'eas-cli@latest', 'build', '-p', platform, '--profile', 'magasin'];
  if (args.includes('--envoyer')) eas.push('--auto-submit');
  if (args.includes('--attendre')) eas.push('--wait'); else eas.push('--no-wait');
  if (args.includes('--auto')) eas.push('--non-interactive');
  code = run('npx', eas, { cwd: app, env: { ...process.env, VALNEIGE_MAGASIN: '1', EAS_NO_VCS: '1', EAS_PROJECT_ROOT: app } });
} finally {
  run('node', [join(root, 'scripts/expo.mjs'), '--build']); // retour à la version de développement
}
process.exit(code);
