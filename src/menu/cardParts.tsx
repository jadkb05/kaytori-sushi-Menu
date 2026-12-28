/** Éléments communs aux cartes de /menu (DishRow) et de /formules (FormulesGrid) : même fiche, mêmes contrôles. */

import { useLayoutEffect, useRef, useState } from "react";
import { useHydrated } from "../lib/hydration";

/** Badge vert très pâle (type de produit, nombre de choix). */
export const TAG =
  "inline-flex rounded-md bg-kaytori-sage px-2 py-1 font-sans text-[0.7rem] font-medium leading-none text-kaytori-green";

/** Texte de description. */
const CARD_TEXT = "font-sans text-[0.76rem] leading-snug text-[#6b6a5f]";

/** Une carte par ligne, deux dès 1024 px. */
export const CARD_LIST = "grid list-none grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4";

export const CARD_TITLE =
  "font-display text-[1rem] font-bold leading-[1.22] tracking-[-0.01em] text-kaytori-black [overflow-wrap:anywhere] [text-wrap:balance] md:text-[1.06rem]";

/** Fiche ivoire ; `highlighted` : plat atteint par la recherche ou un lien direct. */
export const cardShell = (highlighted: boolean) =>
  `relative isolate flex items-stretch overflow-hidden rounded-[1.25rem] bg-kaytori-ivory shadow-dish transition-[box-shadow] duration-500 motion-reduce:transition-none ${
    highlighted ? "ring-2 ring-kaytori-gold/80" : ""
  }`;

/** Colonne de droite : prix puis contrôles. */
export const CARD_SIDE = "relative z-[1] flex w-[5rem] shrink-0 flex-col items-center min-[375px]:w-[5.4rem]";

/**
 * Description compacte (2 lignes sur /menu). « Voir plus » seulement si le texte dépasse `maxLines` ;
 * il est alors réduit à `collapsed`, pour laisser la place du bouton.
 */
export function DishDescription({
  text,
  maxLines = 2,
  full = "line-clamp-2",
  collapsed = full,
}: {
  text: string;
  maxLines?: number;
  /** Classe line-clamp de `maxLines` lignes. */
  full?: string;
  collapsed?: string;
}) {
  const fullRef = useRef<HTMLParagraphElement>(null);
  const hydrated = useHydrated();
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = fullRef.current;
    if (!el) return;
    const measure = () => {
      const node = fullRef.current;
      if (!node) return;
      const lineHeight = parseFloat(getComputedStyle(node).lineHeight);
      if (!Number.isFinite(lineHeight) || lineHeight <= 0) return;
      setOverflows(node.scrollHeight > lineHeight * maxLines + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, hydrated, maxLines]);

  return (
    <div className="relative mt-0.5">
      {/* Copie invisible, pour mesurer la hauteur du texte : dans le navigateur seulement, pas dans le HTML livré. */}
      {hydrated ? (
        <p
          ref={fullRef}
          aria-hidden
          className="pointer-events-none invisible absolute inset-x-0 top-0 font-sans text-[0.76rem] leading-snug"
        >
          {text}
        </p>
      ) : null}
      <p
        className={`${CARD_TEXT} ${expanded ? "" : overflows ? collapsed : full}`}
      >
        {text}
      </p>
      {overflows ? (
        <button
          type="button"
          className="mt-0.5 inline-flex min-h-6 items-center font-sans text-[0.68rem] font-semibold leading-none text-kaytori-green underline decoration-kaytori-green/35 underline-offset-2"
          aria-expanded={expanded}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setExpanded((open) => !open);
          }}
        >
          {expanded ? "Voir moins" : "Voir plus"}
        </button>
      ) : null}
    </div>
  );
}

/** Encadré doré du prix. */
export function PriceBlock({ price }: { price: string }) {
  return (
    <span className="flex w-full flex-1 flex-col items-center justify-center rounded-bl-[1.25rem] rounded-tr-[1.25rem] bg-gold-price px-1 pb-2 pt-2.5 text-kaytori-black">
      <span className="whitespace-nowrap font-display text-[1rem] font-bold leading-none tracking-[-0.01em] lining-nums tabular-nums md:text-[1.06rem]">
        {price}
      </span>
      <span className="mt-1 font-sans text-[0.62rem] font-medium uppercase leading-none tracking-[0.14em] text-kaytori-black/65">
        DH
      </span>
    </span>
  );
}

/** Pastille « quantité au panier », dans l'angle de la photo. */
export function InCartBadge({ count }: { count: number }) {
  return (
    <span
      className="absolute -right-1.5 -top-1.5 grid h-6 min-w-6 place-items-center rounded-full border-2 border-kaytori-ivory bg-kaytori-greenDark px-1 font-sans text-[0.7rem] font-bold tabular-nums text-kaytori-goldLight shadow-sm motion-safe:animate-badge-pop"
      aria-label={`${count} au panier`}
    >
      {count}
    </span>
  );
}

/**
 * Ronds « + » / « − » : même diamètre, même ombre et même icône, pour qu'ils paraissent de la même taille.
 * « + » plein, du même vert que les fonds de photos ; « − » blanc cerclé de ce vert.
 */
const round =
  "grid h-8 w-8 place-items-center rounded-full shadow-[0_6px_14px_-8px_rgba(31,81,51,0.8)] transition-transform group-active/btn:scale-95";
const btnClass =
  "group/btn grid place-items-center rounded-full p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-kaytori-green/50";

export function QuantityControls({
  inCart,
  onAdd,
  onRemove,
  opensDialog,
  addLabel,
  removeLabel,
  className = "",
  fill = "border-kaytori-photoGreen bg-kaytori-photoGreen",
}: {
  inCart: number;
  onAdd: () => void;
  onRemove: () => void;
  opensDialog: boolean;
  addLabel: string;
  removeLabel: string;
  /** Précédée d'une espace. */
  className?: string;
  /** Vert du « + ». */
  fill?: string;
}) {
  return (
    <div className={`flex items-center justify-center gap-1 px-1 py-1.5${className}`}>
      {inCart > 0 ? (
        <button type="button" onClick={onRemove} className={btnClass} aria-label={removeLabel}>
          <span className={`${round} border-[1.5px] border-kaytori-photoGreen bg-white text-kaytori-photoGreen`} aria-hidden>
            <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]">
              <path d="M4 10h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            </svg>
          </span>
        </button>
      ) : null}
      <button
        type="button"
        onClick={onAdd}
        aria-haspopup={opensDialog ? "dialog" : undefined}
        className={btnClass}
        aria-label={addLabel}
      >
        <span
          className={`${round} border-[1.5px] ${fill} text-kaytori-goldLight`}
          aria-hidden
        >
          <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]">
            <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          </svg>
        </span>
      </button>
    </div>
  );
}
