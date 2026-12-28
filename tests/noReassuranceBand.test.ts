import { expect, it } from "vitest";
import { renderPages } from "../src/entry-server";

it("bande « Livraison gratuite / Commande rapide / Préparé avec soin » retirée de toutes les pages (demande du client)", () => {
  for (const { file, html } of renderPages()) expect(html, file).not.toMatch(/Nos engagements|Livraison gratuite|Commande rapide|Préparé avec soin/);
});
