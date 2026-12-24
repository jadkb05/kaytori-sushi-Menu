/** Données structurées de /menu : exactement le menu affiché, sans information non confirmée. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getMenu } from "../src/data/menuSource";
import { categoryDisplayTitle, lowestPriceMAD } from "../src/menu/menuDisplay";
import { renderPages } from "../src/entry-server";

type Node = Record<string, any>;
const head = renderPages().find((p) => p.file === "menu/index.html")!.head;
const blocks = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const graph = (JSON.parse(blocks[0]) as { "@graph": Node[] })["@graph"];
const menuNode = graph.find((n) => n["@type"] === "Menu")!;
const homeGraph = JSON.parse(
  readFileSync(new URL("../index.html", import.meta.url), "utf8").match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1],
)["@graph"] as Node[];
const menu = getMenu();
const items: Node[] = menuNode.hasMenuSection.flatMap((s: Node) => s.hasMenuItem);
const offersOf = (n: Node): Node[] => [n.offers].flat();

describe("JSON-LD du menu", () => {
  it("un bloc valide : WebPage + Menu, reliés au Restaurant et au WebSite de l'accueil", () => {
    expect(blocks).toHaveLength(1);
    expect(graph.map((n) => n["@type"])).toEqual(["WebPage", "Menu"]);
    const id = (type: string) => homeGraph.find((n) => n["@type"] === type)!["@id"];
    expect(graph[0].about).toEqual({ "@id": id("Restaurant") });
    expect(graph[0].isPartOf).toEqual({ "@id": id("WebSite") });
    expect(graph[0].mainEntity).toEqual({ "@id": menuNode["@id"] });
    expect(homeGraph.find((n) => n["@type"] === "Restaurant")!.hasMenu).toEqual({ "@id": menuNode["@id"] });
  });

  it("mêmes sections et mêmes plats que la page, dans le même ordre", () => {
    const shown = menu.categories.filter((c) => menu.items.some((i) => i.category === c));
    expect(menuNode.hasMenuSection.map((s: Node) => s.name)).toEqual(shown.map(categoryDisplayTitle));
    expect(items).toHaveLength(menu.items.length);
  });

  it("prix en MAD identiques au menu ; une offre par choix", () => {
    const byId = new Map(items.map((n) => [n["@id"].split("#plat-")[1], n]));
    expect(byId.size).toBe(menu.items.length);
    for (const item of menu.items) {
      const node = byId.get(item.id)!;
      expect(node.name).toBe(item.name);
      expect(node.description ?? "").toBe(item.description.trim());
      const offers = offersOf(node);
      expect(offers.every((o) => o.priceCurrency === "MAD" && /^\d+\.\d{2}$/.test(o.price))).toBe(true);
      expect(offers).toHaveLength(item.variants?.length || 1);
      expect(Math.min(...offers.map((o) => Number(o.price)))).toBe(Number.parseFloat(lowestPriceMAD(item)));
    }
  });

  it("@id uniques ; aucune donnée non confirmée", () => {
    const ids = [...blocks[0].matchAll(/"@id":"([^"]+)","(?:name|url)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(blocks[0]).not.toMatch(/aggregateRating|review|suitableForDiet|nutrition|availability|delivery|livraison gratuite/i);
  });
});
