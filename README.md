# Valneige

Jeu de gestion de station de ski en 3D pour iPhone (portrait, tactile). Three.js + Vite, tout est généré par le code (aucun modèle 3D ni son importé).

## Jouer

    npm install
    npm run dev       # navigateur : http://localhost:5173
    npm run iphone    # QR code à scanner avec l'iPhone (même Wi-Fi ou partage de connexion)

Pour continuer **ta** partie sur l'iPhone : dans le jeu sur le Mac, Réglages → « Continuer sur mon iPhone », puis scanne le QR code.

Sur l'iPhone, dans Safari : Partager → « Sur l'écran d'accueil » pour jouer en plein écran.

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
- `src/stations.js` : les stations du monde (relief, couleurs, dangers, multiplicateur d'argent)
- `src/meta.js` : progression commune (talents, stations possédées) ; `src/progress.js` : publicité et défis
- `src/game.js` : économie, journée, rendement, options, vente, sauvegarde
- `src/sim/` : visiteurs et files d'attente
- `src/world/` : terrain (massifs qui poussent), nature, remontées, pistes, bâtiments, ciel, effets, `router.js` (descentes automatiques)
- `src/draw.js` : tracé des pistes et remontées ; `src/place.js` : placement des bâtiments
- `src/ski.js` : mode « je skie » ; `src/hazards.js` : avalanches et volcan ; `src/extras.js` : cadeaux, Yéti
- `src/native.js` : iPhone (vibrations, sauvegarde durable, pause) ; `src/audio.js` : sons et musique
- `src/saves.js` : copies de secours et transfert de partie ; `src/skills.js` : gains des compétences
- `src/ui/hud.js`, `src/ui/build.js` (menu Construire), `src/ui/menus.js`, `src/style.css` : interface
- `design/` : icône et écran de lancement (SVG)
