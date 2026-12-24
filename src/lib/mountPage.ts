import type { ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { replayEarlyClicks } from "./earlyClicks";

/** #root contient le HTML prérendu au build (absent avec le serveur de développement). */
export function isPrerendered(): boolean {
  return document.getElementById("root")!.hasAttribute("data-prerendered");
}

/** Active la page : React reprend le HTML prérendu, ou rend tout côté client en développement. */
export function mountPage(app: ReactNode): void {
  const container = document.getElementById("root")!;
  if (isPrerendered()) {
    hydrateRoot(container, app);
    replayEarlyClicks();
  } else {
    createRoot(container).render(app);
  }
}
