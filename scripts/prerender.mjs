/**
 * Prérendu, dernière étape de `npm run build` : insère le HTML rendu par React dans dist/index.html,
 * dist/menu/index.html et dist/formules/index.html. Le visiteur et les moteurs reçoivent le vrai contenu sans attendre
 * JavaScript ; React l'hydrate ensuite. Aucun contenu propre à ce script : tout vient des composants
 * et de src/data/menu.json. Échoue si un plat manque, pour ne jamais publier une page incomplète.
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { writeSitemap } from "./sitemap.mjs";

// Version de production de React, comme dans le navigateur.
process.env.NODE_ENV = "production";

const root = new URL("../", import.meta.url);
const { renderPages } = await import(new URL("dist-ssr/entry-server.js", root).href);

const PLACEHOLDER = '<div id="root"></div>';

for (const { file, html, head, dishIds } of renderPages()) {
  const url = new URL(`dist/${file}`, root);
  const template = readFileSync(url, "utf8");
  if (template.split(PLACEHOLDER).length !== 2) throw new Error(`Prérendu : ${PLACEHOLDER} attendu une fois dans ${file}.`);
  if (html.split("<h1").length !== 2) throw new Error(`Prérendu : un seul H1 attendu dans ${file}.`);
  writeFileSync(
    url,
    template
      .replace("</head>", () => `  ${head}\n  </head>`)
      .replace(PLACEHOLDER, () => `<div id="root" data-prerendered>${html}</div>`),
  );
  const missing = dishIds.filter((id) => html.split(`id="plat-${id}"`).length !== 2);
  if (missing.length) throw new Error(`Prérendu : plats absents ou en double dans ${file} : ${missing.join(", ")}`);
  const shown = html.split('id="plat-').length - 1;
  if (shown !== dishIds.length) throw new Error(`Prérendu : ${shown} plats dans ${file}, ${dishIds.length} attendus.`);
  console.log(`Prérendu : dist/${file}, ${Math.round(html.length / 1024)} Ko de contenu.`);
}

writeSitemap();

rmSync(new URL("dist-ssr/", root), { recursive: true, force: true });
