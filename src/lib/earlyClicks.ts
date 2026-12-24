/**
 * Clics faits sur le HTML prérendu avant que React ne soit prêt (EARLY_CLICKS_SCRIPT, connexion lente).
 * Sans retour visible, le client a pu appuyer plusieurs fois : une seule action par plat est rejouée.
 */

/** Plat du bouton, sinon le bouton lui-même. */
const actionKey = (button: Element): Element => button.closest('li[id^="plat-"]') ?? button;

/** Le bouton ouvre-t-il une fenêtre (choix d'un plat, recherche) ? La zone du prix agit comme « + ». */
const opensDialog = (button: Element): boolean =>
  button.matches('[aria-haspopup="dialog"]') ||
  Boolean(button.closest('li[id^="plat-"]')?.querySelector('[aria-haspopup="dialog"]'));

/** Clics à rejouer : un par plat, dans l'ordre ; une seule fenêtre, la dernière demandée, à la fin. */
export function clicksToReplay<T extends Element>(clicks: readonly T[]): T[] {
  const byAction = new Map<Element, T>();
  for (const button of clicks) {
    const key = actionKey(button);
    byAction.delete(key);
    byAction.set(key, button);
  }
  const unique = [...byAction.values()].filter((b) => b.isConnected);
  const dialogs = unique.filter(opensDialog);
  return [...unique.filter((b) => !opensDialog(b)), ...dialogs.slice(-1)];
}

/** Juste après hydrateRoot : React écoute désormais les clics, et hydrate d'abord la partie visée. */
export function replayEarlyClicks(): void {
  for (const button of clicksToReplay(window.__takeEarlyClicks?.() ?? [])) button.click();
}
