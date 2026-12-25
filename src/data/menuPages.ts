/**
 * Répartition du menu entre ses deux pages : /menu (plats) et /formules (formules et promotions).
 * Une seule source (src/data/menu.json) : chaque page affiche une partie du même menu, rien n'est recopié.
 * Une formule est reconnue à l'identifiant de sa section (`formuleSectionId`), pas à sa position ;
 * le menu de référence, sans sections, retombe sur ses libellés de catégories.
 */
import { isFormuleCarouselCategory } from "./formulesPromos";
import type { MenuSnapshot } from "./menuSource";
import type { YumloMenuItem } from "./yumloMenu";

export type MenuPageId = "menu" | "formules";

export const MENU_PAGE_PATHS: Readonly<Record<MenuPageId, string>> = { menu: "/menu", formules: "/formules" };

/** Page sur laquelle un plat est affiché. */
export function pageOfItem(item: YumloMenuItem, menu: MenuSnapshot): MenuPageId {
  return item.formuleSectionId || isFormuleCarouselCategory(item.category, menu.formuleSectionNames) ? "formules" : "menu";
}

/** Partie du menu affichée sur `page` : mêmes objets, même ordre, sans les catégories de l'autre page. */
export function menuForPage(menu: MenuSnapshot, page: MenuPageId): MenuSnapshot {
  const items = menu.items.filter((it) => pageOfItem(it, menu) === page);
  const shown = new Set(items.map((it) => it.category));
  return { ...menu, categories: menu.categories.filter((c) => shown.has(c)), items };
}
