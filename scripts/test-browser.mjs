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

/** Contexte isolé (stockage vide). `at` : instant simulé ; `js: false` : JavaScript coupé. */
async function open(path, { view = "mobile", at, js = true, reducedMotion = false, init = "", holdJs = false, slow = false } = {}) {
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
  const [width, height, deviceScaleFactor, mobile] = VIEWPORTS[view];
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
    source: `${clock}window.__cls=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls+=e.value}).observe({type:"layout-shift",buffered:true})}catch{}window.open=(u)=>{window.__opened=u;return {}};${init}`,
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
const dishCount = data.products.filter((p) => p.is_active && activeCategories.has(p.category_id)).length;

/* ---------- Routes, sans navigateur ---------- */
async function routes() {
  const expected = [
    ["/", 200], ["/menu", 200], ["/robots.txt", 200], ["/sitemap.xml", 200],
    ["/index.html", 308, "/"], ["/menu/", 308, "/menu"], ["/menu/index.html", 308, "/menu"],
    ["/kitte/", 404], ["/inconnue", 404], ["/menu/inconnue", 404], ["/admin", 404],
  ];
  for (const [path, status, location] of expected) {
    const r = await raw(path);
    check(`route ${path} → ${status}${location ? ` ${location}` : ""}`, r.status === status && (r.headers.get("location") ?? undefined) === location, `${r.status} ${r.headers.get("location")}`);
    if (status === 404) check(`route ${path} : page 404 du site`, (await r.text()).includes("Cette page n’existe pas"));
  }
  const html = await (await raw("/menu")).text();
  check(`HTML brut de /menu : ${dishCount} plats, sans « Chargement »`, html.split('<li id="plat-').length - 1 === dishCount && !html.includes("Chargement du menu"));
  const locs = [...(await (await raw("/sitemap.xml")).text()).matchAll(/<loc>https:\/\/www\.kaytori\.com([^<]*)<\/loc>/g)].map((m) => m[1]);
  for (const loc of locs) {
    const page = await (await raw(loc)).text();
    check(`sitemap ${loc} : 200, canonical identique, indexable`, page.includes(`<link rel="canonical" href="https://www.kaytori.com${loc}" />`) && !/noindex/.test(page));
  }
}

/* ---------- Hydratation et affichage ---------- */
async function hydration(view) {
  for (const [path, name] of [["/", "accueil"], ["/menu", "menu"]]) {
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
    if (name === "menu") {
      check(`menu ${view} : ${dishCount} plats après hydratation, sans doublon`, (await p.evaluate(VISIBLE_DISHES)) === dishCount);
      const covers = await p.evaluate(`[...document.querySelectorAll('[aria-label="Photos de couverture"], img[src*="kaytori-pc"]')].map(e=>[e.tagName,e.getBoundingClientRect().height>0])`);
      check(`menu ${view} : une seule couverture montée, la bonne`, covers.length === 1 && covers[0][1] && (covers[0][0] === "IMG") === (view !== "mobile"), covers);
      const other = view === "mobile" ? /\/banner\/kaytori-pc/ : /\/media\/covers?\//;
      check(`menu ${view} : photo de l'autre couverture non téléchargée`, !p.requests.some((u) => other.test(u)), p.requests.filter((u) => other.test(u)));
    }
    await p.shot(`${name}-${view}`);
    await p.close();
  }
}

/* ---------- Formule Midi : ouvert / fermé, avant et après hydratation ---------- */
async function midi() {
  for (const [state, at] of [["open", LUNCH], ["closed", NIGHT]]) {
    // État avant React : l'application est bloquée, seul le HTML prérendu et son script de tête agissent.
    const p = await open("/menu", { at });
    const count = `[...document.querySelectorAll("button[disabled]")].filter(b=>b.textContent.includes("Disponible de 11h30")&&b.getBoundingClientRect().height>0).length`;
    const after = await p.evaluate(count);
    const twins = await p.evaluate(`document.querySelectorAll(".midi-when-open,.midi-when-closed").length`);
    check(`midi ${state} : script de tête`, (await p.evaluate(`document.documentElement.dataset.midi`)) === state);
    check(`midi ${state} : cartes actives après hydratation`, (state === "open" ? after === 0 : after > 0) && twins === 0, { after, twins });
    check(`midi ${state} : aucune erreur`, p.errors.length === 0, p.errors);
    await p.s("Network.setBlockedURLs", { urls: ["*/assets/menu-*.js"] });
    await p.goto("/menu?sans-react");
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
    check("ancien lien /#formules-midi → /menu#formules-midi", await p.until(`location.pathname==="/menu"&&location.hash==="#formules-midi"`));
    await p.until(`scrollY>200||false`, 3000);
    const id = await p.evaluate(`[...document.querySelectorAll("section[id]")].find(s=>/Midi/.test(s.querySelector("h2")?.textContent))?.id`);
    check("/menu#formules-midi : arrivée sur la section", await p.until(visible(id), 4000));
    await p.close();
    return id;
  })();
  const dish = data.products.find((x) => x.name === "Pad Thaï").id;
  for (const [hash, id] of [[`#plat-${dish}`, `plat-${dish}`], [`#${midiAnchor}`, midiAnchor]]) {
    const p = await open(`/menu${hash}`, { view: "pc", at: LUNCH });
    check(`lien direct /menu${hash}`, await p.until(visible(id), 4000));
    check(`lien direct /menu${hash} : aucune erreur`, p.errors.length === 0, p.errors);
    await p.close();
  }
  const home = await open("/#infos", { view: "pc" });
  check("lien direct /#infos", await home.until(visible("infos"), 4000));
  await home.click(`document.querySelector('a[href="/menu"]')`);
  check("accueil : « Commander » ouvre le menu", await home.until(`location.pathname==="/menu"&&${VISIBLE_DISHES}===${dishCount}`));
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
    const m = await open("/menu", { holdJs: true, at });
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
  for (const hash of ["", `#plat-${dish}`, "#formules-midi"]) {
    const w = await open(`/menu${hash}`, { view: "pc", holdJs: true });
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
    check(`/menu${hash} : position du client conservée à l'arrivée de React`, moved && Math.abs(after - before) < 10, { moved, before, after });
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

let failure = null;
const groups = {
  routes, midi, links, position,
  "js-lent": slowJs,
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
