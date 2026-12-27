import { SITE } from "../config/site";
import { YUMLO_MENU } from "../data/yumloMenu";
import { paymentMethod, type CheckoutDetails } from "./checkout";
import { formatDhAmount } from "./formatDh";

/** Catégorie de chaque plat, par id de plat. */
export type CategoryLookup = ReadonlyMap<string, string>;

/** Repli : catégories du menu statique (yumloMenu.ts). */
const STATIC_CATEGORY_BY_DISH_ID: CategoryLookup = new Map(
  YUMLO_MENU.map((it) => [it.id, it.category]),
);

/** Table id → catégorie du menu réellement chargé (statique ou Supabase). */
export function categoryLookupFromMenu(items: readonly { id: string; category: string }[]): CategoryLookup {
  return new Map(items.map((it) => [it.id, it.category]));
}

function baseDishId(cartLineId: string): string {
  const sep = cartLineId.indexOf(":");
  return sep >= 0 ? cartLineId.slice(0, sep) : cartLineId;
}

/** id panier = id plat ou `platId:variantId` — catégorie du menu chargé, sinon du menu statique. */
function categoryForCartLineId(cartLineId: string, categories?: CategoryLookup): string | undefined {
  const id = baseDishId(cartLineId);
  return categories?.get(id) ?? STATIC_CATEGORY_BY_DISH_ID.get(id);
}

export type CartLine = {
  id: string;
  name: string;
  /** Prix unitaire en DH (nombre). */
  unitPriceDh: number;
  quantity: number;
};

export function lineSubtotalDh(line: CartLine): number {
  return line.unitPriceDh * line.quantity;
}

/** Bloc client : mode et paiement, nom et téléphone, adresse et quartier (livraison), position GPS si donnée. */
function clientBlock(c: CheckoutDetails): string[] {
  const join = (parts: (string | undefined)[], separator: string) => parts.filter(Boolean).join(separator);
  const place = join([c.address, c.neighborhood?.replace(/\s*\/\s*/g, " - ")], " -\n ");
  return [
    "👉Client :",
    `•${join([c.mode === "pickup" ? "À emporter" : "Livraison", c.payment && paymentMethod(c.payment).label], " - ")}`,
    `•${join([c.fullName, c.phone], " : ")}`,
    ...(c.mode === "delivery" && place ? [`•${place}`] : []),
    ...(c.mode === "delivery" && c.locationUrl ? [`•Localisation : ${c.locationUrl}`] : []),
    "",
  ];
}

/**
 * Message WhatsApp de la commande, au format demandé par le restaurant. Seule la SOURCE de la catégorie est
 * paramétrable (`categories` : menu chargé). Sans `checkout`, le bloc client est absent.
 */
export function buildWhatsappOrderMessage(
  lines: CartLine[],
  totalDh: number,
  categories?: CategoryLookup,
  checkout?: CheckoutDetails,
): string {
  const detail = lines.map((l) => {
    const cat = categoryForCartLineId(l.id, categories);
    return `•${l.quantity}× ${cat ? `[${cat}] ` : ""}${l.name} : ${formatDhAmount(lineSubtotalDh(l))} DH`;
  });

  return [
    `Bonjour ${SITE.nameAccent},`,
    "",
    ...(checkout ? clientBlock(checkout) : []),
    "👉Commande :",
    ...detail,
    "━".repeat(8),
    `Total : ${formatDhAmount(totalDh)} DH`,
  ].join("\n");
}
