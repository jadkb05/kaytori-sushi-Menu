import { useMediaQuery } from "../lib/hydration";

/**
 * Suit la préférence système « réduire les animations ».
 * false pendant le prérendu et l'hydratation, puis la vraie préférence.
 */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)", false);
}
