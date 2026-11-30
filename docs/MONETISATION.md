# Monétisation de Valneige

État au 30 novembre 2026. Dans le jeu, tout fonctionne avec un **faux magasin** et de **fausses pubs** (Réglages → 🧪 Test).
Rien n'est encaissé et aucune régie n'est branchée : il faut d'abord une version installable (pas Expo Go) et les comptes développeur.

## Choix recommandés

| Besoin | Choix | Pourquoi | Coût |
|---|---|---|---|
| Pubs sur mobile | **AdMob avec médiation** (AppLovin, Unity/ironSource, Meta en enchères) | inscription libre, module React Native avec extension Expo, médiation officielle | gratuit, la régie garde sa part |
| Pubs plus tard | AppLovin MAX ou Unity LevelPlay | mieux notés en enchères pour les jeux, utiles avec du volume | gratuit |
| Pubs sur le web | **CrazyGames** (leur SDK uniquement) | lancement d'essai sans pub, puis part des revenus si les chiffres sont bons | gratuit, versement dès 100 € |
| Achats intégrés | **RevenueCat** (App Store + Google Play) | un seul code, reçus vérifiés sur leur serveur, restauration des achats | gratuit jusqu'à 2 500 $/mois, puis 1 % |
| Commission des magasins | Apple : 15 % avec le programme petites entreprises (à demander) | jusqu'à 1 M$ de recettes par an | — |

Sources : developers.google.com/admob/react-native/mediation, docs.crazygames.com, revenuecat.com/pricing, developer.apple.com/app-store/small-business-program.
À revérifier avant l'inscription : seuils de paiement, commission exacte de Google Play, conditions d'AppLovin MAX.

## Ce qui est vendu

- **Gemmes** (0,99 € à 49,99 €), gagnées aussi en jouant : niveaux, objectifs, médailles d'or, combos, étoiles, cadeau du jour.
- **7 ouvriers** (200 à 450 💎, ou 2,99 à 5,99 €) : pourboires, avalanches, yéti, secours, prix du forfait, nuit, améliorations.
- **Argent du jeu** en jours de bénéfices (toujours proportionné au monde) et coups de pouce.
- **Offres** : pack de départ 2,99 €, équipe au complet 9,99 €, carte de saison 4,99 €, sans pub 3,99 €.
- **Vidéos** choisies par le joueur : +5 gemmes, recettes ×2, ouvrier à l'essai, +50 % du bénéfice, absence ×2 (plafonnées par jour).
- **Pause pub** entre deux journées : après le jour 5, tous les 4 jours, 6 minutes d'écart au moins, jamais pour un acheteur.
- Pas de coffre aléatoire payant.

## Code

| Fichier | Rôle |
|---|---|
| `src/shop/catalog.js` | prix et produits |
| `src/shop/bank.js` | gemmes, ouvriers, achats ; clé `valneige.achats.v1`, jamais effacée par une remise à zéro |
| `src/shop/pay.js` | `buy(sku)`, `restore()` ; brancher le vrai magasin avec `setPayProvider` |
| `src/shop/ads.js` | `rewarded()`, `betweenDays()` ; brancher la régie avec `setAdProvider` |
| `src/workers.js` | travail des ouvriers |
| `src/ui/shop.js` | écran Boutique, faux paiement et fausse pub |

## Passer en vrai

1. Comptes : Apple Developer, Google Play Console, AdMob, RevenueCat.
2. Construire l'application avec EAS Build (Expo Go ne peut ni vendre ni afficher de vraies pubs).
3. Ajouter `react-native-google-mobile-ads` et `react-native-purchases` dans `expo-app/`, puis relier les messages de la page web :
   `setPayProvider({ buy, restore, prices })` et `setAdProvider({ rewarded, interstitial })`.
4. Créer chaque produit (mêmes identifiants que `PRODUCTS` et `ouvrier_<id>`) dans App Store Connect et Google Play.
5. Vérifier les reçus côté serveur (RevenueCat s'en charge) : aujourd'hui, tout est enregistré sur l'appareil.
6. Obligations : consentement RGPD aux pubs (Google UMP), politique de confidentialité, conditions de vente, classement d'âge.
   Le style plaît aux enfants : éviter la catégorie « enfants » ou suivre ses règles de pub et d'achat.
7. Retirer les tests : onglet 🧪 Test, `src/triche.js`, lignes `// triche`, `_fakePay` et `_fakeAd` dans `src/ui/shop.js`.
