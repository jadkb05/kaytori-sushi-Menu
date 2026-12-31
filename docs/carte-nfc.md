# Carte de visite digitale NFC — /carte

Adresse définitive, écrite sur les cartes et dans le QR code : **https://www.kaytori.com/carte**. Ne jamais la renommer ni la
supprimer : les cartes distribuées ne fonctionneraient plus. Le contenu de la page, lui, peut changer sans toucher aux cartes.

## 1. Maintenance

| Je veux changer… | Fichier | Ensuite |
|---|---|---|
| Téléphone, WhatsApp, adresse, Instagram, Google Maps | `src/config/site.ts` | `npm run carte:assets` (fiche contact) |
| Horaires de la semaine | `SITE.hours` dans `src/config/site.ts` (et le JSON-LD d'`index.html`) | rien : statut et tableau suivent |
| Fermeture ou horaires exceptionnels, Ramadan | `src/config/exceptionalHours.ts` (exemples dans le fichier) | rien |
| Lien d'avis Google | `REVIEW_URL` dans `src/carte/carteContent.ts` | rien |
| Plateau, lanterne, sakura, bambous | `scripts/generate-carte-decor.py` (fond source en argument) | `python3 scripts/generate-carte-decor.py FOND.png` |
| Logo doré, nom KAYTÔRI, ensō | `scripts/generate-carte-art.py` | `python3 scripts/generate-carte-art.py Cinzel.ttf` |
| Textes, ordre des blocs | `src/carte/CartePage.tsx` | rien |
| Couleurs, espacements, animations | `src/carte/carte.css` | rien |
| Ouverture animée (rythme, couleurs) | `src/carte/intro.css` | `npm run test:browser -- carte-ouverture` |

Toujours finir par `npm test`, `npm run build`, `npm run test:browser -- routes carte-ecrans carte-actions carte-animations carte-ouverture carte-retour`.
Un test échoue si la fiche contact ou le QR code ne correspondent plus à `site.ts`.

### Comment c'est fait

- `CartePage.tsx` est rendu au build par `scripts/prerender.mjs`, comme les autres pages. React n'est **pas** envoyé au
  téléphone : `src/carte/main.ts` (4 Ko) ajoute statut, partage, QR code et horaires dépliables. `vite.config.ts`
  (`inlineCarte`) place ce script et `carte.css` dans le HTML.
- Les styles sont indépendants de Tailwind (préfixe `nfc-`) : modifier la carte ne change aucune autre page.
- **Heure du Maroc** : UTC+0 toute l'année depuis le 20/09/2026 (base IANA). Elle est écrite dans `src/carte/hours.ts`, car un
  téléphone pas à jour croit encore à UTC+1. Si la loi change, le test « heure légale de Casablanca » échoue (avec un Node à jour).
- **Référencement** : `noindex, follow`, hors sitemap. Page utilitaire sans contenu propre : indexée, elle concurrencerait
  `/` et `/menu` sur « Kaytôri Sushi ». L'aperçu de partage (WhatsApp, Instagram) fonctionne quand même.
- Aucun cookie, traceur, stockage ni service externe.

### Direction « Japanese Luxury » (M07)

- Le premier écran reproduit la maquette du client (390 × 852). Toutes ses mesures sont en `calc(N * var(--u))` : même
  composition de 320 à 430 px. Avis, formules, appel, partage, QR code et horaires suivent dessous.
- « Voir le menu » ouvre `/menu` ; « Commander » ouvre le même menu sur les premiers plats (`ORDER_PATH`).
- Le torii de la maquette est remplacé par l'idéogramme du logo officiel, doré.
- État d'avant la refonte : tag Git `nfc-avant-m07` (05d45cd).

### L'ouverture animée (2,4 s)

L'ensō se trace, le logo s'ouvre, KAYTÔRI apparaît ; puis la signature monte à sa place pendant que la lanterne descend et
s'allume, que le plateau se dévoile et que les boutons entrent l'un après l'autre. Il n'y a qu'**une seule signature** : celle de
l'en-tête, agrandie au centre puis rendue à sa place (principe FLIP), donc aucun raccord.

- Jouée à chaque nouvelle visite, contact NFC ou actualisation. Pas au Retour (ni Avancer) depuis le menu, les formules ou
  un site externe : la carte s'affiche directement. C'est le navigateur qui indique le type de navigation, rien n'est mémorisé.
- Tous les liens de la carte s'ouvrent dans le même onglet : ne pas remettre `target="_blank"`, Retour n'y mènerait nulle part.
- L'historique du navigateur n'est jamais modifié par cette page. Tests : `npm run test:browser -- carte-retour`.
- Toucher l'écran passe à la transition. « Réduire les animations » activé sur le téléphone : pas d'ouverture.
- Secours : sans JavaScript elle n'existe pas ; en cas de panne, elle est retirée au plus tard après 4,5 s.
- La désactiver : `head: ""` pour `carte/index.html` dans `src/entry-server.tsx`.
- `npm run dev` ne la montre pas (pas de prérendu) : utiliser `npm run build` puis `node scripts/serve-dist.mjs`.

## 2. Déploiement

1. Relire la branche `feat/kaytori-nfc-premium`, puis la pousser : Vercel crée une préversion.
2. Sur la préversion, ouvrir `/carte` sur un iPhone et un Android : boutons, contact, QR code, horaires.
3. Fusionner dans `main` et pousser : Vercel publie. Aucun réglage, variable ou DNS à modifier.
4. Contrôler `https://www.kaytori.com/carte`, `/`, `/menu`, `/formules`, `/new-year-box`, puis scanner le QR code.
5. Seulement ensuite, programmer les cartes.

## 3. Retour arrière

Version de production précédente (carte M06) : `05d45cd`. Avant toute carte : `06f5a5a`.

- Immédiat : Vercel → Deployments → déploiement de `05d45cd` → *Instant Rollback*.
- Dans Git : `git revert` des commits de la branche, puis pousser `main`. Aucune donnée à restaurer.

Attention : après un retour à `06f5a5a`, `/carte` répond 404. Si des cartes circulent déjà, ajouter d'abord dans
`vercel.json` une redirection **temporaire** (`"permanent": false`) de `/carte` vers `/`.

## 4. Programmer les cartes NTAG215 avec NFC Tools

À faire **après** la mise en production.

1. Installer **NFC Tools** (Android ou iPhone) et activer le NFC.
2. Onglet **Lire**, approcher une carte : le type affiché doit être NTAG215 (504 octets), « inscriptible ».
3. Onglet **Écrire** → **Ajouter un enregistrement** → **URL / URI**.
4. Préfixe `https://`, puis `www.kaytori.com/carte` (pas de `/` final, pas d'espace). Relire : `https://www.kaytori.com/carte`.
5. Un seul enregistrement dans la liste (environ 20 octets). S'il y en a d'autres, les supprimer.
6. **Écrire**, garder la carte immobile contre le téléphone jusqu'à la confirmation.
7. Onglet **Lire** : un seul enregistrement, adresse exacte.
8. Fermer NFC Tools, verrouiller puis déverrouiller le téléphone, approcher la carte : la page doit s'ouvrir.

Où approcher : haut du dos sur iPhone, milieu du dos sur la plupart des Android.

- iPhone XS/XR et plus récents : lecture automatique, écran allumé ; une notification apparaît, il faut la toucher.
- iPhone 7, 8, X : ouvrir le lecteur NFC du centre de contrôle.
- Android : NFC activé, écran déverrouillé.
- Carte posée sur du métal : lecture impossible sans carte « anti-métal ».

**Verrouillage.** « Verrouiller » dans NFC Tools est **irréversible**. Ne pas le faire pendant les essais. Une fois la page
en production et chaque carte testée, il protège contre une réécriture par un tiers ; autre choix, réversible : le mot de passe.

### Fiche d'essais (à remplir avec de vrais appareils)

| Essai | iPhone (modèle, iOS) | Android (modèle, version) |
|---|---|---|
| La carte ouvre /carte | ☐ | ☐ |
| Commander en ligne → menu | ☐ | ☐ |
| Laisser un avis → fenêtre Google (ne pas publier) | ☐ | ☐ |
| Nous trouver → fiche Kaytôri Sushi | ☐ | ☐ |
| Appeler → 05 20 02 68 24 (raccrocher) | ☐ | ☐ |
| WhatsApp → conversation du restaurant (ne rien envoyer) | ☐ | ☐ |
| Enregistrer le contact → logo, 3 numéros, accents corrects | ☐ | ☐ |
| Partager → menu du téléphone | ☐ | ☐ |
| QR code imprimé lu à 30 cm | ☐ | ☐ |

## 5. Imprimer le QR code

`public/carte/kaytori-qr.svg` (imprimeur) ou `kaytori-qr.png` (2050 px). 2,5 cm de côté au minimum, marge blanche comprise ;
ne pas rogner la marge, ne pas inverser les couleurs, éviter une surface très brillante. Faire un essai imprimé avant le tirage.
