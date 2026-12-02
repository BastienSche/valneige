# Mettre Valneige sur les magasins : la marche à suivre

Les textes à copier sont dans [FICHE.md](FICHE.md). Les images sont dans `captures/` (dossier local, pas envoyé sur GitHub).

## Google Play

**Avant tout : ton compte développeur doit être validé** (pièce d'identité acceptée).

1. **Créer l'application** : Play Console → *Créer une application*.
   - Nom : `Valneige : station de ski` · Langue : Français (France) · Type : Jeu · Gratuit.
   - Coche les deux déclarations, puis *Créer*.
2. **Remplir « Configurer votre application »** (tableau de bord). Toutes les réponses sont dans FICHE.md :
   - Règles de confidentialité → l'adresse de la page de confidentialité.
   - Accès à l'application → tout est accessible sans identifiant.
   - Annonces → non.
   - Classification du contenu → questionnaire, « non » partout.
   - Public cible → 13 ans et plus.
   - Sécurité des données → aucune donnée collectée ni partagée.
   - Application gouvernementale, fonctionnalités financières, santé, actualités → non.
3. **Fiche Play Store principale** : description courte et complète, `google-icone-512.png`, `google-banniere-1024x500.png`, captures `android/` (de 2 à 8).
4. **Test fermé**, obligatoire avant la publication :
   - *Tester → Test fermé → Créer un canal*.
   - *Créer une version* → envoyer le fichier `.aab` (lien de téléchargement donné par Expo, voir plus bas).
   - Ajouter tes **12 testeurs ou plus** (leurs adresses Gmail), choisir les pays (France au minimum), puis *Envoyer pour examen*.
   - Chaque testeur ouvre le lien d'inscription au test, accepte, et **installe le jeu depuis le Play Store**. Il doit le garder **14 jours d'affilée**.
5. **Après les 14 jours** : *Tableau de bord → Demander l'accès à la production*, répondre au court questionnaire. Google répond en général sous une semaine. Ensuite, *Production → Créer une version* avec le même `.aab`, et publier quand tu veux.

## App Store (Apple)

**Avant tout : ton adhésion Apple Developer doit être active** (e-mail « Welcome to the Apple Developer Program »).

1. **Fabriquer et envoyer l'app** : dans le terminal, dans le dossier du jeu :
   ```
   npm run magasin -- ios --envoyer
   ```
   Expo demande de te connecter à ton compte Apple : tape toi-même ton identifiant, ton mot de passe et le code reçu. Réponds **Oui** quand il propose de créer les certificats et l'application. Ça prend environ 20 minutes, puis la version arrive dans App Store Connect (quelques minutes de traitement chez Apple).
2. **Remplir la fiche** dans App Store Connect → Apps → Valneige :
   - *Informations sur l'app* : sous-titre, catégorie Jeux → Simulation, page de confidentialité.
   - *Confidentialité de l'app* → « Données non collectées ».
   - *Prix et disponibilité* → Gratuit.
   - *Version 1.0* : captures `iphone/` (6,9 pouces) et `ipad/` (13 pouces), texte promotionnel, description, mots-clés, URL d'assistance, copyright, classification par âge (« Aucun » partout), notes pour la vérification.
   - *Build* : choisis la version envoyée par Expo.
   - *Publication de la version* : **« Publier manuellement cette version »**. C'est ce qui te laisse choisir le jour de sortie.
3. **Soumettre pour vérification**. Apple répond souvent en 1 à 3 jours. Une fois l'app validée, un bouton *Publier* apparaît : c'est toi qui décides du moment.

## Refaire une version plus tard

- Android : `npm run magasin -- android` (le numéro de version monte tout seul).
- iPhone : `npm run magasin -- ios --envoyer`.
- Puis, dans chaque console, créer une nouvelle version avec ce fichier.
