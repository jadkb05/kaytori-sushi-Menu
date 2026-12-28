/** Cartes de /formules : mêmes cartes à affiche que /new-year-box, composition complète dans le HTML. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CartProvider } from "../src/cart/CartContext";
import { FORMULES_PROMOS_ITEMS, FORMULES_PROMOS_OLD_PRICE_MAD } from "../src/data/formulesPromos";
import { FORMULE_POSTER_COMPOSITION } from "../src/data/formulesComposition";
import { menuForPage } from "../src/data/menuPages";
import { getMenu } from "../src/data/menuSource";
import { NEW_YEAR_BOXES } from "../src/data/newYearBoxes";
import { POSTER_LIST, PosterGrid } from "../src/menu/PosterGrid";
import type { YumloMenuItem } from "../src/data/yumloMenu";

const duo = FORMULES_PROMOS_ITEMS.find((it) => it.id === "formule-duo")!;
const zen = FORMULES_PROMOS_ITEMS.find((it) => it.id === "formule-zen-box")!;
/** Formule Midi simulée. */
const midi: YumloMenuItem = {
  id: "formule-midi",
  category: "Formule Midi",
  name: "Formule Midi",
  description: "Offre midi",
  priceMAD: "99.00",
  currency: "MAD",
  image: "/formules/formule-duo.jpeg",
};

function renderGrid(items: readonly YumloMenuItem[]) {
  return renderToStaticMarkup(
    <CartProvider>
      <PosterGrid items={items} highlightId={null} />
    </CartProvider>,
  );
}

/**
 * Rendu après l'hydratation (page active) : renderToStaticMarkup utiliserait sinon les valeurs du
 * prérendu (heure inconnue). L'horaire reste calculé par la vraie règle, sur l'horloge du test.
 * Le HTML prérendu lui-même est vérifié dans prerender.test.tsx.
 */
vi.mock("../src/lib/hydration", async (original) => ({
  ...(await original<typeof import("../src/lib/hydration")>()),
  useHydrated: () => true,
}));
vi.mock("../src/hooks/useFormuleMidiAvailable", async () => {
  const { isFormuleMidiAvailableAt } = await import("../src/data/formuleMidiAvailability");
  return { useFormuleMidiState: () => (isFormuleMidiAvailableAt() ? "open" : "closed") };
});

/** Texte lisible d'une carte : sans balises, espaces insécables ramenés à des espaces. */
const text = (html: string) =>
  html.replace(/<!-- -->/g, "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/[\s\u00a0]+/g, " ").trim();

describe("PosterGrid : cartes de /new-year-box", () => {
  it("affiche agrandissable, dans le même cadre que les box du Nouvel An", () => {
    const html = renderGrid([duo, midi, zen]);
    expect(html.match(/aria-label="Agrandir l&#x27;affiche /g)).toHaveLength(3);
    expect(html.match(/aspect-\[1167\/1280\]/g)).toHaveLength(3);
  });

  it("box en promotion et box du Nouvel An : même HTML, aux données près", () => {
    const classes = (it: YumloMenuItem) => [...renderGrid([it]).replace(/<p class="sr-only">.*?<\/p>/, "").matchAll(/<(\w+)[^>]*? class="([^"]*)"/g)].map((m) => `${m[1]} ${m[2]}`);
    expect(classes(zen)).toEqual(classes(NEW_YEAR_BOXES[0]));
    expect(classes(zen).length).toBeGreaterThan(8);
  });

  it("composition : aperçu et « Voir plus » pour les formules, jamais pour les box", () => {
    expect(renderGrid([duo]).match(/line-clamp-3 sm:line-clamp-2/g)).toHaveLength(1);
    expect(renderGrid([duo])).toContain(">Voir plus</button>");
    expect(renderGrid([zen])).not.toMatch(/line-clamp|Voir plus/);
  });

  it("deux cartes par ligne à toutes les largeurs ; bouton d'ajout conservé", () => {
    const html = renderGrid([duo, midi]);
    expect(html).toContain('aria-label="Ajouter Formule Duo au panier"');
    expect(html.match(/<ul class="([^"]*)"/)![1]).toBe(POSTER_LIST);
    expect(POSTER_LIST).toContain("grid-cols-2");
    expect(POSTER_LIST).not.toMatch(/grid-cols-[^2]/);
    expect(html).not.toMatch(/carrousel|overflow-x-auto/);
  });

  it("nom et prix affichés ; ancien prix barré seulement s'il existe dans les données", () => {
    const [duoCard, zenCard] = renderGrid([duo, zen]).split('<li id="plat-').slice(1);
    expect(duoCard).toMatch(/<h3 class="font-display[^"]*">Formule Duo<\/h3>/);
    expect(text(duoCard)).toContain("279 DH");
    expect(duoCard).not.toContain("<s>");
    expect(text(zenCard)).toContain("109 DH");
    expect(FORMULES_PROMOS_OLD_PRICE_MAD[zen.id]).toBe("134.00");
    expect(zenCard).toContain("<s>134,00</s>");
  });

  it("catalogue publié : 20 formules, chacune avec sa composition complète (ou son nombre de pièces) et son prix", () => {
    const items = menuForPage(getMenu(), "formules").items;
    expect(items).toHaveLength(20);
    const cards = renderGrid(items).split('<li id="plat-').slice(1);
    expect(cards).toHaveLength(20);
    cards.forEach((card, i) => {
      const item = items[i];
      const shown = text(card);
      expect(shown).toContain(item.name);
      expect(shown).toContain(`${Number(item.priceMAD)} DH`);
      const poster = FORMULE_POSTER_COMPOSITION[item.id];
      if (!poster) return expect(shown).toContain(item.description);
      expect(shown).not.toMatch(/personnes?\b/); // retiré des cartes à la demande du client
      expect(shown).toContain(poster.items.join(", "));
    });
    // Sans composition sur leur affiche : seulement les box, au nombre de pièces.
    const rest = items.filter((it) => !FORMULE_POSTER_COMPOSITION[it.id]);
    expect(rest).toHaveLength(10);
    for (const it of rest) expect(it.description).toMatch(/^\d+ pièces$/);
  });

  it("autorise la carte midi à 17h inclus Casablanca", async () => {
    const { casablancaLocalToUtc } = await import("../src/data/formuleMidiAvailability");
    vi.useFakeTimers();
    vi.setSystemTime(casablancaLocalToUtc(2026, 10, 26, 17, 0));
    try {
      const html = renderGrid([midi]);
      expect(html).toContain('aria-label="Ajouter Formule Midi au panier"');
      expect(html).not.toContain('aria-disabled="true"');
    } finally {
      vi.useRealTimers();
    }
  });

  it("désactive le bouton midi hors créneau Casablanca (texte Disponible de 11h30 à 17h)", async () => {
    const { casablancaLocalToUtc } = await import("../src/data/formuleMidiAvailability");
    // Lundi 26 oct 2026, 17:01 Casablanca → hors créneau (offset local, pas UTC fixe).
    vi.useFakeTimers();
    vi.setSystemTime(casablancaLocalToUtc(2026, 10, 26, 17, 1, 0));
    try {
      const html = renderGrid([duo, midi]);
      expect(html).toContain("Disponible de 11h30 à 17h");
      expect(html).toContain('aria-label="Ajouter Formule Duo au panier"'); // Duo reste commandable
      expect(html).not.toContain('aria-label="Ajouter Formule Midi au panier"');
      expect(html).toMatch(/aria-disabled="true"/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("affiches : versions allégées de la vraie photo ; seule la première rangée est demandée d'avance", () => {
    const poster = "/media/products/p1/affiche.jpg";
    const items = ["a", "b", "c"].map((id) => ({ ...duo, id, image: poster }));
    const html = renderToStaticMarkup(
      <CartProvider>
        <PosterGrid items={items} highlightId={null} eagerPosters={2} />
      </CartProvider>,
    );
    const imgs = [...html.matchAll(/<img ([^>]*)>/g)].map((m) => m[1]);
    expect(imgs.map((i) => i.match(/loading="(\w+)"/)![1])).toEqual(["eager", "eager", "lazy"]);
    for (const img of imgs) {
      expect(img).toContain(`src="${poster}"`);
      expect(img).toContain(
        "/media/products/p1/affiche-224.webp 224w, /media/products/p1/affiche-288.webp 288w, /media/products/p1/affiche-360.webp 360w, /media/products/p1/affiche-540.webp 540w, /media/products/p1/affiche-750.webp 750w, /media/products/p1/affiche-960.webp 960w",
      );
      expect(img).toContain('alt="Affiche Formule Duo');
    }
  });
});
