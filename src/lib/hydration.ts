/**
 * Pages prérendues au build (scripts/prerender.mjs) puis hydratées par React.
 *
 * Pendant le prérendu ET le rendu d'hydratation, useSyncExternalStore donne la valeur « serveur » :
 * le premier rendu du navigateur est identique au HTML livré. Juste après, React rend la vraie
 * valeur du navigateur (largeur d'écran, préférences, heure). Un composant monté plus tard reçoit
 * directement la vraie valeur.
 */
import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/** false pendant le prérendu et l'hydratation, true ensuite. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/** Media query suivie en direct ; `serverValue` pendant le prérendu et l'hydratation. */
export function useMediaQuery<T>(query: string, serverValue: T): boolean | T {
  return useSyncExternalStore<boolean | T>(
    (onChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** Année du copyright : celle du build dans le HTML prérendu, puis celle de l'appareil. */
export function useCurrentYear(): number {
  return useSyncExternalStore(
    noopSubscribe,
    () => new Date().getFullYear(),
    () => __BUILD_YEAR__,
  );
}
