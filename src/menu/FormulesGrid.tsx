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

/*
 * « Cadre impérial » (maquette du client, carte de 176 × 231) : vert #0b3025, filets #bda064, nom #f5e9d1,
 * prix #dfbc70, rond #dfbe6e et « + » #12382b.
 */

/** Ronds « + » (doré) / « − » (contour doré) : dessin de 26 à 30 px dans une zone tactile de 36 à 40 px. */
const roundBtn =
  "group/btn grid h-9 w-9 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#dfbe6e] md:h-10 md:w-10";
const round = "grid h-[26px] w-[26px] place-items-center rounded-full transition-transform group-active/btn:scale-95 md:h-[30px] md:w-[30px]";

/** Prix de la carte, comme sur la maquette : « 139 » ; les centimes seulement s'il y en a. */
const cardPrice = (mad: string) => formatPriceDH(mad).replace(/,00$/, "");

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
        className={`flex h-full flex-col rounded-xl border border-[#bda064] bg-[#0b3025] p-1.5 shadow-[0_4px_10px_-6px_rgba(0,36,27,0.4)] transition-shadow duration-500 motion-reduce:transition-none ${
          highlighted ? "ring-2 ring-kaytori-gold" : ""
        }`}
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => onZoom(item)}
            aria-label={`Agrandir l'affiche ${item.name}`}
            className={`relative block w-full cursor-zoom-in rounded-[5px] outline-none focus-visible:ring-2 focus-visible:ring-kaytori-gold ${FORMULE_FRAME_ASPECT}`}
          >
            <Poster
              item={item}
              eager={eager}
              sizes="(min-width: 580px) 250px, 46vw"
              className="absolute inset-0 h-full w-full rounded-[5px] object-contain object-center"
            />
          </button>
          {inCart > 0 ? (
            <span
              key={inCart}
              className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full border-2 border-[#0b3025] bg-[#dfbe6e] px-1 font-sans text-[0.72rem] font-bold tabular-nums text-[#12382b] motion-safe:animate-badge-pop"
              aria-label={`${inCart} au panier`}
            >
              {inCart}
            </span>
          ) : null}
        </div>

        <div aria-hidden className="mx-[3px] mt-1 h-px md:mt-[5px] shrink-0 bg-[#bda064]" />
        {/* Nom sur une ligne, puis rangée de hauteur fixe : la carte ne bouge ni avec « − », ni avec l'horaire du midi. */}
        <h3 className="truncate px-[3px] pt-0.5 font-display text-[0.8rem] font-medium leading-[1.25] text-[#f5e9d1] min-[375px]:text-[0.86rem] md:pt-1 md:text-[1rem]">
          {item.name}
        </h3>
        <div className="flex h-[26px] items-center justify-between pl-[3px] md:h-[30px]">
          <p className="flex min-w-0 flex-row-reverse items-baseline justify-end gap-1.5 whitespace-nowrap font-sans tabular-nums leading-none max-[359px]:gap-1">
            {oldPrice ? (
              <span className="text-[0.7rem] text-[#f5e9d1]/70 max-[359px]:text-[0.62rem] md:text-[0.8rem]">
                <span className="sr-only">Ancien prix : </span>
                <s>{cardPrice(oldPrice)}</s>
              </span>
            ) : null}
            <span className="text-[0.82rem] font-bold text-[#dfbc70] min-[375px]:text-[0.92rem] md:text-[1.08rem]">{cardPrice(item.priceMAD)} DH</span>
          </p>
          {canOrder ? (
            <div className={`-mr-[5px] flex shrink-0 items-center${midiUnknown ? " midi-when-open" : ""}`}>
              {inCart > 0 ? (
                <button type="button" onClick={removeOne} aria-label={`Retirer une unité de ${item.name} du panier`} className={`${roundBtn} justify-items-end`}>
                  <span className={`${round} border border-[#bda064] text-[#dfbe6e]`} aria-hidden>
                    <svg viewBox="0 0 20 20" className="h-[14px] w-[14px]">
                      <path d="M3 10h14" stroke="currentColor" strokeWidth="2.1" fill="none" />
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
                <span className={`${round} bg-[#dfbe6e] text-[#12382b]`} aria-hidden>
                  <svg viewBox="0 0 20 20" className="h-[14px] w-[14px]">
                    <path d="M10 3v14M3 10h14" stroke="currentColor" strokeWidth="2.1" fill="none" />
                  </svg>
                </span>
              </button>
            </div>
          ) : null}
          {showBlocked ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              aria-label={`${item.name} : ${FORMULE_MIDI_UNAVAILABLE_LABEL}`}
              className={`ml-1 min-w-0 max-w-[5.6rem] cursor-not-allowed text-right font-sans text-[0.66rem] font-medium leading-[1.2] text-[#f5e9d1]/80 [text-wrap:balance] md:max-w-[7rem] md:text-[0.76rem]${midiUnknown ? " midi-when-closed" : ""}`}
            >
              {FORMULE_MIDI_UNAVAILABLE_LABEL}
            </button>
          ) : null}
        </div>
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
