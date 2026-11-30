// npm run iphone : compile le jeu et affiche un QR code à scanner avec l'iPhone (même Wi-Fi).
import { build, preview } from 'vite';
import qr from 'qrcode-terminal';
import { lanHost } from './transfert.mjs';

await build({ logLevel: 'warn' });
const server = await preview({ logLevel: 'error' });
const port = server.httpServer.address().port;
const host = lanHost();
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
