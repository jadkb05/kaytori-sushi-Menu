/** Dates du sitemap (scripts/sitemap.mjs) : jamais inventées, jamais la date du build. */
import { describe, expect, it } from "vitest";
// @ts-expect-error script Node sans types
import { SITEMAP_PAGES, buildSitemap, contentHash, readRecords } from "../scripts/sitemap.mjs";

const page = (body: string, head = "") => `<html><head><title>T</title>${head}</head><body>${body}</body></html>`;
const html = page('<p>Wok 49 DH</p><img alt="a" src="/a.webp"><p>© 2026 Kaytôri</p>');

describe("lastmod", () => {
  it("contenu connu : date enregistrée ; contenu modifié ou page inconnue : lastmod omis", () => {
    const records = { "/menu": { lastmod: "2026-12-25", contentSha256: contentHash(html) } };
    expect(buildSitemap({ "/menu": html }, records).xml).toContain("<lastmod>2026-12-25</lastmod>");
    const changed = buildSitemap({ "/menu": html.replace("49", "50") }, records);
    expect(changed.xml).not.toContain("lastmod");
    expect(changed.unknown).toEqual(["/menu"]);
    expect(buildSitemap({ "/": html }, records).xml).not.toContain("lastmod");
  });

  it("empreinte : sensible au texte, aux liens et aux données structurées ; pas aux images, aux classes ni à l'année", () => {
    const base = contentHash(html);
    for (const same of [html.replace("a.webp", "b.webp"), html.replace('alt="a"', 'alt="b"'), html.replace("<p>", '<p class="x">'), html.replace("2026", "2027")]) expect(contentHash(same)).toBe(base);
    const ld = (price: string) => page("", `<script type="application/ld+json">{"image":"x","price":"${price}"}</script>`);
    expect(contentHash(ld("49"))).not.toBe(contentHash(ld("50")));
    expect(contentHash(ld("49"))).toBe(contentHash(ld("49").replace('"x"', '"y"')));
    expect(contentHash(page('<a href="/menu">x</a>'))).not.toBe(contentHash(page('<a href="/formules">x</a>')));
  });

  it("lastmod.json : une date valide par page du sitemap", () => {
    const records = readRecords();
    // /new-year-box : date enregistrée seulement à sa mise en ligne.
    expect(Object.keys(records).filter((p) => p !== "/new-year-box")).toEqual(Object.keys(SITEMAP_PAGES).filter((p) => p !== "/new-year-box"));
    for (const r of Object.values(records) as { lastmod: string; contentSha256: string }[]) {
      expect(r.lastmod).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.contentSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
