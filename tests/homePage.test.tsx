/**
 * Page d'accueil (/) : rendu, liens vers le menu (/menu), contenu aligné sur le menu statique,
 * informations pratiques confirmées, redirection des anciens liens du menu servi à la racine.
 */
import { NEW_YEAR_BOX_ENABLED } from "../src/data/newYearBoxes";
import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SITE, whatsappHref } from "../src/config/site";
import { FORMULE_MIDI_SCHEDULE_HINT } from "../src/data/formuleMidiAvailability";
import { menuForPage } from "../src/data/menuPages";
import { getMenu } from "../src/data/menuSource";
import { HomePage } from "../src/home/HomePage";
import { renderPages } from "../src/entry-server";
import { dishMenuHref, FEATURED_DISHES, HOME_SECTIONS, MENU_PATH, MENU_SHORTCUTS, FORMULES_PATH, NEW_YEAR_BOX_PATH, HERO_PHOTO, HERO_TITLE_IMAGE } from "../src/home/homeContent";
import { legacyMenuUrl } from "../src/home/legacyMenuHash";
import { MENU_DEEP_LINKS, resolveDishDeepLink, resolveMenuDeepLink } from "../src/menu/menuDeepLinks";

const page = renderToStaticMarkup(<HomePage />).replace(/<!-- -->/g, "");
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x27;/g, "'");
const visibleText = decode(page.replace(/<span class="sr-only">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
/** [href, texte du lien] de chaque <a>. */
const links = [...page.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [
  decode(m[1]),
  decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(),
]);
/** Menu réellement publié (données de production, src/data/menu.json). */
const menu = getMenu();
/** Texte alternatif tel qu'il apparaît dans le HTML rendu (« & » encodé). */
const heroTitleAlt = `alt="${HERO_TITLE_IMAGE.alt.replace(/&/g, "&amp;")}"`;
const publicFile = (src: string) => new URL(`../public${src}`, import.meta.url);
/** Ce que chaque page affiche. */
const MENU_ONLY = menuForPage(menu, "menu");
const FORMULES_ONLY = menuForPage(menu, "formules");
/**
 * Lien profond du menu : un des liens formules (menuDeepLinks.ts), une ancre de catégorie ou de plat, présente sur la page visée.
 */
const isPageLink = (path: string, hash: string) => {
  const shown = path === FORMULES_PATH ? FORMULES_ONLY : MENU_ONLY;
  return resolveMenuDeepLink(`#${hash}`, shown) !== null || resolveDishDeepLink(`#${hash}`, shown) !== null;
};

describe("page d'accueil : structure", () => {
  it("un seul H1, au nom du restaurant", () => {
    const h1 = [...page.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)];
    expect(h1).toHaveLength(1);
    // Logo-titre en image : le nom du restaurant est porté par son texte alternatif.
    expect(h1[0][1]).toContain(heroTitleAlt);
    expect(HERO_TITLE_IMAGE.alt).toContain("Kaytôri Sushi");
  });

  // M04 : « Commander » retiré du header, remplacé par « Menu » dans la bannière ; les autres restent.
  it("header sans bouton « Commander », navigation inchangée ; « Commander maintenant » mène au menu", () => {
    const header = page.slice(page.indexOf("<header"), page.indexOf("</header>"));
    expect(header).not.toContain("Commander");
    expect(header).toContain("Kaytôri Sushi");
    // Même barre que /menu : signature dorée et bouton WhatsApp du restaurant, avant le menu ☰.
    expect(header).toContain("Sushi · Wok · Thaï");
    expect(header.split(`href="${whatsappHref()}" target="_blank" rel="noopener noreferrer"`)).toHaveLength(2);
    expect(header.indexOf("WhatsApp")).toBeLessThan(header.indexOf('aria-label="Ouvrir la navigation"'));
    for (const s of HOME_SECTIONS) expect(header.split(`href="#${s.id}"`)).toHaveLength(3); // barre + panneau mobile
    // Panneau mobile : « Localisation » ouvre directement Google Maps.
    const maps = [...header.matchAll(/<a [^>]*>Localisation/g)].map((m) => m[0]);
    expect(maps).toHaveLength(1);
    expect(maps[0]).toContain(`href="${SITE.mapsUrl.replace(/&/g, "&amp;")}" target="_blank" rel="noopener noreferrer"`);
    expect(HOME_SECTIONS.map((s) => s.label)).toEqual(["Le restaurant", "Spécialités", "Infos pratiques"]);
    expect(links.filter(([, text]) => /^Commander/.test(text))).toEqual([[MENU_PATH, "Commander maintenant"]]);
  });

  it("bannière : « Voir le Menu » → /menu et « Formules & Promotions » → /formules, dans cet ordre, mêmes styles", () => {
    const hero = page.slice(page.indexOf('<main id="contenu"'), page.indexOf('id="restaurant"'));
    const buttons = [...hero.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
    expect(buttons).toEqual([["/menu", "Voir le Menu"], ["/formules", "Formules &amp; Promotions"]]);
    // Troisième bouton, après les deux autres : seulement quand la collection New Year Box est active.
    expect(hero.split(`href="${NEW_YEAR_BOX_PATH}"`)).toHaveLength(NEW_YEAR_BOX_ENABLED ? 2 : 1);
    const styles = [...hero.matchAll(/<a href="[^"]*" class="([^"]*)"/g)].map((m) => m[1]);
    expect(styles).toHaveLength(NEW_YEAR_BOX_ENABLED ? 3 : 2);
    expect(styles[0]).toBe(styles[1]);
    expect(visibleText).not.toContain("Découvrir le restaurant");
  });

  it("toutes les ancres internes (#…) ciblent une section présente dans la page", () => {
    const anchors = links.map(([href]) => href).filter((h) => h.startsWith("#"));
    expect(anchors.length).toBeGreaterThan(0);
    for (const href of anchors) expect(page).toContain(`id="${href.slice(1)}"`);
    for (const s of HOME_SECTIONS) expect(page).toContain(`id="${s.id}"`);
  });

  it("liens vers le menu : /menu, /formules ou une section affichée sur la page visée, jamais une autre page", () => {
    const menuLinks = links.map(([href]) => href).filter((h) => h.startsWith("/"));
    for (const href of menuLinks) {
      if (href === "/") continue;
      const [path, hash] = href.split("#");
      expect([MENU_PATH, FORMULES_PATH, NEW_YEAR_BOX_PATH]).toContain(path);
      if (hash) expect(isPageLink(path, hash), href).toBe(true);
    }
  });

  it("aucun prix affiché sur la page d'accueil", () => {
    expect(visibleText).not.toMatch(/\d\s*(DH|Dhs?|MAD)\b/i);
  });

  it("images : dimensions déclarées, texte alternatif sur la photo principale, fichiers présents", () => {
    const imgs = [...page.matchAll(/<img ([^>]*)>/g)].map((m) => m[1]);
    for (const attrs of imgs) {
      expect(attrs).toMatch(/width="\d+"/);
      expect(attrs).toMatch(/height="\d+"/);
      expect(attrs).toMatch(/alt="/);
    }
    expect(page).toContain(`alt="${HERO_PHOTO.alt}"`);
    const sources = imgs.flatMap((a) => (a.match(/srcSet="([^"]*)"/i)?.[1] ?? "").split(",")).map((c) => c.trim().split(" ")[0]);
    for (const src of sources.filter((s) => s.startsWith("/accueil/"))) expect(existsSync(publicFile(src)), src).toBe(true);
    // Seuls la photo du hero et son logo-titre sont chargés en priorité ; les autres attendent le défilement.
    const priority = (a: string) => /fetchpriority="high"/i.test(a);
    expect(imgs.filter(priority)).toHaveLength(2);
    // (le logo, minuscule et visible dans l'en-tête, n'est pas concerné)
    // (logo-titre du hero : visible dès l'ouverture, chargé normalement)
    const heroTitle = (a: string) => a.includes(heroTitleAlt);
    for (const attrs of imgs.filter((a) => !priority(a) && !heroTitle(a) && a.includes('src="/accueil/'))) {
      expect(attrs).toContain('loading="lazy"');
    }
  });
});

describe("section « L'art des saveurs » : texte exact fourni par le restaurant", () => {
  it("titre, descriptions et phrase finale, à l'identique", () => {
    for (const text of [
      "L'art des saveurs",
      "Chez Kaytôri, chaque détail invite au voyage. Des fresques colorées aux lumières tamisées, des matières naturelles aux assises de velours vert, le restaurant compose un cadre singulier où l'on prend le temps de savourer l'instant.",
      "Dans l'assiette, les traditions asiatiques rencontrent la créativité : sushi, maki, sashimi, spécialités au wok, cuisine thaïlandaise et bentos généreux. Une cuisine haute en couleur, pensée pour éveiller les sens et donner envie de partager.",
      "Une adresse, plusieurs univers, une même envie : vous faire plaisir.",
    ]) {
      expect(visibleText).toContain(text);
    }
    // Espace insécable avant les deux-points (typographie française) dans la phrase finale.
    expect(page).toContain("une même envie\u00a0: vous faire plaisir.");
    expect(page).toContain('id="restaurant-title"');
  });
});

describe("page d'accueil : informations pratiques (confirmées, identiques au menu)", () => {
  it("adresse liée à Google Maps, téléphone principal, Instagram, horaires", () => {
    expect(visibleText).toContain(SITE.address);
    expect(page).toContain(`href="${SITE.mapsUrl}"`);
    expect(page).toContain(`href="tel:+${SITE.phoneFixeE164}"`);
    expect(visibleText).toContain(SITE.phoneFixeDisplay);
    expect(page).toContain(`href="${SITE.instagram}"`);
    for (const { days, range } of SITE.hours) {
      expect(visibleText).toContain(days);
      expect(visibleText).toContain(range);
    }
    // Portable et WhatsApp : mêmes numéros que le menu (bouton WhatsApp et commandes).
    expect(page).toContain(`href="tel:+${SITE.callE164}"`);
    expect(visibleText).toContain(SITE.callDisplay);
    expect(page).toContain(`phone=${SITE.whatsappE164}`);
    // Rien de non confirmé : pas de code postal ni de réservation annoncés. La livraison est
    // confirmée par le restaurant (« Livraison gratuite ») : l'engagement « Livraison rapide » est autorisé.
    expect(visibleText.toLowerCase()).not.toMatch(/réserv|\b20\d{3}\b/);
  });
});

describe("homeContent : aligné sur le menu publié", () => {
  it.each(FEATURED_DISHES.map((d) => [d.name, d] as const))("%s : produit et lien direct vers sa carte dans le menu", (_, dish) => {
    const item = menu.items.find((it) => it.id === dish.id);
    expect(item, dish.id).toBeDefined();
    // Nom du menu, ou « catégorie + nom » (ex. « Tacos » + « Chicken Garlic » en production).
    const names = [item!.name, `${item!.category} ${item!.name}`].map((n) => n.toLowerCase());
    expect(names.some((n) => n.startsWith(dish.name.toLowerCase())), `${dish.name} ↔ ${item!.name}`).toBe(true);
    expect(item!.category).toBe(dish.category);
    const href = dishMenuHref(dish);
    expect(href).toBe(`/menu#plat-${dish.id}`);
    expect(resolveDishDeepLink(`#${href.split("#")[1]}`, menu)).toBe(dish.id);
    // Lien présent dans la page (image, nom et « Voir le plat » dans le même lien).
    const link = links.find(([h]) => h === href);
    expect(link?.[1]).toContain(dish.name);
    expect(link?.[1]).toContain("Voir le plat");
    for (const src of dish.image.srcSet.split(",").map((c) => c.trim().split(" ")[0])) {
      expect(existsSync(publicFile(src)), src).toBe(true);
    }
  });

  it("accès directs : liens profonds existants du menu, horaire du midi identique au menu", () => {
    const formules = renderPages().find((p) => p.file === "formules/index.html")!.html;
    for (const s of MENU_SHORTCUTS) expect(formules, s.hash).toContain(` id="${s.hash}"`);
    // Les anciennes ancres restent reconnues (liens déjà partagés).
    expect(MENU_DEEP_LINKS).toEqual(["formules-solo-duo-family", "formules-midi", "promos"]);
    const midi = MENU_SHORTCUTS.find((s) => s.hash === "menu-cat-formules-midi")!;
    expect(FORMULE_MIDI_SCHEDULE_HINT.toLowerCase()).toContain(midi.detail.toLowerCase());
  });
});

describe("anciens liens du menu servi à la racine", () => {
  it.each([
    ["#formules-midi", "/formules#formules-midi"],
    ["#Formules-Midi", "/formules#formules-midi"],
    ["#formules-solo-duo-family", "/formules#formules-solo-duo-family"],
    ["#promos", "/formules#promos"],
    ["#menu-cat-box-promotion", "/formules#menu-cat-box-promotion"],
    ["#menu-cat-special-roll", "/menu#menu-cat-special-roll"],
  ])("/%s → %s", (hash, url) => {
    expect(legacyMenuUrl(hash)).toBe(url);
  });

  it.each([[""], ["#"], ["#restaurant"], ["#specialites"], ["#infos"], ["#contenu"], ["#%E0%A4%A"]])(
    "« %s » reste sur la page d'accueil",
    (hash) => {
      expect(legacyMenuUrl(hash)).toBeNull();
    },
  );
});
