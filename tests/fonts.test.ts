/** Polices servies par le site (src/fonts/). */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderPages } from "../src/entry-server";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const css = read("src/fonts/fonts.css");

describe("polices", () => {
  it("aucune page n'appelle Google Fonts ; fichiers présents", () => {
    for (const p of ["index.html", "menu/index.html", "formules/index.html", "new-year-box/index.html", "carte/index.html", "404.html"]) {
      const html = read(p);
      expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
      const fonts = [...html.matchAll(/as="font"[^>]*href="([^"]*)" crossorigin/g)].map((m) => m[1]);
      expect(fonts).toHaveLength(p.startsWith("carte/") ? 1 : 2);
      for (const f of fonts) expect(existsSync(new URL(`..${f}`, import.meta.url))).toBe(true);
    }
    const files = [...css.matchAll(/url\("\.\/([^"]*)"\)/g)].map((m) => m[1]).sort();
    expect(files).toEqual(readdirSync(new URL("../src/fonts/", import.meta.url)).filter((f) => f.endsWith(".woff2")).sort());
  });

  it("chaque caractère japonais des pages est dans le sous-ensemble Shippori Mincho", () => {
    const ranges = [...css.slice(css.indexOf('"Shippori Mincho"')).match(/unicode-range: ([^;]*);/)![1].matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)]
      .map(([, a, b]) => [parseInt(a, 16), parseInt(b ?? a, 16)]);
    const used = [...new Set(renderPages().map((p) => p.html).join("").match(/[\u3040-\u30ff\u4e00-\u9fff]/g))];
    expect(used.length).toBeGreaterThan(10);
    expect(used.filter((c) => !ranges.some(([a, b]) => c.codePointAt(0)! >= a && c.codePointAt(0)! <= b))).toEqual([]);
  });
});
