/**
 * HTML prérendu de /, /menu et /formules (src/entry-server.tsx) : contenu complet sans JavaScript, tiré du menu
 * publié (src/data/menu.json), et scripts de tête conformes aux règles de l'application.
 * Le résultat final dans dist/ et l'hydratation sont vérifiés par `npm run test:browser`.
 */
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { SITE } from "../src/config/site";
import { casablancaLocalToUtc, isFormuleMidiAvailableAt, isFormuleMidiOffer } from "../src/data/formuleMidiAvailability";
import { menuForPage } from "../src/data/menuPages";
import { getMenu } from "../src/data/menuSource";
import { renderPages } from "../src/entry-server";
import { legacyMenuUrl } from "../src/home/legacyMenuHash";
import { categoryAnchorId, categoryDisplayTitle, formatPriceDH, lowestPriceMAD } from "../src/menu/menuDisplay";
import { formulesAnchors, otherPageUrl } from "../src/menu/menuDeepLinks";
import { LEGACY_HASH_SCRIPT, MIDI_FLAG_SCRIPT, movedAnchorsScript } from "../src/prerender/headScripts";

const decode = (s: string) =>
  s.replace(/<!--.*?-->/g, "").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\u00a0/g, " ");
const text = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
const pages = renderPages();
const home = pages.find((p) => p.file === "index.html")!;
describe("accueil prérendu", () => {
  it("nom, type de restaurant, ville, coordonnées, horaires et lien vers la carte", () => {
    const t = text(home.html);
    for (const s of ["L'art des saveurs", "le restaurant compose un cadre singulier", SITE.address, SITE.phoneFixeDisplay, "Commander"]) {
      expect(t).toContain(s);
    }
    for (const { days, range } of SITE.hours) {
      expect(t).toContain(days);
      expect(t).toContain(range);
    }
    expect(decode(home.html)).toMatch(/<h1[^>]*><img[^>]*alt="Kaytôri Sushi/);
    expect(home.html).toContain('href="/menu"');
  });
});

describe.each(["menu", "formules"] as const)("/%s prérendu", (pageId) => {
  const menuPage = pages.find((p) => p.file === `${pageId}/index.html`)!;
  const menu = menuForPage(getMenu(), pageId);
  /** HTML de la carte de chaque plat, par identifiant. */
  const cards = new Map(
    menuPage.html.split(/(?=<li id="plat-)/).slice(1).map((c) => [c.match(/^<li id="plat-([^"]+)"/)![1], c]),
  );

  it("chaque plat publié est présent exactement une fois, sous sa catégorie", () => {
    expect(menu.items).toHaveLength(pageId === "menu" ? 254 : 20);
    expect([...menuPage.html.matchAll(/<li id="plat-([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(menu.items.map((i) => i.id).sort());
    const h2 = [...menuPage.html.matchAll(/<h2 id="heading-([^"]+)"[^>]*>(.*?)<\/h2>/g)].map((m) => [m[1], text(m[2])]);
    const shown = menu.categories.filter((c) => menu.items.some((i) => i.category === c));
    expect(h2.map(([id]) => id)).toEqual(shown.map(categoryAnchorId));
    shown.forEach((c, i) => expect(h2[i][1]).toContain(categoryDisplayTitle(c)));
  });

  it("nom, description, prix et choix de chaque plat", () => {
    for (const item of menu.items) {
      const card = decode(cards.get(item.id)!);
      expect(card, item.id).toContain(item.name);
      if (item.description.trim()) expect(card, item.id).toContain(item.description.trim().replace(/\u00a0/g, " "));
      expect(card, item.id).toContain(formatPriceDH(lowestPriceMAD(item)));
      for (const v of item.variants ?? []) expect(card, item.id).toContain(`${v.label} ${formatPriceDH(v.priceMAD)} DH`);
    }
  });

  it.runIf(pageId === "menu")("aucun texte invisible dans le HTML livré (copies de mesure réservées au navigateur)", () => {
    expect(menuPage.html).not.toMatch(/<p[^>]*class="[^"]*\binvisible\b/);
    const withText = menu.items.find((i) => i.description.length > 60 && !i.formuleSectionId)!;
    expect(decode(cards.get(withText.id)!).split(withText.description.trim())).toHaveLength(2);
  });

  it("hiérarchie des titres : un H1, puis aucun niveau sauté", () => {
    const levels = [...menuPage.html.matchAll(/<h([1-6])[ >]/g)].map((m) => Number(m[1]));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    expect(levels[0]).toBe(1);
    levels.slice(1).forEach((l, i) => expect(l - levels[i]).toBeLessThanOrEqual(1));
  });

  it.runIf(pageId === "formules")("Formule Midi : les deux états, un seul affiché selon html[data-midi]", () => {
    const midi = menu.items.filter(isFormuleMidiOffer);
    expect(midi.length).toBeGreaterThan(0);
    for (const item of midi) {
      expect(cards.get(item.id)).toContain("midi-when-open");
      expect(cards.get(item.id)).toContain("midi-when-closed");
    }
    expect(menuPage.html.match(/midi-when-closed/g)).toHaveLength(midi.length);
  });
});

describe("scripts de tête = règles de l'application", () => {
  /** Exécute le script à un instant donné et lit html[data-midi]. */
  const flagAt = (at: Date) => {
    let flag = "";
    runInNewContext(MIDI_FLAG_SCRIPT, {
      Intl,
      Date: class { constructor() { return at; } },
      document: { documentElement: { setAttribute: (_: string, v: string) => (flag = v) } },
    });
    return flag;
  };

  it("créneau midi : même réponse toute une semaine, et aux limites", () => {
    const start = casablancaLocalToUtc(2026, 10, 26, 0, 0).getTime();
    for (let m = 0; m < 7 * 24 * 60; m += 15) {
      const at = new Date(start + m * 60_000);
      expect(flagAt(at), at.toISOString()).toBe(isFormuleMidiAvailableAt(at) ? "open" : "closed");
    }
    expect(flagAt(casablancaLocalToUtc(2026, 10, 26, 11, 29, 59))).toBe("closed");
    expect(flagAt(casablancaLocalToUtc(2026, 10, 26, 17, 0, 0))).toBe("open");
    expect(flagAt(casablancaLocalToUtc(2026, 10, 26, 17, 0, 1))).toBe("closed");
  });

  /**
   * Instants UTC écrits en dur. Casablanca : UTC+1, UTC+0 autour du ramadan (15/02 → 22/03/2026), puis
   * UTC+0 depuis le 20/09/2026 (base tz 2026c). Ouverture 11:30, fermeture 17:00 incluse, à la milliseconde.
   */
  it.each([
    ["hiver, UTC+1", "2026-01-14", 1],
    ["veille du passage à UTC+0", "2026-02-13", 1],
    ["ramadan, UTC+0", "2026-02-16", 0],
    ["ramadan, UTC+0 (fin)", "2026-03-20", 0],
    ["retour à UTC+1", "2026-03-23", 1],
    ["été, UTC+1", "2026-07-15", 1],
    ["dernier vendredi à UTC+1", "2026-09-18", 1],
    ["premier lundi à UTC+0", "2026-09-21", 0],
    ["changement d'heure européen, sans effet", "2026-10-26", 0],
    ["hiver suivant, UTC+0", "2027-01-13", 0],
  ])("bornes à la milliseconde : %s (%s)", (_, day, offset) => {
    const at = (time: string) => new Date(Date.parse(`${day}T${time}Z`) - offset * 3_600_000);
    for (const [time, expected] of [
      ["11:29:59.000", "closed"], ["11:29:59.999", "closed"], ["11:30:00.000", "open"], ["11:30:00.001", "open"],
      ["16:59:59.999", "open"], ["17:00:00.000", "open"], ["17:00:00.001", "closed"], ["17:00:00.999", "closed"], ["17:00:01.000", "closed"],
    ] as const) {
      expect(flagAt(at(time)), `script ${time}`).toBe(expected);
      expect(isFormuleMidiAvailableAt(at(time)) ? "open" : "closed", `application ${time}`).toBe(expected);
    }
  });

  it("week-end : ouvert à midi, fermé le soir", () => {
    for (const day of ["2026-10-31", "2026-11-01"]) {
      expect(flagAt(new Date(`${day}T12:00:00Z`))).toBe("open");
      expect(flagAt(new Date(`${day}T18:00:00Z`))).toBe("closed");
    }
  });

  it.each(["", "#", "#formules-midi", "#Formules-Midi", "#promos", "#menu-cat-box-promotion", "#menu-cat-special-roll", "#infos", "#%E0%A4%A"])(
    "ancien lien « /%s » : même redirection que legacyMenuUrl",
    (hash) => {
      let target: string | null = null;
      runInNewContext(LEGACY_HASH_SCRIPT, { location: { hash, replace: (u: string) => (target = u) } });
      expect(target).toBe(legacyMenuUrl(hash));
    },
  );
});

describe("anciens liens « /menu#… » vers une formule déplacée", () => {
  const script = movedAnchorsScript(formulesAnchors(getMenu()));
  const run = (hash: string, search = "") => {
    let target: string | null = null;
    runInNewContext(script, { location: { hash, search, replace: (u: string) => (target = u) } });
    return target;
  };

  it.each(["#menu-cat-formules-solo-duo-family", "#menu-cat-formules-midi", "#menu-cat-box-promotion", "#formules-midi", "#promos", "#plat-formule-duo", "#Formules-Midi"])(
    "/menu%s → même ancre sur /formules, avant l'affichage",
    (hash) => {
      expect(run(hash)).toBe(`/formules${hash.toLowerCase()}`);
      expect(otherPageUrl(hash, getMenu(), "menu")).toBe(run(hash));
      expect(run(hash, "?utm_source=qr")).toBe(`/formules?utm_source=qr${hash.toLowerCase()}`);
    },
  );

  it("toutes les autres ancres, et /menu sans ancre, restent sur /menu", () => {
    const { categories, items } = menuForPage(getMenu(), "menu");
    for (const hash of ["", "#", "#%E0%A4%A", "#inconnu", ...categories.map((c) => `#${categoryAnchorId(c)}`), ...items.map((it) => `#plat-${it.id}`)]) {
      expect(run(hash), hash).toBeNull();
      expect(otherPageUrl(hash, getMenu(), "menu"), hash).toBeNull();
    }
  });

  it("chaque section et chaque ancre a sa cible dans le HTML de /formules", () => {
    const { html } = pages.find((p) => p.file === "formules/index.html")!;
    for (const a of formulesAnchors(getMenu()).filter((a) => /^(menu-cat|plat)-/.test(a))) expect(html).toContain(`id="${a}"`);
  });
});

describe("page 404", () => {
  const page = readFileSync(new URL("../404.html", import.meta.url), "utf8");
  it("un H1, liens vers l'accueil et la carte, non indexable, sans canonical ni JavaScript", () => {
    expect(page.match(/<h1/g)).toHaveLength(1);
    expect(page).toContain('href="/"');
    expect(page).toContain('href="/menu"');
    expect(page).toContain('<meta name="robots" content="noindex" />');
    expect(page).not.toMatch(/rel="canonical"|<script/);
    // public/404.html écraserait la page construite par Vite.
    expect(existsSync(new URL("../public/404.html", import.meta.url))).toBe(false);
  });
});
