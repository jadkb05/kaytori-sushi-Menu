import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error script Node sans types
import { NEW_YEAR_BOX_ENABLED } from "./scripts/new-year-box.mjs";

/**
 * Pages HTML : `/` (page d'accueil du restaurant), `/menu` (menu digital), `/formules` (formules et promotions), `/new-year-box` (box du Nouvel An, si la collection est active) et 404.html (URL inconnue).
 * En dev et en preview, même réécriture que vercel.json : /menu sert menu/index.html, /formules sert formules/index.html
 * (sinon Vite servirait l'accueil pour ce chemin).
 */
const MENU_HTML_PATHS = /^\/(menu|formules|new-year-box)\/?$/;

function menuHtmlRewrites(): Plugin {
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    const [pathname, query] = (req.url ?? "").split("?");
    const page = pathname.match(MENU_HTML_PATHS)?.[1];
    if (page) req.url = `/${page}/index.html${query ? `?${query}` : ""}`;
    next();
  };
  return {
    name: "menu-html-rewrites",
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
}

/**
 * Page d'accueil : prépare l'ouverture du menu pendant que le client regarde la vitrine.
 * Au build, on connaît les fichiers (hachés) du menu : on les annonce dans index.html
 * (`<meta name="kaytori-menu-assets">`, lu par src/home/warmMenu.ts qui les télécharge en tâche de fond)
 * et on ajoute des règles de spéculation (Chrome/Android : /menu pré-rendu, ouverture quasi instantanée).
 */
function warmMenuFromHome(): Plugin {
  return {
    name: "warm-menu-from-home",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (!ctx.bundle || ctx.path !== "/index.html") return html;
        const menuEntry = Object.values(ctx.bundle).find(
          (c) => c.type === "chunk" && c.isEntry && c.name === "menu",
        );
        if (!menuEntry || menuEntry.type !== "chunk") return html;
        const css = [...(menuEntry.viteMetadata?.importedCss ?? [])];
        const assets = [menuEntry.fileName, ...menuEntry.imports, ...css].map((f) => `/${f}`);
        const rules = {
          prefetch: [{ source: "list", urls: ["/menu"], eagerness: "eager" }],
          prerender: [{ source: "list", urls: ["/menu"], eagerness: "moderate" }],
        };
        return [
          { tag: "meta", attrs: { name: "kaytori-menu-assets", content: assets.join(",") }, injectTo: "head" },
          { tag: "script", attrs: { type: "speculationrules" }, children: JSON.stringify(rules), injectTo: "head" },
        ];
      },
    },
  };
}

/** Accueil : la carte New Year Box est déclarée parmi les menus du restaurant tant que la collection est active. */
function newYearBoxInRestaurantData(): Plugin {
  const formules = '{ "@id": "https://www.kaytori.com/formules#menu" }';
  return {
    name: "new-year-box-in-restaurant-data",
    transformIndexHtml(html, ctx) {
      if (!NEW_YEAR_BOX_ENABLED || ctx.path !== "/index.html") return html;
      if (html.split(formules).length !== 2) throw new Error("hasMenu de /formules attendu une fois dans index.html.");
      return html.replace(formules, `${formules}, { "@id": "https://www.kaytori.com/new-year-box#menu" }`);
    },
  };
}

/**
 * Pages prérendues : le contenu est déjà dans le HTML, les scripts passent donc après la photo, les polices et
 * les styles. Un bouton touché avant leur arrivée est rejoué (EARLY_CLICKS_SCRIPT, src/prerender/headScripts.ts).
 */
function scriptsAfterContent(): Plugin {
  return {
    name: "scripts-after-content",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (html) =>
        html
          .replace(/<script type="module"/g, '<script type="module" fetchpriority="low"')
          .replace(/<link rel="modulepreload"/g, '<link rel="modulepreload" fetchpriority="low"'),
    },
  };
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [menuHtmlRewrites(), warmMenuFromHome(), newYearBoxInRestaurantData(), scriptsAfterContent(), react()],
  define: {
    /** Année du copyright dans le HTML prérendu ; remplacée par celle de l'appareil après l'hydratation. */
    __BUILD_YEAR__: JSON.stringify(new Date().getFullYear()),
  },
  build: {
    // Build SSR (src/entry-server.tsx) : code du prérendu seulement, sans recopier public/.
    copyPublicDir: !isSsrBuild,
    rollupOptions: {
      input: {
        home: "index.html",
        menu: "menu/index.html",
        formules: "formules/index.html",
        ...(NEW_YEAR_BOX_ENABLED ? { newYearBox: "new-year-box/index.html" } : {}),
        notFound: "404.html",
      },
    },
  },
  server: {
    // Tunnels Cloudflare quick (`*.trycloudflare.com`) pour validation client.
    allowedHosts: [".trycloudflare.com"],
  },
}));
