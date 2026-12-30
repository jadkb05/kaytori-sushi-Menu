/**
 * Tracés de l'ouverture de /carte (src/carte/introArt.ts) : ensō au pinceau, « Kaytôri Sushi » et « CASABLANCA »
 * vectorisés depuis les polices du site : l'ouverture ne dépend d'aucun chargement de police.
 * Usage ponctuel : npm i --no-save fontkit && node scripts/generate-carte-intro.mjs
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const fontkit = await import(process.env.FONTKIT ?? "fontkit");
const root = new URL("../", import.meta.url);
const fmt = (v) => (Math.abs(v) < 0.05 ? "0" : v.toFixed(1).replace(/\.0$/, "").replace(/^(-?)0\./, "$1."));

/** Un chemin par lettre, ligne de base à y = 0 ; crénage de la police compris. */
function word(file, wght, text, size, tracking) {
  const font = fontkit.openSync(fileURLToPath(new URL(`src/fonts/${file}`, root))).getVariation({ wght });
  const k = size / font.unitsPerEm;
  const { glyphs, positions } = font.layout(text);
  let x = 0;
  const letters = [];
  glyphs.forEach((glyph, i) => {
    const letter = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "z" };
    const d = glyph.path.commands.map(({ command, args }) =>
      letter[command] + args.map((v, j) => fmt(j % 2 ? -v * k : v * k + x)).join(" ")).join("");
    if (d) letters.push(d);
    x += positions[i].xAdvance * k + tracking;
  });
  return { width: Number((x - tracking).toFixed(1)), letters };
}

/** Anneau de 200 × 200 : attaque pleine, corps qui s'affine, fin sèche en quelques poils. Sens horaire. */
function enso() {
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const start = 128, sweep = 338, n = 44;
  const at = (deg, r) => `${fmt(100 + r * Math.cos((deg * Math.PI) / 180))} ${fmt(100 + r * Math.sin((deg * Math.PI) / 180))}`;
  const outer = [], inner = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const attack = Math.min(1, (t / 0.05) ** 0.5);
    const tail = t < 0.86 ? 1 : ((1 - t) / 0.14) ** 0.7;
    const width = attack * tail * (5.4 - 3.9 * t ** 0.8 + 0.5 * Math.sin(9 * t) + 0.22 * noise());
    const r = 77.5 - 2.4 * t + 0.5 * Math.sin(5.2 * t);
    outer.push(at(start + sweep * t, r + width * 0.56));
    inner.unshift(at(start + sweep * t, r - width * 0.44));
  }
  /** Poils : rayon, début et fin (part du tour), épaisseur. */
  const hairs = [[79.6, 0.1, 0.93, 0.7], [78.4, 0.52, 1, 0.8], [76.4, 0.6, 0.985, 0.6], [73.4, 0.34, 0.955, 0.55], [72.2, 0.05, 0.42, 0.45]].map(([r, a, b, width]) => ({
    d: `M${at(start + sweep * a, r)}A${r} ${r} 0 ${(b - a) * sweep > 180 ? 1 : 0} 1 ${at(start + sweep * b, r - 1.6 * (b - a))}`,
    width,
  }));
  return { start, body: `M${[...outer, ...inner].join("L")}z`, hairs };
}

const city = word("outfit-latin.woff2", 500, "CASABLANCA", 11, 3.6);
const out = `/** Généré par scripts/generate-carte-intro.mjs : ne pas modifier à la main. */
export const NAME = ${JSON.stringify(word("playfair-display-latin.woff2", 500, "Kaytôri Sushi", 38, -0.2), null, 1)};
export const CITY = ${JSON.stringify({ width: city.width, path: city.letters.join("") })};
export const ENSO = ${JSON.stringify(enso(), null, 1)};
`;
writeFileSync(new URL("src/carte/introArt.ts", root), out);
console.log(`introArt.ts : ${(out.length / 1024).toFixed(1)} Ko`);
