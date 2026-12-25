import type { YumloMenuItem } from "./yumloMenu";

/**
 * Composition des formules sans description dans menu.json, recopiée des affiches officielles du
 * restaurant (public/media/products/<id>/). Une affiche remplacée = ligne à mettre à jour ici.
 * Sert au texte alternatif de l'affiche et aux données structurées ; rien n'est affiché en plus.
 */
export const FORMULE_POSTER_COMPOSITION: Readonly<Record<string, string>> = {
  /** Formule Solo */
  "9d7cb6c1f9": "1 Coca 25 cl, 1 soupe dégustation, 2 nems poulet, 1 wok poulet, 12 pièces de sushis variés",
  /** Formule Duo 2 */
  f1f534eefe:
    "Pour deux personnes : 2 Coca 25 cl, 2 soupes dégustation, 4 nems poulet, 4 croquettes fromage, 8 sushi pizza, 1 salade Exotic Chicken, 1 plat poulet au choix",
  /** Formule Duo 3 */
  "9e6c9ac50e":
    "Pour deux personnes : 2 Coca 25 cl, 2 soupes dégustation, 4 nems poulet, 6 rouleaux de printemps poulet, 2 tacos Chicken Garlic, 1 poulet Sweet & Sour, 1 wok poulet, 20 pièces de sushis variés",
  /** Formule Californie */
  "721f54c1ed":
    "1 soupe dégustation, 1 Coca 25 cl, 1 salade Exotic Chicken, 4 California Cream Cheese, 4 California Ebi Fry, 4 California Classic",
  /** Formule Aromaki */
  "4f85ff0b40": "1 soupe dégustation, 1 Coca 25 cl, 1 salade Exotic Chicken, 6 aromaki saumon, 6 aromaki crevettes",
  /** Formule Yakitori */
  "539d5c9a19":
    "1 soupe dégustation, 1 Coca 25 cl, 1 salade Exotic Chicken, 1 brochette boulettes de poulet, 1 brochette de poulet, 3 nems",
  /** Formule Crunchy */
  "637a0e29de":
    "1 soupe dégustation, 1 Coca 25 cl, 1 salade Exotic Chicken, 4 Fry Ebi Fry, 4 Aromaki Fry, 4 crevettes panées",
  /** Formule Thaï */
  f0534d1ed8: "1 soupe dégustation, 1 Coca 25 cl, 1 salade Exotic Chicken, 1 wok poulet, 2 nems",
};

/** Description du menu si elle existe, sinon composition lue sur l'affiche, sinon chaîne vide. */
export const describedContent = (item: Pick<YumloMenuItem, "id" | "description">): string =>
  item.description.trim() || (FORMULE_POSTER_COMPOSITION[item.id] ?? "");
