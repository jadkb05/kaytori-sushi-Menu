/** Décor de /carte (M07) : dégradé d'or partagé, seigaiha, lanterne, sakura, bambous. Images : scripts/generate-carte-decor.py. */
import { ENSO, GLYPH, NAME } from "./carteArt";
import type { CSSProperties } from "react";

/** Dégradés et écaille de seigaiha, une seule fois dans la page ; premier élément du HTML. */
export function CarteDefs() {
  return (
    <svg className="nfc-defs" width={0} height={0} aria-hidden focusable="false">
      <defs>
        <linearGradient id="nfc-or" gradientUnits="userSpaceOnUse" x1="-60" y1="-52" x2="40" y2="92">
          <stop offset="0" stopColor="#f6e0a0" />
          <stop offset="0.38" stopColor="#e6bf66" />
          <stop offset="0.62" stopColor="#f3d68c" />
          <stop offset="1" stopColor="#d9a04a" />
        </linearGradient>
        <linearGradient id="nfc-lettres" gradientUnits="userSpaceOnUse" x1="0" y1="-46" x2="0" y2="1">
          <stop offset="0" stopColor="#f8df9b" />
          <stop offset="0.5" stopColor="#e9c069" />
          <stop offset="1" stopColor="#dda34e" />
        </linearGradient>
        <linearGradient id="nfc-onde" gradientUnits="userSpaceOnUse" x1="-20" y1="-62" x2="20" y2="10">
          <stop offset="0" stopColor="#eac468" />
          <stop offset="0.55" stopColor="#b98a35" />
          <stop offset="1" stopColor="#5d4a1c" />
        </linearGradient>
        <radialGradient id="nfc-eclat">
          <stop offset="0" stopColor="#fffbea" />
          <stop offset="0.25" stopColor="#f3e3a6" stopOpacity="0.75" />
          <stop offset="1" stopColor="#e8d89f" stopOpacity="0" />
        </radialGradient>
        <g id="nfc-ecaille">
          <circle r="60" fill="#002114" />
          <path d={[59, 49.5, 40, 30.5, 21, 11.5].map((r) => `M${-r} 0A${r} ${r} 0 0 1 ${r} 0`).join("")} fill="none" stroke="url(#nfc-onde)" strokeWidth="2" />
        </g>
      </defs>
    </svg>
  );
}

/** Écailles de l'arrière vers l'avant : centre et rayon, en unités de la maquette (432 de large). */
type Scales = [x: number, y: number, r: number][];
const Waves = ({ className, viewBox, scales }: { className: string; viewBox: string; scales: Scales }) => (
  <svg className={`nfc-ondes ${className}`} viewBox={viewBox} aria-hidden focusable="false">
    {scales.map(([x, y, r]) => <use key={`${x}-${y}`} href="#nfc-ecaille" transform={`translate(${x} ${y}) scale(${r / 60})`} />)}
  </svg>
);

/** Derrière l'en-tête et le plateau. */
export function CarteDecor() {
  return (
    <div className="nfc-decor" aria-hidden>
      <div className="nfc-lueur" />
      <Waves className="nfc-ondes-gauche" viewBox="0 0 190 125" scales={[[28, 62, 60], [98, 78, 56], [150, 112, 52], [-6, 100, 58], [52, 118, 58], [108, 138, 54]]} />
      <Waves className="nfc-ondes-droite" viewBox="0 0 60 60" scales={[[58, 56, 52]]} />
      <img className="nfc-sakura" src="/carte/sakura.webp" alt="" fetchPriority="low" decoding="async" width={400} height={301} />
      <img className="nfc-bambou-droite" src="/carte/bambou-2.webp" alt="" fetchPriority="low" decoding="async" width={366} height={216} />
      <img className="nfc-bambou-gauche" src="/carte/bambou.webp" alt="" fetchPriority="low" decoding="async" width={316} height={226} />
      <img className="nfc-bambou-haut" src="/carte/bambou.webp" alt="" fetchPriority="low" decoding="async" width={316} height={226} />
      <img className="nfc-bambou-bas" src="/carte/bambou-2.webp" alt="" fetchPriority="low" decoding="async" width={366} height={216} />
      <img className="nfc-lanterne" src="/carte/lanterne.webp" alt="" fetchPriority="low" decoding="async" width={216} height={675} />
    </div>
  );
}

/** Vagues des deux coins du bas. */
export function CarteWaves() {
  return (
    <>
      <Waves className="nfc-ondes-bas-gauche" viewBox="0 0 170 100" scales={[[2, 70, 66], [44, 94, 66], [92, 146, 74], [-2, 122, 64]]} />
      <Waves className="nfc-ondes-bas-droite" viewBox="0 0 170 100" scales={[[160, 90, 60], [80, 106, 56], [134, 130, 57], [44, 148, 64]]} />
    </>
  );
}

/** Signature dorée : idéogramme du logo officiel dans un ensō, puis KAYTÔRI. C'est elle que l'ouverture anime. */
export function CarteBrand() {
  return (
    <svg className="nfc-marque" viewBox="-150 -58 300 152" width={300} height={152} aria-hidden focusable="false">
      <mask id="nfc-pinceau" maskUnits="userSpaceOnUse" x="-62" y="-62" width="124" height="124">
        <circle className="nfc-enso-trait" r="50" fill="none" stroke="#fff" strokeWidth="20" pathLength={360} transform={`rotate(${ENSO.start - 4})`} />
      </mask>
      <g mask="url(#nfc-pinceau)">
        <path d={ENSO.body} fill="url(#nfc-or)" />
        {ENSO.hairs.map((h) => <path key={h.d} d={h.d} fill="none" stroke="url(#nfc-or)" strokeWidth={h.width} strokeLinecap="round" opacity={0.8} />)}
      </g>
      <g transform={`rotate(${ENSO.start})`}>
        <circle className="nfc-enso-eclat" cx="50" r="8" fill="url(#nfc-eclat)" />
      </g>
      <path className="nfc-glyphe" d={GLYPH} transform="translate(0 2)" fill="url(#nfc-or)" />
      <g transform="translate(-135 89)" fill="url(#nfc-lettres)">
        {NAME.map((d, i) => <path key={i} className="nfc-lettre" d={d} style={{ "--i": i } as CSSProperties} />)}
      </g>
    </svg>
  );
}
