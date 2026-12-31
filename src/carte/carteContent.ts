/** Liens et images de la carte NFC (/carte). Coordonnées et horaires : src/config/site.ts. */
import { EXCEPTIONAL_HOURS } from "../config/exceptionalHours";
import { SITE } from "../config/site";
import { MENU_PATH } from "../home/homeContent";
import { buildSchedule } from "./hours";

/** Adresse définitive, écrite sur les cartes NFC et dans le QR code : ne jamais la changer. */
export const CARTE_URL = "https://www.kaytori.com/carte";

/**
 * Lien Google « rédiger un avis » de la fiche du restaurant (même identifiant que SITE.mapsUrl) : ouvre la
 * fenêtre de dépôt d'avis, vérifié le 2026-12-30. SITE.googleReviewsUrl n'ouvre que la liste des avis.
 */
export const REVIEW_URL = "https://g.page/r/Cbf_Bl6hY2rUEBM/review";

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

export const schedule = buildSchedule(SITE.hours, EXCEPTIONAL_HOURS);
