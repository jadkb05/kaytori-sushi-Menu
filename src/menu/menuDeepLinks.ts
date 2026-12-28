/**
 * Liens directs vers les trois sections formules du menu :
 * #formules-solo-duo-family, #formules-midi, #promos — résolus sur le menu chargé.
 * Résolution par identifiants de section (sinon par libellé) : survit aux renommages admin
 * des sections. Les ancres de section existantes (#menu-cat-…) sont aussi acceptées.
 * Un plat précis s'ouvre avec son ancre de carte (#plat-<id>, cf. dishAnchorId).
 */
import { isFormuleMidiOffer } from "../data/formuleMidiAvailability";
import { isFormuleCarouselCategory } from "../data/formulesPromos";
import { MENU_PAGE_PATHS, menuForPage, type MenuPageId } from "../data/menuPages";
import type { MenuSnapshot } from "../data/menuSource";
import type { YumloMenuItem } from "../data/yumloMenu";
import { categoryAnchorId } from "./menuDisplay";
import { dishAnchorId } from "./menuSearch";

export const MENU_DEEP_LINKS = ["formules-solo-duo-family", "formules-midi", "promos"] as const;

export type MenuDeepLink = (typeof MENU_DEEP_LINKS)[number];

const SOLO_DUO_FAMILY_SECTION_ID = "formules-solo-duo-family";
const PROMO_SECTION_ID = "promo";

function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Section formules (carrousel) dont les offres vérifient `test`. */
function formuleSection(
  menu: MenuSnapshot,
  test: (items: YumloMenuItem[], category: string) => boolean,
): string | undefined {
  return menu.categories.find((category) => {
    if (!isFormuleCarouselCategory(category, menu.formuleSectionNames)) return false;
    const items = menu.items.filter((it) => it.category === category);
    return items.length > 0 && test(items, category);
  });
}

/** Identifiant lu dans un hash d'URL (« #Formules-Midi » → « formules-midi »), sans le #. */
export function menuDeepLinkFromHash(hash: string): string {
  try {
    return decodeURIComponent(hash.replace(/^#/, "")).trim().toLowerCase();
  } catch {
    return "";
  }
}

/** Section visée par un hash sur le menu chargé, ou null (hash absent, inconnu, ou section introuvable). */
export function resolveMenuDeepLink(hash: string, menu: MenuSnapshot): string | null {
  const key = menuDeepLinkFromHash(hash);
  if (!key) return null;
  const bySectionId = (sectionId: string, label: RegExp) =>
    formuleSection(
      menu,
      (items, name) => items.every((it) => it.formuleSectionId === sectionId) || label.test(normalize(name)),
    ) ?? null;

  switch (key) {
    case "formules-solo-duo-family":
      return bySectionId(SOLO_DUO_FAMILY_SECTION_ID, /\b(solo|duo|famil)/);
    case "formules-midi":
      return formuleSection(menu, (items) => items.every(isFormuleMidiOffer)) ?? null;
    case "promos":
      return bySectionId(PROMO_SECTION_ID, /\bpromo/);
    default:
      // Ancres de section déjà présentes dans la page (#menu-cat-…).
      return menu.categories.find((c) => categoryAnchorId(c) === key) ?? null;
  }
}

/** Plat visé par un hash « #plat-<id> » sur le menu chargé (id du produit), ou null. */
export function resolveDishDeepLink(hash: string, menu: MenuSnapshot): string | null {
  const key = menuDeepLinkFromHash(hash);
  if (!key.startsWith(dishAnchorId(""))) return null;
  return menu.items.find((it) => dishAnchorId(it.id) === key)?.id ?? null;
}

/**
 * Ancre d'un contenu affiché sur une autre page (ancien lien « /menu#menu-cat-formules-midi »…) : adresse
 * de cette page avec la même ancre, sinon null. Un fragment n'est jamais envoyé au serveur : la
 * redirection se fait dans le navigateur.
 */
export function otherPageUrl(hash: string, menu: MenuSnapshot, page: MenuPageId): string | null {
  for (const other of Object.keys(MENU_PAGE_PATHS) as MenuPageId[]) {
    if (other === page) continue;
    const otherMenu = menuForPage(menu, other);
    if (resolveMenuDeepLink(hash, otherMenu) || resolveDishDeepLink(hash, otherMenu)) {
      return `${MENU_PAGE_PATHS[other]}#${menuDeepLinkFromHash(hash)}`;
    }
  }
  return null;
}

/** Toutes les ancres de /formules : liens courts, sections, formules (script de tête de /menu). */
export function formulesAnchors(menu: MenuSnapshot): string[] {
  const { categories, items } = menuForPage(menu, "formules");
  return [...MENU_DEEP_LINKS, ...categories.map(categoryAnchorId), ...items.map((it) => dishAnchorId(it.id).toLowerCase())];
}
