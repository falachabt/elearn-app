# Publication sur l'App Store

Plan établi le 08/10/2026 à partir des App Review Guidelines d'Apple (developer.apple.com/app-store/review/guidelines) et de l'état du code. Android (Play Store) est déjà déployé et ne change pas.

## 1. Règles Apple qui nous concernent

| Règle | Exigence | État |
|---|---|---|
| 3.1.1 | Tout contenu ou accès numérique vendu dans l'app passe par l'achat intégré. Nos produits sont des **consommables** : la restauration par le compte Apple leur est interdite (voir 1 ter). Notre restauration est le compte Elearn : le droit vient du serveur, l'élève retrouve son pass en se reconnectant. | Client RevenueCat écrit (`services/achatsIntegres.ts`, écran Offres). Produits, clé et webhook à faire (section 3). |
| 3.1.1(a) | Aucun bouton, lien ou appel à l'action vers un autre moyen de payer (Mobile Money, lien parent). | Déjà masqué sur iOS (`plateforme.ts`, tests `iosSansPaiement`). À revérifier à chaque nouvel écran. |
| 3.1.2 | Un abonnement renouvelable dure au moins 7 jours. Décrire ce qu'on obtient avant d'acheter. | Nos pass ne se renouvellent pas : produits « abonnement sans renouvellement » (semaine, mois, concours). |
| 3.1.3(b) | Un service multiplateforme peut donner accès à ce qui a été acheté ailleurs (Mobile Money sur Android) si les mêmes offres existent en achat intégré dans l'app iOS. | Respecté si les trois pass existent côté iOS. Le droit vient de `my_access`, quelle que soit la source. |
| 4.8 | Si l'app propose une connexion sociale (Google, Facebook), proposer aussi « Continuer avec Apple ». | Corrigé : Apple apparaît aussi dans la sauvegarde du score invité (avant, Google seul). |
| 5.1.1(v) | Création de compte dans l'app : suppression du compte dans l'app. | Présente (`profil/supprimer`). À tester avec un compte Apple (révocation du jeton Apple à la suppression, voir 3). |
| 5.1.1(i) | Politique de confidentialité liée dans l'app et dans App Store Connect. | Pages web `/confidentialite` et `/cgu` à vérifier. URL à saisir dans App Store Connect. |
| 5.1.2 | Pas de pistage entre apps sans la fenêtre ATT. | PostHog sert à l'analytique de l'app seule : pas de fenêtre ATT à prévoir tant qu'on ne croise pas avec d'autres apps ni publicité. À confirmer dans le questionnaire « confidentialité de l'app ». |
| 2.1 | App complète, compte de démonstration fourni, achats visibles et fonctionnels pour le relecteur. | À préparer : compte de test + note de relecture, achats Sandbox. |
| 2.3.10 | Aucune mention ni image d'une autre plateforme mobile dans l'app ou la fiche. | Aucun texte « Android » visible par l'utilisateur dans l'app. Les références du code sont techniques (canaux de notification). À garder vrai pour la fiche (captures sans barre Android). |
| 1.2 | Si contenu d'élèves visible par d'autres (questions, entraide, classement) : signalement, blocage, contact publié. | À vérifier avec le parcours G avant la soumission. |
| 5.1.4 | Public mineur : politique claire, pas d'analytique tierce intrusive. | À relire avec la politique de confidentialité. |

## 1 bis. Rejet du build 18 (28 octobre 2026) et correctifs

Revue du 28/10/2026 (iPad Air 11-inch M3) : deux motifs seulement, **5.1.1(iv)** (bouton « Allow » de l'écran d'accès caméra à remplacer par « Continue »/« Next ») et **2.5.4** (mode « audio » dans `UIBackgroundModes` sans usage démontré). Aucun motif 3.1.1 cette fois.

- **2.5.4, cause réelle** : `app.json` ne déclarait que `remote-notification`, mais l'`Info.plist` **généré** contenait aussi « audio », réinjecté par deux plugins Expo : `expo-audio` (`enableBackgroundPlayback` vaut `true` par défaut quand il n'est pas précisé) et `expo-video` (`supportsPictureInPicture: true`). Vérifié par `npx expo prebuild --platform ios` : avant correctif `['remote-notification', 'audio']`, après correctif `['remote-notification']`. L'app ne joue jamais en arrière-plan (`shouldPlayInBackground: false` dans `LecteurAudio.tsx` et `retours.ts`, aucun usage du picture-in-picture) : retrait, pas de justification. La note de relecture du build 18 affirmait le retrait du mode : elle décrivait la configuration écrite à la main, pas le binaire — ne plus jamais affirmer un `Info.plist` sans prebuild de contrôle.
- **5.1.1(iv)** : deux écrans de demande caméra avaient un bouton « Allow »/« Autoriser » (correction photo et photos des annales) ; les deux passent à « Continuer »/« Continue », titres reformulés. Garde-fou : test dans `src/__tests__/app-json.test.ts`.

## 1 ter. Rejet du build 21 (6 novembre 2026) et correctif

Revue du 06/11/2026 (iPad Air 11-inch M3) : le plantage 2.1 est réglé (l'app se lance), motif unique **3.1.1** : le bouton « Restaurer mes achats » de l'écran des offres appelait `restorePurchases()` de RevenueCat, qui demande le compte Apple. Nos trois pass sont des produits **consommables** (`pass_weeks`, `pass_month`, `pass_contest`) : Apple interdit de restaurer un consommable par le compte Apple et demande, si on veut une restauration, notre mécanisme propre.

- **Correctif (build 22)** : bouton et flux de restauration via le compte Apple retirés du binaire (`Offres.tsx`, `achatsIntegres.ts`, chaînes i18n). 
- **Notre mécanisme propre, déjà en place** : le droit vient du serveur (`my_access`), RevenueCat est connecté au compte Elearn (`logIn`/`logOut`, identifiant Supabase). L'accès suit le compte, pas l'appareil : l'élève retrouve son pass en se reconnectant avec le même compte, sur n'importe quel appareil. C'est l'explication donnée à l'App Review dans le Resolution Center.
- **Ne pas réintroduire** de restauration branchée sur le compte Apple tant que les produits restent des consommables.
- Avant la resoumission, audit complet des consignes applicables (pas seulement le motif cité), vérifié dans le code et par `npx expo prebuild --platform ios` : modes d'arrière-plan limités à `remote-notification`, textes de permission caméra/photos présents, ni micro ni pistage déclarés, manifeste de scènes présent, routes de paiement Mobile Money toutes fermées sur iOS (`paiementPossible()` + `Redirect`), Apple proposé partout où Google et Facebook le sont (4.8), suppression de compte dans l'app (5.1.1 v), mention ETS présente (5.2).

## 1 quater. Rejet du build 24 (3.2.0, 9 décembre 2026) : 2.5.19, fonctions cachées

Motif unique **2.5.19** : « the app contains hidden features... content switching capabilities that can change what the app displays ». Apple ne nomme pas la fonction. Audit du 10/12 (Benny puis agent) :

- **Cause la plus probable** : le profil TOEIC entier (`src/app/certification`, carte « Je prépare le TOEIC » de l'accueil, barre d'onglets TOEIC) était derrière le drapeau PostHog `cert_profile_enabled`. Il était déjà dans la 3.1.1 approuvée, mais ouvert en France seulement (invisible du relecteur), puis ouvert à tous le 5/12. Le drapeau valait faux tant que PostHog n'avait pas répondu (premier lancement, hors ligne) : la section apparaissait après coup. C'est mot pour mot une « content switching capability ».
- **Écartés par vérification** : aucune variable `EXPO_PUBLIC_APERCU` dans l'environnement EAS du build 24 (pages `(dev)` et Labo fermées sur le canal production) ; aucune ligne `changelogs` avec `obligatoire = true` ; aucun workflow ne publie d'OTA sur le canal production.
- **Correctif** : profil TOEIC ouvert à tous, sans drapeau distant (`profilCertificationOuvert()` vaut toujours vrai, plus d'attente des drapeaux dans `certification/_layout.tsx`). Tests mis à jour.
- **Règle** : plus aucun drapeau distant devant une section ou un parcours de l'app. Une nouvelle section arrive par une nouvelle version soumise aux stores, et la note de relecture décrit tout ce qui est dans le binaire.

## 2. Fait dans cette branche
- Apple dans le parcours de sauvegarde du score invité (règle 4.8) et test.
- `services/achatsIntegres.ts` : configuration RevenueCat, prix lus chez Apple, achat, attente de l'accès créé par le serveur. Tests Jest.
- Écran Offres (E1) sur iOS : bouton « Prendre le pass … · prix Apple », messages de résultat. Pas de restauration par le compte Apple (produits consommables, voir 1 ter) : l'accès suit le compte Elearn. Actif seulement si `EXPO_PUBLIC_REVENUECAT_IOS_KEY` est défini ; sinon l'écran garde « Tu pourras bientôt choisir ton pass… ». Rien ne change pour Android.
- `eas.json` : profils iOS et `submit.ios` **renseignés** (`ascAppId` 6744586289, `appleTeamId` 6KATV2T6TV).
- Dépendance `react-native-purchases`, version `3.1.0`.
- Sign in with Apple **natif (iOS)** et **web** (OAuth Supabase), bouton Apple partout où Google est proposé.
- Connexion par e-mail/mot de passe **coupée** (`CONNEXION_EMAIL` dans `FormulaireCompte.tsx`) : seuls Google, Apple et Facebook restent. Le code reste testé derrière la prop `emailActif`.
- Simulation iOS pour la recette sans iPhone : `EXPO_PUBLIC_SIMULER_IOS=1` ou page « Paramètres développeur ».
- Captures et bannière de la fiche App Store : `scripts/captures-app-store.mjs`. Tailles exigées et pièges dans **`docs/assets-app-store.md`**.

À valider par Benny : l'écran Offres iOS est une variante de E1 sans maquette (le guide la prévoit, ligne « variante achat intégré »). Même mise en page qu'aujourd'hui, un bouton et un lien texte en plus.

## 3. Reste à faire

### Déjà fait (comptes et consoles)
- Compte Apple Developer, app créée (`com.ezadrive.elearn`, `ascAppId` 6744586289, catégorie Éducation).
- **Clé In-App Purchase** `9R8XVN8JWB` créée, téléversée dans RevenueCat avec l'Issuer ID `3801ec2e-516c-4c75-a2ad-af63490af2b4`.
- **Clé APNs** (push iOS) et **clé App Store Connect API** : déjà dans EAS, rien à créer.
- Sign in with Apple : identifiant de service `com.ezadrive.elearn.web` et clé dans Supabase (Authentication > Apple).
- Clé publique RevenueCat `appl_…` en secret EAS (`production` et `preview`).
- Build iOS `production` (3.1.0, build 17) construit **et téléversé** sur App Store Connect.
- **RevenueCat est configuré et vérifié** (clé secrète `sk_…` dans `.env.local`, ignoré) :
  droit **`pass`** rattaché aux trois produits App Store (`pass_weeks`, `pass_month`, `pass_contest`, tous **consumable**) ;
  offre **`default`** (`is_current: true`) avec trois packages dont les identifiants sont **exactement** `week`, `month`, `contest`.
  Vérification faite **sans iPhone**, par l'API v2 : `GET https://api.revenuecat.com/v2/projects/projc8fa6dbf/offerings` (puis `/entitlements`, `/products`, `/offerings/{id}/packages`, `/packages/{id}/products`).
  ⚠️ Piège rencontré : les packages avaient d'abord les identifiants **standard** (`$rc_monthly`, `$rc_annual`, `$rc_six_month`) que le code ne lit pas, et un identifiant de package **ne peut pas être modifié** — il faut supprimer le package et le recréer avec un identifiant **personnalisé**.
- **Notifications du serveur de l'App Store** : l'URL RevenueCat
  `https://api.revenuecat.com/v1/incoming-webhooks/apple-server-to-server-notification/vEZpaOVaEoPyGZEnAWoUglTjtEYKaEbV`
  est collée dans **App Store Connect > Informations sur l'app > Notifications du serveur de l'App Store**, dans **Production *et* Sandbox**, **version 2**.
  Sans elle, RevenueCat n'apprend rien des achats, renouvellements et remboursements : le tunnel est aveugle. La Sandbox compte autant que la Production, car c'est elle que le relecteur Apple utilise.
- Captures et bannière de la fiche App Store : voir `docs/assets-app-store.md`.

### Par Benny
1. Produits d'achat intégré : trois produits de type **Consommable** (Apple ne propose pas d'« abonnement sans renouvellement » dans les achats intégrés) — `pass_weeks`, `pass_month`, `pass_contest`. *(Fait.)*
2. **Fiche App Store** : textes, captures (voir `docs/assets-app-store.md`), URL de confidentialité et de support, questionnaire de confidentialité, classification d'âge, compte de démonstration.
3. **Soumettre à la relecture** : le build 17 est déjà téléversé ; il faut le sélectionner avec les **trois achats intégrés** dans la version et lancer la relecture.
4. Nettoyage facultatif dans RevenueCat : un second droit `elearn_prepa_pass` (et trois produits Test Store `7jours`/`30jours`/`6mois`) traîne d'une configuration antérieure. Inutilisé par le code, mais à supprimer pour y voir clair.

### Backend (`elearn-supabase`, une PR, pgTAP avant push)
- Edge Function `revenuecat-webhook` : authentification par en-tête secret, idempotence par identifiant de transaction, création de l'accès (comme `record_deposit_result`) pour `INITIAL_PURCHASE` et `NON_RENEWING_PURCHASE`, gestion des remboursements (`CANCELLATION`). `app_user_id` = identifiant Supabase.
- Source de l'accès : `apple`. Durées lues dans `pass_products`, jamais en dur.
- Suppression de compte : appeler la révocation du jeton Apple (exigence Apple pour Sign in with Apple).
- Tests : pgTAP pour la base, Deno pour la fonction.

### Site (`elearn-site`)
- Pages légales et `/supprimer-mon-compte` à jour (Apple y renvoie).
- Si on veut les liens `https://app.elearnprepa.com/...` ouverts dans l'app iOS : fichier `apple-app-site-association` et `ios.associatedDomains` dans `app.json`.

### App
- Build de test : `eas build -p ios --profile preview`, TestFlight, achats Sandbox de bout en bout.
- Workflow GitHub Actions iOS (comme `eas-preview.yml`) une fois les identifiants posés.
- Revérifier à la main sur iPhone : aucun FCFA, Mobile Money, pawaPay, « payer » ni lien parent ; aucun mot « Android » ; Apple partout où Google est proposé.
- Relire les notes pour Apple (relecture) : où trouver les achats, compte de démo.

## 4. Retour arrière
Sans clé RevenueCat, l'app iOS retombe sur l'ancien comportement (pass présentés sans achat). Aucune migration n'est poussée par cette branche.
