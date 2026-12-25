import type { YumloMenuItem } from "./yumloMenu";

export type FormuleComposition = {
  /** Nombre de personnes, si le restaurant le précise : texte alternatif et données structurées, pas affiché sur la carte. */
  people?: string;
  /** Dans l'ordre de l'affiche : boissons, entrées, plats, sushis. */
  items: readonly string[];
};

/**
 * Composition des formules, recopiée des affiches officielles du restaurant (public/media/products/<id>/).
 * Une affiche remplacée = ligne à mettre à jour ici. Sert au texte de la carte, au texte alternatif de
 * l'affiche et aux données structurées. Les box n'y sont pas : leur affiche n'indique qu'un nombre de
 * pièces, déjà dans menu.json.
 */
export const FORMULE_POSTER_COMPOSITION: Readonly<Record<string, FormuleComposition>> = {
  /** Formule Solo */
  "9d7cb6c1f9": {
    items: ["1 Coca 25 cl", "1 soupe dégustation", "2 nems poulet", "1 wok poulet", "12 pièces de sushis variés"],
  },
  /** Formule Duo 1 */
  "formule-duo": {
    people: "Pour deux personnes",
    items: ["2 Coca 25 cl", "2 soupes dégustation", "4 nems poulet", "1 salade Exotic Chicken", "1 wok poulet", "26 pièces de sushis variés"],
  },
  /** Formule Duo 2 */
  f1f534eefe: {
    people: "Pour deux personnes",
    items: ["2 Coca 25 cl", "2 soupes dégustation", "4 nems poulet", "4 croquettes fromage", "8 sushi pizza", "1 salade Exotic Chicken", "1 plat poulet au choix"],
  },
  /** Formule Duo 3 */
  "9e6c9ac50e": {
    people: "Pour deux personnes",
    items: ["2 Coca 25 cl", "2 soupes dégustation", "4 nems poulet", "6 rouleaux de printemps poulet", "2 tacos Chicken Garlic", "1 poulet Sweet & Sour", "1 wok poulet", "20 pièces de sushis variés"],
  },
  /** Formule Family (nombre de personnes : menu.json, l'affiche ne le donne pas) */
  "formule-family": {
    people: "Pour quatre personnes",
    items: ["4 Coca 25 cl", "4 soupes dégustation", "4 nems poulet", "4 croquettes fromage", "2 salades Exotic Chicken", "2 woks poulet", "40 pièces de sushis variés"],
  },
  /** Formule Californie */
  "721f54c1ed": {
    items: ["1 soupe dégustation", "1 Coca 25 cl", "1 salade Exotic Chicken", "4 California Cream Cheese", "4 California Ebi Fry", "4 California Classic"],
  },
  /** Formule Aromaki */
  "4f85ff0b40": {
    items: ["1 soupe dégustation", "1 Coca 25 cl", "1 salade Exotic Chicken", "6 aromaki saumon", "6 aromaki crevettes"],
  },
  /** Formule Yakitori */
  "539d5c9a19": {
    items: ["1 soupe dégustation", "1 Coca 25 cl", "1 salade Exotic Chicken", "1 brochette boulettes de poulet", "1 brochette de poulet", "3 nems"],
  },
  /** Formule Crunchy */
  "637a0e29de": {
    items: ["1 soupe dégustation", "1 Coca 25 cl", "1 salade Exotic Chicken", "4 Fry Ebi Fry", "4 Aromaki Fry", "4 crevettes panées"],
  },
  /** Formule Thaï */
  f0534d1ed8: {
    items: ["1 soupe dégustation", "1 Coca 25 cl", "1 salade Exotic Chicken", "1 wok poulet", "2 nems"],
  },
};

/** Composition de l'affiche en une phrase, sinon description du menu, sinon chaîne vide. */
export const describedContent = (item: Pick<YumloMenuItem, "id" | "description">): string => {
  const poster = FORMULE_POSTER_COMPOSITION[item.id];
  if (!poster) return item.description.trim();
  const content = poster.items.join(", ");
  return poster.people ? `${poster.people} : ${content}` : content;
};
