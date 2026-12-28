/** Répartition du menu entre /menu et /formules : rien de perdu, rien en double, rien de modifié. */
import { describe, expect, it } from "vitest";
import { menuForPage, pageOfItem } from "../src/data/menuPages";
import { getMenu } from "../src/data/menuSource";
import { withNewYearBoxes } from "../src/data/newYearBoxes";
import { PRODUCTION_MENU, PRODUCTION_MENU_DATA as data } from "../src/data/productionMenu";
import { FORMULES_HASH } from "../src/home/legacyMenuHash";
import { formulesAnchors } from "../src/menu/menuDeepLinks";

const full = PRODUCTION_MENU;
const menu = menuForPage(full, "menu");
const formules = menuForPage(full, "formules");

describe("répartition des 274 produits", () => {
  it("menu publié = ces produits, plus la collection New Year Box quand elle est active", () => {
    expect(getMenu()).toEqual(withNewYearBoxes(full));
  });

  it("254 plats sur /menu, 20 formules sur /formules : mêmes objets, chacun une seule fois, dans l'ordre", () => {
    expect([menu.items.length, formules.items.length]).toEqual([254, 20]);
    const all = [...formules.items, ...menu.items];
    expect(all).toHaveLength(data.products.length);
    // toBe : ni copie ni modification (nom, prix, description, photo, variantes).
    full.items.forEach((it, i) => expect(all[i]).toBe(it));
    expect(new Set(all.map((it) => it.id)).size).toBe(all.length);
  });

  it("/menu commence par Starters, puis les 36 catégories dans leur ordre, sans formule", () => {
    const expected = data.categories.filter((c) => c.id !== "formules-promos").sort((a, b) => a.sort_order - b.sort_order).map((c) => c.name);
    expect(menu.categories).toEqual(expected);
    expect(menu.categories.slice(0, 4)).toEqual(["Starters", "Nems & Gyoza & Rouleaux de printemps", "Sushi Fusion", "Yakitori"]);
    expect(menu.categories).toHaveLength(36);
    expect(menu.items.some((it) => it.formuleSectionId)).toBe(false);
  });

  it("/formules : exactement les trois sections, par identifiant, dans l'ordre demandé", () => {
    expect(formules.categories).toEqual(["Formules Solo - Duo - Family", "Formules Midi", "Box Promotion"]);
    expect([...new Set(formules.items.map((it) => it.formuleSectionId))]).toEqual(["formules-solo-duo-family", "formule-midi", "promo"]);
    const bySection = (id: string) => formules.items.filter((it) => it.formuleSectionId === id).length;
    expect([bySection("formules-solo-duo-family"), bySection("formule-midi"), bySection("promo")]).toEqual([5, 5, 10]);
  });

  it("sections renommées ou réordonnées : la répartition suit l'identifiant", () => {
    const renamed = {
      ...full,
      categories: [...full.categories].reverse(),
      formuleSectionNames: undefined,
      items: full.items.map((it) => (it.formuleSectionId ? { ...it, category: `Nouveau ${it.formuleSectionId}` } : it)),
    };
    expect(renamed.items.filter((it) => pageOfItem(it, renamed) === "formules").map((it) => it.id)).toEqual(formules.items.map((it) => it.id));
  });

  it("anciens liens de l'accueil : la règle écrite en dur suit les ancres réelles de /formules", () => {
    for (const a of formulesAnchors(full).filter((a) => !a.startsWith("plat-"))) expect(FORMULES_HASH.test(a), a).toBe(true);
    expect(FORMULES_HASH.test("menu-cat-starters")).toBe(false);
  });
});
