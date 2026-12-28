/**
 * Collection New Year Box (/new-year-box) : 19 box relevées sur les affiches du restaurant
 * (public/new-year-box/, fichiers d'origine non modifiés), dans un ordre volontairement mélangé (demande du client).
 * Deux voisines, à côté ou l'une sous l'autre, ne doivent pas se comparer d'un coup d'œil : tests/newYearBox.test.tsx.
 *
 * Fin de la collection : `"enabled": false` dans new-year-box.json, puis redéployer. Le bouton de l'accueil, la page
 * (404), ses produits (recherche, panier) et sa ligne du sitemap disparaissent ; rien d'autre ne change.
 *
 * Zen, Fry, Spring, Nara et Crispy Box existent aussi dans « Box Promotion » (/formules), parfois à un autre prix :
 * produits distincts, avec leurs propres identifiants, reconnaissables à leur catégorie sur WhatsApp.
 */
import type { MenuSnapshot } from "./menuSource";
import { formatDbPrice } from "./menuRows";
import collection from "./new-year-box.json";
import type { YumloMenuItem } from "./yumloMenu";

export const NEW_YEAR_BOX_ENABLED: boolean = collection.enabled;
export const NEW_YEAR_BOX_CATEGORY = "New Year Box";

export const NEW_YEAR_BOXES: readonly YumloMenuItem[] = collection.boxes.map((box) => ({
  id: `new-year-${box.slug}-box`,
  category: NEW_YEAR_BOX_CATEGORY,
  name: box.name,
  description: `${box.pieces} pièces`,
  priceMAD: formatDbPrice(box.priceDh),
  currency: "MAD",
  image: `/new-year-box/${box.slug}-box.jpeg`,
}));

/** Menu publié, suivi de la collection quand elle est active ; les autres produits restent les mêmes objets. */
export function withNewYearBoxes(menu: MenuSnapshot, enabled = NEW_YEAR_BOX_ENABLED): MenuSnapshot {
  if (!enabled) return menu;
  return { ...menu, categories: [...menu.categories, NEW_YEAR_BOX_CATEGORY], items: [...menu.items, ...NEW_YEAR_BOXES] };
}
