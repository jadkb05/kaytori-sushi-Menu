/**
 * Données structurées de /menu, calculées depuis le menu affiché (même source, mêmes prix).
 * Le Restaurant complet (adresse, horaires…) est déclaré une seule fois, dans index.html : cette
 * page y renvoie par son @id. Aucun avis, aucune note, aucune condition de livraison.
 */
import { describedContent } from "../data/formulesComposition";
import type { MenuSnapshot } from "../data/menuSource";
import type { YumloMenuItem } from "../data/yumloMenu";
import { categoryAnchorId, categoryDisplayTitle } from "../menu/menuDisplay";
import { dishAnchorId } from "../menu/menuSearch";

const SITE_URL = "https://www.kaytori.com/";
const MENU_URL = `${SITE_URL}menu`;

const offer = (priceMAD: string, name?: string) => ({
  "@type": "Offer",
  ...(name ? { name } : {}),
  price: Number.parseFloat(priceMAD.replace(",", ".")).toFixed(2),
  priceCurrency: "MAD",
});

function menuItem(item: YumloMenuItem) {
  const description = describedContent(item);
  return {
    "@type": "MenuItem",
    "@id": `${MENU_URL}#${dishAnchorId(item.id)}`,
    name: item.name,
    ...(description ? { description } : {}),
    // Plat à variantes : une offre par choix, au prix de la fenêtre de choix.
    offers: item.variants?.length ? item.variants.map((v) => offer(v.priceMAD, v.label)) : offer(item.priceMAD),
  };
}

export function menuPageJsonLd(menu: MenuSnapshot) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": MENU_URL,
        url: MENU_URL,
        name: "Menu de Kaytôri Sushi",
        inLanguage: "fr",
        isPartOf: { "@id": `${SITE_URL}#website` },
        about: { "@id": `${SITE_URL}#restaurant` },
        mainEntity: { "@id": `${MENU_URL}#menu` },
      },
      {
        "@type": "Menu",
        "@id": `${MENU_URL}#menu`,
        name: "Menu de Kaytôri Sushi",
        url: MENU_URL,
        inLanguage: "fr",
        hasMenuSection: menu.categories
          .map((category) => ({ category, items: menu.items.filter((it) => it.category === category) }))
          .filter(({ items }) => items.length > 0)
          .map(({ category, items }) => ({
            "@type": "MenuSection",
            "@id": `${MENU_URL}#${categoryAnchorId(category)}`,
            name: categoryDisplayTitle(category),
            hasMenuItem: items.map(menuItem),
          })),
      },
    ],
  };
}
