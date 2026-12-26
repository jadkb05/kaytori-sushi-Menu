/** Images allégées de l'accueil et de /formules, textes alternatifs de /menu. */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getMenu } from "../src/data/menuSource";
import { menuForPage } from "../src/data/menuPages";
import { renderPages } from "../src/entry-server";
import { HERO_TITLE_IMAGE } from "../src/home/homeContent";
import { posterImageSrcSet } from "../src/lib/media";
import { FORMULE_IMAGE_WIDTHS } from "../src/menu/FormulesGrid";
import { dishImage, dishPhotoAlt } from "../src/menu/menuDisplay";

const url = (p: string) => new URL(`../public${p}`, import.meta.url);
const pages = renderPages();

describe("images allégées", () => {
  it("chaque affiche de /formules a toutes ses versions WebP, l'original reste en secours", () => {
    const items = menuForPage(getMenu(), "formules").items;
    expect(items).toHaveLength(20);
    for (const item of items) {
      const srcSet = posterImageSrcSet(dishImage(item), FORMULE_IMAGE_WIDTHS);
      expect(srcSet, item.name).not.toBeNull();
      const files = srcSet!.split(", ").map((c) => c.split(" ")[0]);
      expect(files).toHaveLength(FORMULE_IMAGE_WIDTHS.length);
      for (const f of [dishImage(item), ...files]) expect(existsSync(url(f)), f).toBe(true);
    }
    expect(posterImageSrcSet("/formules/formule-duo.jpeg", [360])).toBeNull();
  });

  it("toutes les images du HTML prérendu existent", () => {
    for (const { file, html } of pages) {
      for (const [, attr] of html.matchAll(/ (?:src|srcSet)="([^"]*)"/g)) {
        for (const c of attr.split(",")) expect(existsSync(url(c.trim().split(" ")[0])), `${file} ${c}`).toBe(true);
      }
    }
  });

  it("logo-titre de l'accueil : préchargement identique à l'image, donc un seul téléchargement", () => {
    const head = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const html = pages.find((p) => p.file === "index.html")!.html;
    const img = html.match(/<h1[^>]*><img[^>]*>/)![0];
    expect(head).toContain(`imagesrcset="${HERO_TITLE_IMAGE.srcSet}"`);
    expect(head).toContain(`imagesizes="${img.match(/sizes="([^"]*)"/)![1]}"`);
  });
});

describe("textes alternatifs de /menu", () => {
  const items = menuForPage(getMenu(), "menu").items;

  it("aucun texte en double : « Saumon » devient « Nigiri Saumon », « Temaki Saumon »…", () => {
    const alts = items.map(dishPhotoAlt);
    expect(alts.filter((a, i) => alts.indexOf(a) !== i)).toEqual([]);
    expect(alts).toContain("Nigiri Saumon");
    expect(alts).toContain("Temaki Saumon");
  });

  it("le nom du menu est toujours présent en entier, seul le type de plat est ajouté", () => {
    for (const it of items) expect(dishPhotoAlt(it).endsWith(it.name), it.name).toBe(true);
  });
});
