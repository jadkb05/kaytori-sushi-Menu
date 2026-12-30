/** Liens et images de la carte NFC (/carte). Coordonnées et horaires : src/config/site.ts. */
import { EXCEPTIONAL_HOURS } from "../config/exceptionalHours";
import { SITE } from "../config/site";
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

const srcSet = (name: string, widths: number[]) => widths.map((w) => `/carte/${name}-${w}.webp ${w}w`).join(", ");

/** Images générées par scripts/generate-carte-images.py. */
export const PHOTOS = {
  hero: { src: "/carte/hero-800.webp", srcSet: srcSet("hero", [480, 800, 1040, 1290]), width: 1290, height: 829 },
  lieu: { src: "/carte/lieu-400.webp", srcSet: srcSet("lieu", [260, 400, 640]), width: 640, height: 400 },
  box: { src: "/carte/box-224.webp", srcSet: srcSet("box", [112, 224, 336]), width: 336, height: 280 },
};

export const schedule = buildSchedule(SITE.hours, EXCEPTIONAL_HOURS);
