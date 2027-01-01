/** Liens et images de la carte NFC (/carte). Coordonnées : src/config/site.ts. */
import { MENU_PATH } from "../home/homeContent";

/** Adresse définitive, écrite sur les cartes NFC et dans le QR code : ne jamais la changer. */
export const CARTE_URL = "https://www.kaytori.com/carte";

export const VCARD_PATH = "/carte/kaytori-sushi.vcf";
export const QR_SVG_PATH = "/carte/kaytori-qr.svg";
export const QR_PNG_PATH = "/carte/kaytori-qr.png";

/**
 * « Commander » : le menu, ouvert directement sur les premiers plats à ajouter au panier (ancre de section existante).
 * « Voir le menu » ouvre la même page depuis le haut. La commande part du panier, comme partout sur le site.
 */
export const ORDER_PATH = `${MENU_PATH}#menu-cat-starters`;

/** Plateau détouré, généré par scripts/generate-carte-decor.py. */
export const PLATTER = {
  src: "/carte/plateau-800.webp",
  srcSet: [480, 800, 1180].map((w) => `/carte/plateau-${w}.webp ${w}w`).join(", "),
  width: 1180,
  height: 595,
};
