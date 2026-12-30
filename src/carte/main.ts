/**
 * Comportements de /carte, sur le HTML prérendu : aucun framework, intégré au HTML par vite.config.ts (inlineCarte).
 * Les liens et les horaires fonctionnent sans ce fichier.
 */
import { statusAt, type Schedule } from "./hours";

const CARTE_URL = "https://www.kaytori.com/carte";
const $ = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function startStatus() {
  const schedule = JSON.parse(document.getElementById("carte-schedule")!.textContent!) as Schedule;
  const update = () => {
    const s = statusAt(schedule, new Date());
    const header = $("status");
    header.dataset.open = String(s.open);
    $("status-text").textContent = [s.state, s.detail].filter(Boolean).join(s.open ? " " : ", ");
    header.hidden = false;
    const now = $("now");
    now.textContent = [s.exception, `${s.open ? "Ouvert en ce moment" : "Fermé en ce moment"}${s.detail ? `, ${s.detail}` : ""}.`].filter(Boolean).join(" : ");
    now.hidden = false;
    for (const row of document.querySelectorAll<HTMLElement>("[data-days]")) {
      row.toggleAttribute("data-today", !s.exception && row.dataset.days!.split(" ").includes(String(s.weekday)));
    }
  };
  update();
  // À chaque minute pile, et au retour sur la page (téléphone verrouillé, bouton Retour).
  const tick = () => setTimeout(() => { update(); tick(); }, 60_000 - (Date.now() % 60_000) + 50);
  tick();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  addEventListener("pageshow", update);
}

function startHours() {
  const details = $<HTMLDetailsElement>("hours");
  const fold = details.querySelector<HTMLElement>(".nfc-fold")!;
  details.classList.add("is-animated");
  let closing: ReturnType<typeof setTimeout> | undefined;
  details.querySelector("summary")!.addEventListener("click", (e) => {
    e.preventDefault();
    const opening = !details.open || details.classList.contains("is-closing");
    clearTimeout(closing);
    details.classList.toggle("is-closing", !opening);
    if (opening) {
      details.open = true;
      void fold.offsetHeight; // Point de départ de la transition.
      details.classList.add("is-open");
      setTimeout(() => details.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "instant" : "smooth" }), reducedMotion() ? 0 : 260);
    } else {
      details.classList.remove("is-open");
      closing = setTimeout(() => {
        details.open = false;
        details.classList.remove("is-closing");
      }, reducedMotion() ? 0 : 280);
    }
  });
}

async function copyLink(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(CARTE_URL);
    return true;
  } catch {
    // Navigateurs intégrés et anciens : sélection puis copie, dans la fenêtre ouverte (le reste est inerte).
    const field = document.createElement("textarea");
    field.value = CARTE_URL;
    field.readOnly = true;
    field.className = "nfc-sr";
    $("dialog").append(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    $("copy").focus();
    return ok;
  }
}

function startShare() {
  const dialog = $<HTMLDialogElement>("dialog");
  let opener: HTMLElement | null = null;
  // Safari entoure tout élément qui reçoit le focus par programme : anneau réservé au clavier.
  let keyboard = false;
  addEventListener("keydown", () => { keyboard = true; }, true);
  addEventListener("pointerdown", () => { keyboard = false; }, true);
  const open = (from: HTMLElement) => {
    opener = from;
    dialog.classList.remove("is-closing");
    if (!dialog.open) dialog.showModal();
  };
  const close = () => {
    if (!dialog.open || dialog.classList.contains("is-closing")) return;
    dialog.classList.add("is-closing");
    setTimeout(() => dialog.close(), reducedMotion() ? 0 : 200);
  };
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dialog.addEventListener("close", () => { 
    dialog.classList.remove("is-closing");
    if (!opener) return;
    opener.toggleAttribute("data-quiet", !keyboard);
    opener.addEventListener("blur", (e) => (e.target as HTMLElement).removeAttribute("data-quiet"), { once: true });
    opener.focus();
  });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) close(); });
  $("close").addEventListener("click", close);
  const qr = $("qr");
  qr.addEventListener("click", () => open(qr));

  const share = $("share");
  share.addEventListener("click", async () => {
    if (!navigator.share) return open(share);
    try {
      await navigator.share({ title: "Kaytôri Sushi", url: CARTE_URL });
    } catch (e) {
      // AbortError : le client a refermé le partage, rien à faire.
      if ((e as Error).name !== "AbortError") open(share);
    }
  });

  const label = $("copy-label");
  const initial = label.textContent!;
  let reset: ReturnType<typeof setTimeout> | undefined;
  $("copy").addEventListener("click", async () => {
    const ok = await copyLink();
    label.textContent = ok ? "Lien copié" : "Copie impossible : sélectionnez l’adresse";
    $("copy-status").textContent = label.textContent;
    $("copy").toggleAttribute("data-done", ok);
    clearTimeout(reset);
    reset = setTimeout(() => {
      label.textContent = initial;
      $("copy-status").textContent = "";
      $("copy").removeAttribute("data-done");
    }, 2400);
  });
}

function start() {
  startStatus();
  startHours();
  startShare();
  // Safari iOS n'applique :active que si la page écoute le toucher.
  document.addEventListener("touchstart", () => {}, { passive: true });
}

if (import.meta.env.DEV && !document.getElementById("root")!.hasAttribute("data-prerendered")) {
  void import("./devRender").then(({ renderCarte }) => renderCarte()).then(start);
} else {
  start();
}
