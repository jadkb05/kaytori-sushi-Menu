/** Interrupteur de la collection New Year Box pour le build (src/data/new-year-box.json, cf. src/data/newYearBoxes.ts). */
import { readFileSync } from "node:fs";

export const NEW_YEAR_BOX_ENABLED = JSON.parse(readFileSync(new URL("../src/data/new-year-box.json", import.meta.url), "utf8")).enabled === true;
