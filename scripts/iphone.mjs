// npm run iphone : compile le jeu et affiche un QR code à scanner avec l'iPhone (même Wi-Fi).
import { build, preview } from 'vite';
import qr from 'qrcode-terminal';
import { networkInterfaces } from 'node:os';
import { execSync } from 'node:child_process';

await build({ logLevel: 'warn' });
const server = await preview({ logLevel: 'error' });
const port = server.httpServer.address().port;
const v4 = Object.entries(networkInterfaces()).flatMap(([n, l]) => l.filter((i) => i.family === 'IPv4' && !i.internal && !/^(169\.254|192\.0\.0)\./.test(i.address)).map((i) => ({ n, ip: i.address })));
let host = (v4.find((i) => i.n === 'en0') || v4[0])?.ip;
// partage de connexion de l'iPhone (réseau IPv6) : on passe par le nom Bonjour du Mac
if (!host) {
  try { host = execSync('scutil --get LocalHostName').toString().trim() + '.local'; } catch { /* pas un Mac */ }
}
if (!host) {
  console.log('\nAucun réseau trouvé : connecte le Mac au même Wi-Fi que l’iPhone.');
  process.exit(1);
}
const url = `http://${host}:${port}/`;
console.log('\n🏔️  Valneige sur ton iPhone\n');
qr.generate(url, { small: true });
console.log(`\n1. Connecte l’iPhone au même Wi-Fi que ce Mac.
2. Scanne le QR code avec l’appareil photo (ou ouvre ${url} dans Safari).
3. Safari → Partager → « Sur l’écran d’accueil » pour jouer en plein écran.

Laisse cette fenêtre ouverte pendant que tu joues. Ctrl+C pour arrêter.\n`);
