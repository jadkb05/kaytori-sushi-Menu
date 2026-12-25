/**
 * Cadres des cartes formules : même ratio extérieur pour toutes les sections ;
 * affiches en object-contain (pas de recadrage).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CartProvider } from "../src/cart/CartContext";
import { FORMULE_CARD_FRAME, FORMULES_PROMOS_ITEMS, FORMULES_PROMOS_OLD_PRICE_MAD } from "../src/data/formulesPromos";
import { FormulesGrid } from "../src/menu/FormulesGrid";
import type { YumloMenuItem } from "../src/data/yumloMenu";

const duo = FORMULES_PROMOS_ITEMS.find((it) => it.id === "formule-duo")!;
const zen = FORMULES_PROMOS_ITEMS.find((it) => it.id === "formule-zen-box")!;
/** Affiche Midi simulée (ratio différent) : même cadre que Duo. */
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
      <FormulesGrid items={items} highlightId={null} />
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

describe("FormulesGrid : cadre unique", () => {
  it("expose le même ratio de cadre que Solo/Duo/Family pour Duo, Midi et Promo", () => {
    expect(FORMULE_CARD_FRAME).toEqual({ width: 909, height: 1024 });
    const html = renderGrid([duo, midi, zen]);
    const frames = [...html.matchAll(/aspect-\[909\/1024\]/g)];
    expect(frames).toHaveLength(3);
    expect(html).toContain("object-contain");
    expect(html).not.toMatch(/object-cover/);
  });

  it("deux cartes par ligne à toutes les largeurs, sans carrousel ; bouton d'ajout conservé", () => {
    const html = renderGrid([duo, midi]);
    expect(html).toContain('aria-label="Ajouter Formule Duo au panier"');
    const list = html.match(/<ul class="([^"]*)"/)![1];
    expect(list).toMatch(/(^| )grid( |$)/);
    expect(list.match(/\S*grid-cols-\S+/g)).toEqual(["grid-cols-2"]);
    expect(html).not.toMatch(/carrousel|overflow-x-auto/);
  });

  it("nom et prix hors écran mais dans le HTML ; ancien prix barré seulement s'il existe dans les données", () => {
    const html = renderGrid([duo, zen]).replace(/<!-- -->/g, "");
    const [duoCard, zenCard] = html.split('<li id="plat-').slice(1);
    expect(duoCard).toMatch(/<h3 class="sr-only">Formule Duo<\/h3>/);
    expect(duoCard).toContain(">279 DH</span>");
    expect(duoCard).not.toContain("<s>");
    expect(zenCard).toContain(">109 DH</span>");
    expect(FORMULES_PROMOS_OLD_PRICE_MAD[zen.id]).toBe("134.00");
    expect(zenCard).toContain("<s>134</s>");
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
        <FormulesGrid items={items} highlightId={null} eagerPosters={2} />
      </CartProvider>,
    );
    const imgs = [...html.matchAll(/<img ([^>]*)>/g)].map((m) => m[1]);
    expect(imgs.map((i) => i.match(/loading="(\w+)"/)![1])).toEqual(["eager", "eager", "lazy"]);
    for (const img of imgs) {
      expect(img).toContain(`src="${poster}"`);
      expect(img).toContain(
        "/media/products/p1/affiche-360.webp 360w, /media/products/p1/affiche-540.webp 540w, /media/products/p1/affiche-750.webp 750w, /media/products/p1/affiche-960.webp 960w",
      );
      expect(img).toContain('alt="Affiche Formule Duo');
    }
  });
});
