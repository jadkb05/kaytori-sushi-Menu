/** /carte (carte NFC) : horaires aux heures limites, fiche contact, QR code, <head>, isolation des autres pages. */
import { existsSync, readFileSync } from "node:fs";
import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { GLYPH, NAME } from "../src/carte/carteArt";
import { CARTE_URL, ORDER_PATH, PLATTER, REVIEW_URL, schedule } from "../src/carte/carteContent";
import { CASABLANCA_UTC_OFFSET, TIME_ZONE, buildSchedule, parseDays, parseRange, parseWeek, statusAt, type ExceptionalHours } from "../src/carte/hours";
import { INTRO_HEAD_SCRIPT, INTRO_START_SCRIPT } from "../src/carte/intro";
import { qrSvg } from "../src/carte/qr";
import { buildVcard } from "../src/carte/vcard";
import { EXCEPTIONAL_HOURS } from "../src/config/exceptionalHours";
import { SITE, whatsappHref } from "../src/config/site";
import { getMenu } from "../src/data/menuSource";
import { menuForPage } from "../src/data/menuPages";
import { resolveMenuDeepLink } from "../src/menu/menuDeepLinks";
import { renderPages } from "../src/entry-server";
// @ts-expect-error script Node sans types
import { SITEMAP_PAGES } from "../scripts/sitemap.mjs";

const file = (p: string) => new URL(`../${p}`, import.meta.url);
const read = (p: string) => readFileSync(file(p), "utf8");
const template = read("carte/index.html");
const html = renderPages().find((p) => p.file === "carte/index.html")!.html;

/** Instant UTC d'une heure de Casablanca (UTC+0 permanent depuis le 20/09/2026). */
const casa = (iso: string) => new Date(`${iso}Z`);
const say = (iso: string, s = schedule) => {
  const r = statusAt(s, casa(iso));
  return `${r.state}, ${r.detail}`;
};

describe("horaires", () => {
  it.each([
    // 28/12/2026 : lundi.
    ["2026-12-28T11:59:59", "Fermé, ouvre à 12h"],
    ["2026-12-28T12:00:00", "Ouvert, jusqu’à 23h"],
    ["2026-12-28T22:59:59", "Ouvert, jusqu’à 23h"],
    ["2026-12-28T23:00:00", "Fermé, ouvre demain à 12h"],
    ["2026-12-31T23:30:00", "Fermé, ouvre demain à 12h"],
    ["2027-01-01T23:59:59", "Ouvert, jusqu’à minuit"],
    ["2027-01-02T00:00:00", "Fermé, ouvre à 12h"],
    ["2027-01-03T23:59:00", "Ouvert, jusqu’à minuit"],
    ["2027-01-04T00:00:00", "Fermé, ouvre à 12h"],
  ])("%s → %s", (at, expected) => expect(say(at)).toBe(expected));

  it("heure légale de Casablanca : identique à la base des fuseaux sur les 400 prochains jours", () => {
    for (let day = 0; day < 400; day++) {
      const at = new Date(Date.now() + day * 86_400_000);
      const zone = new Intl.DateTimeFormat("en", { timeZone: TIME_ZONE, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")!.value;
      const [, sign = "+", h = "0", m = "0"] = zone.match(/GMT(?:([+-])(\d+):(\d+))?/)!;
      expect(Number(`${sign}1`) * (Number(h) * 60 + Number(m)), at.toISOString()).toBe(CASABLANCA_UTC_OFFSET);
    }
  });

  it("fermeture après minuit : le service de la veille continue, puis se termine", () => {
    const late = buildSchedule([{ days: "Lundi – Dimanche", range: "18h30–02h" }], []);
    expect(say("2026-12-29T01:59:00", late)).toBe("Ouvert, jusqu’à 2h");
    expect(statusAt(late, casa("2026-12-29T01:59:00")).weekday).toBe(0);
    expect(say("2026-12-29T02:00:00", late)).toBe("Fermé, ouvre à 18h30");
  });

  it("fermetures et horaires exceptionnels", () => {
    const ex: ExceptionalHours[] = [
      { from: "2027-01-01", to: "2027-01-02", range: null, label: "Fermeture annuelle" },
      { from: "2027-01-03", to: "2027-01-03", range: "18h–23h", label: "Soir seulement" },
    ];
    const s = buildSchedule(SITE.hours, ex);
    expect(say("2027-01-01T13:00:00", s)).toBe("Fermé, ouvre dimanche à 18h");
    expect(statusAt(s, casa("2027-01-01T13:00:00")).exception).toBe("Fermeture annuelle");
    expect(say("2027-01-03T13:00:00", s)).toBe("Fermé, ouvre à 18h");
    const long = buildSchedule(SITE.hours, [{ from: "2027-01-01", to: "2027-01-31", range: null, label: "Travaux" }]);
    expect(say("2027-01-02T13:00:00", long)).toBe("Fermé, ouvre le 1er février à 12h");
    const always = buildSchedule(SITE.hours, [{ from: "2027-01-01", to: "2028-01-31", range: null, label: "Travaux" }]);
    expect(statusAt(always, casa("2027-01-02T13:00:00")).detail).toBe("");
  });

  it("SITE.hours et exceptionalHours.ts sont lisibles ; une écriture inconnue arrête le build", () => {
    expect(parseWeek(SITE.hours).every(Boolean)).toBe(true);
    for (const e of EXCEPTIONAL_HOURS) {
      expect(e.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.to >= e.from).toBe(true);
    }
    expect(() => parseRange("midi à 23h")).toThrow();
    expect(() => parseRange("25h–26h")).toThrow();
    expect(() => parseDays("Lundi et mardi")).toThrow();
    expect(() => parseWeek([...SITE.hours, SITE.hours[0]])).toThrow();
  });

  it("mêmes horaires que les données structurées de l'accueil", () => {
    const jsonLd = JSON.parse(read("index.html").match(/ld\+json">([\s\S]*?)<\/script>/)![1])["@graph"][0].openingHoursSpecification as { dayOfWeek: string[]; opens: string; closes: string }[];
    const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    names.forEach((n, i) => {
      const s = jsonLd.find((x) => x.dayOfWeek.includes(n))!;
      expect(schedule.week[i]).toEqual(parseRange(`${s.opens.replace(":", "h")}–${s.closes.replace(":", "h")}`));
    });
  });
});

describe("fiche contact", () => {
  const vcf = read("public/carte/kaytori-sushi.vcf");
  const lines = vcf.replace(/\r\n /g, "").trimEnd().split("\r\n");

  it("à jour avec SITE (sinon : npm run carte:assets)", () => {
    expect(vcf).toBe(buildVcard(readFileSync(file("public/carte/contact-logo.jpg")).toString("base64")));
  });

  it("structure vCard 3.0, UTF-8 sans BOM, CRLF, lignes de 75 octets au plus", () => {
    expect(lines.slice(0, 2)).toEqual(["BEGIN:VCARD", "VERSION:3.0"]);
    expect(lines.at(-1)).toBe("END:VCARD");
    expect(vcf.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const l of vcf.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
    expect(readFileSync(file("public/carte/kaytori-sushi.vcf")).includes(Buffer.from("FN:Kaytôri Sushi", "utf8"))).toBe(true);
  });

  it("coordonnées vérifiées, appel et WhatsApp distincts, pas de code postal inventé", () => {
    expect(lines).toContain("TEL;TYPE=WORK,VOICE,PREF:+212520026824");
    expect(lines).toContain("TEL;TYPE=CELL,VOICE:+212665801807");
    expect(lines).toContain("item1.TEL:+212675565913");
    expect(lines).toContain("item1.X-ABLabel:WhatsApp");
    expect(lines).toContain("ADR;TYPE=WORK:;;Les Perles de Californie\\, Mag. 5\\, Av. Al Hachmi Al Filali;Casablanca;;;Maroc");
    expect(lines).toContain("URL:https://www.kaytori.com/");
    expect(lines).toContain(`item2.URL:${SITE.instagram}`);
    expect(lines.some((l) => l.startsWith("PHOTO;ENCODING=b;TYPE=JPEG:/9j/"))).toBe(true);
  });
});

describe("QR code", () => {
  it("SVG publié à jour, zone blanche de 4 modules, décodé vers l'adresse définitive", () => {
    const svg = read("public/carte/kaytori-qr.svg");
    const logo = `data:image/png;base64,${readFileSync(file("public/kaytori-logo-2026-180.png")).toString("base64")}`;
    expect(svg).toBe(qrSvg(CARTE_URL, logo));
    const size = Number(svg.match(/viewBox="0 0 (\d+)/)![1]);
    // Modules dessinés, agrandis 6 fois ; le logo reste blanc : pire cas pour la lecture.
    const k = 6;
    const px = new Uint8ClampedArray((size * k) ** 2 * 4).fill(255);
    let min = size;
    for (const [, x, y, w] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) {
      min = Math.min(min, Number(x), Number(y), size - Number(x) - Number(w), size - Number(y) - 1);
      for (let j = +y * k; j < (+y + 1) * k; j++) for (let i = +x * k; i < (+x + +w) * k; i++) px.fill(0, (j * size * k + i) * 4, (j * size * k + i) * 4 + 3);
    }
    expect(min).toBe(4);
    expect(jsQR(px, size * k, size * k)?.data).toBe("https://www.kaytori.com/carte");
  });
});

describe("page prérendue", () => {
  const links = [...html.matchAll(/<a\b([^>]*)>/g)].map((m) => m[1]);
  const link = (href: string) => links.filter((a) => a.includes(`href="${href.replace(/&/g, "&amp;")}"`));

  it("destinations exactes ; « Voir le menu » et « Commander » distincts, ancre de commande présente au menu", () => {
    expect(link("/menu")).toHaveLength(1);
    expect(link(ORDER_PATH)).toHaveLength(1);
    const menu = menuForPage(getMenu(), "menu");
    expect(resolveMenuDeepLink(ORDER_PATH.split("#")[1], menu)).toBe(menu.categories[0]);
    expect(link("/formules")).toHaveLength(1);
    expect(link(REVIEW_URL)).toHaveLength(1);
    expect(link(SITE.mapsUrl).length).toBeGreaterThan(0);
    expect(link(SITE.instagram)).toHaveLength(1);
    expect(link(whatsappHref())).toHaveLength(1);
    expect(link(`tel:+${SITE.phoneFixeE164}`).length).toBeGreaterThan(0);
    expect(link("/carte/kaytori-sushi.vcf")).toHaveLength(1);
  });

  it("lien d'avis : même fiche Google que le lien Maps du restaurant", () => {
    const cid = Buffer.from(REVIEW_URL.match(/\/r\/([\w-]+)\/review$/)![1], "base64url").readBigUInt64LE(1);
    expect(SITE.googleReviewsUrl).toContain(`:0x${cid.toString(16)}!`);
  });

  it("ordre des boutons de la maquette, puis les autres fonctions", () => {
    const names = ["Voir le menu", "Commander", "WhatsApp", "Nous trouver", "Instagram", "Enregistrer le contact", "Laisser un avis Google", "Formules &amp; Promotions", "Appeler", "Partager", "QR code", "Horaires et adresse"];
    const at = names.map((n) => html.indexOf(n, html.indexOf("<nav")));
    expect(at.every((x, i) => x > (at[i - 1] ?? 0))).toBe(true);
  });

  it("tous les liens dans le même onglet (Retour ramène à la carte), jamais d'adresse http ni de préversion", () => {
    for (const a of links) expect(a).not.toMatch(/target=|href="http:/);
    expect(html + template).not.toMatch(/vercel\.app|localhost/);
  });

  it("lisible sans JavaScript : horaires, adresse, téléphone ; aucune note ni avis inventés", () => {
    for (const { days, range } of SITE.hours) expect(html).toContain(`<dt>${days}</dt><dd>${range}</dd>`);
    expect(html).toContain(SITE.address);
    expect(html).toContain(SITE.phoneFixeDisplay);
    expect(html).not.toMatch(/étoiles|\d[.,]\d\s*\/\s*5|\d+ avis/);
  });

  it("images : fichiers présents, dimensions déclarées", () => {
    for (const c of PLATTER.srcSet.split(", ")) expect(existsSync(file(`public${c.split(" ")[0]}`)), c).toBe(true);
    for (const [, src] of html.matchAll(/<img\b[^>]*?src="([^"]+)"/g)) expect(existsSync(file(`public${src}`)), src).toBe(true);
    for (const [img] of html.matchAll(/<img\b[^>]*>/g)) expect(img).toMatch(/width="\d+" height="\d+"/);
  });
});

describe("ouverture signature", () => {
  const css = read("src/carte/intro.css");

  it("scène en premier dans la page, décorative ; mesure lancée après le contenu", () => {
    expect(html.indexOf('<div class="nfc-stage" aria-hidden="true">')).toBeLessThan(html.indexOf("<main"));
    expect(html.indexOf(INTRO_START_SCRIPT)).toBeGreaterThan(html.indexOf("</main>"));
    expect(renderPages().find((p) => p.file === "carte/index.html")!.head).toBe(`<script>${INTRO_HEAD_SCRIPT}</script>`);
  });

  it("une seule signature, idéogramme officiel et nom en tracés ; masquée par défaut ; aucune boucle, vidéo ni son", () => {
    expect(html.split(GLYPH)).toHaveLength(2);
    expect(NAME).toHaveLength("KAYTÔRI".length);
    expect(/<h1>.*?<\/h1>/.exec(html)![0].replace(/<svg.*<\/svg>|<[^>]+>/g, "")).toBe("Kaytôri Sushi");
    expect(css).toContain(".nfc-stage, .nfc-enso-eclat { display: none; }");
    expect(css).not.toMatch(/infinite/);
    expect(html).not.toMatch(/<(video|audio)\b/);
  });

  it("ne mémorise rien et ne touche jamais à l'historique ni à l'adresse", () => {
    for (const s of [INTRO_HEAD_SCRIPT, INTRO_START_SCRIPT, read("src/carte/main.ts")]) {
      expect(s).not.toMatch(/sessionStorage|localStorage|pushState|replaceState|popstate|history\.|location\.|beforeunload|["']unload/);
    }
  });

  it("scripts valides et réservés à /carte", () => {
    for (const s of [INTRO_HEAD_SCRIPT, INTRO_START_SCRIPT]) expect(() => new Function(s)).not.toThrow();
    for (const p of renderPages().filter((p) => p.file !== "carte/index.html")) expect(p.html + p.head).not.toContain("nfc-");
  });
});

describe("référencement et partage", () => {
  const meta = (k: string) => template.match(new RegExp(`(?:name|property)="${k}"\\s+content="([^"]*)"`))?.[1];

  it("titre et description propres, canonical /carte, hors index et hors sitemap", () => {
    const others = ["index.html", "menu/index.html", "formules/index.html", "new-year-box/index.html"].map((p) => read(p).match(/<title>(.*?)<\/title>/)![1]);
    const title = template.match(/<title>(.*?)<\/title>/)![1];
    expect(others).not.toContain(title);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(meta("description")!.length).toBeLessThanOrEqual(160);
    expect(template).toContain(`<link rel="canonical" href="${CARTE_URL}" />`);
    expect(meta("robots")).toBe("noindex, follow");
    expect(Object.keys(SITEMAP_PAGES)).not.toContain("/carte");
    expect(read("public/robots.txt")).not.toMatch(/Disallow: \S/);
  });

  it("aperçu de partage : adresse définitive, image dédiée présente", () => {
    expect(meta("og:url")).toBe(CARTE_URL);
    expect(meta("twitter:card")).toBe("summary_large_image");
    expect(meta("og:image")).toBe(meta("twitter:image"));
    expect(existsSync(file(`public${new URL(meta("og:image")!).pathname}`))).toBe(true);
  });

  it("feuille de style indépendante : aucune classe Tailwind, rien d'importé par les autres pages", () => {
    for (const [, c] of html.matchAll(/class="([^"]*)"/g)) for (const name of c.split(" ")) expect(name).toMatch(/^(nfc-|needs-js$)/);
    expect(read("src/index.css")).not.toContain("nfc-");
  });
});
