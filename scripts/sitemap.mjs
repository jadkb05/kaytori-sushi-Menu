/**
 * sitemap.xml, écrit dans dist/ à la fin de `npm run build` (scripts/prerender.mjs).
 *
 * `lastmod` vient de src/seo/lastmod.json, jamais de la date du build : chaque page y a la date de sa
 * dernière modification significative et l'empreinte du contenu correspondant. Si le contenu construit n'a
 * plus cette empreinte, la date n'est pas connue avec certitude : `lastmod` est omis pour cette page.
 *
 * Après un changement de contenu (`npm run build` le signale) :
 *   npm run seo:lastmod -- /menu 2027-01-15     date de mise en ligne des pages indiquées
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { NEW_YEAR_BOX_ENABLED } from "./new-year-box.mjs";

const SITE_URL = "https://www.kaytori.com";
const ROOT = new URL("../", import.meta.url);
export const LASTMOD_FILE = new URL("src/seo/lastmod.json", ROOT);
/** Pages indexables, dans l'ordre du sitemap → fichier de dist/. */
export const SITEMAP_PAGES = { "/": "index.html", "/menu": "menu/index.html", "/formules": "formules/index.html", ...(NEW_YEAR_BOX_ENABLED ? { "/new-year-box": "new-year-box/index.html" } : {}) };

const withoutImages = (value) => {
  if (Array.isArray(value)) return value.map(withoutImages);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([k]) => k !== "image").map(([k, v]) => [k, withoutImages(v)]));
};

/**
 * Contenu significatif d'une page construite : titre, description, texte, liens et données structurées.
 * Exclus : balises, styles, scripts, images (fichiers et textes alternatifs), année du copyright.
 */
export function significantContent(html) {
  const jsonLd = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => withoutImages(JSON.parse(m[1])));
  const body = html.slice(html.indexOf("<body")).replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, "");
  return JSON.stringify({
    title: html.match(/<title>([\s\S]*?)<\/title>/)?.[1],
    description: html.match(/<meta\s+name="description"\s+content="([^"]*)"/)?.[1],
    text: body.replace(/<[^>]+>/g, " ").replace(/© \d{4}/g, "©").replace(/\s+/g, " ").trim(),
    links: [...body.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((m) => m[1]),
    jsonLd,
  });
}

export const contentHash = (html) => createHash("sha256").update(significantContent(html)).digest("hex");

/** `pages` : { "/menu": html construit… } ; `records` : contenu de lastmod.json. */
export function buildSitemap(pages, records) {
  const unknown = [];
  const urls = Object.entries(pages).map(([path, html]) => {
    const record = records[path];
    const known = record && record.contentSha256 === contentHash(html);
    if (!known) unknown.push(path);
    return `  <url>\n    <loc>${SITE_URL}${path}</loc>\n${known ? `    <lastmod>${record.lastmod}</lastmod>\n` : ""}  </url>\n`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("")}</urlset>\n`;
  return { xml, unknown };
}

export const readRecords = () => JSON.parse(readFileSync(LASTMOD_FILE, "utf8"));
const readPage = (path) => readFileSync(new URL(`dist/${SITEMAP_PAGES[path]}`, ROOT), "utf8");

export function writeSitemap() {
  const { xml, unknown } = buildSitemap(Object.fromEntries(Object.keys(SITEMAP_PAGES).map((p) => [p, readPage(p)])), readRecords());
  writeFileSync(new URL("dist/sitemap.xml", ROOT), xml);
  for (const path of unknown) console.warn(`Sitemap : contenu de ${path} modifié, lastmod omis (npm run seo:lastmod -- ${path} AAAA-MM-JJ).`);
  console.log("Sitemap : dist/sitemap.xml");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const date = args.pop() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || !args.length || args.some((p) => !(p in SITEMAP_PAGES))) {
    console.error(`Usage : npm run seo:lastmod -- <page…> AAAA-MM-JJ   (pages : ${Object.keys(SITEMAP_PAGES).join(" ")})`);
    process.exit(1);
  }
  const records = readRecords();
  for (const path of args) records[path] = { lastmod: date, contentSha256: contentHash(readPage(path)) };
  writeFileSync(LASTMOD_FILE, `${JSON.stringify(records, null, 2)}\n`);
  writeSitemap();
}
