/** Liens et images de la carte NFC (/carte). Coordonnées : src/config/site.ts. */
import { MENU_PATH } from "../home/homeContent";

/** Adresse définitive, écrite sur les cartes NFC et dans le QR code : ne jamais la changer. */
export const CARTE_URL = "https://www.kaytori.com/carte";

export const VCARD_PATH = "/carte/kaytori-sushi.vcf";
export const QR_SVG_PATH = "/carte/kaytori-qr.svg";
export const QR_PNG_PATH = "/carte/kaytori-qr.png";

/** « Voir le menu » : menu complet en PDF, lien fourni par le client. Le fichier doit rester partagé « Tous les utilisateurs disposant du lien ». */
export const MENU_PDF_URL = "https://drive.google.com/file/d/1GHjye7CGhn428AJlyGTgFg9v9QgeT7rw/view";

/** « Avis Google » : ouvre directement le dépôt d'un avis sur la fiche du restaurant (lien fourni par le client). */
export const REVIEW_URL = "https://g.page/r/Cbf_Bl6hY2rUEBM/review";

/**
 * Disposition des boutons, à choisir par le client : « a » tous les boutons en colonne ; « b » deux grands boutons, puis
 * une grille de deux colonnes. Se choisit au build : VITE_CARTE_BOUTONS=a npm run build.
 */
export const BUTTONS: "a" | "b" = import.meta.env.VITE_CARTE_BOUTONS === "a" ? "a" : "b";

/**
 * « Commander » : le menu, ouvert directement sur les premiers plats à ajouter au panier (ancre de section existante).
 * La commande part du panier, comme partout sur le site.
 */
export const ORDER_PATH = `${MENU_PATH}#menu-cat-starters`;

/** Plateau détouré, généré par scripts/generate-carte-decor.py. */
export const PLATTER = {
  src: "/carte/plateau-800.webp",
  srcSet: [480, 800, 1180].map((w) => `/carte/plateau-${w}.webp ${w}w`).join(", "),
  width: 1180,
  height: 595,
};
