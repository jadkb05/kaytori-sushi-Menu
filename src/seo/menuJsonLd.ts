/**
 * Données structurées de /menu, de /formules et de /new-year-box, calculées depuis le menu affiché (même source, mêmes
 * prix) : chaque plat est décrit une seule fois, sur la page qui l'affiche.
 * Le Restaurant complet (adresse, horaires…) est déclaré une seule fois, dans index.html : cette
 * page y renvoie par son @id. Aucun avis, aucune note, aucune condition de livraison.
 */
import { describedContent } from "../data/formulesComposition";
import { MENU_PAGE_PATHS, menuForPage, type MenuPageId } from "../data/menuPages";
import type { MenuSnapshot } from "../data/menuSource";
import type { YumloMenuItem } from "../data/yumloMenu";
import { categoryAnchorId, categoryDisplayTitle } from "../menu/menuDisplay";
import { dishAnchorId } from "../menu/menuSearch";

const SITE_URL = "https://www.kaytori.com/";
const PAGE_NAMES: Readonly<Record<MenuPageId, string>> = {
  menu: "Menu de Kaytôri Sushi",
  formules: "Formules et promotions de Kaytôri Sushi",
  "new-year-box": "New Year Box de Kaytôri Sushi",
};

const offer = (priceMAD: string, name?: string) => ({
  "@type": "Offer",
  ...(name ? { name } : {}),
  price: Number.parseFloat(priceMAD.replace(",", ".")).toFixed(2),
  priceCurrency: "MAD",
});

function menuItem(item: YumloMenuItem, pageUrl: string) {
  const description = describedContent(item);
  return {
    "@type": "MenuItem",
    "@id": `${pageUrl}#${dishAnchorId(item.id)}`,
    name: item.name,
    ...(description ? { description } : {}),
    // Plat à variantes : une offre par choix, au prix de la fenêtre de choix.
    offers: item.variants?.length ? item.variants.map((v) => offer(v.priceMAD, v.label)) : offer(item.priceMAD),
  };
}

/** `fullMenu` : menu complet ; seule la partie affichée sur `page` est décrite. */
export function menuPageJsonLd(fullMenu: MenuSnapshot, page: MenuPageId) {
  const menu = menuForPage(fullMenu, page);
  const pageUrl = new URL(MENU_PAGE_PATHS[page], SITE_URL).href;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": pageUrl,
        url: pageUrl,
        name: PAGE_NAMES[page],
        inLanguage: "fr",
        isPartOf: { "@id": `${SITE_URL}#website` },
        about: { "@id": `${SITE_URL}#restaurant` },
        mainEntity: { "@id": `${pageUrl}#menu` },
      },
      {
        "@type": "Menu",
        "@id": `${pageUrl}#menu`,
        name: PAGE_NAMES[page],
        url: pageUrl,
        inLanguage: "fr",
        hasMenuSection: menu.categories
          .map((category) => ({ category, items: menu.items.filter((it) => it.category === category) }))
          .filter(({ items }) => items.length > 0)
          .map(({ category, items }) => ({
            "@type": "MenuSection",
            "@id": `${pageUrl}#${categoryAnchorId(category)}`,
            name: categoryDisplayTitle(category),
            hasMenuItem: items.map((it) => menuItem(it, pageUrl)),
          })),
      },
    ],
  };
}
