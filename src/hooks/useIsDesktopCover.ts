import { useMediaQuery } from "../lib/hydration";

/** Largeur à partir de laquelle la couverture est la bannière PC fixe (en dessous : carrousel mobile). */
export const DESKTOP_COVER_QUERY = "(min-width: 768px)";

/**
 * true sur PC / tablette (bannière fixe), false sur mobile (carrousel).
 * null pendant le prérendu et l'hydratation : la largeur est inconnue, les deux couvertures sont
 * dans le HTML et le CSS affiche la bonne (voir MenuCover dans MenuPage).
 */
export function useIsDesktopCover(): boolean | null {
  return useMediaQuery(DESKTOP_COVER_QUERY, null);
}
