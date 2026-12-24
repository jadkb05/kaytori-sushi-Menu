/** Serveur local de vérification : ne sert que le contenu de dist/ (fichiers fictifs). */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveDist } from "../scripts/serve-dist.mjs";

const root = mkdtempSync(join(tmpdir(), "serve-dist-"));
let server: { url: string; close: () => void };

/** Requête au chemin exact (fetch simplifierait les « .. »). */
const get = (path: string) =>
  new Promise<{ status: number; body: string }>((done, fail) => {
    const { hostname, port } = new URL(server.url);
    request({ hostname, port, path }, (res) => {
      let body = "";
      res.on("data", (d) => (body += d));
      res.on("end", () => done({ status: res.statusCode!, body }));
    }).on("error", fail).end();
  });

beforeAll(async () => {
  for (const [file, content] of [
    ["dist/index.html", "accueil"],
    ["dist/404.html", "introuvable"],
    ["dist/assets/a.txt", "public"],
    ["dist-voisin/secret.txt", "SECRET"],
    ["distsecret.txt", "SECRET"],
    ["secret.txt", "SECRET"],
  ]) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  server = await serveDist({ dist: join(root, "dist") });
});
afterAll(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

describe("serve-dist : confinement", () => {
  it("sert les fichiers de dist/", async () => {
    expect(await get("/")).toEqual({ status: 200, body: "accueil" });
    expect(await get("/assets/a.txt")).toEqual({ status: 200, body: "public" });
    expect(await get("/assets/../assets/a.txt")).toEqual({ status: 200, body: "public" });
  });

  it.each([
    "/../dist-voisin/secret.txt",
    "/..%2fdist-voisin%2fsecret.txt",
    "/%2e%2e/dist-voisin/secret.txt",
    "/../distsecret.txt",
    "/../secret.txt",
    "/assets/../../dist-voisin/secret.txt",
    "/%00",
    "/%",
  ])("%s : 404, rien ne sort de dist/", async (path) => {
    expect(await get(path)).toEqual({ status: 404, body: "introuvable" });
  });
});
