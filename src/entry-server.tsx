/**
 * Point d'entrée du prérendu (build SSR de Vite, exécuté par scripts/prerender.mjs).
 * Mêmes arbres React que src/home/main.tsx, src/main.tsx, src/formules/main.tsx et src/newYearBox/main.tsx, mêmes données (src/data/menu.json).
 */
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App";
import { CartePage } from "./carte/CartePage";
import { INTRO_HEAD_SCRIPT } from "./carte/intro";
import { menuForPage, type MenuPageId } from "./data/menuPages";
import { getMenu } from "./data/menuSource";
import { NEW_YEAR_BOX_ENABLED } from "./data/newYearBoxes";
import { HomePage } from "./home/HomePage";
import { formulesAnchors } from "./menu/menuDeepLinks";
import { EARLY_CLICKS_SCRIPT, LEGACY_HASH_SCRIPT, MIDI_FLAG_SCRIPT, movedAnchorsScript } from "./prerender/headScripts";
import { menuPageJsonLd } from "./seo/menuJsonLd";

/**
 * React ajoute en tête du rendu des <link rel="preload"> pour les images non différées. Inutile ici :
 * ces images sont dans le même HTML, et la photo principale est déjà préchargée par le <head>.
 */
const withoutPreloads = (html: string) => html.replace(/^(?:<link rel="preload"[^>]*>)+/, "");

export type PrerenderedPage = {
  /** Fichier de dist/ à compléter. */
  file: string;
  /** HTML de #root. */
  html: string;
  /** Balises ajoutées à la fin du <head>. */
  head: string;
  /** Plats attendus sur la page, vérifiés par scripts/prerender.mjs. */
  dishIds: string[];
};

/** « < » échappé : le JSON ne peut pas fermer la balise <script>. */
const jsonLdTag = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

export function renderPages(): PrerenderedPage[] {
  const menu = getMenu();
  const dishIds = (page: MenuPageId) => menuForPage(menu, page).items.map((it) => it.id);
  return [
    {
      file: "index.html",
      html: withoutPreloads(renderToString(<StrictMode><HomePage /></StrictMode>)),
      head: `<script>${LEGACY_HASH_SCRIPT};${EARLY_CLICKS_SCRIPT}</script>`,
      dishIds: [],
    },
    {
      file: "menu/index.html",
      html: withoutPreloads(renderToString(<StrictMode><App /></StrictMode>)),
      head: [
        `<script>${movedAnchorsScript(formulesAnchors(menu))};${EARLY_CLICKS_SCRIPT}</script>`,
        jsonLdTag(menuPageJsonLd(menu, "menu")),
      ].join("\n    "),
      dishIds: dishIds("menu"),
    },
    {
      file: "formules/index.html",
      html: withoutPreloads(renderToString(<StrictMode><App page="formules" /></StrictMode>)),
      head: [`<script>${MIDI_FLAG_SCRIPT};${EARLY_CLICKS_SCRIPT}</script>`, jsonLdTag(menuPageJsonLd(menu, "formules"))].join("\n    "),
      dishIds: dishIds("formules"),
    },
    ...(NEW_YEAR_BOX_ENABLED
      ? [{
          file: "new-year-box/index.html",
          html: withoutPreloads(renderToString(<StrictMode><App page="new-year-box" /></StrictMode>)),
          head: [`<script>${EARLY_CLICKS_SCRIPT}</script>`, jsonLdTag(menuPageJsonLd(menu, "new-year-box"))].join("\n    "),
          dishIds: dishIds("new-year-box"),
        }]
      : []),
    {
      file: "carte/index.html",
      html: withoutPreloads(renderToString(<CartePage />)),
      head: `<script>${INTRO_HEAD_SCRIPT}</script>`,
      dishIds: [],
    },
  ];
}
