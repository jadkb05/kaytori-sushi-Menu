import { useSyncExternalStore } from "react";
import {
  isFormuleMidiAvailableAt,
  nextFormuleMidiAvailabilityChangeAt,
} from "../data/formuleMidiAvailability";

const POLL_MS = 30_000;

/** Prochain changement d'horaire, contrôle périodique (onglet resté ouvert) et retour sur l'onglet. */
function subscribe(onChange: () => void): () => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const scheduleBoundary = () => {
    if (timeoutId) clearTimeout(timeoutId);
    const delay = Math.max(250, nextFormuleMidiAvailabilityChangeAt().getTime() - Date.now() + 50);
    timeoutId = setTimeout(() => {
      onChange();
      scheduleBoundary();
    }, Math.min(delay, 2_147_000_000));
  };
  scheduleBoundary();
  const intervalId = setInterval(onChange, POLL_MS);
  const onVisibility = () => {
    if (document.visibilityState !== "visible") return;
    onChange();
    scheduleBoundary();
  };
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    if (timeoutId) clearTimeout(timeoutId);
    clearInterval(intervalId);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export type FormuleMidiState = "open" | "closed" | "unknown";

/**
 * Créneau midi (heure de Casablanca). "unknown" pendant le prérendu et l'hydratation : l'heure du
 * visiteur n'est pas connue au build. Le HTML contient alors les deux états de la carte et le CSS
 * affiche le bon grâce à html[data-midi] (script posé en tête de page, src/prerender/headScripts.ts).
 */
export function useFormuleMidiState(): FormuleMidiState {
  return useSyncExternalStore<FormuleMidiState>(
    subscribe,
    () => (isFormuleMidiAvailableAt() ? "open" : "closed"),
    () => "unknown",
  );
}
