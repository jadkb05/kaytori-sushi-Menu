/**
 * SEO-03 (robots.txt, sitemap.xml, en-têtes Vercel) et SEO-04 (H1, intro, infos locales visibles).
 * Les informations visibles du footer doivent correspondre exactement au JSON-LD d'index.html.
 */
import { NEW_YEAR_BOX_ENABLED } from "../src/data/newYearBoxes";
import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
// @ts-expect-error script Node sans types
import { SITEMAP_PAGES, buildSitemap } from "../scripts/sitemap.mjs";
import { CartProvider } from "../src/cart/CartContext";
import { SITE, whatsappHref } from "../src/config/site";
import { MenuProvider } from "../src/menu/MenuProvider";
import { MenuPage } from "../src/pages/MenuPage";
import { REFERENCE_MENU } from "./helpers/referenceMenu";

const SITE_URL = "https://www.kaytori.com/";
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** Page publique rendue (menu statique), commentaires React retirés. */
const page = renderToStaticMarkup(
  <MenuProvider menu={REFERENCE_MENU}>
    <CartProvider>
      <MenuPage />
    </CartProvider>
  </MenuProvider>,
).replace(/<!-- -->/g, "");
/** Texte visible (balises retirées, entités de base décodées). */
const visibleText = page
  .replace(/<span class="sr-only">[^<]*<\/span>/g, "")
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, " ");
const footer = page.slice(page.indexOf("<footer"));
const hrefs = [...page.matchAll(/href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));

type Node = Record<string, unknown>;
const jsonLd = JSON.parse(read("index.html").match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]) as {
  "@graph": Node[];
};
const restaurant = jsonLd["@graph"].find((n) => n["@type"] === "Restaurant")!;

describe("SEO-04 : H1 et introduction", () => {
  it("exactement un H1 public : le titre visible « Menu » ; la marque de l'en-tête garde ses classes d'origine", () => {
    const h1 = [...page.matchAll(/<h1([^>]*)>([^<]*)<\/h1>/g)];
    expect(h1).toHaveLength(1);
    expect(h1[0][2]).toBe("Menu");
    expect(page).toMatch(/<p class="truncate font-display text-\[1\.1rem\] font-semibold tracking-tight text-kaytori-cream">Kaytôri Sushi<\/p>/);
  });
});

describe("SEO-04 : informations locales visibles (footer)", () => {
  it("adresse officielle visible, liée à la fiche Google Maps du restaurant", () => {
    expect(SITE.address).toBe("Les Perles de Californie, Mag. 5, Av. Al Hachmi Al Filali, Casablanca");
    expect(visibleText).toContain(SITE.address);
    expect(SITE.mapsUrl).toBe("https://maps.app.goo.gl/HPD8cTM8YA4h7HZP8");
    expect(footer).toContain(`href="${SITE.mapsUrl}"`);
    expect(page).not.toContain("Hachimi");
  });

  it("téléphone principal SEO / NAP visible et cliquable dans le footer : 05 20 02 68 24 → tel:+212520026824", () => {
    expect(SITE.phoneFixeDisplay).toBe("05 20 02 68 24");
    expect(SITE.phoneFixeE164).toBe("212520026824");
    expect(footer).toContain(">05 20 02 68 24</a>");
    expect(footer).toContain('href="tel:+212520026824"');
  });

  it("horaires visibles, sans autre horaire contradictoire", () => {
    expect(visibleText).toContain("Lundi – Jeudi : 12h–23h");
    expect(visibleText).toContain("Vendredi – Dimanche : 12h–00h");
    expect(visibleText).not.toMatch(/minuit|12h – 23h/);
  });

  it("Instagram officiel visible et lié", () => {
    expect(visibleText).toContain("@kaytorisushi");
    expect(footer).toContain('href="https://www.instagram.com/kaytorisushi/"');
  });
});

describe("bouton WhatsApp (numéros distincts du numéro SEO)", () => {
  it("le bouton du header ouvre la discussion WhatsApp du restaurant : 06 75 56 59 13", () => {
    const header = page.slice(0, page.indexOf("</header>"));
    expect(SITE.callE164).toBe("212665801807");
    expect(SITE.callDisplay).toBe("06 65 80 18 07");
    expect(header).toMatch(/<a href="https:\/\/api\.whatsapp\.com\/send\?phone=212675565913" target="_blank" rel="noopener noreferrer"/);
    expect(header).toContain('aria-label="WhatsApp 06 75 56 59 13 (nouvel onglet)"');
    expect(header).toContain(">WhatsApp</span>");
    expect(header).not.toContain("tel:");
    expect(header).not.toContain("212520026824");
    // Appels : seul le numéro SEO / NAP du footer.
    expect(hrefs.filter((h) => h.startsWith("tel:"))).toEqual(["tel:+212520026824"]);
  });

  it("WhatsApp inchangé : 212675565913", () => {
    expect(SITE.whatsappE164).toBe("212675565913");
    expect(whatsappHref()).toBe("https://api.whatsapp.com/send?phone=212675565913");
    expect(whatsappHref("Bonjour")).toBe("https://api.whatsapp.com/send?phone=212675565913&text=Bonjour");
  });
});

describe("JSON-LD = informations visibles", () => {
  const FR_DAYS: Record<string, string> = {
    Lundi: "Monday",
    Mardi: "Tuesday",
    Mercredi: "Wednesday",
    Jeudi: "Thursday",
    Vendredi: "Friday",
    Samedi: "Saturday",
    Dimanche: "Sunday",
  };
  const ORDER = Object.keys(FR_DAYS);
  /** « Lundi – Jeudi » / « 12h–23h » (affichage) → OpeningHoursSpecification. */
  const toSpec = ({ days, range }: { days: string; range: string }) => {
    const [from, to] = days.split(" – ");
    const [opens, closes] = range.split("–").map((h) => `${h.replace("h", "").padStart(2, "0")}:00`);
    return {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ORDER.slice(ORDER.indexOf(from), ORDER.indexOf(to) + 1).map((d) => FR_DAYS[d]),
      opens,
      closes,
    };
  };

  it("nom : JSON-LD « KAYTÔRI SUSHI » = H1 « Kaytôri Sushi » (même nom, casse près)", () => {
    expect(restaurant.name).toBe("KAYTÔRI SUSHI");
    expect((restaurant.name as string).toLocaleLowerCase("fr")).toBe("Kaytôri Sushi".toLocaleLowerCase("fr"));
  });

  it("adresse : streetAddress + ville = adresse visible", () => {
    const address = restaurant.address as Node;
    expect(`${address.streetAddress}, ${address.addressLocality}`).toBe(SITE.address);
  });

  it("téléphone : JSON-LD = numéro SEO visible dans le footer (pas celui du bouton WhatsApp)", () => {
    expect(restaurant.telephone).toBe("+212520026824");
    expect(restaurant.telephone).toBe(`+${SITE.phoneFixeE164}`);
    expect(restaurant.telephone).not.toBe(`+${SITE.callE164}`);
  });

  it("horaires : JSON-LD = horaires visibles (jours, ouverture, fermeture)", () => {
    expect(SITE.hours.map(toSpec)).toEqual(restaurant.openingHoursSpecification);
  });

  it("Google Maps et Instagram : JSON-LD = liens visibles", () => {
    expect(restaurant.hasMap).toBe(SITE.mapsUrl);
    expect(restaurant.sameAs).toEqual([SITE.instagram]);
  });
});

describe("SEO-03 : robots.txt et sitemap.xml", () => {
  it("robots.txt : tout autorisé, sitemap référencé", () => {
    const robots = read("public/robots.txt");
    expect(robots).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
    expect(robots).not.toMatch(/Disallow/i);
  });

  it("sitemap.xml : XML bien formé, URL = canonicals de l'accueil, du menu, des formules et de New Year Box (si active), ni /admin ni ancre", () => {
    // Écrit au build (scripts/sitemap.mjs) ; dates : tests/sitemap.test.ts.
    const { xml } = buildSitemap(Object.fromEntries(Object.keys(SITEMAP_PAGES).map((p) => [p, "<body>"])), {});
    expect(existsSync(new URL("../public/sitemap.xml", import.meta.url))).toBe(false);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml.trimEnd().endsWith("</urlset>")).toBe(true);
    // Balises équilibrées et bien imbriquées.
    const stack: string[] = [];
    for (const [, close, name, self] of xml.replace(/<\?xml[^>]*\?>/, "").matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
      if (self) continue;
      if (close) expect(stack.pop()).toBe(name);
      else stack.push(name);
    }
    expect(stack).toEqual([]);
    const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual([SITE_URL, `${SITE_URL}menu`, `${SITE_URL}formules`, ...(NEW_YEAR_BOX_ENABLED ? [`${SITE_URL}new-year-box`] : [])]);
    expect(read("index.html")).toContain(`<link rel="canonical" href="${locs[0]}" />`);
    expect(read("menu/index.html")).toContain(`<link rel="canonical" href="${locs[1]}" />`);
    expect(read("formules/index.html")).toContain(`<link rel="canonical" href="${locs[2]}" />`);
    expect(xml).not.toMatch(/\/admin|\/fidelite|#/);
  });
});

describe("SEO-03 : vercel.json", () => {
  const config = JSON.parse(read("vercel.json")) as {
    rewrites: { source: string; destination: string }[];
    redirects: { source: string; destination: string; permanent: boolean }[];
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };

  it("rewrites : /menu → menu/index.html, /formules → formules/index.html ; / reste la page d'accueil ; plus de /admin", () => {
    expect(config.rewrites).toEqual([
      { source: "/menu", destination: "/menu/index.html" },
      { source: "/formules", destination: "/formules/index.html" },
      { source: "/new-year-box", destination: "/new-year-box/index.html" },
      { source: "/carte", destination: "/carte/index.html" },
    ]);
    expect(config.rewrites.some((r) => r.source === "/")).toBe(false);
  });

  it("redirections 308 des doublons (/index.html, /menu/, /menu/index.html, et de même pour /formules) vers les URL canoniques", () => {
    expect(config.redirects).toEqual([
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/menu/", destination: "/menu", permanent: true },
      { source: "/menu/index.html", destination: "/menu", permanent: true },
      { source: "/formules/", destination: "/formules", permanent: true },
      { source: "/formules/index.html", destination: "/formules", permanent: true },
      { source: "/new-year-box/", destination: "/new-year-box", permanent: true },
      { source: "/new-year-box/index.html", destination: "/new-year-box", permanent: true },
      { source: "/carte/", destination: "/carte", permanent: true },
      { source: "/carte/index.html", destination: "/carte", permanent: true },
    ]);
  });

  it("aucun en-tête X-Robots-Tag (plus d'espace /admin à exclure)", () => {
    expect(config.headers.filter((h) => h.headers.some((x) => x.key === "X-Robots-Tag"))).toEqual([]);
  });

  it("cache immutable sur les fichiers nommés par empreinte : assets Vite et photos /media/", () => {
    const cache = config.headers.filter((h) => h.headers.some((x) => x.key === "Cache-Control"));
    expect(cache).toEqual([
      { source: "/assets/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/media/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ]);
  });
});
