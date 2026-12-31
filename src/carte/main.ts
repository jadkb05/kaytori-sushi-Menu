/** Script de /carte, intégré au HTML par vite.config.ts (inlineCarte). Tous les liens fonctionnent sans lui. */

// Safari iOS n'applique :active (réaction au toucher) que si la page écoute le toucher.
document.addEventListener("touchstart", () => {}, { passive: true });

if (import.meta.env.DEV && !document.getElementById("root")!.hasAttribute("data-prerendered")) {
  void import("./devRender").then(({ renderCarte }) => renderCarte());
}
