/** QR code de la carte, en SVG (utilisé par scripts/generate-carte-assets.ts et les tests, jamais envoyé au téléphone). */
import qrcode from "qrcode-generator";

/** Zone blanche réglementaire : 4 modules. */
const QUIET = 4;
/** Côté, en modules, du carré blanc réservé au logo. */
const LOGO = 9;

/**
 * Correction d'erreur H (30 %) : le logo central masque moins de 7 % des modules. `logo` : URL de données, ou
 * null pour un code sans logo. Encre : vert profond Kaytôri sur blanc (contraste 15:1).
 */
export function qrSvg(url: string, logo: string | null): string {
  const qr = qrcode(0, "H");
  qr.addData(url, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  const from = (n - LOGO) / 2;
  const inLogo = (i: number) => logo !== null && i >= from && i < from + LOGO;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!qr.isDark(y, x) || (inLogo(x) && inLogo(y))) continue;
      let w = 1;
      while (x + w < n && qr.isDark(y, x + w) && !(inLogo(x + w) && inLogo(y))) w++;
      d += `M${x + QUIET} ${y + QUIET}h${w}v1h-${w}z`;
      x += w - 1;
    }
  }
  const size = n + 2 * QUIET;
  const c = size / 2;
  const r = (LOGO - 1.4) / 2;
  const image = logo === null ? "" : `<clipPath id="rond"><circle cx="${c}" cy="${c}" r="${r}"/></clipPath><image href="${logo}" x="${c - r}" y="${c - r}" width="${2 * r}" height="${2 * r}" clip-path="url(#rond)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 24}" height="${size * 24}" role="img"><title>${url}</title><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#003024" shape-rendering="crispEdges" d="${d}"/>${image}</svg>\n`;
}
