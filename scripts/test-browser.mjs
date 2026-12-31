/**
 * Vérifie dist/ dans Chrome (sans dépendance : protocole DevTools via le WebSocket de Node ≥ 22) :
 * contenu sans JavaScript, hydratation sans erreur, parcours du menu et du panier, routes, page 404.
 * Usage : npm run build && npm run test:browser [-- groupe…]   (groupes : voir `groups` en bas de fichier)
 * Variables : CHROME=/chemin/chrome, SHOTS=dossier de captures, DIST=autre dossier à vérifier,
 * BASE_URL=site déjà en ligne (Preview) au lieu de dist/ ; aucune commande n'est envoyée.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveDist } from "./serve-dist.mjs";

const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === "" ? "" : ` : ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
};

const server = process.env.BASE_URL
  ? { url: process.env.BASE_URL.replace(/\/$/, ""), close() {} }
  : await serveDist(process.env.DIST ? { dist: process.env.DIST } : {});
const profile = mkdtempSync(join(tmpdir(), "kaytori-chrome-"));
const chrome = spawn(process.env.CHROME ?? "google-chrome", [
  "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--disable-extensions",
  ...(process.env.CHROME_ARGS?.split(" ") ?? []), "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((resolve, reject) => {
  let log = "";
  chrome.stderr.on("data", (d) => {
    log += d;
    const m = log.match(/DevTools listening on (ws:\S+)/);
    if (m) resolve(m[1]);
  });
  chrome.once("error", reject);
  chrome.once("exit", () => reject(new Error(`Chrome s'est arrêté : ${log.slice(-500)}`)));
});
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let nextId = 0;
const pending = new Map();
const listeners = new Map();
ws.addEventListener("message", ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) reject(new Error(m.error.message));
    else resolve(m.result);
  } else listeners.get(m.sessionId)?.(m.method, m.params);
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

const VIEWPORTS = { mobile: [390, 844, 3, true], tablette: [768, 1024, 2, true], pc: [1280, 900, 1, false] };

/** Contexte isolé (stockage vide). `view` : nom ou [largeur, hauteur, densité, mobile] ; `at` : instant simulé ; `js: false` : JavaScript coupé ; `intro` : jouer l'ouverture de /carte, sinon carte affichée directement (comme un onglet rechargé par Chrome). */
async function open(path, { view = "mobile", at, js = true, reducedMotion = false, init = "", holdJs = false, slow = false, intro = false } = {}) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const errors = [];
  const requests = [];
  /** Fichiers JavaScript retenus (holdJs) jusqu'à page.releaseJs(). */
  const held = [];
  const s = (method, params) => send(method, params, sessionId);
  listeners.set(sessionId, (method, p) => {
    if (method === "Runtime.exceptionThrown") errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
    if (method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(p.type)) errors.push(p.args.map((a) => a.value ?? a.description).join(" "));
    if (method === "Fetch.requestPaused") held.push(p.requestId);
    if (method === "Network.requestWillBeSent") requests.push(p.request.url);
    if (method === "Network.responseReceived" && p.response.status >= 400 && p.response.url.startsWith(server.url)) errors.push(`${p.response.status} ${p.response.url}`);
  });
  await Promise.all([s("Page.enable"), s("Runtime.enable"), s("Network.enable")]);
  const [width, height, deviceScaleFactor, mobile] = VIEWPORTS[view] ?? view;
  await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor, mobile });
  if (mobile) await s("Emulation.setTouchEmulationEnabled", { enabled: true });
  if (reducedMotion) await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  if (holdJs) await s("Fetch.enable", { patterns: [{ urlPattern: "*/assets/*.js" }] });
  // « 3G lente » des outils Chrome : 400 ms, 400 kbit/s ; processeur ralenti 4 fois.
  if (slow) {
    await s("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 50_000 });
    await s("Emulation.setCPUThrottlingRate", { rate: 4 });
  }
  if (!js) await s("Emulation.setScriptExecutionDisabled", { value: true });
  const clock = at
    ? `{const d=${Date.parse(at)}-Date.now(),D=Date;Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+d)}static now(){return D.now()+d}}}`
    : "";
  // Décalages de mise en page cumulés, et commande WhatsApp interceptée (rien n'est ouvert ni envoyé).
  await s("Page.addScriptToEvaluateOnNewDocument", {
    source: `${clock}window.__cls=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls+=e.value}).observe({type:"layout-shift",buffered:true})}catch{}window.open=(u)=>{window.__opened=u;return {}};${intro ? "" : `Object.defineProperty(document,"wasDiscarded",{value:true});`};${init}`,
  });
  const evaluate = async (expression) => {
    const r = await s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const page = {
    errors, requests, s, evaluate,
    async goto(p) {
      await s("Page.navigate", { url: p.startsWith("http") ? p : server.url + p });
      await page.until(`document.readyState==="complete"&&location.href!=="about:blank"`);
      await sleep(500);
    },
    async until(expression, ms = 8000) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await evaluate(expression).catch(() => false)) return true;
        await sleep(50);
      }
      return false;
    },
    /** Vrai clic (souris) au centre de l'élément visible. */
    async click(selectorExpr) {
      const box = await evaluate(`(()=>{const e=${selectorExpr};if(!e)return null;e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
      if (!box) throw new Error(`Introuvable : ${selectorExpr}`);
      for (const type of ["mousePressed", "mouseReleased"]) await s("Input.dispatchMouseEvent", { type, ...box, button: "left", clickCount: 1 });
      await sleep(150);
    },
    async type(selector, value) {
      await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
      await s("Input.insertText", { text: value });
      await sleep(100);
    },
    async shot(name) {
      if (!SHOTS) return;
      const { data } = await s("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, "base64"));
    },
    close: () => send("Target.disposeBrowserContext", { browserContextId }),
  };
  page.releaseJs = async () => {
    await s("Fetch.disable");
    held.length = 0;
  };
  /** React a pris la page en main. */
  page.ready = (ms = 8000) => page.until(`Object.keys(${q("#root")}).some(k=>k.startsWith("__reactContainer"))`, ms);
  if (holdJs || slow) {
    // La page n'a pas fini de charger : on attend seulement le menu prérendu.
    await s("Page.navigate", { url: server.url + path });
    await page.until(`document.querySelectorAll("#root button").length>0&&document.readyState!=="loading"`, 30_000);
    await sleep(300);
  } else {
    await page.goto(path);
  }
  return page;
}

const raw = async (p, init) => fetch(server.url + p, { redirect: "manual", ...init });
const q = (sel) => `document.querySelector(${JSON.stringify(sel)})`;
const label = (text) => q(`[aria-label="${text}"]`);
const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.textContent.trim().startsWith(${JSON.stringify(text)}))`;
const VISIBLE_DISHES = `document.querySelectorAll('li[id^="plat-"]').length`;
const LUNCH = "2026-10-26T12:00:00Z";
const NIGHT = "2026-10-26T21:00:00Z";

const data = JSON.parse(readFileSync(new URL("../src/data/menu.json", import.meta.url), "utf8"));
const activeCategories = new Set(data.categories.filter((c) => c.is_active).map((c) => c.id));
const published = data.products.filter((p) => p.is_active && activeCategories.has(p.category_id));
/** Formules d'une section, dans l'ordre d'affichage. */
const FORMULE_SECTIONS = ["formules-solo-duo-family", "formule-midi", "promo"];
const formules = FORMULE_SECTIONS.flatMap((id) => published.filter((p) => p.formule_section_id === id).sort((a, b) => a.sort_order - b.sort_order));
/** Plats attendus sur chaque page : ensemble, ils font tout le menu publié. */
const COUNTS = { "/menu": published.length - formules.length, "/formules": formules.length };
const dishCount = COUNTS["/menu"];
const newYear = JSON.parse(readFileSync(new URL("../src/data/new-year-box.json", import.meta.url), "utf8"));
if (newYear.enabled) COUNTS["/new-year-box"] = newYear.boxes.length;

/* ---------- Routes, sans navigateur ---------- */
async function routes() {
  const expected = [
    ["/", 200], ["/menu", 200], ["/formules", 200], ["/robots.txt", 200], ["/sitemap.xml", 200],
    ["/index.html", 308, "/"], ["/menu/", 308, "/menu"], ["/menu/index.html", 308, "/menu"],
    ["/formules/", 308, "/formules"], ["/formules/index.html", 308, "/formules"], ["/formules/inconnue", 404],
    ...(newYear.enabled ? [["/new-year-box", 200], ["/new-year-box/", 308, "/new-year-box"], ["/new-year-box/index.html", 308, "/new-year-box"]] : [["/new-year-box", 404]]),
    ["/carte", 200], ["/carte/", 308, "/carte"], ["/carte/index.html", 308, "/carte"], ["/carte/inconnue", 404],
    ["/kitte/", 404], ["/inconnue", 404], ["/menu/inconnue", 404], ["/admin", 404],
  ];
  for (const [path, status, location] of expected) {
    const r = await raw(path);
    check(`route ${path} → ${status}${location ? ` ${location}` : ""}`, r.status === status && (r.headers.get("location") ?? undefined) === location, `${r.status} ${r.headers.get("location")}`);
    if (status === 404) check(`route ${path} : page 404 du site`, (await r.text()).includes("Cette page n’existe pas"));
  }
  for (const [path, count] of Object.entries(COUNTS)) {
    const html = await (await raw(path)).text();
    check(`HTML brut de ${path} : ${count} plats, sans « Chargement »`, html.split('<li id="plat-').length - 1 === count && !html.includes("Chargement du menu"));
    check(`HTML brut de ${path} : bouton « Accueil »`, /<a href="\/"[^>]*>(<svg.*?<\/svg>)?Accueil<\/a>/.test(html));
  }
  check("aucun X-Robots-Tag noindex en production", !!process.env.BASE_URL && !/www\.kaytori\.com|kaytori-sushi\.vercel\.app/.test(server.url) || !/noindex/.test((await raw("/formules")).headers.get("x-robots-tag") ?? ""));
  const locs = [...(await (await raw("/sitemap.xml")).text()).matchAll(/<loc>https:\/\/www\.kaytori\.com([^<]*)<\/loc>/g)].map((m) => m[1]);
  for (const loc of locs) {
    const page = await (await raw(loc)).text();
    check(`sitemap ${loc} : 200, canonical identique, indexable`, page.includes(`<link rel="canonical" href="https://www.kaytori.com${loc}" />`) && !/noindex/.test(page));
  }
}

/* ---------- Hydratation et affichage ---------- */
async function hydration(view) {
  for (const [path, name] of [["/", "accueil"], ["/menu", "menu"], ["/formules", "formules"], ...(newYear.enabled ? [["/new-year-box", "new-year-box"]] : [])]) {
    const off = await open(path, { view, js: false });
    await off.shot(`${name}-${view}-sans-js`);
    await off.close();
    const p = await open(path, { view });
    await p.until(`${q("#root")} && Object.keys(${q("#root")}).some(k=>k.startsWith("__reactContainer"))`);
    await sleep(700);
    check(`${name} ${view} : aucune erreur JavaScript ni d'hydratation`, p.errors.length === 0, p.errors);
    check(`${name} ${view} : un seul H1`, (await p.evaluate(`document.querySelectorAll("h1").length`)) === 1);
    const cls = await p.evaluate("window.__cls");
    check(`${name} ${view} : décalage de mise en page < 0,1`, cls < 0.1, cls);
    check(`${name} ${view} : pas de débordement horizontal`, await p.evaluate("document.documentElement.scrollWidth<=innerWidth"));
    if (name !== "accueil") check(`${name} ${view} : ${COUNTS[path]} plats après hydratation, sans doublon`, (await p.evaluate(VISIBLE_DISHES)) === COUNTS[path]);
    if (name === "menu") {
      const src = `[...document.querySelector("#menu-titre").closest("section").querySelectorAll("img")].map(e=>[new URL(e.currentSrc).pathname,e.complete&&e.naturalWidth>0])`;
      const [first] = [await p.evaluate(src), await sleep(3500)];
      const later = await p.evaluate(src);
      check(`menu ${view} : bannière fixe, une seule photo, sans défilement`, JSON.stringify(first) === JSON.stringify([["/banner/menu-sushis.jpg", true]]) && JSON.stringify(later) === JSON.stringify(first) && !(await p.evaluate(`!!document.querySelector('[aria-label="Photos de couverture"]')`)), { first, later });
    }
    if (name !== "accueil") {
      const covers = p.requests.filter((u) => /\/media\/covers?\/|\/banner\/kaytori/.test(u));
      check(`${name} ${view} : aucune photo de l'ancien carrousel téléchargée`, covers.length === 0, covers);
      check(`${name} ${view} : un seul bouton « Accueil » dans le contenu`, (await p.evaluate(`[...document.querySelectorAll('#root main a[href="/"], #root h1~a[href="/"]')].filter(a=>a.textContent==="Accueil").length`)) === 1);
    }
    await p.shot(`${name}-${view}`);
    await p.close();
  }
}

/* ---------- Formule Midi : ouvert / fermé, avant et après hydratation ---------- */
async function midi() {
  for (const [state, at] of [["open", LUNCH], ["closed", NIGHT]]) {
    // État avant React : l'application est bloquée, seul le HTML prérendu et son script de tête agissent.
    const p = await open("/formules", { at });
    const count = `[...document.querySelectorAll("button[disabled]")].filter(b=>b.textContent.includes("Disponible de 11h30")&&b.getBoundingClientRect().height>0).length`;
    const after = await p.evaluate(count);
    const twins = await p.evaluate(`document.querySelectorAll(".midi-when-open,.midi-when-closed").length`);
    check(`midi ${state} : script de tête`, (await p.evaluate(`document.documentElement.dataset.midi`)) === state);
    check(`midi ${state} : cartes actives après hydratation`, (state === "open" ? after === 0 : after > 0) && twins === 0, { after, twins });
    if (state === "closed") check("midi closed : horaire à droite du prix, à la place du « + », dans la carte", await p.evaluate(`[...document.querySelectorAll('#root li button[disabled]')].every(b=>{const r=b.getBoundingClientRect(),li=b.closest("li"),c=li.getBoundingClientRect(),d=li.querySelector(".bg-gold-price").getBoundingClientRect();return r.left>=d.right&&r.right<=c.right&&r.bottom<=c.bottom&&!li.querySelector('[aria-label^="Ajouter"]')})`));
    check(`midi ${state} : aucune erreur`, p.errors.length === 0, p.errors);
    await p.s("Network.setBlockedURLs", { urls: ["*/assets/App-*.js", "*/assets/formules-*.js"] });
    await p.goto("/formules?sans-react");
    const before = await p.evaluate(count);
    check(`midi ${state} : même affichage avant hydratation`, before === after, { before, after });
    await p.close();
  }
}

/* ---------- Parcours client ---------- */
async function journey(view) {
  const p = await open("/menu", { view, at: LUNCH });
  const simple = data.products.find((x) => x.is_active && x.category_id === "california" && !data.product_variants.some((v) => v.product_id === x.id)) ??
    data.products.find((x) => x.is_active && !x.formule_section_id && activeCategories.has(x.category_id) && !data.product_variants.some((v) => v.product_id === x.id));
  const card = (id) => `#plat-${id}`;
  const count = `(${byText("button", "Voir le panier")})?.parentElement.innerText.match(/(\\d+) ARTICLE/i)?.[1]`;

  await p.click(`${q(card(simple.id))}.querySelector('button[aria-label^="Ajouter"]')`);
  await p.click(`${q(card(simple.id))}.querySelector('button[aria-label^="Ajouter"]')`);
  check(`parcours ${view} : « + » ajoute au panier`, (await p.evaluate(count)) === "2", await p.evaluate(count));
  await p.click(`${q(card(simple.id))}.querySelector('button[aria-label^="Retirer"]')`);
  check(`parcours ${view} : « − » retire une unité`, (await p.evaluate(count)) === "1");

  // Plat à choix : Gyoza, crevettes.
  const gyoza = data.products.find((x) => x.name === "Gyoza" && x.is_active);
  const shrimp = data.product_variants.find((v) => v.product_id === gyoza.id && v.label === "Crevettes");
  await p.click(`${q(card(gyoza.id))}.querySelector('button[aria-label^="Choisir"]')`);
  await p.click(byText('[role="dialog"] label', "Crevettes"));
  await p.shot(`parcours-${view}-choix`);
  await p.click(byText('[role="dialog"] button', "Ajouter 1 pour"));
  check(`parcours ${view} : plat à variantes ajouté`, (await p.evaluate(count)) === "2");

  // Recherche.
  await p.click(label("Rechercher un plat ou une catégorie"));
  await p.type('input[type="search"]', "teppanyaki");
  check(`parcours ${view} : recherche`, await p.until(`/teppanyaki/i.test(${q('[role="dialog"]')}?.innerText ?? "")&&document.querySelectorAll('[role="option"]').length>0`));
  await p.click(q('[role="option"]'));
  const tep = data.products.find((x) => x.name === "Teppanyaki").id;
  check(`parcours ${view} : la suggestion mène au plat`, await p.until(`(()=>{const r=${q(card(tep))}.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()`, 5000));

  // Onglets de catégories.
  const tab = await p.evaluate(`[...document.querySelectorAll("nav a[data-cat]")][12].dataset.cat`);
  await p.click(`document.querySelector('nav a[data-cat="${tab}"]')`);
  check(`parcours ${view} : onglet « ${tab} »`, await p.until(`document.querySelector('nav a[aria-current="true"]')?.dataset.cat===${JSON.stringify(tab)}&&scrollY>1000`));

  // Commande jusqu'à WhatsApp (window.open intercepté, coordonnées fictives).
  await p.click(byText("button", "Voir le panier"));
  await p.shot(`parcours-${view}-panier`);
  await p.click(byText('[role="dialog"] button', "Continuer"));
  await p.click(byText('[role="dialog"] label', "À emporter").replace("startsWith", "includes"));
  await p.type("#checkout-fullName", "Client Test");
  await p.type("#checkout-phone", "0600000000");
  await p.click(byText('[role="dialog"] label', "Espèces").replace("startsWith", "includes"));
  await p.click(byText('[role="dialog"] button', "Voir le récapitulatif"));
  await p.until(`!!(${byText('[role="dialog"] button', "Confirmer sur WhatsApp")})`, 3000);
  await p.shot(`parcours-${view}-recapitulatif`);
  await p.click(byText('[role="dialog"] button', "Confirmer sur WhatsApp"));
  const order = decodeURIComponent((await p.evaluate("window.__opened")) ?? "");
  check(
    `parcours ${view} : message WhatsApp complet`,
    order.startsWith("https://api.whatsapp.com/send?phone=212675565913") && order.includes(simple.name) && order.includes("Gyoza — Crevettes") && order.includes(String(Number(simple.price) + Number(shrimp.price))),
    order,
  );
  check(`parcours ${view} : aucune erreur`, p.errors.length === 0, p.errors);
  await p.goto("/menu?actualisation");
  check(`parcours ${view} : rechargement, menu complet`, (await p.evaluate(VISIBLE_DISHES)) === dishCount);
  await p.close();
}

/* ---------- Liens directs, 404, clic pendant l'hydratation, préférences ---------- */
async function links() {
  const visible = (id) => `(()=>{const r=document.getElementById(${JSON.stringify(id)})?.getBoundingClientRect();return !!r&&r.top>=0&&r.top<innerHeight*0.7})()`;
  const midiAnchor = await (async () => {
    const p = await open("/#formules-midi", { at: LUNCH });
    check("ancien lien /#formules-midi → /formules#formules-midi", await p.until(`location.pathname==="/formules"&&location.hash==="#formules-midi"`));
    await p.until(`scrollY>200||false`, 3000);
    const id = await p.evaluate(`[...document.querySelectorAll("section[id]")].find(s=>/Midi/.test(s.querySelector("h2")?.textContent))?.id`);
    check("/formules#formules-midi : arrivée sur la section", await p.until(visible(id), 4000));
    await p.close();
    return id;
  })();
  const dish = data.products.find((x) => x.name === "Pad Thaï").id;
  for (const [hash, id] of [[`/menu#plat-${dish}`, `plat-${dish}`], [`/formules#${midiAnchor}`, midiAnchor]]) {
    const p = await open(hash, { view: "pc", at: LUNCH });
    check(`lien direct ${hash}`, await p.until(visible(id), 4000));
    check(`lien direct ${hash} : aucune erreur`, p.errors.length === 0, p.errors);
    await p.close();
  }
  const home = await open("/#infos", { view: "pc" });
  check("lien direct /#infos", await home.until(visible("infos"), 4000));
  // Bouton de la bannière, page ouverte en haut (le défilement animé vers #infos déplacerait la cible).
  await home.goto("/");
  await home.click(byText('main a[href="/menu"]', "Voir le Menu"));
  check("accueil : « Voir le Menu » ouvre le menu", await home.until(`location.pathname==="/menu"&&${VISIBLE_DISHES}===${dishCount}`));
  await home.close();

  const nav = await open("/");
  await nav.click(label("Ouvrir la navigation"));
  check("accueil mobile : panneau de navigation", await nav.evaluate(`!document.querySelector('header nav[id]').hidden`));
  await nav.close();

  const reduced = await open("/menu", { reducedMotion: true });
  check("animations réduites : aucune erreur", reduced.errors.length === 0, reduced.errors);
  await reduced.close();

  for (const view of ["mobile", "pc"]) {
    const p = await open("/une-page-inconnue", { view });
    check(`page 404 ${view} : liens accueil et carte`, await p.evaluate(`!!${q('a[href="/"]')}&&!!${q('a[href="/menu"]')}&&document.documentElement.scrollWidth<=innerWidth`));
    await p.shot(`404-${view}`);
    await p.close();
  }

  // Clic avant la fin de l'hydratation : React le rejoue, rien n'est perdu.
  const early = await open("/menu", {
    init: `addEventListener("DOMContentLoaded",()=>{const t=setInterval(()=>{const r=document.getElementById("root");if(!r||!Object.keys(r).some(k=>k.startsWith("__reactContainer")))return;clearInterval(t);const c=[...document.querySelectorAll('li[id^="plat-"] button[aria-label^="Ajouter"]')].pop();window.__early=!Object.keys(c).some(k=>k.startsWith("__reactFiber"));c.click()},0)});`,
  });
  check("clic pendant l'hydratation : pris en compte, sans erreur", early.errors.length === 0 && (await early.evaluate("window.__early")) === true && (await early.until(`!!(${byText("button", "Voir le panier")})`, 3000)), { avantHydratation: await early.evaluate("window.__early"), erreurs: early.errors });
  await early.close();
}

/* ---------- JavaScript en retard, connexion lente ---------- */
async function slowJs() {
  const variants = new Set(data.product_variants.map((v) => v.product_id));
  const plain = data.products.filter((x) => x.is_active && x.category_id === "starters" && !variants.has(x.id));
  const gyoza = data.products.find((x) => x.name === "Gyoza").id;
  const plus = (id) => `${q(`#plat-${id}`)}.querySelector('button[aria-label^="Ajouter"]')`;
  const choose = (id) => `[...${q(`#plat-${id}`)}.querySelectorAll('button[aria-label^="Choisir"]')].pop()`;
  const items = `Number((${byText("button", "Voir le panier")})?.parentElement.innerText.match(/(\\d+) ARTICLE/i)?.[1]??0)`;
  const dialogs = `document.querySelectorAll('[role="dialog"]').length`;

  const p = await open("/menu", { holdJs: true });
  check("JS retenu : React absent, boutons affichés", await p.evaluate(`!Object.keys(${q("#root")}).some(k=>k.startsWith("__reactContainer"))&&!!${plus(plain[0].id)}`));
  for (let i = 0; i < 3; i += 1) await p.click(plus(plain[0].id));
  await p.click(`${q(`#plat-${plain[0].id}`)}.querySelector('button[aria-hidden]')`);
  await p.click(plus(plain[1].id));
  check("JS retenu : rien n'est ajouté avant React", (await p.evaluate(items)) === 0);
  await p.releaseJs();
  await p.ready();
  await sleep(800);
  check("clics avant React : un seul ajout par plat, aucun perdu", (await p.evaluate(items)) === 2, await p.evaluate(items));
  await p.click(plus(plain[0].id));
  check("ensuite, un clic = un ajout", (await p.evaluate(items)) === 3, await p.evaluate(items));
  check("clics avant React : aucune erreur", p.errors.length === 0, p.errors);
  await p.close();

  const d = await open("/menu", { holdJs: true });
  await d.click(choose(gyoza));
  await d.click(plus(plain[0].id));
  await d.click(choose(gyoza));
  await d.releaseJs();
  await d.ready();
  await sleep(800);
  check("plat à choix avant React : une seule fenêtre, l'autre plat ajouté", (await d.evaluate(dialogs)) === 1 && (await d.evaluate(items)) === 1, { fenetres: await d.evaluate(dialogs), articles: await d.evaluate(items) });
  await d.click(byText('[role="dialog"] button', "Annuler"));
  check("fenêtre refermée : panier inchangé", (await d.evaluate(dialogs)) === 0 && (await d.evaluate(items)) === 1);
  await d.close();

  for (const [state, at, expected] of [["ouverte", LUNCH, 1], ["fermée", NIGHT, 0]]) {
    const m = await open("/formules", { holdJs: true, at });
    await m.evaluate(`[...document.querySelectorAll(".midi-when-open button")].find(b=>!/Duo/.test(b.getAttribute("aria-label"))).click()`);
    await m.releaseJs();
    await m.ready();
    await sleep(800);
    check(`Formule Midi ${state}, clic avant React : ${expected} au panier`, (await m.evaluate(items)) === expected, await m.evaluate(items));
    await m.close();
  }

  const h = await open("/", { holdJs: true });
  await h.click(label("Ouvrir la navigation"));
  await h.releaseJs();
  await h.ready();
  await sleep(500);
  check("accueil : navigation demandée avant React, ouverte ensuite", await h.evaluate(`!${q("header nav[id]")}.hidden`));
  await h.close();

  // Vraie molette pendant l'attente : la page ne bouge plus toute seule ensuite.
  const dish = data.products.find((x) => x.name === "Pad Thaï").id;
  for (const path of ["/menu", `/menu#plat-${dish}`, "/formules#formules-midi"]) {
    const w = await open(path, { view: "pc", holdJs: true });
    for (let i = 0; i < 4; i += 1) {
      await w.s("Input.dispatchMouseEvent", { type: "mouseWheel", x: 600, y: 600, deltaX: 0, deltaY: 300 });
      await sleep(100);
    }
    await sleep(500);
    // Ce que voit le client : le plat au milieu de l'écran et sa hauteur (scrollY varie si le haut change).
    const seen = `(()=>{const e=document.elementFromPoint(640,450).closest("section li,section")||document.body;window.__seen??=e;return Math.round(window.__seen.getBoundingClientRect().top)})()`;
    const moved = (await w.evaluate("scrollY")) > 200;
    const before = await w.evaluate(seen);
    await w.releaseJs();
    await w.ready();
    await sleep(1000);
    const after = await w.evaluate(seen);
    check(`${path} : position du client conservée à l'arrivée de React`, moved && Math.abs(after - before) < 10, { moved, before, after });
    await w.close();
  }

  const a = await open(`/menu#plat-${dish}`, { holdJs: true });
  const gapToBars = `Math.round(${q(`#plat-${dish}`)}.getBoundingClientRect().top-${q('nav[aria-label="Catégories du menu"]')}.getBoundingClientRect().bottom)`;
  const early0 = await a.evaluate(gapToBars);
  await a.releaseJs();
  await a.ready();
  await sleep(1000);
  const late0 = await a.evaluate(gapToBars);
  check("/menu#plat-… : plat visible sous les barres avant React, puis inchangé", early0 >= 0 && early0 < 40 && Math.abs(late0 - early0) < 10, { early0, late0 });
  await a.close();

  // 3G lente et processeur ralenti : clics répétés jusqu'à l'activation.
  const g = await open("/menu", { slow: true });
  const early = !(await g.ready(50));
  await g.click(plus(plain[2].id));
  await g.click(plus(plain[2].id));
  await g.ready(45_000);
  await sleep(2500);
  check("3G lente : clics faits avant l'activation, un seul ajout", early && (await g.evaluate(items)) === 1, { early, items: await g.evaluate(items) });
  check("3G lente : aucune erreur", g.errors.length === 0, g.errors);
  await g.close();
}

/* ---------- Ouverture, actualisation, retour, zoom ---------- */
async function position() {
  const p = await open("/menu");
  check("ouverture : haut de page, échelle 1", (await p.evaluate("scrollY")) === 0 && (await p.evaluate("visualViewport.scale")) === 1);
  await sleep(700);
  check("zoom : libre après le chargement", !(await p.evaluate(`${q("meta[name=viewport]")}.content`)).includes("maximum-scale"));
  await p.evaluate(`scrollTo({top:4000,behavior:"instant"})`);
  await p.s("Page.reload");
  await sleep(300);
  await p.until(`document.readyState==="complete"`);
  await p.ready();
  await sleep(600);
  check("actualisation après défilement : haut de page", (await p.evaluate("scrollY")) === 0, await p.evaluate("scrollY"));
  await p.evaluate(`scrollTo({top:4000,behavior:"instant"})`);
  await p.goto("/");
  await p.evaluate("history.back()");
  await p.until(`location.pathname==="/menu"&&document.readyState==="complete"`);
  await p.ready();
  await sleep(600);
  check("retour arrière : menu complet et actif, sans erreur", (await p.evaluate(VISIBLE_DISHES)) === dishCount && p.errors.length === 0, p.errors);
  await p.close();

  const t = await open("/menu", { holdJs: true });
  await t.click(`document.querySelectorAll("nav a[data-cat]")[3]`);
  await sleep(900);
  const gap = `Math.round(document.querySelectorAll("main section h2")[3].getBoundingClientRect().top-${q('nav[aria-label="Catégories du menu"]')}.getBoundingClientRect().bottom)`;
  const tapped = await t.evaluate(gap);
  check("onglet touché avant React : titre visible sous la barre", tapped >= 0 && tapped < 40, tapped);
  await t.releaseJs();
  await t.ready();
  await sleep(1800);
  const kept = await t.evaluate(gap);
  check("onglet touché avant React : position gardée ensuite", kept >= 0 && kept < 100, kept);
  await t.close();
}

/* ---------- M04 : accueil, page Menu, anciens liens, page Formules, panier commun ---------- */
async function m04Pages() {
  for (const view of ["mobile", "tablette", "pc"]) {
    const h = await open("/", { view });
    const hero = await h.evaluate(`(()=>{const a=[...document.querySelectorAll("main section:first-of-type a")].map(e=>{const r=e.getBoundingClientRect();return{t:e.textContent.trim(),h:e.getAttribute("href"),l:r.left,r:r.right,top:r.top,b:r.bottom,fit:e.scrollWidth<=e.clientWidth}});return{a,w:innerWidth,vh:innerHeight,header:document.querySelector("header").innerText}})()`);
    check(`accueil ${view} : header sans « Commander »`, !/Commander/i.test(hero.header) && /Kaytôri Sushi/.test(hero.header), hero.header);
    const [m, f] = hero.a;
    check(`accueil ${view} : « Voir le Menu » et « Formules & Promotions », bonnes destinations`,
      hero.a.length === (newYear.enabled ? 3 : 2) && m.t === "Voir le Menu" && m.h === "/menu" && f.t === "Formules & Promotions" && f.h === "/formules", hero);
    if (view !== "pc") {
      await h.click('document.querySelector("header button[aria-expanded]")');
      // Clic intercepté : le lien est vérifié sans ouvrir Google Maps.
      await h.evaluate(`document.addEventListener("click",e=>{const a=e.target.closest("a");if(a?.target==="_blank"){e.preventDefault();window.__lien=a.href}})`);
      await h.click(`[...document.querySelectorAll("header a")].find(e=>e.textContent.startsWith("Localisation"))`);
      check(`accueil ${view} : menu ☰ « Localisation » ouvre Google Maps et se referme`, await h.until(`/^https:\\/\\/(www\\.google\\.[a-z.]+\\/maps|maps\\.google\\.|maps\\.app\\.goo\\.gl|goo\\.gl\\/maps)/.test(window.__lien)&&document.querySelector("header button[aria-expanded]").getAttribute("aria-expanded")==="false"`));
    }
    await h.click(byText('main a[href="/formules"]', "Formules & Promotions"));
    check(`accueil ${view} : le bouton ouvre /formules`, await h.until(`location.pathname==="/formules"&&${VISIBLE_DISHES}===${COUNTS["/formules"]}`));
    await h.close();
  }

  for (const w of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    const h = await open("/", { view: [w, w < 700 ? 844 : 900, 1, w < 1024] });
    await sleep(1300); // fin de l'animation d'arrivée
    const r = await h.evaluate(`(()=>{const w=document.documentElement.clientWidth,a=[...document.querySelectorAll("main section:first-of-type a")].map(e=>{const r=e.getBoundingClientRect(),g=document.createRange();g.selectNodeContents(e);const t=g.getBoundingClientRect(),c=getComputedStyle(e);return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,tw:t.width,th:t.height,off:Math.abs((t.left+t.right-r.left-r.right)/2)+Math.abs((t.top+t.bottom-r.top-r.bottom)/2),st:["backgroundColor","color","fontFamily","fontSize","fontWeight","borderRadius","boxShadow"].map(k=>c[k]).join("|")}});return{a,w,vh:innerHeight,over:document.documentElement.scrollWidth>w}})()`);
    const [m, f] = r.a;
    check(`accueil ${w} px : deux boutons de mêmes dimensions et de même style`, Math.abs(m.w - f.w) < 0.1 && m.h === f.h && m.st === f.st, r);
    check(`accueil ${w} px : largeur réglée sur le texte (marges de 12 à 28 px), sur une ligne, textes centrés`, f.w - f.tw >= 23 && f.w - f.tw <= 57 && f.th < 30 && m.off < 1.5 && f.off < 1.5, r);
    check(`accueil ${w} px : ${w < 350 ? "empilés" : "côte à côte"}, sans chevauchement ni débordement`, (w < 350 ? m.b < f.t && m.l === f.l : m.t === f.t && f.l - m.r >= 8) && m.l >= 12 && f.r <= r.w - 12 && f.b < r.vh && !r.over, r);
    await h.close();
  }

  const tabs = `[...document.querySelectorAll("nav a[data-cat]")].map(e=>e.dataset.cat)`;
  const titles = `[...document.querySelectorAll("main section h2")].map(e=>e.querySelector("span.min-w-0").textContent)`;
  const names = data.categories.filter((c) => c.is_active && c.id !== "formules-promos").sort((a, b) => a.sort_order - b.sort_order).map((c) => c.name);
  const sections = FORMULE_SECTIONS.map((id) => data.formule_sections.find((s) => s.id === id).name);
  for (const [path, expected] of [["/menu", names], ["/formules", sections]]) {
    const p = await open(path);
    const [nav, shown] = [await p.evaluate(tabs), await p.evaluate(titles)];
    check(`${path} : ${expected.length} catégories dans l'ordre, dès « ${expected[0]} »`, JSON.stringify(nav) === JSON.stringify(expected) && shown.length === expected.length && shown.every((t, i) => t.startsWith(expected[i])), { nav, shown });
    await p.click(`document.querySelector('h1~a[href="/"]')`);
    check(`${path} : bouton « Accueil » vers l'accueil`, await p.until(`location.pathname==="/"`));
    await p.close();
  }

  const seen = (id) => `(()=>{const r=document.getElementById(${JSON.stringify(id)})?.getBoundingClientRect();return !!r&&r.top>=0&&r.top<innerHeight*0.7})()`;
  for (const id of ["menu-cat-formules-solo-duo-family", "menu-cat-formules-midi", "menu-cat-box-promotion", "plat-formule-master-box"]) {
    const p = await open(`/menu#${id}`);
    check(`ancien lien /menu#${id} → /formules, sur la cible`, (await p.until(`location.pathname==="/formules"&&location.hash==="#${id}"`)) && (await p.until(seen(id), 4000)) && p.errors.length === 0, [await p.evaluate("location.href"), p.errors]);
    await p.close();
  }
  const inPage = await open("/menu");
  await inPage.evaluate(`location.hash="#menu-cat-box-promotion"`);
  check("ancre d'une formule choisie depuis /menu → /formules", await inPage.until(`location.pathname==="/formules"&&location.hash==="#menu-cat-box-promotion"`));
  await inPage.goto("/menu#menu-cat-nigiri");
  check("/menu#menu-cat-nigiri reste sur /menu", (await inPage.evaluate("location.pathname")) === "/menu" && (await inPage.until(seen("menu-cat-nigiri"), 4000)));
  await inPage.click(label("Rechercher un plat ou une catégorie"));
  await inPage.type('input[type="search"]', "zen box");
  await inPage.until(`!!${q('[role="option"]')}`);
  await inPage.click(q('[role="option"]'));
  check("recherche d'une formule depuis /menu → sa carte sur /formules", (await inPage.until(`location.pathname==="/formules"`)) && (await inPage.until(seen("plat-formule-zen-box"), 4000)));
  await inPage.close();
}

/** Grille : deux cartes par ligne, affiches entières, prix, boutons, sans débordement, aux largeurs demandées. */
async function m04Grid() {
  const money = (n) => Number(n).toFixed(2).replace(".", ",");
  const widths = [320, 360, 375, 390, 430, 768, 1024, 1440];
  await Promise.all(widths.map(async (w) => {
    const p = await open("/formules", { view: [w, w < 700 ? 844 : 900, w < 700 ? 2 : 1, w < 1024], at: LUNCH });
    const banner = await p.evaluate(`(()=>{const s=document.querySelector("h1").closest("section"),r=e=>{const b=e.getBoundingClientRect();return{l:b.left,r:b.right,t:b.top,b:b.bottom,h:b.height}},i=s.querySelector("img"),a=s.querySelector("a"),h=document.querySelector("h1");return{s:r(s),h:r(h),a:r(a),href:a.getAttribute("href"),t:h.textContent,line:parseFloat(getComputedStyle(h).lineHeight),img:i.complete&&i.naturalWidth,page:document.documentElement.clientWidth}})()`); // page : largeur sans barre de défilement
    check(`formules ${w} px : bannière pleine largeur, titre sur une ligne et bouton centrés, hauteur ≤ 310 px`,
      banner.img > 0 && banner.s.l === 0 && banner.s.r === banner.page && banner.s.h <= 310 && banner.t === "Formules & Promotions" && banner.href === "/" && banner.h.h < 1.5 * banner.line &&
      [banner.h, banner.a].every((e) => Math.abs((e.l + e.r) / 2 - banner.page / 2) < 1 && e.t >= banner.s.t && e.b <= banner.s.b) && banner.h.b < banner.a.t && banner.a.h >= 44, banner);
    const heights = `[...document.querySelectorAll('li[id^="plat-"]')].map(e=>e.getBoundingClientRect().height)`;
    const before = await p.evaluate(heights);
    // Une unité de chaque formule sans choix : état le plus chargé de la carte (« − », « + », pastille).
    await p.evaluate(`document.querySelectorAll('li[id^="plat-"] button[aria-label^="Ajouter"]:not([aria-haspopup])').forEach(b=>b.click())`);
    await p.evaluate(`Promise.all([...document.querySelectorAll('li[id^="plat-"] img')].map(i=>{i.loading="eager";return i.complete||new Promise(r=>{i.onload=i.onerror=r})}))`);
    await sleep(300);
    const cards = await p.evaluate(`[...document.querySelectorAll("main section")].flatMap((s,k)=>[...s.querySelectorAll('li[id^="plat-"]')].map((e,i)=>{
      const b=x=>{const r=x.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
      const im=e.querySelector("img"),price=e.querySelector(".bg-gold-price"),h=e.querySelector("h3"),plus=e.querySelector('[aria-label^="Ajouter"]'),minus=e.querySelector('[aria-label^="Retirer"]'),text=h.nextElementSibling,more=e.querySelector("[aria-expanded]"),lh=parseFloat(getComputedStyle(text).lineHeight);
      return{k,i,id:e.id.slice(5),card:b(e),img:b(im),nat:[im.naturalWidth,im.naturalHeight],name:h.textContent,price:price.textContent,priceBox:b(price),h:b(h),text:b(text),lines:Math.round(text.clientHeight/lh),size:parseFloat(getComputedStyle(text).fontSize),cutOff:text.scrollHeight>text.clientHeight+3,more:!!more&&getComputedStyle(more).visibility==="visible",wide:h.scrollWidth>h.clientWidth+1,plus:b(plus),minus:minus&&b(minus)}}))`);
    check(`formules ${w} px : ${formules.length} cartes, noms et prix du catalogue, dans l'ordre`, cards.length === formules.length && cards.every((c, i) => c.id === formules[i].id && c.name === formules[i].name && c.price === `${Number(formules[i].price)} DH`), cards.map((c) => [c.id, c.name, c.price]));
    check(`formules ${w} px : deux cartes par ligne, de même taille dans une section`, cards.every((c, i) => {
      // Sous 360 px, un nom long peut prendre deux lignes : hauteur alors égale par rangée seulement.
      const prev = cards[i - 1], same = w < 360 ? (c.i % 2 ? prev : c) : cards.find((x) => x.k === c.k);
      return Math.abs(c.card.w - cards[0].card.w) < 1 && Math.abs(c.card.h - same.card.h) < 1.5 && (c.i % 2 ? Math.abs(prev.card.t - c.card.t) < 1 && c.card.l > prev.card.r : c.i === 0 || c.card.t > prev.card.b);
    }), cards.map((c) => [c.id, c.card]));
    check(`formules ${w} px : affiches chargées, dans le cadre New Year Box, rognées de moins de 5 % (décor)`, cards.every((c) => c.nat[0] > 0 && Math.abs(c.img.w / c.img.h - 1167 / 1280) < 0.01 && c.nat[0] / c.nat[1] / (1167 / 1280) > 0.95), cards.map((c) => [c.id, c.nat, c.img.w, c.img.h]));
    const after = await p.evaluate(heights);
    check(`formules ${w} px : même hauteur de carte avec ou sans quantité`, before.length === after.length && before.every((h, i) => Math.abs(h - after[i]) < 0.5), { before, after });
    check(`formules ${w} px : nom, texte (3 lignes au plus) puis prix sous l'affiche ; texte entier ou « Voir plus », ≥ 12 px`, cards.every((c) => c.h.t >= c.img.b && c.text.t >= c.h.b && c.priceBox.t >= c.text.b && c.priceBox.b <= c.card.b && c.lines <= 3 && c.size >= 12 && !c.wide && c.cutOff === c.more), cards.map((c) => [c.id, c.lines, c.size, c.cutOff, c.more, c.wide]));
    check(`formules ${w} px : « − » et « + » à droite du prix, dans la carte, ≥ 36 px`, cards.every((c) => c.plus.r <= c.card.r && c.plus.b <= c.card.b && c.plus.w >= 36 && c.plus.h >= 36 && c.priceBox.r <= (c.minus ?? c.plus).l + 0.5 && (!c.minus || (c.minus.h >= 36 && Math.abs(c.minus.t - c.plus.t) < 1 && c.minus.r <= c.plus.l + 0.5))), cards.map((c) => [c.id, c.plus, c.minus, c.priceBox]));
    // « Voir plus » : texte entier par-dessus l'affiche, sans bouger la grille ; même bouton pour refermer.
    const opened = await p.evaluate(`(async()=>{const wait=()=>new Promise(r=>setTimeout(r,200)),list=[...document.querySelectorAll('li[id^="plat-"] [aria-expanded]')].filter(x=>getComputedStyle(x).visibility==="visible"),hs=()=>[...document.querySelectorAll('li[id^="plat-"]')].map(e=>e.getBoundingClientRect().height);list.forEach(x=>x.click());await wait();
      const bad=list.filter(x=>{const li=x.closest("li"),o=li.querySelector("[data-full-description]");if(!o||x.textContent!=="Voir moins")return true;const r=o.getBoundingClientRect(),c=li.getBoundingClientRect();return r.top<c.top||r.left<c.left||r.right>c.right||o.scrollHeight>o.clientHeight+1||o.lastElementChild.textContent!==li.querySelector("h3").nextElementSibling.textContent}).map(x=>x.closest("li").id);
      const during=hs(),over=document.documentElement.scrollWidth>innerWidth;return{n:list.length,bad,during,over}})()`);
    await p.shot(`formules-${w}-voir-plus`);
    const closed = await p.evaluate(`(async()=>{document.querySelectorAll('[aria-expanded="true"]').forEach(x=>x.click());await new Promise(r=>setTimeout(r,200));return document.querySelectorAll("[data-full-description]").length})()`);
    check(`formules ${w} px : « Voir plus » montre toute la composition sans bouger la grille, « Voir moins » referme`, opened.n > 0 && opened.bad.length === 0 && !opened.over && closed === 0 && opened.during.every((h, i) => Math.abs(h - after[i]) < 0.5), { ...opened, closed });
    check(`formules ${w} px : ni débordement ni rangée défilante, aucune erreur`, (await p.evaluate(`document.documentElement.scrollWidth<=innerWidth&&![...document.querySelectorAll("main *")].some(e=>/auto|scroll/.test(getComputedStyle(e).overflowX))`)) && p.errors.length === 0, p.errors);
    await p.shot(`formules-${w}`);
    if (newYear.enabled) {
      // Carte d'une box en promotion et carte New Year Box : mêmes mesures, mêmes styles, élément par élément.
      const card = (id) => `(()=>{const li=document.getElementById(${JSON.stringify(id)}),o=li.getBoundingClientRect();return JSON.stringify([...li.querySelectorAll("*")].filter(e=>!e.closest(".sr-only")).map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e),text=/^(H3|P)$/.test(e.tagName)||e.matches(".bg-gold-price");return[e.tagName,...[r.left-o.left,r.top-o.top,text?0:r.width,r.height].map(v=>Math.round(v)),...["fontFamily","fontSize","fontWeight","lineHeight","color","backgroundColor","backgroundImage","borderRadius","borderColor","borderWidth","boxShadow","padding","margin","gap"].map(k=>c[k])]}))})()`;
      await p.goto("/formules");
      await p.evaluate(`sessionStorage.clear();localStorage.clear()`);
      await p.goto("/formules?vide");
      const promo = await p.evaluate(card("plat-formule-zen-box"));
      const widths = `[document.querySelector('li[id^="plat-"]').getBoundingClientRect().width,document.querySelector('li[id^="plat-"]').getBoundingClientRect().left]`;
      const mine = await p.evaluate(widths);
      await p.goto("/new-year-box");
      const festive = await p.evaluate(card("plat-new-year-zen-box"));
      check(`formules ${w} px : carte identique à celle de /new-year-box (mesures, polices, couleurs, ombres)`, promo === festive && promo.length > 500, [promo, festive]);
      check(`formules ${w} px : même largeur et même position de carte que /new-year-box`, JSON.stringify(mine) === JSON.stringify(await p.evaluate(widths)), mine);
    }
    await p.close();
  }));

  const z = await open("/formules", { at: LUNCH });
  const zoom = `${q("#plat-formule-zen-box")}.querySelector('button[aria-label^="Agrandir"]')`;
  await z.click(zoom);
  check("affiche agrandie : entière à l'écran", await z.until(`(()=>{const i=${q('[role="dialog"] img')};if(!i?.complete)return false;const r=i.getBoundingClientRect();return r.width>300&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&Math.abs(r.width/r.height/(i.naturalWidth/i.naturalHeight)-1)<0.02})()`));
  await z.s("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(150);
  check("affiche agrandie : Échap la ferme, focus rendu, rien au panier", await z.evaluate(`!${q('[role="dialog"]')}&&document.activeElement===${zoom}&&!(${byText("button", "Voir le panier")})&&document.body.style.overflow===""`));
  await z.close();
}

/** Bannières de /menu et /formules : même composant, donc mêmes mesures et mêmes styles à chaque largeur. */
async function m04Banner() {
  // Accueil : même barre que /menu (logo, nom, signature, WhatsApp, hauteur, fond), « ☰ » à droite de WhatsApp.
  await Promise.all([320, 375, 390, 768, 1024, 1440].map(async (w) => {
    const read = `(()=>{const h=document.querySelector("header"),r=e=>{const b=e.getBoundingClientRect();return[b.left,b.top,b.width,b.height].map(x=>Math.round(x*10)/10)},st=(e,k)=>k.map(x=>getComputedStyle(e)[x]),home=h.querySelector('a[href="/"]'),name=home.nextElementSibling.children[0],tag=home.nextElementSibling.children[1],wa=h.querySelector('a[href*="whatsapp"]'),f=["fontFamily","fontSize","fontWeight","color","letterSpacing"];
      const range=e=>{const g=document.createRange();g.selectNodeContents(e);return r(g)};
      return{same:JSON.stringify([Math.round(h.getBoundingClientRect().height),st(h,["backgroundColor"]),r(home),range(name),st(name,f),range(tag),st(tag,f),r(wa).slice(1),st(wa,[...f,"borderColor","borderRadius"]),wa.href]),name:name.textContent,fits:name.scrollWidth<=name.clientWidth,tagRight:range(tag)[0]+range(tag)[2],wa:r(wa),burger:(b=>b.getClientRects().length?r(b):null)(h.querySelector("button[aria-expanded]")),over:document.documentElement.scrollWidth>innerWidth}})()`;
    const [a, b] = await Promise.all(["/", "/menu"].map(async (path) => {
      const p = await open(path, { view: [w, w < 700 ? 844 : 900, 1, w < 1024] });
      const r = await p.evaluate(read);
      await p.close();
      return r;
    }));
    check(`accueil ${w} px : en-tête identique à celui de /menu`, a.same === b.same, [a.same, b.same]);
    check(`accueil ${w} px : marque entière, WhatsApp${w < 1024 ? " à gauche du menu ☰" : ", navigation sans ☰"}, sans chevauchement ni débordement`,
      a.fits && !a.over && a.tagRight <= a.wa[0] && (w < 1024 ? !!a.burger && a.wa[0] + a.wa[2] <= a.burger[0] && a.burger[2] >= 40 && a.burger[3] >= 44 && a.burger[0] + a.burger[2] <= w : !a.burger), a);
  }));
  await Promise.all([320, 375, 390, 768, 1024, 1440].map(async (w) => {
    const p = await open("/menu", { view: [w, w < 700 ? 844 : 900, 1, w < 1024] });
    const read = `(()=>{const s=document.querySelector("#menu-titre,#formules-titre").closest("section"),h=s.querySelector("h1,h2"),a=s.querySelector("a"),st=(e,k)=>{const c=getComputedStyle(e);return k.map(x=>c[x])},r=e=>{const b=e.getBoundingClientRect();return[b.top,b.height]},c=e=>{const b=e.getBoundingClientRect();return Math.abs((b.left+b.right)/2-document.documentElement.clientWidth/2)<1};
      return{same:JSON.stringify([r(s),r(h),r(a),st(h,["fontFamily","fontSize","fontWeight","color","textShadow","letterSpacing"]),st(a,["backgroundColor","color","borderColor","borderWidth","borderRadius","fontSize","fontFamily"]),[...s.querySelectorAll("[aria-hidden]:not(svg)")].map(e=>[r(e),...st(e,["backgroundImage"])])]),
      title:h.textContent,link:a.textContent,href:a.getAttribute("href"),centered:c(h)&&c(a),photo:s.querySelector("img").naturalWidth>0,over:document.documentElement.scrollWidth>innerWidth}})()`;
    const wa = await p.evaluate(`(()=>{const h=document.querySelector("header"),a=h.querySelector('a[href*="whatsapp"]'),b=h.querySelector("p.truncate"),r=a.getBoundingClientRect(),o=h.querySelector("button").getBoundingClientRect();return{href:a.href,target:a.target,text:a.innerText.trim(),w:r.width,h:r.height,right:r.right<=document.documentElement.clientWidth-8,gap:r.left-o.right,lines:a.scrollWidth<=a.clientWidth+1,brand:b.scrollWidth<=b.clientWidth,calls:h.querySelectorAll('a[href^="tel:"]').length}})()`);
    check(`en-tête ${w} px : bouton WhatsApp du restaurant (nouvel onglet), marque entière, sans chevauchement`,
      wa.href === "https://api.whatsapp.com/send?phone=212675565913" && wa.target === "_blank" && wa.calls === 0 && (w < 360 || wa.text === "WhatsApp") &&
      wa.w >= 40 && wa.h >= 40 && wa.right && wa.gap >= 6 && wa.lines && wa.brand, wa);
    const menu = await p.evaluate(read);
    await p.shot(`banniere-menu-${w}`);
    await p.click(`document.querySelector('#menu-titre~a[href="/"]')`);
    const home = await p.until(`location.pathname==="/"&&document.readyState==="complete"&&!!document.querySelector('main a[href="/formules"]')`);
    await p.click(`document.querySelector('main a[href="/formules"]')`);
    const went = home && (await p.until(`location.pathname==="/formules"&&document.readyState==="complete"`));
    await p.ready();
    const formules = await p.evaluate(read);
    check(`bannière ${w} px : « Menu » et bouton « Accueil » centrés, photo chargée, sans débordement`, menu.title === "Menu" && menu.link === "Accueil" && menu.href === "/" && menu.centered && menu.photo && !menu.over, menu);
    check(`bannière ${w} px : hauteur, filtre, titre, séparateur et bouton identiques à /formules`, menu.same === formules.same, [menu.same, formules.same]);
    await p.click(`document.querySelector('#formules-titre~a[href="/"]')`);
    check(`bannière ${w} px : « Accueil » ramène à l'accueil depuis les deux pages`, went && (await p.until(`location.pathname==="/"`)) && p.errors.length === 0, p.errors);
    await p.close();
  }));
}

async function m04Cart(view) {
  const p = await open("/menu", { view, at: LUNCH });
  const starters = published.filter((x) => x.category_id === "starters" && !data.product_variants.some((v) => v.product_id === x.id));
  const [dish, zen] = [starters[0], published.find((x) => x.id === "formule-zen-box")];
  const add = (id) => `${q(`#plat-${id}`)}.querySelector('button[aria-label^="Ajouter"]')`;
  const bar = `(${byText("button", "Voir le panier")})?.parentElement.innerText.replace(/\\s+/g," ")??""`;
  const has = (n, total) => p.until(`(()=>{const t=${bar};return t.includes("${n} ARTICLE")&&t.includes("${total.toFixed(2).replace(".", ",")} DH")})()`, 4000);
  // D'une page à l'autre par l'accueil : bouton « Accueil » de la bannière, puis bouton de la page.
  const go = (path) => p.click(`document.querySelector('h1~a[href="/"]')`).then(() => p.until(`location.pathname==="/"&&document.readyState==="complete"&&!!document.querySelector('main a[href="${path}"]')`)).then(() => p.click(`document.querySelector('main a[href="${path}"]')`)).then(() => p.until(`location.pathname==="${path}"&&document.readyState==="complete"`)).then(() => p.ready());
  let total = 2 * dish.price;

  await p.click(add(dish.id));
  await p.click(add(dish.id));
  check(`panier ${view} : 2 plats depuis /menu`, await has(2, total), await p.evaluate(bar));
  await go("/formules");
  check(`panier ${view} : retrouvé sur /formules`, await has(2, total), await p.evaluate(bar));
  check(`panier ${view} : retrouvé sans annonce d'ajout`, (await p.evaluate(`[...document.querySelectorAll('[aria-live="polite"]')].map(e=>e.textContent).join("")`)) === "");
  await p.click(add(zen.id));
  total += zen.price;
  check(`panier ${view} : formule ajoutée au même panier`, await has(3, total), await p.evaluate(bar));
  await p.click(add("f1f534eefe"));
  await p.click(byText('[role="dialog"] label', "Saté"));
  await p.click(byText('[role="dialog"] button', "Ajouter 1 pour"));
  total += published.find((x) => x.id === "f1f534eefe").price;
  check(`panier ${view} : Formule Duo 2 avec son plat au choix`, await has(4, total), await p.evaluate(bar));
  await go("/menu");
  check(`panier ${view} : quantités conservées de retour sur /menu`, (await has(4, total)) && (await p.evaluate(`${q(`#plat-${dish.id}`)}.querySelector('[aria-label="2 au panier"]')!==null`)), await p.evaluate(bar));
  await p.s("Page.reload");
  await sleep(300);
  await p.until(`document.readyState==="complete"`);
  await p.ready();
  check(`panier ${view} : conservé après actualisation`, await has(4, total), await p.evaluate(bar));

  // Retour arrière (deux fois : l'accueil est entre les deux) : la page peut ressortir de la mémoire avec un ancien panier.
  await p.click(add(dish.id));
  total += dish.price;
  await p.evaluate("history.go(-2)");
  await p.until(`location.pathname==="/formules"&&document.readyState==="complete"`);
  await p.ready();
  check(`panier ${view} : à jour après le bouton Retour`, await has(5, total), await p.evaluate(bar));
  await p.click(`${q(`#plat-${zen.id}`)}.querySelector('button[aria-label^="Retirer"]')`);
  total -= zen.price;
  check(`panier ${view} : « − » retire la formule`, await has(4, total), await p.evaluate(bar));
  await p.click(add(zen.id));
  total += zen.price;

  // Détail : quantité, suppression d'une ligne, sous-totaux.
  await p.click(byText("button", "").replace('startsWith("")', 'includes("Détail")'));
  await p.click(`document.querySelector('[aria-label="Ajouter une unité de ${zen.name}"]')`);
  total += zen.price;
  check(`panier ${view} : quantité modifiée dans le détail`, await has(6, total), await p.evaluate(bar));
  const row = (name) => `[...document.querySelectorAll("li")].find(e=>!e.id&&e.innerText.startsWith(${JSON.stringify(name)}))`;
  check(`panier ${view} : sous-total de la ligne`, (await p.evaluate(`${row(zen.name)}.innerText`)).includes((2 * zen.price).toFixed(2).replace(".", ",")));
  await p.click(`[...${row("Formule Duo 2")}.querySelectorAll("button")].find(b=>b.textContent==="Retirer")`);
  total -= published.find((x) => x.id === "f1f534eefe").price;
  check(`panier ${view} : ligne supprimée`, await has(5, total), await p.evaluate(bar));

  await p.click(byText("button", "Voir le panier"));
  await sleep(400);
  await p.shot(`panier-${view}-mixte`);
  await p.click(byText('[role="dialog"] button', "Continuer"));
  await p.click(byText('[role="dialog"] label', "À emporter").replace("startsWith", "includes"));
  await p.type("#checkout-fullName", "Client Test");
  await p.type("#checkout-phone", "0600000000");
  await p.click(byText('[role="dialog"] label', "Espèces").replace("startsWith", "includes"));
  await p.click(byText('[role="dialog"] button', "Voir le récapitulatif"));
  await p.until(`!!(${byText('[role="dialog"] button', "Confirmer sur WhatsApp")})`, 3000);
  await p.click(byText('[role="dialog"] button', "Confirmer sur WhatsApp"));
  const order = decodeURIComponent((await p.evaluate("window.__opened")) ?? "");
  const amount = (n) => n.toFixed(2).replace(".", ",");
  check(`panier ${view} : message WhatsApp, plat et formule, sous-totaux et total`,
    order.startsWith("https://api.whatsapp.com/send?phone=212675565913&") && order.includes(`3× [Starters] ${dish.name} : ${amount(3 * dish.price)} DH`) &&
    order.includes(`2× [Box Promotion] ${zen.name} : ${amount(2 * zen.price)} DH`) && order.includes(`Total : ${amount(total)} DH`) && !order.includes("Duo 2"), order);
  if (SHOTS) writeFileSync(join(SHOTS, `whatsapp-${view}.txt`), order);
  check(`panier ${view} : aucune erreur`, p.errors.length === 0, p.errors);
  await p.close();
}

/* ---------- M05 : New Year Box ---------- */
async function m05Pages() {
  if (!newYear.enabled) return;
  await Promise.all([320, 375, 390, 430, 768, 1440].map(async (w) => {
    const view = [w, w < 700 ? 844 : w < 1000 ? 1024 : 900, w < 1000 ? 2 : 1, w < 1000];
    const h = await open("/", { view });
    const hero = await h.evaluate(`(()=>{const r=e=>{const b=e.getBoundingClientRect();return{l:b.left,r:b.right,t:b.top,b:b.bottom}};const a=[...document.querySelectorAll("main section:first-of-type a")];const n=a[2],s=getComputedStyle(n);return{r:a.map(r),href:n.getAttribute("href"),text:n.innerText.replace(/\\s+/g," "),same:["fontFamily","fontSize","fontWeight","borderRadius"].every(k=>getComputedStyle(a[0])[k]===s[k]&&getComputedStyle(a[1])[k]===s[k])&&[...n.children].slice(-3).every(e=>{const b=e.getBoundingClientRect(),q=n.getBoundingClientRect();return b.left>=q.left+6&&b.right<=q.right-6}),wave:r(document.querySelector("main section:first-of-type > svg")).t,over:document.documentElement.scrollWidth>innerWidth,vh:innerHeight}})()`);
    const [m, f, n] = hero.r;
    const row = { l: Math.min(m.l, f.l), r: Math.max(m.r, f.r), b: Math.max(m.b, f.b) };
    check(`accueil ${w} px : New Year Box centré sous les deux boutons, mêmes dimensions et même police qu'eux, texte entier, dans l'écran`,
      hero.href === "/new-year-box" && /New Year Box/.test(hero.text) && Math.abs((n.l + n.r) / 2 - (row.l + row.r) / 2) < 1 && n.t > row.b && n.t - row.b < 24 && Math.abs((n.r - n.l) - (f.r - f.l)) < 0.6 && Math.abs((n.b - n.t) - (f.b - f.t)) < 0.6 && Math.abs((m.r - m.l) - (f.r - f.l)) < 0.6 && hero.same && !hero.over && n.b < hero.vh, hero);
    await h.shot(`m05-accueil-${w}`);
    await h.click('document.querySelector(\'main a[href="/new-year-box"]\')');
    check(`accueil ${w} px : le bouton ouvre /new-year-box`, await h.until(`location.pathname==="/new-year-box"&&${VISIBLE_DISHES}===${newYear.boxes.length}`));
    await h.close();

    const p = await open("/new-year-box", { view });
    await p.ready();
    await p.shot(`m05-page-${w}`);
    const banners = [...new Set(p.requests.filter((u) => /banniere-/.test(u)).map((u) => u.match(/banniere-([a-z]+)/)[1]))].sort().join();
    check(`new-year-box ${w} px : seule la bannière de cet écran est téléchargée`, banners === (w < 640 ? "rubans" : "large") && new Set(p.requests.filter((u) => /banniere-/.test(u))).size === 1, banners);
    // Toutes les affiches chargées, comme après un défilement complet.
    await p.evaluate(`document.querySelectorAll("main img").forEach(i=>{i.loading="eager"})`);
    const loaded = await p.until(`[...document.querySelectorAll("main img")].every(i=>i.complete&&i.naturalWidth>0)`);
    const grid = await p.evaluate(`(()=>{const c=[...document.querySelectorAll('li[id^="plat-"]')].map(e=>{const b=e.getBoundingClientRect(),i=e.querySelector("img"),k=i.getBoundingClientRect(),h=e.querySelector("h3");return{id:e.id,l:b.left,t:b.top,w:b.width,h:b.height,ratio:k.width/k.height,natural:i.naturalWidth/i.naturalHeight,fit:h.scrollWidth<=h.clientWidth,text:e.innerText.replace(/\\s+/g," ")}});return{c,over:document.documentElement.scrollWidth>innerWidth,banner:document.querySelector("#new-year-box-titre").closest("section").offsetHeight,middle:(()=>{const s=document.querySelector("#new-year-box-titre").closest("section"),b=s.getBoundingClientRect(),t=s.querySelector("h1").getBoundingClientRect(),a=s.querySelector("a").getBoundingClientRect();return[(t.top+a.bottom)/2-(b.top+b.bottom)/2,(t.left+t.right)/2-(b.left+b.right)/2,(a.left+a.right)/2-(b.left+b.right)/2]})()}})()`);
    const { c } = grid;
    check(`new-year-box ${w} px : deux box par ligne, cartes de même taille, sans débordement`, !grid.over && c.every((x, i) => (i % 2 ? x.t === c[i - 1].t && x.l > c[i - 1].l + c[i - 1].w : i === 0 || x.t > c[i - 1].t) && Math.abs(x.w - c[0].w) < 1 && Math.abs(x.h - c[0].h) < 1.5 && x.fit && x.w < 380), grid);
    check(`new-year-box ${w} px : affiches entières, sans déformation`, loaded && c.every((x) => Math.abs(x.ratio - 1167 / 1280) < 0.01 && Math.abs(x.natural - 1167 / 1280) < 0.01), c.map((x) => [x.id, x.ratio]));
    check(`new-year-box ${w} px : nom, pièces et prix de chaque box`, newYear.boxes.every((b, i) => c[i].text.includes(`${b.name} ${b.pieces} pièces ${b.priceDh} DH`)), c.map((x) => x.text));
    // Quantité au panier : « − » et « + » tiennent à côté du prix, même le plus long.
    const royal = `document.querySelector("#plat-new-year-royal-box")`;
    for (let i = 0; i < 2; i += 1) await p.click(`${royal}.querySelector('[aria-label^="Ajouter"]')`);
    const row2 = await p.evaluate(`(()=>{const li=${royal},r=e=>e.getBoundingClientRect(),a=r(li.querySelector(".bg-gold-price")),m=r(li.querySelector('[aria-label^="Retirer"]')),p=r(li.querySelector('[aria-label^="Ajouter"]')),c=r(li);return{ok:a.right<=m.left&&m.right<=p.left+1&&p.right<=c.right,badge:li.querySelector('[aria-label="2 au panier"]')!==null,h:c.height,v:[a.right,m.left,m.right,p.left,p.right,c.right]}})()`);
    check(`new-year-box ${w} px : « − » et « + » à côté du prix, carte de même hauteur`, row2.ok && row2.badge && Math.abs(row2.h - c[0].h) < 1.5, row2);
    await p.shot(`m05-panier-${w}`);
    // Agrandissement : clic, puis Échap et « Fermer ».
    await p.click(`${royal}.querySelector('[aria-label^="Agrandir"]')`);
    const zoom = await p.evaluate(`(()=>{const i=document.querySelector('[role="dialog"] img'),b=i.getBoundingClientRect();return{l:b.left,r:b.right,t:b.top,b:b.bottom,w:b.width,ratio:b.width/b.height,vw:innerWidth,vh:innerHeight}})()`);
    check(`new-year-box ${w} px : affiche agrandie, entière à l'écran`, zoom.l >= 0 && zoom.r <= zoom.vw && zoom.t >= 0 && zoom.b <= zoom.vh && zoom.w > c[0].w && Math.abs(zoom.ratio - 1167 / 1280) < 0.01, zoom);
    await sleep(400);
    await p.shot(`m05-zoom-${w}`);
    await p.click(byText('[role="dialog"] button', "Fermer"));
    check(`new-year-box ${w} px : affiche refermée, aucune erreur`, !(await p.evaluate(`!!document.querySelector('[role="dialog"]')`)) && p.errors.length === 0, p.errors);
    await p.close();
    // Format des images du client : 16:9 sur téléphone, 3:1 au-delà (400 px au plus).
    check(`new-year-box ${w} px : titre et bouton au milieu de la bannière`, grid.middle.every((d) => Math.abs(d) < 1.5), grid.middle);
    check(`new-year-box ${w} px : hauteur de la bannière`, Math.abs(grid.banner - (w < 640 ? Math.min(Math.max(w * 0.5625, 190), 260) : Math.min(Math.max(w / 3, 260), 400))) <= 1.5, grid.banner);
  }));
  const animated = `document.getAnimations().filter(a=>a.playState==="running"&&/spark|gold-/.test(a.animationName)).length`;
  for (const path of ["/", "/new-year-box"]) {
    const [on, off] = [await open(path), await open(path, { reducedMotion: true })];
    const n = [await on.evaluate(animated), await off.evaluate(animated)];
    check(`${path} : animations dorées, coupées si l'appareil demande moins de mouvement`, n[0] > 0 && n[1] === 0, n);
    await on.close();
    await off.close();
  }
}

/** Panier commun aux trois pages, jusqu'au message WhatsApp (window.open intercepté : rien n'est envoyé). */
async function m05Cart(view) {
  if (!newYear.enabled) return;
  const p = await open("/menu", { view, at: LUNCH });
  const dish = published.find((x) => x.category_id === "starters" && !data.product_variants.some((v) => v.product_id === x.id));
  const promo = published.find((x) => x.id === "formule-zen-box");
  const box = (slug) => ({ id: `new-year-${slug}-box`, price: newYear.boxes.find((b) => b.slug === slug).priceDh });
  const [zen, royal] = [box("zen"), box("royal")];
  const btn = (id, label) => `${q(`#plat-${id}`)}.querySelector('button[aria-label^="${label}"]')`;
  const bar = `(${byText("button", "Voir le panier")})?.parentElement.innerText.replace(/\\s+/g," ")??""`;
  const amount = (n) => n.toFixed(2).replace(".", ",");
  const has = (n, total) => p.until(`(()=>{const t=${bar};return t.includes("${n} ARTICLE")&&t.includes("${amount(total)} DH")})()`, 4000);
  const visit = async (path) => { await p.goto(path); await p.ready(); };
  await p.click(btn(dish.id, "Ajouter"));
  await visit("/formules");
  await p.click(btn(promo.id, "Ajouter"));
  await visit("/new-year-box");
  let total = dish.price + promo.price;
  check(`m05 panier ${view} : plats de /menu et /formules retrouvés sur /new-year-box`, await has(2, total), await p.evaluate(bar));
  for (let i = 0; i < 2; i += 1) await p.click(btn(zen.id, "Ajouter"));
  await p.click(btn(royal.id, "Ajouter"));
  total += 2 * zen.price + royal.price;
  check(`m05 panier ${view} : box ajoutées, total exact`, await has(5, total), await p.evaluate(bar));
  await p.click(btn(zen.id, "Retirer"));
  total -= zen.price;
  check(`m05 panier ${view} : « − » retire une unité`, await has(4, total), await p.evaluate(bar));
  await p.click(btn(royal.id, "Retirer"));
  total -= royal.price;
  check(`m05 panier ${view} : box supprimée à zéro`, (await has(3, total)) && !(await p.evaluate(`!!${btn(royal.id, "Retirer")}`)), await p.evaluate(bar));
  await p.click(btn(royal.id, "Ajouter"));
  total += royal.price;
  for (const path of ["/menu", "/formules", "/new-year-box"]) {
    await visit(path);
    check(`m05 panier ${view} : conservé sur ${path}`, await has(4, total), await p.evaluate(bar));
  }
  await p.click(byText("button", "Voir le panier"));
  await sleep(400);
  await p.shot(`m05-recap-${view}`);
  await p.click(byText('[role="dialog"] button', "Continuer"));
  await p.click(byText('[role="dialog"] label', "À emporter").replace("startsWith", "includes"));
  await p.type("#checkout-fullName", "Client Test");
  await p.type("#checkout-phone", "0600000000");
  await p.click(byText('[role="dialog"] label', "Espèces").replace("startsWith", "includes"));
  await p.click(byText('[role="dialog"] button', "Voir le récapitulatif"));
  await p.until(`!!(${byText('[role="dialog"] button', "Confirmer sur WhatsApp")})`, 3000);
  await p.click(byText('[role="dialog"] button', "Confirmer sur WhatsApp"));
  const order = decodeURIComponent((await p.evaluate("window.__opened")) ?? "");
  check(`m05 panier ${view} : message WhatsApp exact`,
    order.startsWith("https://api.whatsapp.com/send?phone=212675565913&") &&
    [`1× [Starters] ${dish.name} : ${amount(dish.price)} DH`, `1× [Box Promotion] Zen Box : ${amount(promo.price)} DH`, `1× [New Year Box] Zen Box : ${amount(zen.price)} DH`, `1× [New Year Box] Royal Box : ${amount(royal.price)} DH`, `Total : ${amount(total)} DH`].every((l) => order.includes(l)), order);
  if (SHOTS) writeFileSync(join(SHOTS, `m05-whatsapp-${view}.txt`), order);

  // Recherche depuis /menu : la box s'ouvre sur sa page.
  await visit("/menu");
  await p.click(label("Rechercher un plat ou une catégorie"));
  await p.type('input[type="search"]', "royal box");
  await p.click(q('[role="option"]'));
  check(`m05 recherche ${view} : « royal box » mène à la carte`, await p.until(`location.pathname==="/new-year-box"&&(()=>{const r=document.querySelector("#plat-new-year-royal-box")?.getBoundingClientRect();return !!r&&r.top>=0&&r.top<innerHeight})()`));
  check(`m05 panier ${view} : aucune erreur`, p.errors.length === 0, p.errors);
  await p.close();
}

let failure = null;
/* ---------- /carte : carte de visite NFC ---------- */
const CARTE = "https://www.kaytori.com/carte";
const CARTE_WIDTHS = [[320, 640], [360, 740], [375, 667], [390, 844], [393, 852], [414, 896], [430, 932], [844, 390], [768, 1024], [1024, 768], [1440, 900]];
/** Boutons et liens visibles : cible tactile, chevauchement, texte coupé. */
const CARTE_LAYOUT = `(()=>{const out=[];const els=[...document.querySelectorAll("main a, main button, main summary")].filter(e=>e.checkVisibility());const rs=els.map(e=>e.getBoundingClientRect());
els.forEach((e,i)=>{const r=rs[i],n=e.textContent.trim().slice(0,20);if(!e.closest("address")&&(r.width<44||r.height<44))out.push("petit "+n);if(r.left<0||r.right>innerWidth)out.push("hors écran "+n);if(e.scrollWidth>e.clientWidth+1&&e.clientWidth)out.push("coupé "+n);
rs.forEach((o,j)=>{if(j>i&&r.left<o.right-1&&o.left<r.right-1&&r.top<o.bottom-1&&o.top<r.bottom-1)out.push("chevauche "+n+"/"+els[j].textContent.trim().slice(0,20))})});
if(document.documentElement.scrollWidth>innerWidth)out.push("débordement");return out})()`;

async function carteLayout() {
  // Mouvement réduit : mesures stables (le reflet doré, en passant, élargit le bouton).
  for (const [w, h] of CARTE_WIDTHS) {
    const p = await open("/carte", { view: [w, h, 1, w < 700], at: LUNCH, reducedMotion: true });
    const closed = await p.evaluate(CARTE_LAYOUT);
    await p.click(q("summary"));
    await sleep(500);
    const issues = [...closed, ...(await p.evaluate(CARTE_LAYOUT))];
    check(`carte ${w}×${h} : aucun débordement, chevauchement, texte coupé ni cible < 44 px`, issues.length === 0, issues);
    check(`carte ${w}×${h} : aucune erreur, décalage < 0,1`, p.errors.length === 0 && (await p.evaluate("window.__cls")) < 0.1, p.errors);
    await p.close();
  }
}

async function carteActions() {
  const jsqr = readFileSync(new URL("../node_modules/jsqr/dist/jsQR.js", import.meta.url), "utf8");
  // Sans JavaScript : liens, horaires dépliables, pas de bouton inactif.
  const off = await open("/carte", { js: false });
  const { root } = await off.s("DOM.getDocument", { depth: -1 });
  const visible = async (sel) => {
    const { nodeId } = await off.s("DOM.querySelector", { nodeId: root.nodeId, selector: sel });
    return off.s("DOM.getBoxModel", { nodeId }).then(() => true, () => false);
  };
  check("carte sans JavaScript : commande et horaires présents, partage et QR masqués", (await visible(".nfc-order")) && (await visible("summary")) && !(await visible("[data-share]")) && !(await visible("[data-qr]")));
  await off.close();

  // Statut aux heures limites, aussi sur un téléphone réglé ailleurs.
  for (const [at, text] of [["2026-12-28T11:59:30Z", "Fermé, ouvre à 12h"], ["2026-12-28T12:00:01Z", "Ouvert jusqu’à 23h"], ["2026-12-28T23:00:01Z", "Fermé, ouvre demain à 12h"], ["2027-01-02T23:59:30Z", "Ouvert jusqu’à minuit"], ["2027-01-03T00:00:01Z", "Fermé, ouvre à 12h"]]) {
    const p = await open("/carte", { at });
    await p.s("Emulation.setTimezoneOverride", { timezoneId: "Asia/Tokyo" });
    await p.goto("/carte");
    const got = await p.evaluate(`${q("[data-status-text]")}.textContent`);
    check(`carte ${at} : « ${text} »`, got === text, got);
    await p.close();
  }

  const p = await open("/carte", { at: LUNCH, init: `window.__copied=[];Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>{window.__copied.push(t)}}});Object.defineProperty(navigator,"share",{value:undefined,configurable:true,writable:true});` });
  // Ligne du jour et horaires dépliés puis repliés.
  await p.click(q("summary"));
  await sleep(400);
  check("carte : horaires dépliés, jour en cours signalé", await p.evaluate(`${q("details")}.open&&${q("dl")}.getBoundingClientRect().height>60&&document.querySelectorAll("[data-today]").length===1`));
  await p.click(q("summary"));
  await sleep(400);
  check("carte : horaires repliés", !(await p.evaluate(`${q("details")}.open`)));
  // Partage indisponible : fenêtre avec QR code et copie.
  await p.click(q("[data-share]"));
  await sleep(500);
  check("carte sans navigator.share : la fenêtre QR s'ouvre, focus à l'intérieur", await p.evaluate(`${q("dialog")}.open&&${q("dialog")}.contains(document.activeElement)`));
  await p.click(q("[data-copy]"));
  check("carte : adresse définitive copiée, retour visuel et vocal", await p.evaluate(`window.__copied.join()===${JSON.stringify(CARTE)}&&${q("[data-copy-label]")}.textContent==="Lien copié"&&${q("[data-copy-status]")}.textContent==="Lien copié"`));
  const { data: shot } = await p.s("Page.captureScreenshot", { format: "png" });
  await p.evaluate(jsqr.replace(/^/, "var module,exports,define;"));
  const decode = (src, size) => p.evaluate(`(async()=>{const i=new Image();i.src=${JSON.stringify(src)};await i.decode();const w=${size ?? "i.naturalWidth"},h=Math.round(w*i.naturalHeight/i.naturalWidth),c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.drawImage(i,0,0,w,h);return (window.jsQR(x.getImageData(0,0,w,h).data,w,h)||{}).data})()`);
  for (const [name, got] of [["à l'écran", await decode(`data:image/png;base64,${shot}`)], ["PNG", await decode("/carte/kaytori-qr.png", 1025)], ["SVG", await decode("/carte/kaytori-qr.svg", 820)], ["SVG en petit (180 px)", await decode("/carte/kaytori-qr.svg", 180)]]) check(`carte : QR code ${name} décodé`, got === CARTE, got);
  await p.shot("carte-qr");
  await p.s("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(500);
  check("carte : Échap ferme la fenêtre, le focus revient au bouton", await p.evaluate(`!${q("dialog")}.open&&document.activeElement===${q("[data-share]")}`));
  // Partage natif : adresse définitive ; annulation silencieuse ; échec → fenêtre.
  await p.evaluate(`navigator.share=async d=>{window.__shared=d}`);
  await p.click(q("[data-share]"));
  check("carte : partage natif de l'adresse définitive", (await p.evaluate(`window.__shared.url`)) === CARTE && !(await p.evaluate(`${q("dialog")}.open`)));
  await p.evaluate(`navigator.share=async()=>{throw new DOMException("","AbortError")}`);
  await p.click(q("[data-share]"));
  check("carte : partage annulé, rien ne s'ouvre", !(await p.evaluate(`${q("dialog")}.open`)));
  await p.evaluate(`navigator.share=async()=>{throw new DOMException("","NotAllowedError")}`);
  await p.click(q("[data-share]"));
  check("carte : partage refusé, la fenêtre QR s'ouvre", await p.evaluate(`${q("dialog")}.open`));
  // Fiche contact.
  const vcf = await raw("/carte/kaytori-sushi.vcf");
  check("carte : fiche contact servie en text/vcard UTF-8", vcf.status === 200 && vcf.headers.get("content-type") === "text/vcard; charset=utf-8" && (await vcf.text()).includes("FN:Kaytôri Sushi"), vcf.headers.get("content-type"));
  check("carte : aucune requête vers un autre site", p.requests.every((u) => u.startsWith(server.url) || u.startsWith("data:")), p.requests);
  check("carte : aucune erreur JavaScript", p.errors.length === 0, p.errors);
  await p.close();

  // Navigation réelle vers le menu et les formules, puis actualisation.
  for (const [sel, path] of [[".nfc-gold", "/menu"], [".nfc-order", "/menu"], [".nfc-offers", "/formules"]]) {
    const n = await open("/carte");
    await n.s("Page.reload");
    await sleep(900);
    await n.click(q(sel));
    check(`carte, ${sel} → ${path}`, await n.until(`location.pathname===${JSON.stringify(path)}&&${VISIBLE_DISHES}>0`));
    await n.close();
  }
}

async function carteMotion() {
  // Entrée de secours, quand l'ouverture n'a pas pu être décidée.
  const p = await open("/carte", { intro: true, init: `performance.getEntriesByType=()=>{throw new Error("panne")};` });
  const entry = await p.evaluate(`Math.max(...[...document.querySelectorAll(".nfc-rise")].map(e=>{const s=getComputedStyle(e);return s.animationName==="none"?0:(parseFloat(s.animationDelay)+parseFloat(s.animationDuration))*1000}))`);
  check("carte : entrée terminée en moins de 800 ms", entry > 0 && entry < 800, entry);
  check("carte : aucune animation permanente", await p.evaluate(`[...document.querySelectorAll("*")].every(e=>["","::after","::before"].every(x=>getComputedStyle(e,x||null).animationIterationCount!=="infinite"))`));
  await sleep(1800);
  check("carte : plus aucune animation en cours après l'entrée", (await p.evaluate(`document.getAnimations().filter(a=>a.playState==="running").length`)) === 0);
  await p.close();
  const calm = await open("/carte", { reducedMotion: true });
  check("carte, mouvement réduit : aucune animation", (await calm.evaluate("document.getAnimations().length")) === 0);
  await calm.click(q("[data-qr]"));
  await calm.click(q("[data-close]"));
  check("carte, mouvement réduit : la fenêtre s'ouvre et se ferme", !(await calm.evaluate(`${q("dialog")}.open`)));
  await calm.close();
}

/* ---------- /carte : ouverture signature ---------- */
async function carteIntro() {
  const LOGO = `(()=>{const r=document.querySelector(".nfc-logo").getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`;
  const near = (a, b, max = 0.6) => a.every((v, i) => Math.abs(v - b[i]) <= max);
  const root = "document.documentElement.classList";
  const done = `${root}.contains("nfc-intro-done")&&!${root}.contains("nfc-intro")`;
  const REST = `${q(".nfc-order")}.scrollIntoView({block:"center",behavior:"instant"}),getComputedStyle(${q(".nfc-stage")}).display==="none"&&document.elementFromPoint(innerWidth/2,${q(".nfc-order")}.getBoundingClientRect().y+24)?.closest("a")?.matches(".nfc-order")`;
  // Séquence figée dès son départ et minuteries de fin retenues : résultat indépendant de la vitesse de la machine.
  const FREEZE = `window.__held=[];const st=window.setTimeout;window.setTimeout=(f,d,...a)=>d>1000?__held.push(f):st(f,d,...a);new MutationObserver(()=>{if(${root}.contains("nfc-intro-go"))document.getAnimations().forEach(a=>a.pause())}).observe(document,{subtree:true,attributes:true,attributeFilter:["class"]});`;
  for (const view of [[320, 568, 2, true], [390, 844, 3, true], [430, 932, 3, true], [844, 390, 2, true], [1440, 900, 1, false]]) {
    const size = `${view[0]}×${view[1]}`;
    const p = await open("/carte", { view, intro: true, init: FREEZE });
    await p.until(`${root}.contains("nfc-intro-go")`);
    check(`ouverture ${size} : jouée, une seule signature dans la page`, (await p.evaluate(`${root}.contains("nfc-intro-go")`)) && (await p.evaluate(`document.querySelectorAll(".nfc-marque").length`)) === 1);
    // Séquence figée : centre de l'écran, puis place exacte dans l'en-tête.
    const at = async (t) => (await p.evaluate(`document.getAnimations().forEach(a=>{a.pause();a.currentTime=${t}})`), p.evaluate(LOGO));
    const [centre, middle, landed] = [await at(1100), await at(1500), await at(2400)];
    const [w, h] = await p.evaluate("[document.documentElement.clientWidth,innerHeight]");
    check(`ouverture ${size} : signature agrandie, au centre de l'écran`, near([centre[0] + centre[2] / 2, centre[1] + centre[3] / 2, centre[2] / landed[2]], [w / 2, h * 0.45, 1.12], 1), centre);
    check(`ouverture ${size} : signature en voyage`, middle[2] < centre[2] - 0.5 && middle[2] > landed[2] + 0.5, middle);
    await p.evaluate("window.__held.forEach(f=>f())");
    const finished = await p.until(done);
    const home = await p.evaluate(LOGO);
    check(`ouverture ${size} : arrivée sans saut, à moins de 0,6 px`, finished && near(landed, home), { landed, home });
    check(`ouverture ${size} : page entièrement rendue au client`, await p.evaluate(REST));
    check(`ouverture ${size} : aucune erreur, décalage < 0,1`, p.errors.length === 0 && (await p.evaluate("window.__cls")) < 0.1, p.errors);
    await p.close();
  }

  const p = await open("/carte", { intro: true });
  await p.until(done);
  check("ouverture : barre du navigateur au vert de la page", (await p.evaluate(`${q('meta[name="theme-color"]')}.content`)) === "#00261A");
  await p.close();
  const seen = `[...${root}].some(c=>c==="nfc-intro"||c==="nfc-intro-go")`;

  // Impatience : un toucher passe à la transition, sans activer le bouton caché dessous.
  const skip = await open("/carte", { intro: true, init: `window.__t={};new MutationObserver(()=>{const c=${root};if(c.contains("nfc-intro-go")&&!__t.go){__t.go=performance.now();setTimeout(()=>{const s=document.querySelector(".nfc-stage");s.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}));__t.skip=performance.now()},100)}if(c.contains("nfc-intro-done")&&!__t.done)__t.done=performance.now()}).observe(document,{subtree:true,attributes:true,attributeFilter:["class"]})` });
  await skip.until("window.__t.done");
  const t = await skip.evaluate("window.__t");
  check("ouverture : un toucher l'abrège (moins de 1,45 s ensuite)", t.done - t.skip < 1450 && t.done - t.go < 1750, t);
  check("ouverture abrégée : page rendue, toujours sur /carte", (await skip.evaluate(REST)) && (await skip.evaluate("location.pathname")) === "/carte");
  await skip.close();

  // Cas défavorables : la page reste toujours accessible.
  for (const [name, options, played] of [
    ["mouvement réduit", { reducedMotion: true }, false],
    ["type de navigation inconnu", { init: `performance.getEntriesByType=()=>[];` }, true],
    ["mesure impossible", { init: `Element.prototype.getBoundingClientRect=()=>{throw new Error("panne")};` }, null],
  ]) {
    const c = await open("/carte", { intro: true, ...options });
    if (played !== null) check(`ouverture, ${name} : ${played ? "jouée quand même" : "page affichée directement"}`, (await c.evaluate(seen)) === played);
    const free = await c.until(`getComputedStyle(${q(".nfc-stage")}).display==="none"&&getComputedStyle(${q(".nfc-order")}).visibility==="visible"`, 5000);
    check(`ouverture, ${name} : contenu accessible`, free);
    await c.close();
  }
  const off = await open("/carte", { intro: true, js: false });
  const { root: doc } = await off.s("DOM.getDocument", { depth: -1 });
  const shown = async (selector) => {
    const { nodeId } = await off.s("DOM.querySelector", { nodeId: doc.nodeId, selector });
    return off.s("DOM.getBoxModel", { nodeId }).then(() => true, () => false);
  };
  check("ouverture sans JavaScript : jamais affichée, page directement utilisable", !(await shown(".nfc-stage")) && (await shown(".nfc-order")));
  await off.close();
}

/* ---------- /carte : quand jouer l'ouverture ; Retour et Avancer ---------- */
async function carteBack() {
  // Journal de chaque chargement : ouverture jouée ou non ; `persisted` : page ressortie du BFCache.
  const init = `window.__log={played:false,persisted:0};new MutationObserver(()=>{if(document.documentElement.classList.contains("nfc-intro-go"))__log.played=true}).observe(document,{subtree:true,attributes:true,attributeFilter:["class"]});addEventListener("pageshow",e=>{if(e.persisted)__log.persisted++});`;
  const at = (path) => `location.pathname===${JSON.stringify(path)}&&document.readyState==="complete"`;
  const ended = `document.documentElement.classList.contains("nfc-intro-done")`;
  const moving = `document.getAnimations().some(a=>a.playState==="running")`;
  const shown = `getComputedStyle(${q(".nfc-stage")}).display==="none"&&Math.abs(${q(".nfc-logo")}.getBoundingClientRect().width-271)<1&&getComputedStyle(${q(".nfc-plateau")}).opacity==="1"&&getComputedStyle(${q(".nfc-order")}).visibility==="visible"&&!/nfc-intro( |$)|nfc-intro-go/.test(document.documentElement.className)`;
  for (const bfcache of [true, false]) {
    const mode = bfcache ? "BFCache" : "sans BFCache";
    // Un verrou Web Locks détenu par la page suffit à l'écarter du BFCache.
    const p = await open("/carte", { intro: true, init: bfcache ? init : `${init}navigator.locks.request("sans-bfcache",()=>new Promise(()=>{}));` });
    const go = async (delta, path) => {
      const { currentIndex, entries } = await p.s("Page.getNavigationHistory");
      await p.evaluate(`setTimeout(()=>{history.go(${delta})})`);
      const ok = await p.until(at(path));
      await sleep(350);
      return ok && new URL(entries[currentIndex + delta].url).pathname === path;
    };
    check(`${mode} : première ouverture jouée`, (await p.until(ended)) && (await p.evaluate("__log.played")));
    for (const n of [1, 2, 3]) {
      await p.s("Page.reload");
      await sleep(300);
      check(`${mode} : actualisation ${n}, ouverture rejouée`, (await p.until(ended)) && (await p.evaluate("__log.played")));
    }
    const length = await p.evaluate("history.length");
    await p.evaluate("__log.played=false"); // Avec BFCache, le même journal ressort au retour.
    for (const [sel, path] of [[".nfc-order", "/menu"], [".nfc-offers", "/formules"]]) {
      await p.click(q(sel));
      check(`${mode} : carte → ${path}, une seule entrée d'historique`, (await p.until(at(path))) && (await p.evaluate("history.length")) === length + 1);
      await sleep(400);
      for (const round of [1, 2, 3]) {
        check(`${mode} : ${path}, Retour ${round} → carte`, await go(-1, "/carte"));
        check(`${mode} : ${path}, Retour ${round}, carte affichée directement`, await p.evaluate(`(${shown})&&!__log.played&&(__log.persisted>0)===${bfcache}`));
        check(`${mode} : ${path}, Avancer ${round}`, await go(1, path));
      }
      await go(-1, "/carte");
      await sleep(600);
      check(`${mode} : ${path}, aucune redirection ensuite, historique inchangé`, (await p.evaluate(at("/carte"))) && (await p.evaluate("history.length")) === length + 1);
    }
    await p.s("Page.reload");
    await sleep(300);
    check(`${mode} : actualisation après un retour, ouverture rejouée`, (await p.until(ended)) && (await p.evaluate("__log.played")));
    check(`${mode} : aucune erreur`, p.errors.length === 0, p.errors);
    await p.close();
  }

  // Départ pendant la fin de l'ouverture : au retour, la carte est finie, pas figée en cours de route.
  const early = await open("/carte", { intro: true, init });
  await early.until(ended);
  await early.s("Page.reload");
  await early.until("window.__log?.played");
  await early.evaluate(`setTimeout(()=>${q(".nfc-order")}.click())`);
  await early.until(at("/menu"));
  await sleep(300);
  await early.evaluate("setTimeout(()=>history.back())");
  check("départ pendant l'ouverture : au retour, carte complète et immobile", (await early.until(at("/carte"))) && (await sleep(200), await early.evaluate(shown)));
  await sleep(2500);
  check("départ pendant l'ouverture : rien ne repart ensuite", (await early.evaluate(shown)) && !(await early.evaluate(moving)));
  await early.close();

  // Nouvel onglet : jouée ; ouvert en arrière-plan : attend d'être regardé.
  const tab = await open("/carte", { intro: true, init });
  check("nouvel onglet : ouverture jouée", (await tab.until(ended)) && (await tab.evaluate("__log.played")));
  await tab.close();
  const hidden = await open("/carte", { intro: true, init: `${init}let h=true;Object.defineProperty(document,"hidden",{get:()=>h});window.__show=()=>{h=false;document.dispatchEvent(new Event("visibilitychange"))};` });
  await sleep(700);
  check("onglet en arrière-plan : l'ouverture attend", !(await hidden.evaluate("__log.played")));
  await hidden.evaluate("__show()");
  check("onglet en arrière-plan : jouée dès qu'il est regardé", (await hidden.until(ended)) && (await hidden.evaluate("__log.played")));
  await hidden.close();
  const calm = await open("/carte", { intro: true, reducedMotion: true, init });
  await calm.s("Page.reload");
  await sleep(500);
  check("mouvement réduit : jamais jouée, même à l'actualisation", !(await calm.evaluate("__log.played")) && (await calm.evaluate(shown)));
  await calm.close();

  // Panier : rempli au menu, conservé après Retour puis Avancer.
  const cart = await open("/carte", { at: LUNCH });
  await cart.click(q(".nfc-order"));
  await cart.until(`${at("/menu")}&&${VISIBLE_DISHES}>0`);
  await sleep(800);
  const saved = `JSON.stringify(Object.entries(localStorage).concat(Object.entries(sessionStorage)).filter(([k])=>/cart|panier/i.test(k)))`;
  await cart.click(`[...document.querySelectorAll("button")].find(b=>/^Ajouter/.test(b.getAttribute("aria-label")||b.textContent.trim())&&b.getBoundingClientRect().width>0)`);
  await sleep(500);
  const before = await cart.evaluate(saved);
  await cart.evaluate("setTimeout(()=>history.back())");
  await cart.until(at("/carte"));
  await sleep(300);
  await cart.evaluate("setTimeout(()=>history.forward())");
  await cart.until(at("/menu"));
  await sleep(500);
  check("panier : conservé après Retour puis Avancer", before.length > 10 && (await cart.evaluate(saved)) === before, before);
  await cart.close();
}

const groups = {
  routes, midi, links, position,
  "js-lent": slowJs,
  "m04-pages": m04Pages,
  "m04-grille": m04Grid,
  "m04-banniere": m04Banner,
  "m04-panier-mobile": () => m04Cart("mobile"),
  "m04-panier-pc": () => m04Cart("pc"),
  "m05-pages": m05Pages,
  "m05-panier-mobile": () => m05Cart("mobile"),
  "m05-panier-pc": () => m05Cart("pc"),
  "carte-ecrans": carteLayout,
  "carte-actions": carteActions,
  "carte-animations": carteMotion,
  "carte-ouverture": carteIntro,
  "carte-retour": carteBack,
  "affichage-mobile": () => hydration("mobile"),
  "affichage-tablette": () => hydration("tablette"),
  "affichage-pc": () => hydration("pc"),
  "parcours-mobile": () => journey("mobile"),
  "parcours-pc": () => journey("pc"),
};
const wanted = process.argv.slice(2);
try {
  // Trois à la fois : indépendants (contextes isolés), sans saturer la machine.
  const queue = (wanted.length ? wanted : Object.keys(groups)).map((name) => groups[name]);
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) {
      try {
        await queue.shift()();
      } catch (e) {
        check("groupe interrompu", false, e.stack);
      }
    }
  }));
} catch (e) {
  failure = e;
} finally {
  ws.close();
  chrome.kill();
  await new Promise((r) => (chrome.exitCode !== null ? r() : chrome.once("exit", r)));
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
if (failure) throw failure;
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
