# Valneige

Jouer tout de suite : https://bastiensche.github.io/valneige/ (mis à jour à chaque envoi sur `main`).

Jeu de gestion de station de ski en 3D pour iPhone (à l'horizontale, tactile). Three.js + Vite, tout est généré par le code (aucun modèle 3D ni son importé).

## Jouer

    npm install
    npm run dev       # navigateur : http://localhost:5173
    npm run expo      # le jeu dans l'application Expo Go (voir plus bas)
    npm run iphone    # QR code à scanner avec l'iPhone (même Wi-Fi ou partage de connexion)

Pour continuer **ta** partie sur l'iPhone : dans le jeu sur le Mac, Réglages → « Continuer sur mon iPhone », puis scanne le QR code.

Sur l'iPhone, dans Safari : Partager → « Sur l'écran d'accueil » pour jouer en plein écran.

## Application Expo Go (iPhone, gratuit)

    npm run expo

1. Installe **Expo Go** depuis l'App Store (compatible SDK 58).
2. iPhone et Mac sur le même Wi-Fi.
3. Scanne le QR code du terminal avec l'appareil photo : le jeu s'ouvre dans Expo Go.

- Le Wi-Fi bloque les appareils entre eux : `npm run expo -- --tunnel`.
- Reprendre la partie du Mac : lance aussi `npm run dev`, ouvre le jeu, **Réglages → 📱 Continuer sur mon iPhone**, puis ouvre le jeu dans Expo Go : il propose la partie (pendant 20 minutes).
- Le bouton bleu ⚙️ d'Expo Go gêne : glisse-le ailleurs, ou touche-le puis coupe « Tools button ».
- Le Mac doit rester allumé avec `npm run expo` quand on ouvre le jeu.
- `scripts/expo.mjs` compile le jeu en un seul fichier (`expo-app/game.js`, non versionné) ; `expo-app/App.js` ajoute vibrations, sauvegarde durable, écran qui ne s'éteint pas et bouton retour Android.
- Workflow « Expo Go » : ouvre le jeu dans un iPhone simulé et garde des captures.

## Application iPhone (Xcode)

Le projet est dans `ios/` (Capacitor 8, Swift Package Manager, sans CocoaPods). Il faut un Mac avec Xcode 26 ou plus récent (environ 40 Go libres avec la plateforme iOS).

    npm run ios       # compile le jeu, le copie dans l'app et ouvre Xcode

Dans Xcode, la première fois :
1. Xcode → Settings → Accounts : ajoute ton identifiant Apple.
2. Cible « App » → Signing & Capabilities : choisis ton équipe (Personal Team suffit pour ton propre iPhone).
3. Si l'identifiant `fr.valneige.station` est refusé, change-le ici et dans `capacitor.config.json`.
4. Branche l'iPhone, choisis-le en haut, puis ▶. Sur l'iPhone : Réglages → Confidentialité et sécurité → Mode développeur, et fais confiance au certificat.

Un compte gratuit signe l'app pour 7 jours ; TestFlight et l'App Store demandent le programme Apple Developer (payant).
Après chaque changement du jeu : `npm run ios:sync`.

## Compiler dans le cloud

Sans Xcode : `gh workflow run ios.yml`, puis `gh run download` récupère l'app non signée (`.ipa`) et les captures d'un iPhone simulé.

## Code

- `src/config.js` : prix, niveaux, bâtiments, remontées, pistes, massifs, quartiers, objectifs
- `src/stations.js` : les 8 mondes (relief, couleurs, dangers, équilibre) et leurs bâtiments uniques
- `src/world/scenery.js`, `src/world/landmarks.js` : végétation, monuments, mer et astres de chaque monde ; `src/ui/worldart.js` : vignettes de la carte
- `src/eco.js` : conversion des anciennes parties vers l'argent commun (`meta.wallet`)
- `src/shop/`, `src/workers.js`, `src/ui/shop.js` : boutique, ouvriers, achats et pubs (voir `docs/MONETISATION.md`)
- `src/triche.js` : boutons de test (Réglages → 🧪 Test), à retirer
- `src/meta.js` : progression commune (talents, stations possédées) ; `src/progress.js` : publicité et défis
- `src/game.js` : économie, journée, rendement, options, vente, sauvegarde
- `src/sim/` : visiteurs et files d'attente
- `src/world/` : terrain (massifs qui poussent), nature, remontées, pistes, bâtiments, ciel, effets, `router.js` (descentes automatiques)
- `src/draw.js` : tracé des pistes et remontées (zones de pose vertes) ; `src/place.js` : placement des bâtiments ; `src/clear.js` : défrichage de la forêt, parcelle par parcelle
- `src/world/ways.js` : routes automatiques de chaque établissement à la rue, suivies par les visiteurs ; `src/edge.js` : la carte suit le doigt ou la souris au bord de l'écran
- Déblocages par niveau : `UNLOCK` dans `src/config.js` ; sol des bâtiments et pistes taillées : `src/world/terrain.js`
- `src/ski.js` : mode « je skie » ; `src/hazards.js` : avalanches et volcan ; `src/extras.js` : cadeaux, Yéti
- `src/touch.js` : gestes de la caméra (glisser, pincer, tourner, incliner) ; `src/world/batch.js` : fusion des objets fixes pour alléger le rendu
- `src/native.js` : iPhone, Capacitor ou Expo (vibrations, sauvegarde durable, pause) ; `src/audio.js` : sons et musique
- `src/saves.js` : copies de secours, réparation et transfert de partie ; `src/journal.js` : journal des anomalies ; `src/skills.js` : gains des compétences
- `src/ui/hud.js`, `src/ui/build.js` (menu Construire), `src/ui/menus.js`, `src/style.css` : interface
- `design/` : icône et écran de lancement (SVG)
