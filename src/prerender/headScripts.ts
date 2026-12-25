/**
 * Petits scripts en ligne ajoutés au <head> des pages prérendues (scripts/prerender.mjs).
 * Ils s'exécutent avant l'affichage. Leurs règles viennent des mêmes constantes que l'application ;
 * tests/prerender.test.tsx vérifie qu'ils donnent le même résultat.
 */
import {
  FORMULE_MIDI_TIME_ZONE,
  MIDI_END_MINUTES,
  MIDI_START_MINUTES,
} from "../data/formuleMidiAvailability";
import { FORMULES_PATH, MENU_PATH } from "../home/homeContent";
import { FORMULES_HASH, MENU_HASH } from "../home/legacyMenuHash";

/** /formules : pose html[data-midi="open"|"closed"] selon l'heure de Casablanca (cf. useFormuleMidiState). */
export const MIDI_FLAG_SCRIPT =
  `(function(){try{var d=new Date(),p={};new Intl.DateTimeFormat("en-US",{timeZone:${JSON.stringify(FORMULE_MIDI_TIME_ZONE)},` +
  `weekday:"short",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(d).forEach(function(x){p[x.type]=x.value});` +
  `var m=+p.hour*60+ +p.minute+p.second/60+d.getUTCMilliseconds()/60000;` +
  `document.documentElement.setAttribute("data-midi",!/^S/.test(p.weekday)&&m>=${MIDI_START_MINUTES}&&m<=${MIDI_END_MINUTES}?"open":"closed")}catch(e){}})()`;

/**
 * Les boutons prérendus sont visibles avant l'arrivée de JavaScript : les clics faits entre-temps sont
 * gardés ici, puis rejoués une fois par src/lib/earlyClicks.ts. Les liens fonctionnent déjà seuls.
 */
export const EARLY_CLICKS_SCRIPT =
  `(function(){var q=[],f=function(e){var b=e.target&&e.target.closest&&e.target.closest("#root button");if(b)q.push(b)};` +
  `document.addEventListener("click",f,true);` +
  `window.__takeEarlyClicks=function(){document.removeEventListener("click",f,true);return q.splice(0)}})()`;

/** / : les anciens liens « /#formules-midi »… partent vers /menu ou /formules avant d'afficher l'accueil. */
export const LEGACY_HASH_SCRIPT =
  `(function(){try{var k=decodeURIComponent(location.hash.replace(/^#/,"")).trim().toLowerCase();` +
  `if(${MENU_HASH.toString()}.test(k))location.replace((${FORMULES_HASH.toString()}.test(k)?${JSON.stringify(FORMULES_PATH)}:${JSON.stringify(MENU_PATH)})+"#"+k)}catch(e){}})()`;

/**
 * /menu : les anciens liens vers une formule ou une section déplacée (« /menu#menu-cat-formules-midi »,
 * « /menu#plat-formule-duo »…) partent vers la même ancre de /formules avant d'afficher le menu.
 * Même règle que otherPageUrl (menuDeepLinks.ts), qui couvre aussi les changements d'ancre en cours de visite.
 */
export const movedAnchorsScript = (anchors: readonly string[]) =>
  `(function(){try{var k=decodeURIComponent(location.hash.replace(/^#/,"")).trim().toLowerCase();` +
  `if(${JSON.stringify(anchors)}.indexOf(k)>=0)location.replace(${JSON.stringify(FORMULES_PATH)}+location.search+"#"+k)}catch(e){}})()`;
