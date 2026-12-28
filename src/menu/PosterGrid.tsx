/** Cartes à affiche, communes à /formules et /new-year-box : même composant, donc même présentation. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCart } from "../cart/CartContext";
import { FORMULE_MIDI_UNAVAILABLE_LABEL, isFormuleMidiOffer } from "../data/formuleMidiAvailability";
import { FORMULE_POSTER_COMPOSITION, describedContent } from "../data/formulesComposition";
import { FORMULE_IMAGE_SIZE, FORMULE_IMAGE_SIZE_BY_ID, FORMULES_PROMOS_OLD_PRICE_MAD } from "../data/formulesPromos";
import { NEW_YEAR_BOX_CATEGORY } from "../data/newYearBoxes";
import type { YumloMenuItem } from "../data/yumloMenu";
import { useFormuleMidiState, type FormuleMidiState } from "../hooks/useFormuleMidiAvailable";
import { posterImageSrcSet } from "../lib/media";
import { CARD_TITLE, InCartBadge, QuantityControls } from "./cardParts";
import { dishImage, formatPriceDH } from "./menuDisplay";
import { dishAnchorId } from "./menuSearch";
import { useDishAdd } from "./useDishAdd";

/** Largeurs servies pour les affiches (vignette à affiche agrandie, écrans 1x à 3x). */
export const POSTER_IMAGE_WIDTHS = [224, 288, 360, 540, 750, 960] as const;

/** Toujours deux cartes par ligne, du téléphone à l'ordinateur. */
export const POSTER_LIST = "grid list-none grid-cols-2 gap-2.5 sm:gap-5";

/** Dimensions du fichier d'origine (attributs width / height). */
const posterSize = (item: YumloMenuItem) =>
  item.category === NEW_YEAR_BOX_CATEGORY ? { width: 1167, height: 1280 } : (FORMULE_IMAGE_SIZE_BY_ID[item.id] ?? FORMULE_IMAGE_SIZE);

const posterAlt = (item: YumloMenuItem) =>
  `Affiche ${[item.name, describedContent(item)].filter(Boolean).join(" : ")}, ${formatPriceDH(item.priceMAD)} DH`;

/** « 99.00 » → « 99 », comme sur l'affiche ; les centimes restent s'il y en a. */
const shortPrice = (priceMAD: string) => priceMAD.replace(/\.00$/, "").replace(".", ",");

/** Affichage seulement : « 4 nems », « 25 cl » ne se coupent pas après le chiffre. */
const keepQuantity = (text: string) => text.replace(/(\d) /g, "$1\u00a0");

/** Affiche ; version allégée en erreur → fichier d'origine. */
function Poster({ item, sizes, eager = false, className }: { item: YumloMenuItem; sizes: string; eager?: boolean; className: string }) {
  const [resizedFailed, setResizedFailed] = useState(false);
  const original = dishImage(item);
  const srcSet = resizedFailed ? null : posterImageSrcSet(original, POSTER_IMAGE_WIDTHS);
  return (
    <img
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      sizes={sizes}
      srcSet={srcSet ?? undefined}
      src={original}
      onError={srcSet ? () => setResizedFailed(true) : undefined}
      alt={posterAlt(item)}
      {...posterSize(item)}
      className={className}
    />
  );
}

/** Affiche agrandie, entière : Échap, « Fermer » ou un toucher à côté la referme ; le focus revient à la carte. */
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

const TITLE = `${CARD_TITLE} !text-home-night sm:text-[1.2rem]`;
const TEXT = "mt-0.5 font-sans text-[0.78rem] leading-snug text-kaytori-muted sm:text-[0.9rem]";

/**
 * Nom et composition d'une formule : aperçu de 3 lignes (2 dès 640 px), texte complet dans le HTML.
 * « Voir plus » déplie le texte vers le haut, par-dessus l'affiche : ni la carte ni la grille ne bougent.
 */
function LongDescription({ name, text }: { name: string; text: string }) {
  const previewRef = useRef<HTMLParagraphElement>(null);
  const [cut, setCut] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const measure = () => setCut(el.scrollHeight > el.clientHeight + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);

  const open = expanded && cut;
  return (
    <div className="flex-1">
      <div className="relative">
        <h3 className={TITLE}>{name}</h3>
        <p ref={previewRef} className={`${TEXT} line-clamp-3 sm:line-clamp-2`}>
          {text}
        </p>
        {/* Copie visuelle : les lecteurs d'écran ont déjà le texte entier dans l'aperçu. */}
        {open ? (
          <div
            aria-hidden
            data-full-description
            className="absolute -inset-x-1 bottom-0 z-[2] rounded-t-[0.75rem] bg-kaytori-ivory px-1 pt-2 shadow-[0_-10px_16px_-10px_rgba(10,15,13,0.35)] sm:-inset-x-1.5 sm:px-1.5"
          >
            <p className={TITLE}>{name}</p>
            <p className={TEXT}>{text}</p>
          </div>
        ) : null}
      </div>
      {/* Place réservée même sans « Voir plus » : rien ne bouge au chargement. */}
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${open ? "Voir moins" : "Voir plus"} : ${name}`}
        onClick={() => setExpanded(!open)}
        className={`inline-flex min-h-7 items-center font-sans text-[0.74rem] font-semibold leading-none text-kaytori-greenDark underline decoration-kaytori-greenDark/35 underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-kaytori-green/50 sm:text-[0.82rem]${cut ? "" : " invisible"}`}
      >
        {open ? "Voir moins" : "Voir plus"}
      </button>
    </div>
  );
}

/** Carte verticale : affiche (agrandie au toucher), nom, description, prix doré et « + ». */
function PosterCard({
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
  const composition = FORMULE_POSTER_COMPOSITION[item.id]?.items.join(", ");

  return (
    <li id={dishAnchorId(item.id)} className="min-w-0 scroll-mt-8 touch-manipulation">
      <article
        className={`flex h-full flex-col rounded-[1.1rem] border border-kaytori-gold/30 bg-kaytori-ivory p-1.5 shadow-dish transition-[box-shadow] duration-500 motion-reduce:transition-none sm:rounded-[1.35rem] sm:p-2.5 ${
          highlighted ? "ring-2 ring-kaytori-gold/80" : ""
        }`}
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => onZoom(item)}
            aria-label={`Agrandir l'affiche ${item.name}`}
            className="block w-full cursor-zoom-in rounded-[0.75rem] outline-none focus-visible:ring-2 focus-visible:ring-kaytori-green/50 sm:rounded-[0.95rem]"
          >
            {/* Cadre des affiches New Year Box ; celles de /formules, à peine plus hautes, y perdent 1 à 2 % de décor en haut et en bas. */}
            <Poster
              item={item}
              eager={eager}
              sizes="(min-width: 768px) 332px, calc(50vw - 32px)"
              className="block aspect-[1167/1280] h-auto w-full rounded-[0.75rem] object-cover sm:rounded-[0.95rem]"
            />
          </button>
          {/* À gauche : le prix et le nombre de pièces, en haut à droite de l'affiche, restent visibles. */}
          {inCart > 0 ? (
            <span className="pointer-events-none absolute left-1.5 top-1.5 h-0 w-3">
              <InCartBadge key={inCart} count={inCart} />
            </span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col px-1 pb-1 pt-2 sm:px-1.5 sm:pt-3">
          {composition ? (
            <LongDescription name={item.name} text={keepQuantity(composition)} />
          ) : (
            <>
              <h3 className={TITLE}>{item.name}</h3>
              <p className={TEXT}>{item.description}</p>
            </>
          )}
          {oldPrice ? (
            <p className="sr-only">
              Ancien prix : <s>{formatPriceDH(oldPrice)}</s> DH
            </p>
          ) : null}
          <div className="mt-1 flex min-h-9 items-center justify-between sm:mt-1.5">
            <span className="whitespace-nowrap rounded-[0.5rem] bg-gold-price px-2 py-1.5 font-sans text-[0.82rem] font-bold leading-none tabular-nums text-home-night max-[359px]:px-1.5 sm:px-3 sm:text-[1rem]">
              {shortPrice(item.priceMAD)} DH
            </span>
            {canOrder ? (
              <QuantityControls
                inCart={inCart}
                onAdd={handleAdd}
                onRemove={removeOne}
                opensDialog={needsPicker}
                addLabel={`Ajouter ${item.name} au panier`}
                removeLabel={`Retirer une unité de ${item.name} du panier`}
                className={` -mr-0.5 !gap-0 !p-0 sm:!gap-1${midiUnknown ? " midi-when-open" : ""}`}
                fill="border-home-night bg-home-night"
              />
            ) : null}
            {showBlocked ? (
              <button
                type="button"
                disabled
                aria-disabled="true"
                aria-label={`${item.name} : ${FORMULE_MIDI_UNAVAILABLE_LABEL}`}
                className={`ml-1.5 min-w-0 max-w-[4.9rem] cursor-not-allowed rounded-lg bg-[#5a635e] px-1 py-1 text-center font-sans text-[0.64rem] font-medium leading-[1.2] text-white [text-wrap:balance]${midiUnknown ? " midi-when-closed" : ""}`}
              >
                {FORMULE_MIDI_UNAVAILABLE_LABEL}
              </button>
            ) : null}
          </div>
        </div>
      </article>
      {variantModal}
    </li>
  );
}

/** Formules, box en promotion et box du Nouvel An. */
export function PosterGrid({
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
  const closeZoom = useCallback(() => setZoomed(null), []);
  return (
    <>
      <ul className={POSTER_LIST}>
        {items.map((item, i) => (
          <PosterCard key={item.id} item={item} highlighted={item.id === highlightId} midiState={midiState} eager={i < eagerPosters} onZoom={setZoomed} />
        ))}
      </ul>
      {zoomed ? <PosterDialog item={zoomed} onClose={closeZoom} /> : null}
    </>
  );
}
