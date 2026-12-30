import type { ExceptionalHours } from "../carte/hours";

/**
 * Fermetures et horaires exceptionnels (jours fériés, Ramadan, travaux…), lus par la page /carte.
 * Vide tant que le restaurant n'a rien communiqué : ne jamais inventer de date. Dates incluses, heure de Casablanca.
 *
 *   { from: "2027-01-01", to: "2027-01-01", range: null, label: "Fermé le 1er janvier" },
 *   { from: "2027-02-10", to: "2027-03-10", range: "18h–02h", label: "Horaires du Ramadan" },
 */
export const EXCEPTIONAL_HOURS: readonly ExceptionalHours[] = [];
