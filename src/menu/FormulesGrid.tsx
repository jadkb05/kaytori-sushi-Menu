import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCart } from "../cart/CartContext";
import {
  FORMULE_MIDI_UNAVAILABLE_LABEL,
  isFormuleMidiOffer,
} from "../data/formuleMidiAvailability";
import { describedContent } from "../data/formulesComposition";
import { FORMULE_IMAGE_SIZE, FORMULE_IMAGE_SIZE_BY_ID, FORMULES_PROMOS_OLD_PRICE_MAD } from "../data/formulesPromos";
import type { YumloMenuItem } from "../data/yumloMenu";
import { useFormuleMidiState, type FormuleMidiState } from "../hooks/useFormuleMidiAvailable";
import { mediaImageSrcSet } from "../lib/media";
import { dishImage, formatPriceDH } from "./menuDisplay";
import { dishAnchorId } from "./menuSearch";
import { useDishAdd } from "./useDishAdd";

/**
 * Ratio du cadre doré = Solo/Duo/Family (909×1024). Classe en dur pour Tailwind JIT.
 * Doit rester aligné avec FORMULE_CARD_FRAME dans formulesPromos.ts.
 */
const FORMULE_FRAME_ASPECT = "aspect-[909/1024]";

/** Largeurs servies pour les affiches de /media/ (demi-écran de téléphone à affiche agrandie, écrans 1x à 3x). */
const FORMULE_IMAGE_WIDTHS = [360, 540, 750, 960] as const;

const posterAlt = (item: YumloMenuItem) =>
  `Affiche ${[item.name, describedContent(item)].filter(Boolean).join(" : ")}, ${formatPriceDH(item.priceMAD)} DH`;

/** Affiche entière (`object-contain` : ni recadrage, ni déformation) ; version allégée en erreur → fichier d'origine. */
function Poster({ item, sizes, eager = false, className }: { item: YumloMenuItem; sizes: string; eager?: boolean; className: string }) {
  const [resizedFailed, setResizedFailed] = useState(false);
  const original = dishImage(item);
  const srcSet = resizedFailed ? null : mediaImageSrcSet(original, FORMULE_IMAGE_WIDTHS);
  const { width, height } = FORMULE_IMAGE_SIZE_BY_ID[item.id] ?? FORMULE_IMAGE_SIZE;
  return (
    <img
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      sizes={sizes}
      srcSet={srcSet ?? undefined}
      src={original}
      onError={srcSet ? () => setResizedFailed(true) : undefined}
      alt={posterAlt(item)}
      width={width}
      height={height}
      className={className}
    />
  );
}

/** Affiche agrandie : Échap, « Fermer » ou un toucher à côté la referme ; le focus revient à la carte. */
function PosterDialog({ item, onClose }: { item: YumloMenuItem; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // « Fermer » est le seul élément actif : le focus y reste.
      if (e.key === "Tab") e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [onClose]);
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Affiche ${item.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-3 bg-kaytori-black/80 p-3 backdrop-blur-[2px]"
    >
      <Poster item={item} eager sizes="(min-width: 768px) 640px, 96vw" className="h-auto max-h-[calc(100dvh-6rem)] w-auto max-w-full rounded-xl object-contain" />
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="min-h-[44px] shrink-0 rounded-full border border-kaytori-gold/50 bg-home-night px-6 font-sans text-[0.9rem] font-semibold text-kaytori-goldLight outline-none focus-visible:ring-2 focus-visible:ring-kaytori-gold"
      >
        Fermer
      </button>
    </div>,
    document.body,
  );
}

/** Ronds « + » / « − » : mêmes couleurs que sur les anciennes cartes formules, zone tactile de 40 px (36 sur petit écran). */
const roundBtn =
  "group/btn grid place-items-center rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-kaytori-goldLight max-[389px]:p-0.5";
const round =
  "grid h-8 w-8 place-items-center rounded-full shadow-[0_4px_12px_-4px_rgba(0,0,0,0.55)] transition-transform group-active/btn:scale-95";

/** Carte compacte : affiche entière, nom, prix (et ancien prix barré), « + » et « − ». */
function FormuleCard({
  item,
  highlighted,
  midiState,
  eager,
  onZoom,
}: {
  item: YumloMenuItem;
  highlighted: boolean;
  midiState: FormuleMidiState;
  eager: boolean;
  onZoom: (item: YumloMenuItem) => void;
}) {
  /** Même ajout au panier que les autres plats (Formule Duo 2 : fenêtre de choix du plat). */
  const { needsPicker, handleAdd, removeOne, variantModal } = useDishAdd(item);
  const { lines } = useCart();
  /** Lignes du produit, y compris celles avec un choix (`id:plat=…`). */
  const inCart = useMemo(
    () => lines.reduce((n, l) => (l.id === item.id || l.id.startsWith(`${item.id}:`) ? n + l.quantity : n), 0),
    [lines, item.id],
  );
  const isMidi = isFormuleMidiOffer(item);
  /** Heure inconnue (prérendu, hydratation) : les deux états sont rendus, le CSS affiche le bon (index.css). */
  const midiUnknown = isMidi && midiState === "unknown";
  const canOrder = !isMidi || midiState !== "closed";
  const showBlocked = isMidi && midiState !== "open";
  const oldPrice = FORMULES_PROMOS_OLD_PRICE_MAD[item.id];

  return (
    <li id={dishAnchorId(item.id)} className="min-w-0 scroll-mt-8 touch-manipulation">
      <article
        className={`flex h-full flex-col rounded-[1.2rem] bg-home-night p-1.5 text-kaytori-cream shadow-[0_14px_22px_-16px_rgba(0,36,27,0.8)] ring-1 transition-shadow duration-500 motion-reduce:transition-none md:rounded-[1.4rem] md:p-2.5 ${
          highlighted ? "ring-2 ring-kaytori-gold" : "ring-kaytori-gold/25"
        }`}
      >
        <div className="relative rounded-xl bg-kaytori-gold/10 p-1 ring-1 ring-kaytori-gold/45 md:rounded-2xl md:p-1.5">
          <button
            type="button"
            onClick={() => onZoom(item)}
            aria-label={`Agrandir l'affiche ${item.name}`}
            className={`relative block w-full cursor-zoom-in rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-kaytori-gold ${FORMULE_FRAME_ASPECT}`}
          >
            <Poster
              item={item}
              eager={eager}
              sizes="(min-width: 768px) 320px, 46vw"
              className="absolute inset-0 h-full w-full rounded-lg object-contain object-center md:rounded-[10px]"
            />
          </button>
          {inCart > 0 ? (
            <span
              key={inCart}
              className="absolute -right-1.5 -top-1.5 grid h-7 min-w-7 place-items-center rounded-full border-2 border-home-night bg-kaytori-gold px-1.5 font-sans text-[0.75rem] font-bold tabular-nums text-kaytori-black motion-safe:animate-badge-pop"
              aria-label={`${inCart} au panier`}
            >
              {inCart}
            </span>
          ) : null}
        </div>

        <h3 className="px-1 pt-2 font-display text-[0.95rem] font-semibold leading-tight text-kaytori-cream md:px-1.5 md:pt-3 md:text-[1.15rem]">
          {item.name}
        </h3>
        {/* Moins de 360 px : prix puis boutons sur deux lignes, sinon « − » et « + » couperaient le prix. */}
        <div className="mt-auto flex min-h-[3.25rem] items-center justify-between gap-1 pl-1 max-[359px]:flex-col max-[359px]:items-stretch max-[359px]:gap-1 max-[359px]:pt-0.5 md:pl-1.5">
          <p className="min-w-0 whitespace-nowrap font-display lining-nums tabular-nums max-[359px]:flex max-[359px]:flex-row-reverse max-[359px]:items-baseline max-[359px]:justify-end max-[359px]:gap-2">
            {oldPrice ? (
              <span className="block text-[0.74rem] leading-tight text-kaytori-cream/65 md:text-[0.85rem]">
                <span className="sr-only">Ancien prix : </span>
                <s>{formatPriceDH(oldPrice)}</s>
              </span>
            ) : null}
            <span className="block text-[1.02rem] font-bold leading-tight text-kaytori-goldLight max-[389px]:text-[0.92rem] md:text-[1.25rem]">
              {formatPriceDH(item.priceMAD)} <span className="font-sans text-[0.62em] font-semibold">DH</span>
            </span>
          </p>
          {canOrder ? (
            <div className={`flex shrink-0 items-center justify-end${midiUnknown ? " midi-when-open" : ""}`}>
              {inCart > 0 ? (
                <button type="button" onClick={removeOne} aria-label={`Retirer une unité de ${item.name} du panier`} className={roundBtn}>
                  <span className={`${round} bg-kaytori-cream text-kaytori-greenMid`} aria-hidden>
                    <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]">
                      <path d="M4 10h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                    </svg>
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleAdd}
                aria-haspopup={needsPicker ? "dialog" : undefined}
                aria-label={`Ajouter ${item.name} au panier`}
                className={roundBtn}
              >
                <span className={`${round} bg-[linear-gradient(135deg,#F9E39A_0%,#EBC447_55%,#D4A520_100%)] text-kaytori-greenMid`} aria-hidden>
                  <svg viewBox="0 0 20 20" className="h-[15px] w-[15px]">
                    <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                  </svg>
                </span>
              </button>
            </div>
          ) : null}
        </div>

        {showBlocked ? (
          <button
            type="button"
            disabled
            aria-disabled="true"
            aria-label={`${item.name} : ${FORMULE_MIDI_UNAVAILABLE_LABEL}`}
            className={`inline-flex min-h-[40px] w-full cursor-not-allowed items-center justify-center rounded-full bg-[#5a635e] px-2 font-sans text-[0.72rem] font-semibold leading-tight text-white/75 [text-wrap:balance] md:text-[0.9rem]${midiUnknown ? " midi-when-closed" : ""}`}
          >
            {FORMULE_MIDI_UNAVAILABLE_LABEL}
          </button>
        ) : null}
      </article>
      {variantModal}
    </li>
  );
}

/** Formules d'une section, deux par ligne sur tous les écrans ; un toucher sur l'affiche l'agrandit. */
export function FormulesGrid({
  items,
  highlightId,
  eagerPosters = 0,
}: {
  items: readonly YumloMenuItem[];
  highlightId: string | null;
  /** Nombre de premières affiches demandées sans attendre le défilement (rangée du premier écran). */
  eagerPosters?: number;
}) {
  const midiState = useFormuleMidiState();
  const [zoomed, setZoomed] = useState<YumloMenuItem | null>(null);
  const closeZoom = useRef(() => setZoomed(null)).current;
  return (
    <>
      <ul className="grid list-none grid-cols-2 gap-2.5 min-[375px]:gap-3 md:gap-5">
        {items.map((item, i) => (
          <FormuleCard
            key={item.id}
            item={item}
            highlighted={item.id === highlightId}
            midiState={midiState}
            eager={i < eagerPosters}
            onZoom={setZoomed}
          />
        ))}
      </ul>
      {zoomed ? <PosterDialog item={zoomed} onClose={closeZoom} /> : null}
    </>
  );
}
