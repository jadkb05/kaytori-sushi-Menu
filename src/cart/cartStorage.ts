/**
 * Panier commun à /menu et /formules, deux pages HTML distinctes : gardé dans sessionStorage, donc
 * conservé d'une page à l'autre et après une actualisation, dans le même onglet seulement. Onglet
 * fermé = panier oublié. Stockage inaccessible (données bloquées) : panier en mémoire, comme avant.
 */
import type { MenuSnapshot } from "../data/menuSource";
import type { CartLine } from "./buildOrderMessage";

export const CART_STORAGE_KEY = "kaytori-cart-v1";

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? (window.sessionStorage ?? null) : null;
  } catch {
    return null;
  }
}

function isCartLine(value: unknown): value is CartLine {
  const l = value as CartLine | null;
  return (
    typeof l === "object" && l !== null &&
    typeof l.id === "string" && l.id !== "" &&
    typeof l.name === "string" &&
    Number.isFinite(l.unitPriceDh) && l.unitPriceDh >= 0 &&
    Number.isInteger(l.quantity) && l.quantity > 0
  );
}

/** Plat toujours au menu, à un prix encore affiché : une ligne d'avant une mise à jour du menu est écartée. */
function isStillOnMenu(line: CartLine, menu: MenuSnapshot): boolean {
  const dish = menu.items.find((it) => it.id === line.id.split(":")[0]);
  if (!dish) return false;
  const prices = dish.variants?.length ? dish.variants.map((v) => v.priceMAD) : [dish.priceMAD];
  return prices.some((p) => Number.parseFloat(p) === line.unitPriceDh);
}

export function readCart(menu: MenuSnapshot | null): CartLine[] {
  try {
    const lines: unknown = JSON.parse(storage()?.getItem(CART_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(lines)) return [];
    return lines.filter(isCartLine).filter((l) => !menu || isStillOnMenu(l, menu));
  } catch {
    return [];
  }
}

export function writeCart(lines: readonly CartLine[]): void {
  try {
    if (lines.length === 0) storage()?.removeItem(CART_STORAGE_KEY);
    else storage()?.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // stockage plein ou bloqué : le panier reste en mémoire
  }
}

/** Panier retrouvé, complété des plats ajoutés pendant le chargement de la page. */
export function mergeCarts(saved: readonly CartLine[], added: readonly CartLine[]): CartLine[] {
  const merged = saved.map((l) => ({ ...l, quantity: l.quantity + (added.find((a) => a.id === l.id)?.quantity ?? 0) }));
  return [...merged, ...added.filter((a) => !saved.some((l) => l.id === a.id))];
}
