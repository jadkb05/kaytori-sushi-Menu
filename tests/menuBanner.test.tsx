/** Bannière de /menu : photo du client, fixe, préchargée ; même composant que /formules. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderPages } from "../src/entry-server";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url));
const pages = renderPages();
const banner = (file: string) => {
  const { html } = pages.find((p) => p.file === file)!;
  const start = html.indexOf("<section aria-labelledby=");
  return { html, section: html.slice(start, html.indexOf("</section>", start)) };
};

describe("bannière de /menu", () => {
  it("une photo fixe, le titre « Menu » en H1 et un bouton vers /formules ; plus de carrousel ni de lien séparé", () => {
    const { html, section } = banner("menu/index.html");
    expect(section.match(/<img /g)).toHaveLength(1);
    expect(section).toContain('src="/banner/menu-sushis.jpg"');
    expect(section).toMatch(/<h1 id="menu-titre"[^>]*>Menu<\/h1>/);
    expect(html.match(/<h1[^>]*>.*?<\/h1>/g)?.map((h) => h.replace(/<[^>]*>/g, ""))).toEqual(["Menu"]);
    expect(html.match(/<a href="\/formules"/g)).toHaveLength(1);
    expect(section).toContain('<a href="/formules"');
    expect(html).not.toMatch(/Photos de couverture|\/media\/cover\/|\/banner\/kaytori/);
  });

  it("photo du client inchangée, préchargée une seule fois", () => {
    expect(createHash("md5").update(read("public/banner/menu-sushis.jpg")).digest("hex")).toBe("9e8bc26cf13c663197af5710901bca16");
    const head = read("menu/index.html").toString() + pages.find((p) => p.file === "menu/index.html")!.head;
    const preloads = head.match(/rel="preload"\s+as="image"[^>]*>/g)!;
    expect(preloads).toHaveLength(1);
    // Mêmes srcset et sizes que l'image : le navigateur ne télécharge qu'un fichier.
    const { section } = banner("menu/index.html");
    const srcSet = section.match(/srcSet="([^"]*)"/)![1];
    expect(preloads[0]).toContain(`imagesrcset="${srcSet}"`);
    expect(preloads[0]).toContain(`imagesizes="${section.match(/sizes="([^"]*)"/)![1]}"`);
    expect(preloads[0]).toContain('fetchpriority="high"');
    for (const candidate of srcSet.split(", ")) expect(read(`public${candidate.split(" ")[0]}`).length).toBeGreaterThan(0);
  });

  it("mêmes styles que /formules : seuls la photo, son cadrage, le titre et le lien changent", () => {
    const neutral = (file: string) =>
      banner(file).section
        .replace(/<img [^>]*>/, "<img>").replace(/(menu|formules)-titre/g, "titre").replace(/<(\/?)h[12]/g, "<$1h")
        .replace(/href="[^"]*"/, "").replace(/>(Menu|Formules &amp; Promotions|Voir le Menu)</g, "><");
    expect(neutral("menu/index.html")).toBe(neutral("formules/index.html"));
  });
});
