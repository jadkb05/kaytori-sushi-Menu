/**
 * Fichiers de /carte calculés depuis src/config/site.ts : fiche contact, QR code (SVG et PNG), image de partage.
 *   npm run carte:assets     # nécessite Chrome (variable CHROME) ; après generate-carte-images.py
 * À relancer après un changement de coordonnées ; tests/carte.test.tsx signale un fichier périmé.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARTE_URL, QR_PNG_PATH, QR_SVG_PATH, VCARD_PATH } from "../src/carte/carteContent";
import { qrSvg } from "../src/carte/qr";
import { buildVcard } from "../src/carte/vcard";

const root = new URL("../", import.meta.url).pathname;
const pub = (p: string) => join(root, "public", p);
const data = (p: string, type: string) => `data:${type};base64,${readFileSync(join(root, p)).toString("base64")}`;

writeFileSync(pub(VCARD_PATH), buildVcard(readFileSync(pub("/carte/contact-logo.jpg")).toString("base64")));

const svg = qrSvg(CARTE_URL, data("public/kaytori-logo-2026-180.png", "image/png"));
writeFileSync(pub(QR_SVG_PATH), svg);

const tmp = mkdtempSync(join(tmpdir(), "carte-"));
function capture(html: string, width: number, height: number, out: string) {
  const page = join(tmp, "page.html");
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}</style>${html}`);
  execFileSync(process.env.CHROME ?? "google-chrome", [
    "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=1", `--user-data-dir=${join(tmp, "profil")}`,
    `--window-size=${width},${height}`, "--virtual-time-budget=2000", `--screenshot=${out}`, `file://${page}`,
  ], { stdio: "ignore", timeout: 40_000 });
}

capture(svg.replace(/width="\d+" height="\d+" role/, 'width="2050" height="2050" style="display:block" role'), 2050, 2050, pub(QR_PNG_PATH));

const png = join(tmp, "og.png");
capture(`
<style>
  @font-face { font-family: P; src: url(${data("src/fonts/playfair-display-latin.woff2", "font/woff2")}); font-weight: 500 700 }
  @font-face { font-family: O; src: url(${data("src/fonts/outfit-latin.woff2", "font/woff2")}); font-weight: 300 700 }
  main { width: 1200px; height: 630px; display: grid; grid-template-columns: 520px 1fr; background: #FCF9F2; color: #003024 }
  div { padding: 0 0 0 64px; align-self: center }
  h1 { margin: 34px 0 0; font: 600 68px/1.08 P } p { margin: 22px 0 0; font: 400 32px/1.3 O }
  i { display: block; width: 72px; height: 3px; margin-top: 34px; background: #D4AF37 }
  figure { margin: 28px 28px 28px 0; border-radius: 34px; background: url(${data("public/accueil/hero-sushi.png", "image/png")}) 36% 50% / cover }
</style>
<main><div><img src="${data("public/kaytori-logo-2026.webp", "image/webp")}" width="132" height="132"><h1>Kaytôri<br>Sushi</h1><p>Sushi, Wok &amp; Thaï<br>Casablanca</p><i></i></div><figure></figure></main>`, 1200, 630, png);
execFileSync("python3", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], quality=84, optimize=True, progressive=True)", png, pub("/og/kaytori-carte-1200x630.jpg")]);
rmSync(tmp, { recursive: true, force: true });
console.log("Écrits : fiche contact, QR code SVG et PNG, image de partage.");
