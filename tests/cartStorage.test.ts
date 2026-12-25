/** Panier commun à /menu et /formules : enregistrement, relecture, données douteuses, stockage bloqué. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CART_STORAGE_KEY, mergeCarts, readCart, writeCart } from "../src/cart/cartStorage";
import { getMenu } from "../src/data/menuSource";

const menu = getMenu();
const starter = menu.items.find((it) => it.category === "Starters" && !it.variants?.length)!;
const gyoza = menu.items.find((it) => it.name === "Gyoza")!;
const plat = { id: starter.id, name: starter.name, unitPriceDh: Number(starter.priceMAD), quantity: 2 };
const variante = { id: `${gyoza.id}:${gyoza.variants![0].id}`, name: "Gyoza — choix", unitPriceDh: Number(gyoza.variants![0].priceMAD), quantity: 1 };
const duo2 = { id: "f1f534eefe:plat=sate", name: "Formule Duo 2 — Plat : Saté", unitPriceDh: 239, quantity: 1 };

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("cartStorage", () => {
  it("plat, variante et formule à option : relus à l'identique ; panier vidé = rien de gardé", () => {
    writeCart([plat, variante, duo2]);
    expect(readCart(menu)).toEqual([plat, variante, duo2]);
    writeCart([]);
    expect(store.size).toBe(0);
    expect(readCart(menu)).toEqual([]);
  });

  it("lignes écartées : plat retiré du menu, prix changé, quantité ou forme invalide", () => {
    const bad = [
      { ...plat, id: "plat-disparu" }, { ...plat, unitPriceDh: 1 }, { ...plat, quantity: 0 }, { ...plat, quantity: 1.5 },
      { ...plat, unitPriceDh: null }, null, "x", { id: plat.id },
    ];
    store.set(CART_STORAGE_KEY, JSON.stringify([...bad, duo2]));
    expect(readCart(menu)).toEqual([duo2]);
    for (const raw of ["{", '{"a":1}', "null"]) {
      store.set(CART_STORAGE_KEY, raw);
      expect(readCart(menu)).toEqual([]);
    }
  });

  it("stockage bloqué : panier en mémoire, aucune erreur", () => {
    vi.stubGlobal("window", { get sessionStorage(): Storage { throw new Error("SecurityError"); } });
    expect(() => writeCart([plat])).not.toThrow();
    expect(readCart(menu)).toEqual([]);
  });

  it("plats ajoutés pendant le chargement : additionnés au panier retrouvé", () => {
    expect(mergeCarts([plat, duo2], [{ ...plat, quantity: 1 }, variante])).toEqual([{ ...plat, quantity: 3 }, duo2, variante]);
    expect(mergeCarts([], [plat])).toEqual([plat]);
  });
});
