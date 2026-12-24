/// <reference types="vite/client" />

/** Année du build (vite.config.ts), utilisée par le HTML prérendu. */
declare const __BUILD_YEAR__: number;

interface Window {
  /** Rend les clics faits avant React et arrête de les garder (src/prerender/headScripts.ts). */
  __takeEarlyClicks?: () => HTMLElement[];
  /** Onglet du menu touché avant React (script en tête de menu/index.html). */
  __anchorPicked?: boolean;
}
