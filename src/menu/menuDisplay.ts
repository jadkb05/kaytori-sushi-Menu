/**
 * Helpers d'affichage du menu digital.
 * Lecture seule : aucune donnée de src/data/ n'est modifiée ici.
 */
import { CLIENT_DISH_IMAGES, CUSTOM_DISH_IMAGES } from "../data/dishImages";
import { STARTER_IMAGE_URL_BY_ID } from "../data/startersYakamon";
import { ZIP_ORDER_DISH_IMAGES } from "../data/zipOrderDishImages";
import type { YumloMenuItem } from "../data/yumloMenu";
import { mediaImageUrl } from "../lib/media";

export function formatPriceDH(priceMAD: string) {
  const parts = priceMAD.split(".");
  const int = parts[0] ?? "0";
  let dec = parts[1] ?? "00";
  if (dec.length === 1) dec = `${dec}0`;
  if (dec.length > 2) dec = dec.slice(0, 2);
  return `${int},${dec}`;
}

function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function categoryAnchorId(c: string) {
  return (
    "menu-cat-" +
    norm(c)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );
}

/**
 * Nombre de pièces affiché après le titre de certaines catégories (comme le menu PDF client).
 * Affichage uniquement : le nom réel de la catégorie (données, Supabase, ancres, WhatsApp) ne change pas.
 */
const CATEGORY_PIECES: ReadonlyMap<string, string> = new Map([
  ["Yakitori", "2 pcs"],
  ["Sashimi", "4 pcs"],
  ["Carpaccio", "8 pcs"],
  ["Tataki", "5 pcs"],
  ["Okinawa", "4 pcs"],
  ["Tacos", "2 pcs"],
  ["Crispy Rice", "2 pcs"],
  ["Gunkan", "2 pcs"],
  ["Nigiri", "2 pcs"],
  ["Temakis", "1 pc"],
  ["Maki", "6 pcs"],
  ["Futomaki", "5 pcs"],
  ["California Roll", "4 pcs"],
  ["Special Roll", "4 pcs"],
  ["Aromaki", "6 pcs"],
  ["Slim Roll", "4 pcs"],
  ["Spring Roll", "5 pcs"],
  ["Blossom", "4 pcs"],
  ["Premium", "4 pcs"],
  ["Makito Fry", "6 pcs"],
  ["Crispy Roll", "6 pcs"],
  ["Crunchy Roll", "6 pcs"],
]);

/** Titre affiché d'une catégorie : « Nigiri (2 pcs) », ou le nom seul si aucune quantité n'est prévue. */
export function categoryDisplayTitle(category: string): string {
  const pieces = CATEGORY_PIECES.get(category);
  return pieces ? `${category} (${pieces})` : category;
}

/** Sous-titre de section formules : null si absent ou vide (aucun nœud à rendre). */
export function formuleSectionSubtitle(
  descriptions: Readonly<Record<string, string>> | undefined,
  category: string,
): string | null {
  const raw = descriptions?.[category];
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * Préfixes courts répétés par les plats de certaines catégories de deux mots
 * (« California Classic » dans California Roll → « Classic »). Clé : nom réel de la catégorie.
 * Essayés dans l'ordre : le plus long d'abord (« Crunchy Fry Eby Fry » → « Eby Fry »).
 */
const CATEGORY_SHORT_PREFIXES: ReadonlyMap<string, readonly string[]> = new Map([
  ["Poké Bowl", ["Poké"]],
  ["California Roll", ["California"]],
  ["Special Roll", ["Special"]],
  ["Makito Fry", ["Makito"]],
  ["Crispy Roll", ["Crispy"]],
  ["Crunchy Roll", ["Crunchy Fry", "Crunchy"]],
]);

/**
 * Nom affiché d'un plat sous le titre de sa catégorie : le préfixe répétant la catégorie est retiré
 * (« Tartare Saumon Avocat » dans Tartare → « Saumon Avocat »).
 * Affichage uniquement : le nom réel (données, Supabase, panier, WhatsApp) ne change pas.
 *
 * Règle stricte : la catégorie exacte (casse et accents compris), ou son singulier sans « s » final
 * (« Soupe Royale » dans Soupes → « Royale »), suivie d'un espace. Le nom reste intact s'il ne
 * commence pas ainsi, s'il est égal à la catégorie, ou si le reste ne serait plus parlant :
 * quantité seule (« Sashimi (4 pcs) ») ou lettre seule (« Bento A » dans Bentos).
 * Certaines catégories de deux mots ont en plus un préfixe court (CATEGORY_SHORT_PREFIXES).
 */
export function getDisplayProductName(product: { name: string }, category: string): string {
  const { name } = product;
  if (category === "") return name;
  const singular = category.endsWith("s") ? category.slice(0, -1) : null;
  const shortPrefixes = CATEGORY_SHORT_PREFIXES.get(category) ?? [];
  const prefix = [category, singular, ...shortPrefixes].find(
    (p) => p && name.startsWith(p) && /^\s/.test(name.slice(p.length)),
  );
  if (!prefix) return name;
  const shortName = name.slice(prefix.length).trim();
  const withoutQuantity = shortName.replace(/\([^)]*\)/g, "").replace(/\b\d+\s*pcs?\b/gi, "");
  return /\p{L}{2}/u.test(withoutQuantity) ? shortName : name;
}

/** Catégories dont les plats portent souvent le seul nom de la garniture (« Saumon ») → type de plat. */
const DISH_TYPE_BY_CATEGORY: ReadonlyMap<string, string> = new Map([
  ["Yakitori", "Yakitori"],
  ["Salades", "Salade"],
  ["Chirashi", "Chirashi"],
  ["Tataki", "Tataki"],
  ["Tacos", "Tacos"],
  ["Crispy Rice", "Crispy Rice"],
  ["Gunkan", "Gunkan"],
  ["Nigiri", "Nigiri"],
  ["Temakis", "Temaki"],
]);

/**
 * Texte alternatif de la photo d'un plat : son nom, précédé du type de plat quand le nom seul est ambigu
 * (« Saumon » dans Nigiri → « Nigiri Saumon »). Seulement des mots du menu. Le nom affiché, le panier et
 * WhatsApp ne changent pas.
 */
export function dishPhotoAlt(item: { name: string; category: string }): string {
  const type = DISH_TYPE_BY_CATEGORY.get(item.category);
  return type && !norm(item.name).includes(norm(type)) ? `${type} ${item.name}` : item.name;
}

/**
 * Image affichée d'un plat. `item.image` est prioritaire : c'est la photo de production
 * (products.image_url, src/data/menu.json). Dans le menu de référence, `image` est identique à
 * l'entrée des tables ci-dessous pour chaque plat (vérifié par le test de référence).
 * Les tables ne servent plus que de repli si un plat n'a pas d'image.
 */
export function dishImage(item: YumloMenuItem) {
  return (
    (item.image || undefined) ??
    STARTER_IMAGE_URL_BY_ID[item.id] ??
    CLIENT_DISH_IMAGES[item.id] ??
    CUSTOM_DISH_IMAGES[item.id] ??
    ZIP_ORDER_DISH_IMAGES[item.id] ??
    item.image
  );
}

/**
 * Largeur de la grande vignette d'une photo /media/ : 96 px affichés × 3 (iPhone) = 288 px, sans marge perdue.
 * 224 px couvre les écrans 2x jusqu'à 112 px affichés.
 */
const MEDIA_THUMB_LARGE_WIDTH = 288;

/**
 * Vignettes WebP légères (scripts/generate-menu-thumbs.py) pour une image d'origine de
 * /menu-hd-*\/ ou /starters-hd/ : 224 px et 336 px pour un affichage en 84–112 px.
 * Photo de /media/ : 224 px et 288 px pré-générées (scripts/build-static-menu.py).
 * null pour toute autre image : on garde alors l'original.
 */
export function dishThumbs(src: string): { small: string; large: string; srcSet: string } | null {
  const small = mediaImageUrl(src, 224);
  const large = mediaImageUrl(src, MEDIA_THUMB_LARGE_WIDTH);
  if (small && large) return { small, large, srcSet: `${small} 224w, ${large} ${MEDIA_THUMB_LARGE_WIDTH}w` };
  const m = src.match(/^\/((?:menu-hd-[^/]+)|starters-hd)\/([^/]+)\.(?:png|jpe?g|webp)$/i);
  if (!m) return null;
  const base = `/menu-thumbs/${m[1]}/${m[2]}`;
  return { small: `${base}-224.webp`, large: `${base}-336.webp`, srcSet: `${base}-224.webp 224w, ${base}-336.webp 336w` };
}

/** Prix le plus bas parmi les variantes (affichage « dès X DH ») ; prix du plat sinon. */
export function lowestPriceMAD(item: YumloMenuItem): string {
  if (!item.variants || item.variants.length === 0) return item.priceMAD;
  let best = item.variants[0].priceMAD;
  for (const v of item.variants) {
    if (Number.parseFloat(v.priceMAD) < Number.parseFloat(best)) best = v.priceMAD;
  }
  return best;
}

/** Icônes emoji par catégorie */
const CATEGORY_ICONS: Record<string, string> = {
  Starters: "🥟",
  "Nems & Gyoza & Rouleaux de printemps": "🥢",
  "Sushi Fusion": "🍕",
  Yakitori: "🍢",
  Soupes: "🍜",
  Salades: "🥗",
  "Poké Bowl": "🥣",
  Tartare: "🐟",
  Chirashi: "🍱",
  Sashimi: "🍣",
  Carpaccio: "🐟",
  Tacos: "🌮",
  "Crispy Rice": "🍙",
  Nigiri: "🍣",
  Maki: "🌯",
  Futomaki: "🌯",
  "California Roll": "🍣",
  "Special Roll": "✨",
  Aromaki: "🍃",
  Blossom: "🌸",
  Premium: "⭐",
  "Makito Fry": "🍤",
  "Crispy Roll": "🔥",
  "Crunchy Roll": "🔥",
  "Wok & Thaï": "🥡",
  Bentos: "🍱",
  "Plats Thaï": "🍛",
  Assortiments: "🎁",
  Desserts: "🍰",
  Jus: "🍹",
  Boissons: "🥤",
};

export function categoryIcon(c: string): string {
  if (CATEGORY_ICONS[c]) return CATEGORY_ICONS[c];
  for (const k in CATEGORY_ICONS) {
    if (c.toLowerCase().includes(k.toLowerCase())) return CATEGORY_ICONS[k];
  }
  return "🍣";
}
