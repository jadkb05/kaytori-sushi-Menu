/**
 * /menu avant l'exécution de JavaScript. Le squelette « Chargement du menu… » a été remplacé par le
 * vrai menu prérendu : jamais de page vide, et aucun saut quand React prend le relais.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { SITE } from "../src/config/site";
import { renderPages } from "../src/entry-server";

const template = readFileSync(new URL("../menu/index.html", import.meta.url), "utf8");
const prerendered = renderPages().find((p) => p.file === "menu/index.html")!.html;

describe("premier affichage de /menu (HTML prérendu)", () => {
  it("#root reçoit le vrai menu : en-tête Kaytôri, un seul H1, plus de message de chargement", () => {
    expect(template.split('<div id="root"></div>')).toHaveLength(2);
    expect(prerendered).toContain(`${SITE.nameAccent}<!-- --> Sushi</h1>`);
    expect(prerendered.match(/<h1/g)).toHaveLength(1);
    expect(template + prerendered).not.toContain("Chargement du menu");
  });

  it("logo et bouton WhatsApp utilisables sans JavaScript", () => {
    expect(prerendered).toContain(`src="${SITE.logoUrl}"`);
    expect(prerendered).toContain(`href="https://api.whatsapp.com/send?phone=${SITE.whatsappE164}"`);
    expect(prerendered).toContain(`aria-label="WhatsApp ${SITE.phoneMobileDisplay} (nouvel onglet)"`);
  });

  it("HTML indépendant de l'heure du build : même premier rendu à midi, le soir et le week-end", () => {
    vi.useFakeTimers();
    try {
      for (const at of ["2026-10-26T12:00:00Z", "2026-10-26T22:00:00Z", "2026-10-31T12:00:00Z"]) {
        vi.setSystemTime(new Date(at));
        expect(renderPages().find((p) => p.file === "menu/index.html")!.html === prerendered, at).toBe(true);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
