import type { CSSProperties } from "react";
import { INTRO_START_SCRIPT } from "./intro";
import { CITY, ENSO, NAME } from "./introArt";

/** Ensō : cercle au pinceau, écho de l'anneau doré du « O » de KAYTORI. Placé dans le logo, il voyage avec lui. */
export function Enso() {
  return (
    <svg className="nfc-enso" viewBox="0 0 200 200" width={200} height={200} aria-hidden focusable="false">
      <defs>
        <linearGradient id="nfc-or" x1="0.1" y1="0.9" x2="0.9" y2="0.1">
          <stop offset="0" stopColor="#f0e2b0" />
          <stop offset="0.5" stopColor="#d4af37" />
          <stop offset="1" stopColor="#e8d89f" />
        </linearGradient>
        <radialGradient id="nfc-eclat">
          <stop offset="0" stopColor="#fffbea" />
          <stop offset="0.25" stopColor="#f3e3a6" stopOpacity="0.75" />
          <stop offset="1" stopColor="#e8d89f" stopOpacity="0" />
        </radialGradient>
        <mask id="nfc-pinceau" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
          <circle className="nfc-enso-trait" cx="100" cy="100" r="76" fill="none" stroke="#fff" strokeWidth="22" pathLength={100} transform={`rotate(${ENSO.start - 3} 100 100)`} />
        </mask>
      </defs>
      <g mask="url(#nfc-pinceau)">
        <path d={ENSO.body} fill="url(#nfc-or)" />
        {ENSO.hairs.map((h) => <path key={h.d} d={h.d} fill="none" stroke="url(#nfc-or)" strokeWidth={h.width} strokeLinecap="round" opacity={0.75} />)}
      </g>
      <g transform={`rotate(${ENSO.start} 100 100)`}>
        <circle className="nfc-enso-eclat" cx="177" cy="100" r="9" fill="url(#nfc-eclat)" />
      </g>
    </svg>
  );
}

/** Mesure et départ : placé après la page, quand l'en-tête a sa place définitive. */
export const CarteIntroStart = () => <script dangerouslySetInnerHTML={{ __html: INTRO_START_SCRIPT }} />;

/**
 * Scène verte, par-dessus la vraie page qui se charge dessous. Première dans le HTML : même en réseau lent, rien
 * d'autre ne s'affiche avant elle. Décorative : invisible aux lecteurs d'écran.
 */
export function CarteIntro() {
  return (
    <>
      <div className="nfc-lisere" aria-hidden />
      <div className="nfc-stage" aria-hidden>
        <div className="nfc-signature">
          <svg viewBox={`-1 -37 ${NAME.width + 2} 49`} width={NAME.width + 2} height={49}>
            {NAME.letters.map((d, i) => <path key={i} d={d} style={{ "--i": i } as CSSProperties} />)}
          </svg>
          <div className="nfc-ville">
            <i />
            <svg viewBox={`0 -10 ${CITY.width} 12`} width={CITY.width} height={12}><path d={CITY.path} /></svg>
            <i />
          </div>
        </div>
      </div>
    </>
  );
}
