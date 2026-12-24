/**
 * Sert dist/ en local avec les règles de vercel.json (redirections, réécritures, en-têtes) et la page
 * 404.html, compression comprise. `vite preview` renvoie l'accueil en 200 pour une URL inconnue : ce
 * serveur-ci reproduit le comportement attendu en production. Usage : node scripts/serve-dist.mjs [port]
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
};
const COMPRESSED = new Set([".html", ".js", ".css", ".json", ".xml", ".txt", ".svg"]);
const ROOT = fileURLToPath(new URL("../", import.meta.url));

export function serveDist({ dist: distDir = join(ROOT, "dist"), config = join(ROOT, "vercel.json"), port = 0 } = {}) {
  const { redirects = [], rewrites = [], headers = [] } = JSON.parse(readFileSync(config, "utf8"));
  const cache = new Map();
  const dist = resolve(distDir);
  /** Fichier situé dans dist/ même : « dist-voisin/ » partage le préfixe mais n'en fait pas partie. */
  const isFile = (p) => p.startsWith(dist + sep) && existsSync(p) && statSync(p).isFile();

  const server = createServer((req, res) => {
    const [rawPath, query] = req.url.split("?");
    let path;
    try {
      path = decodeURIComponent(rawPath);
    } catch {
      path = "/%";
    }
    const redirect = redirects.find((r) => r.source === path);
    if (redirect) {
      res.writeHead(redirect.permanent ? 308 : 307, { Location: redirect.destination + (query ? `?${query}` : "") });
      return res.end();
    }
    const target = rewrites.find((r) => r.source === path)?.destination ?? path;
    let file = resolve(join(dist, target.endsWith("/") ? `${target}index.html` : target));
    let status = 200;
    if (!isFile(file)) {
      status = 404;
      file = join(dist, "404.html");
      if (!isFile(file)) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        return res.end("The page could not be found");
      }
    }
    const ext = extname(file).toLowerCase();
    const out = { "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": "public, max-age=0, must-revalidate" };
    for (const rule of headers) {
      if (new RegExp(`^${rule.source}$`).test(path)) for (const h of rule.headers) out[h.key] = h.value;
    }
    if (COMPRESSED.has(ext) && /\bbr\b/.test(req.headers["accept-encoding"] ?? "")) {
      if (!cache.has(file)) {
        cache.set(file, brotliCompressSync(readFileSync(file), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }));
      }
      const body = cache.get(file);
      res.writeHead(status, { ...out, "Content-Encoding": "br", "Content-Length": body.length });
      return res.end(req.method === "HEAD" ? undefined : body);
    }
    res.writeHead(status, { ...out, "Content-Length": statSync(file).size });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await serveDist({ port: Number(process.argv[2] ?? 4173) });
  console.log(`dist/ servi comme sur Vercel : ${url}`);
}
