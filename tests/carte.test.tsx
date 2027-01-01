/** /carte (carte NFC) : fiche contact, QR code, <head>, isolation des autres pages. */
import { existsSync, readFileSync } from "node:fs";
import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { GLYPH, NAME } from "../src/carte/carteArt";
import { CARTE_URL, MENU_PDF_URL, ORDER_PATH, PLATTER, REVIEW_URL } from "../src/carte/carteContent";
import { INTRO_HEAD_SCRIPT, INTRO_START_SCRIPT } from "../src/carte/intro";
import { qrSvg } from "../src/carte/qr";
import { buildVcard } from "../src/carte/vcard";
import { SITE, whatsappHref } from "../src/config/site";
import { getMenu } from "../src/data/menuSource";
import { menuForPage } from "../src/data/menuPages";
import { resolveMenuDeepLink } from "../src/menu/menuDeepLinks";
import { renderPages } from "../src/entry-server";
// @ts-expect-error script Node sans types
import { SITEMAP_PAGES } from "../scripts/sitemap.mjs";

const file = (p: string) => new URL(`../${p}`, import.meta.url);
const read = (p: string) => readFileSync(file(p), "utf8");
const template = read("carte/index.html");
const html = renderPages().find((p) => p.file === "carte/index.html")!.html;

describe("fiche contact", () => {
  const vcf = read("public/carte/kaytori-sushi.vcf");
  const lines = vcf.replace(/\r\n /g, "").trimEnd().split("\r\n");

  it("à jour avec SITE (sinon : npm run carte:assets)", () => {
    expect(vcf).toBe(buildVcard(readFileSync(file("public/carte/contact-logo.jpg")).toString("base64")));
  });

  it("structure vCard 3.0, UTF-8 sans BOM, CRLF, lignes de 75 octets au plus", () => {
    expect(lines.slice(0, 2)).toEqual(["BEGIN:VCARD", "VERSION:3.0"]);
    expect(lines.at(-1)).toBe("END:VCARD");
    expect(vcf.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const l of vcf.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
    expect(readFileSync(file("public/carte/kaytori-sushi.vcf")).includes(Buffer.from("FN:Kaytôri Sushi", "utf8"))).toBe(true);
  });

  it("coordonnées vérifiées, appel et WhatsApp distincts, pas de code postal inventé", () => {
    expect(lines).toContain("TEL;TYPE=WORK,VOICE,PREF:+212520026824");
    expect(lines).toContain("TEL;TYPE=CELL,VOICE:+212665801807");
    expect(lines).toContain("item1.TEL:+212675565913");
    expect(lines).toContain("item1.X-ABLabel:WhatsApp");
    expect(lines).toContain("ADR;TYPE=WORK:;;Les Perles de Californie\\, Mag. 5\\, Av. Al Hachmi Al Filali;Casablanca;;;Maroc");
    expect(lines).toContain("URL:https://www.kaytori.com/");
    expect(lines).toContain(`item2.URL:${SITE.instagram}`);
    expect(lines.some((l) => l.startsWith("PHOTO;ENCODING=b;TYPE=JPEG:/9j/"))).toBe(true);
  });
});

describe("QR code", () => {
  it("SVG publié à jour, zone blanche de 4 modules, décodé vers l'adresse définitive", () => {
    const svg = read("public/carte/kaytori-qr.svg");
    const logo = `data:image/png;base64,${readFileSync(file("public/kaytori-logo-2026-180.png")).toString("base64")}`;
    expect(svg).toBe(qrSvg(CARTE_URL, logo));
    const size = Number(svg.match(/viewBox="0 0 (\d+)/)![1]);
    // Modules dessinés, agrandis 6 fois ; le logo reste blanc : pire cas pour la lecture.
    const k = 6;
    const px = new Uint8ClampedArray((size * k) ** 2 * 4).fill(255);
    let min = size;
    for (const [, x, y, w] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) {
      min = Math.min(min, Number(x), Number(y), size - Number(x) - Number(w), size - Number(y) - 1);
      for (let j = +y * k; j < (+y + 1) * k; j++) for (let i = +x * k; i < (+x + +w) * k; i++) px.fill(0, (j * size * k + i) * 4, (j * size * k + i) * 4 + 3);
    }
    expect(min).toBe(4);
    expect(jsQR(px, size * k, size * k)?.data).toBe("https://www.kaytori.com/carte");
  });
});

describe("page prérendue", () => {
  const links = [...html.matchAll(/<a\b([^>]*)>/g)].map((m) => m[1]);
  const link = (href: string) => links.filter((a) => a.includes(`href="${href.replace(/&/g, "&amp;")}"`));

  it("destinations exactes ; « Voir le menu » et « Commander » distincts, ancre de commande présente au menu", () => {
    expect(MENU_PDF_URL).toBe("https://drive.google.com/file/d/1GHjye7CGhn428AJlyGTgFg9v9QgeT7rw/view");
    expect(REVIEW_URL).toBe("https://g.page/r/Cbf_Bl6hY2rUEBM/review");
    expect(link(MENU_PDF_URL)).toHaveLength(1);
    expect(link(REVIEW_URL)).toHaveLength(1);
    expect(ORDER_PATH).toBe("/menu#menu-cat-starters");
    expect(links).toHaveLength(7);
    expect(link(ORDER_PATH)).toHaveLength(1);
    const menu = menuForPage(getMenu(), "menu");
    expect(resolveMenuDeepLink(ORDER_PATH.split("#")[1], menu)).toBe(menu.categories[0]);
    expect(link(SITE.mapsUrl).length).toBeGreaterThan(0);
    expect(link(SITE.instagram)).toHaveLength(1);
    expect(link(whatsappHref())).toHaveLength(1);
    expect(link("/carte/kaytori-sushi.vcf")).toHaveLength(1);
  });

  it("tous les liens dans le même onglet (Retour ramène à la carte), jamais d'adresse http ni de préversion", () => {
    for (const a of links) expect(a).not.toMatch(/target=|href="http:/);
    expect(html + template).not.toMatch(/vercel\.app|localhost/);
  });

  it("images : fichiers présents, dimensions déclarées", () => {
    for (const c of PLATTER.srcSet.split(", ")) expect(existsSync(file(`public${c.split(" ")[0]}`)), c).toBe(true);
    for (const [, src] of html.matchAll(/<img\b[^>]*?src="([^"]+)"/g)) expect(existsSync(file(`public${src}`)), src).toBe(true);
    for (const [img] of html.matchAll(/<img\b[^>]*>/g)) expect(img).toMatch(/width="\d+" height="\d+"/);
  });
});

describe("ouverture signature", () => {
  const css = read("src/carte/intro.css");

  it("scène en premier dans la page, décorative ; mesure lancée après le contenu", () => {
    expect(html.indexOf('<div class="nfc-stage" aria-hidden="true">')).toBeLessThan(html.indexOf("<main"));
    expect(html.indexOf(INTRO_START_SCRIPT)).toBeGreaterThan(html.indexOf("</main>"));
    expect(renderPages().find((p) => p.file === "carte/index.html")!.head).toBe(`<script>${INTRO_HEAD_SCRIPT}</script>`);
  });

  it("une seule signature, idéogramme officiel et nom en tracés ; masquée par défaut ; aucune boucle, vidéo ni son", () => {
    expect(html.split(GLYPH)).toHaveLength(2);
    expect(NAME).toHaveLength("KAYTÔRI".length);
    expect(/<h1>.*?<\/h1>/.exec(html)![0].replace(/<svg.*<\/svg>|<[^>]+>/g, "")).toBe("Kaytôri Sushi");
    expect(css).toContain(".nfc-stage, .nfc-enso-eclat { display: none; }");
    expect(css).not.toMatch(/infinite/);
    expect(html).not.toMatch(/<(video|audio)\b/);
  });

  it("ne mémorise rien et ne touche jamais à l'historique ni à l'adresse", () => {
    for (const s of [INTRO_HEAD_SCRIPT, INTRO_START_SCRIPT, read("src/carte/main.ts")]) {
      expect(s).not.toMatch(/sessionStorage|localStorage|pushState|replaceState|popstate|history\.|location\.|beforeunload|["']unload/);
    }
  });

  it("scripts valides et réservés à /carte", () => {
    for (const s of [INTRO_HEAD_SCRIPT, INTRO_START_SCRIPT]) expect(() => new Function(s)).not.toThrow();
    for (const p of renderPages().filter((p) => p.file !== "carte/index.html")) expect(p.html + p.head).not.toContain("nfc-");
  });
});

describe("référencement et partage", () => {
  const meta = (k: string) => template.match(new RegExp(`(?:name|property)="${k}"\\s+content="([^"]*)"`))?.[1];

  it("titre et description propres, canonical /carte, hors index et hors sitemap", () => {
    const others = ["index.html", "menu/index.html", "formules/index.html", "new-year-box/index.html"].map((p) => read(p).match(/<title>(.*?)<\/title>/)![1]);
    const title = template.match(/<title>(.*?)<\/title>/)![1];
    expect(others).not.toContain(title);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(meta("description")!.length).toBeLessThanOrEqual(160);
    expect(template).toContain(`<link rel="canonical" href="${CARTE_URL}" />`);
    expect(meta("robots")).toBe("noindex, follow");
    expect(Object.keys(SITEMAP_PAGES)).not.toContain("/carte");
    expect(read("public/robots.txt")).not.toMatch(/Disallow: \S/);
  });

  it("aperçu de partage : adresse définitive, image dédiée présente", () => {
    expect(meta("og:url")).toBe(CARTE_URL);
    expect(meta("twitter:card")).toBe("summary_large_image");
    expect(meta("og:image")).toBe(meta("twitter:image"));
    expect(existsSync(file(`public${new URL(meta("og:image")!).pathname}`))).toBe(true);
  });

  it("feuille de style indépendante : aucune classe Tailwind, rien d'importé par les autres pages", () => {
    for (const [, c] of html.matchAll(/class="([^"]*)"/g)) for (const name of c.split(" ")) expect(name).toMatch(/^nfc-/);
    expect(read("src/index.css")).not.toContain("nfc-");
  });
});
