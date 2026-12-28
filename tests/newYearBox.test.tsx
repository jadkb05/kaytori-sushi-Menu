/** Page /new-year-box (M05) : les 19 box des affiches du restaurant, panier commun, SEO et interrupteur de la collection. */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildWhatsappOrderMessage, categoryLookupFromMenu } from "../src/cart/buildOrderMessage";
import { NEW_YEAR_BOX_CATEGORY, NEW_YEAR_BOX_ENABLED, NEW_YEAR_BOXES, withNewYearBoxes } from "../src/data/newYearBoxes";
import { menuForPage } from "../src/data/menuPages";
import { getMenu } from "../src/data/menuSource";
import { PRODUCTION_MENU } from "../src/data/productionMenu";
import { renderPages } from "../src/entry-server";
import { posterImageSrcSet } from "../src/lib/media";
import { FORMULE_IMAGE_WIDTHS } from "../src/menu/FormulesGrid";
import { otherPageUrl } from "../src/menu/menuDeepLinks";
import { searchMenu } from "../src/menu/menuSearch";

/** Relevé des affiches, recopié ici à la main : [nom, pièces, prix en DH]. */
const POSTERS = [
  ["Ikura Box", 36, 144], ["Golden Box", 62, 329], ["Dragon Box", 46, 239], ["Aromaki Box", 24, 189],
  ["Spring Box", 34, 169], ["Crusty Box", 42, 234], ["Crispy Box", 42, 229], ["Osaka Box", 30, 179],
  ["Zen Box", 16, 99], ["Crazy Box", 40, 234], ["Sakura Box", 36, 198], ["Fry Box", 26, 139],
  ["Fuji Box", 24, 144], ["Tiger Box", 32, 209], ["Nara Box", 30, 189], ["Ebi Box", 28, 149],
  ["Royal Box", 86, 449], ["Salmon Box", 28, 234], ["Magic Box", 34, 179],
] as const;
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const full = withNewYearBoxes(PRODUCTION_MENU, true);

describe("catalogue", () => {
  it("19 box, une seule Royal Box, noms, pièces et prix des affiches", () => {
    expect(NEW_YEAR_BOXES.map((b) => [b.name, b.description, b.priceMAD])).toEqual(POSTERS.map(([n, p, d]) => [n, `${p} pièces`, `${d}.00`]));
    expect(new Set(NEW_YEAR_BOXES.map((b) => b.name)).size).toBe(19);
  });

  it("identifiants distincts de tout le menu existant, qui reste intact", () => {
    expect(new Set(full.items.map((i) => i.id)).size).toBe(PRODUCTION_MENU.items.length + 19);
    PRODUCTION_MENU.items.forEach((it, i) => expect(full.items[i]).toBe(it));
  });

  it("affiche d'origine et versions WebP présentes pour chaque box", () => {
    for (const { image } of NEW_YEAR_BOXES) {
      const files = posterImageSrcSet(image, FORMULE_IMAGE_WIDTHS)!.split(", ").map((c) => c.split(" ")[0]);
      for (const f of [image, ...files]) expect(existsSync(new URL(`../public${f}`, import.meta.url)), f).toBe(true);
    }
  });
});

describe("intégration", () => {
  it("WhatsApp : la Zen Box du Nouvel An et celle de Box Promotion restent distinctes", () => {
    const message = buildWhatsappOrderMessage(
      [
        { id: "new-year-zen-box", name: "Zen Box", unitPriceDh: 99, quantity: 2 },
        { id: "formule-zen-box", name: "Zen Box", unitPriceDh: 109, quantity: 1 },
      ],
      307,
      categoryLookupFromMenu(full.items),
    );
    expect(message).toContain("•2× [New Year Box] Zen Box : 198,00 DH");
    expect(message).toContain("•1× [Box Promotion] Zen Box : 109,00 DH");
  });

  it("recherche et liens directs mènent à /new-year-box", () => {
    expect(searchMenu(full, "royal box").some((m) => m.kind === "product" && m.item.id === "new-year-royal-box")).toBe(true);
    expect(otherPageUrl("#plat-new-year-royal-box", full, "menu")).toBe("/new-year-box#plat-new-year-royal-box");
    expect(otherPageUrl("#plat-formule-duo", full, "new-year-box")).toBe("/formules#plat-formule-duo");
  });

  it("collection désactivée : le menu publié est exactement celui d'avant", () => {
    expect(withNewYearBoxes(PRODUCTION_MENU, false)).toBe(PRODUCTION_MENU);
  });
});

describe.runIf(NEW_YEAR_BOX_ENABLED)("page prérendue", () => {
  const page = renderPages().find((p) => p.file === "new-year-box/index.html")!;
  const head = read("new-year-box/index.html");

  it("nom, pièces et prix de chaque box lisibles sans JavaScript, sous un seul H1", () => {
    expect(page.html.match(/<h1[^>]*>.*?<\/h1>/g)!.map((h) => h.replace(/<[^>]*>/g, ""))).toEqual(["New Year Box"]);
    const cards = page.html.split(/(?=<li id="plat-)/).slice(1).map((c) => c.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " "));
    expect(cards).toHaveLength(19);
    POSTERS.forEach(([n, p, d], i) => expectAll(cards[i], [n, `${p} pièces`, `${d} DH`]));
    expect(page.html).toContain('alt="Affiche Zen Box : 16 pièces, 99,00 DH"');
  });

  it("données structurées : 19 plats au bon prix, @id propres à la page", () => {
    const graph = JSON.parse(page.head.match(/ld\+json">([\s\S]*?)<\/script>/)![1])["@graph"];
    expect(graph[0]["@id"]).toBe("https://www.kaytori.com/new-year-box");
    const items = graph[1].hasMenuSection.flatMap((s: { hasMenuItem: unknown[] }) => s.hasMenuItem);
    expect(items.map((i: any) => [i.name, i.description, i.offers.price, i.offers.priceCurrency])).toEqual(POSTERS.map(([n, p, d]) => [n, `${p} pièces`, `${d}.00`, "MAD"]));
    expect(page.head).not.toMatch(/aggregateRating|review|availability/i);
  });

  it("<head> : title, description, canonical et partage propres à la page ; préchargement = image affichée", () => {
    const get = (re: RegExp) => head.match(re)![1];
    const title = get(/<title>([^<]*)</);
    expect(title).toBe("New Year Box — Kaytôri Sushi Casablanca");
    const description = get(/name="description"\s+content="([^"]*)"/);
    expect(description.length).toBeLessThanOrEqual(160);
    for (const other of ["index.html", "menu/index.html", "formules/index.html"]) expect(read(other)).not.toContain(description);
    // Chiffres de la description = catalogue.
    expect(description).toContain(`${POSTERS.length} boxes`);
    expect(description).toContain("de 16 à 86 pièces, dès 99 DH");
    expect(get(/rel="canonical" href="([^"]*)"/)).toBe("https://www.kaytori.com/new-year-box");
    expect(get(/property="og:url" content="([^"]*)"/)).toBe("https://www.kaytori.com/new-year-box");
    expect(head).not.toMatch(/noindex|kaytori\.com\/(menu|formules)/);
    const img = page.html.match(/<img [^>]*banniere-large[^>]*>/)![0];
    const mobile = page.html.match(/<source media="\(max-width: 639px\)"[^>]*banniere-rubans[^>]*>/)![0];
    const preloads = [...head.matchAll(/imagesrcset="([^"]*)"\s+imagesizes="([^"]*)"/g)].map((m) => [m[1], m[2]]);
    expect(preloads).toEqual([mobile, img].map((t) => [t.match(/srcSet="([^"]*)"/)![1], t.match(/sizes="([^"]*)"/)![1]]));
    for (const c of preloads.flatMap(([srcSet]) => srcSet.split(", "))) expect(existsSync(new URL(`../public${c.split(" ")[0]}`, import.meta.url)), c).toBe(true);
    const opening = (html: string) => html.match(/<script>([\s\S]*?)<\/script>/)![1];
    expect(opening(head)).toBe(opening(read("menu/index.html")));
  });

  it("la catégorie n'apparaît que sur sa page", () => {
    expect(menuForPage(getMenu(), "new-year-box").categories).toEqual([NEW_YEAR_BOX_CATEGORY]);
    for (const p of ["menu", "formules"] as const) expect(menuForPage(getMenu(), p).categories).not.toContain(NEW_YEAR_BOX_CATEGORY);
  });
});

function expectAll(card: string, parts: string[]) {
  for (const p of parts) expect(card).toContain(p);
}

it("ordre mélangé (demande du client) : deux box voisines, à côté ou l'une sous l'autre, ne se comparent pas d'un coup d'œil", () => {
  const { boxes } = JSON.parse(readFileSync(new URL("../src/data/new-year-box.json", import.meta.url), "utf8")) as { boxes: { name: string; pieces: number; priceDh: number }[] };
  boxes.forEach((a, i) =>
    [i % 2 === 0 ? i + 1 : -1, i + 2].forEach((j) => {
      const b = boxes[j];
      // Jamais plus de pièces pour moins cher juste à côté (Ebi et Salmon, 28 pièces chacune, se touchent : choix de Jad).
      if (b) expect((a.priceDh - b.priceDh) * (a.pieces - b.pieces), `${a.name} / ${b.name}`).toBeGreaterThanOrEqual(0);
    }),
  );
});
