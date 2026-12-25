/**
 * Le menu était servi à la racine : les anciens liens (QR codes, partages) du type
 * « /#formules-midi » ou « /#menu-cat-… » doivent toujours ouvrir la bonne section, sur /formules
 * pour les formules et promotions, sur /menu pour le reste.
 * Les ancres propres à la page d'accueil (#restaurant, #specialites…) ne sont pas concernées.
 */
import { FORMULES_PATH, MENU_PATH } from "./homeContent";

export const MENU_HASH = /^(?:formules-solo-duo-family|formules-midi|promos|menu-cat-[a-z0-9-]+)$/;

/** Parmi elles, les trois sections de /formules (tests/menuPages.test.ts les compare au menu publié). */
export const FORMULES_HASH = /^(?:formules-solo-duo-family|formules-midi|promos|menu-cat-(?:formules-solo-duo-family|formules-midi|box-promotion))$/;

/** URL du menu à ouvrir pour ce hash, ou null si le hash ne vise pas une section du menu. */
export function legacyMenuUrl(hash: string): string | null {
  let key: string;
  try {
    key = decodeURIComponent(hash.replace(/^#/, "")).trim().toLowerCase();
  } catch {
    return null;
  }
  if (!MENU_HASH.test(key)) return null;
  return `${FORMULES_HASH.test(key) ? FORMULES_PATH : MENU_PATH}#${key}`;
}
