# Kaytôri Sushi — Menu digital

Menu digital du restaurant Kaytôri Sushi (Casablanca), ouvert par QR code ou lien :
menu → catégories → produit → variante éventuelle → panier → commande WhatsApp.

Stack : Vite 5, React 19, TypeScript, Tailwind CSS. Site statique, aucun backend, aucune variable d'environnement.

Pages HTML (build multi-pages Vite) :

- `/` (`index.html` → `src/home/main.tsx`) : page d'accueil du restaurant. Ses boutons « Voir le menu »
  et « Commander maintenant » mènent à `/menu`, « Formules & Promotions » à `/formules`. Les anciens liens
  `/#formules-midi`, `/#promos`, `/#menu-cat-…` sont redirigés vers la bonne page, avec leur ancre.
- `/menu` (`menu/index.html` → `src/main.tsx`) : menu digital, panier et commande WhatsApp
  (réécriture dans `vercel.json`, reproduite en dev / preview par `vite.config.ts`). Commence par Starters.
- `/formules` (`formules/index.html` → `src/formules/main.tsx`) : formules et promotions : bannière, puis deux cartes par ligne.
  Même application, même menu et même panier que `/menu` ; `src/data/menuPages.ts` répartit les catégories entre
  les deux pages d'après l'identifiant de section des formules. Les anciens liens `/menu#menu-cat-formules-midi`,
  `/menu#promos`, `/menu#plat-<formule>`… sont renvoyés vers `/formules` par le navigateur (un fragment
  n'atteint jamais le serveur).
- `/carte` (`carte/index.html` → `src/carte/`) : carte de visite digitale ouverte par les cartes NFC et le QR code.
  Prérendue, sans React côté navigateur, `noindex`. Maintenance, déploiement et programmation NFC : `docs/carte-nfc.md`.
- `404.html` : page statique servie par Vercel, avec le statut 404, pour toute URL inconnue.

## Prérendu

`npm run build` enchaîne : types, build client, build SSR de `src/entry-server.tsx` (dans `dist-ssr/`,
temporaire), puis `scripts/prerender.mjs`, qui insère dans `dist/index.html`, `dist/menu/index.html` et `dist/formules/index.html` le
HTML rendu par les mêmes composants React et le même `src/data/menu.json`. Le contenu est donc lisible
sans JavaScript ; React l'hydrate ensuite (`src/lib/mountPage.ts`). Le build échoue si un plat manque.

Règle à respecter : le premier rendu ne doit pas dépendre du navigateur ni de l'heure (`window`, `Date`,
`matchMedia`…). Utiliser les hooks de `src/lib/hydration.ts`, sinon React signale une erreur d'hydratation
(détectée par `npm run test:browser`). `npm run dev` n'est pas prérendu.

Avant l'arrivée de React, les boutons sont déjà visibles : un petit script du `<head>` garde les clics, et
`src/lib/earlyClicks.ts` les rejoue une seule fois par plat après l'hydratation.

## Commandes

```bash
npm install
npm run dev      # développement
npm run build    # build de production (dist/)
npm run preview  # servir le build localement
npm test         # tests unitaires
npm run test:browser              # contrôle de dist/ dans Chrome (après un build)
node scripts/serve-dist.mjs 4173  # servir dist/ avec les règles de vercel.json (redirections, 404)
```

## Où se trouvent les choses

| Fichier | Rôle |
|---|---|
| `src/data/menu.json` | **Source de vérité du menu** : lignes de production (catégories, produits, variantes, sections formules, couvertures, réglage de défilement), exportées de l'ancienne base Supabase le 2026-11-02 |
| `src/data/productionMenu.ts` | `menu.json` → menu affiché (mêmes fonctions qu'avant : `rowsToMenu`, `publishedFormules`, `replaceFormules`) |
| `public/media/` | Photos de production (originaux à l'identique, nom = empreinte SHA-256) et versions allégées `-<largeur>.webp` |
| `src/entry-server.tsx`, `src/prerender/` | Prérendu : pages rendues au build et scripts en ligne du `<head>` |
| `src/seo/menuJsonLd.ts` | Données structurées de `/menu` et `/formules`, calculées depuis le menu affiché |
| `src/home/` | Page d'accueil (/) ; photos et plats mis en avant centralisés dans `homeContent.ts` |
| `public/accueil/` | Photos de l'accueil fournies par le restaurant (originaux + dérivés WebP) ; `salle-kaytori.jpg` = source de l'image de partage `public/og/kaytori-sushi-salle-1200x630.jpg` |
| `src/data/yumloMenu.ts` | Menu de référence historique (mai 2026), **plus affiché** : tests et repli de catégorie WhatsApp |
| `src/data/menuTabSections.ts` | Sous-sections (Assortiments par nombre de pièces, Plats Thaï) |
| `src/data/dishImages.ts`, `startersYakamon.ts` | Correspondance plat → photo |
| `src/pages/MenuPage.tsx` | Page `/menu` et `/formules` : header, catégories sticky, progression, sections |
| `src/menu/` | Carte produit, modale de variantes, helpers d'affichage |
| `src/cart/` | Panier commun aux deux pages (gardé dans l'onglet par `cartStorage.ts`), message WhatsApp |
| `src/config/site.ts` | Numéro WhatsApp, téléphone, adresse, horaires |
| `public/menu-thumbs/` | Vignettes WebP 136/204 px affichées dans les cartes |

## Vignettes

Après l'ajout ou le remplacement d'une photo dans `public/menu-hd-*/` ou `public/starters-hd/` :

```bash
python3 scripts/generate-menu-thumbs.py   # nécessite Pillow
```

Sans vignette, la carte affiche automatiquement la photo d'origine.

## Modifier le menu (sans administration)

L'administration `/admin` et Supabase ne sont plus utilisés. Pour changer un prix, un nom, l'ordre
ou masquer un plat : modifier `src/data/menu.json` (`is_active: false` masque), puis `npm run build`,
`npm run seo:lastmod -- /menu AAAA-MM-JJ` (ou `/formules` ; date de mise en ligne, cf. `scripts/sitemap.mjs`), `npm test` et redéployer.
Pour une nouvelle photo : la placer dans `public/media/…` sous le nom `<32 premiers hex du SHA-256>.<ext>`,
générer ses versions allégées (mêmes règles que `scripts/build-static-menu.py`) et référencer
`/media/…` dans `image_url`.

Régénérer tout le menu depuis un export de la base (tant que le projet Supabase existe) :

```bash
python3 scripts/build-static-menu.py <dossier-lignes-json> <copie-du-bucket-menu-images>
VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npm run menu:parity   # 0 écart attendu
```

`supabase/` est conservé comme **archive** (schéma, migrations, scripts) pour un éventuel retour arrière.

## Déploiement (Vercel)

Preset Vite, commande `npm run build`, dossier `dist`. `/` ouvre la page d'accueil ; `vercel.json` sert le menu sur `/menu` et les formules sur `/formules`.
