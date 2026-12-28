import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCart } from "../cart/CartContext";
import {
  FORMULE_MIDI_UNAVAILABLE_LABEL,
  isFormuleMidiOffer,
} from "../data/formuleMidiAvailability";
import { FORMULE_POSTER_COMPOSITION, describedContent } from "../data/formulesComposition";
import { FORMULE_IMAGE_SIZE, FORMULE_IMAGE_SIZE_BY_ID, FORMULES_PROMOS_OLD_PRICE_MAD } from "../data/formulesPromos";
import type { YumloMenuItem } from "../data/yumloMenu";
import { useFormuleMidiState, type FormuleMidiState } from "../hooks/useFormuleMidiAvailable";
import { posterImageSrcSet } from "../lib/media";
import { CARD_LIST, CARD_SIDE, CARD_TITLE, DishDescription, InCartBadge, PriceBlock, QuantityControls, cardShell } from "./cardParts";
import { dishImage, formatPriceDH } from "./menuDisplay";
import { dishAnchorId } from "./menuSearch";
import { useDishAdd } from "./useDishAdd";

/** Largeurs servies pour les affiches (vignette à affiche agrandie, écrans 1x à 3x). */
export const FORMULE_IMAGE_WIDTHS = [224, 288, 360, 540, 750, 960] as const;

const posterAlt = (item: YumloMenuItem) =>
  `Affiche ${[item.name, describedContent(item)].filter(Boolean).join(" : ")}, ${formatPriceDH(item.priceMAD)} DH`;

/** Affiche entière (`object-contain` : ni recadrage, ni déformation) ; version allégée en erreur → fichier d'origine. */
export function Poster({
  item,
  sizes,
  eager = false,
  className,
  size = FORMULE_IMAGE_SIZE_BY_ID[item.id] ?? FORMULE_IMAGE_SIZE,
}: {
  item: YumloMenuItem;
  sizes: string;
  eager?: boolean;
  className: string;
  /** Dimensions du fichier d'origine. */
  size?: { width: number; height: number };
}) {
  const [resizedFailed, setResizedFailed] = useState(false);
  const original = dishImage(item);
  const srcSet = resizedFailed ? null : posterImageSrcSet(original, FORMULE_IMAGE_WIDTHS);
  return (
    <img
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      sizes={sizes}
      srcSet={srcSet ?? undefined}
      src={original}
      onError={srcSet ? () => setResizedFailed(true) : undefined}
      alt={posterAlt(item)}
      width={size.width}
      height={size.height}
      className={className}
    />
  );
}

/** Affiche agrandie : Échap, « Fermer » ou un toucher à côté la referme ; le focus revient à la carte. */
export function PosterDialog({ item, size, onClose }: { item: YumloMenuItem; size?: { width: number; height: number }; onClose: () => void }) {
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
      <Poster item={item} size={size} eager sizes="(min-width: 768px) 640px, 96vw" className="h-auto max-h-[calc(100dvh-6rem)] w-auto max-w-full rounded-xl object-contain" />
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

/** Affichage seulement : « 4 nems », « 25 cl » ne se coupent pas après le chiffre. */
const keepQuantity = (text: string) => text.replace(/(\d) /g, "$1\u00a0");

/** Carte de /menu (cardParts) avec l'affiche entière, agrandie au toucher, et la composition (« Voir plus » si elle est longue). */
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
      <article className={`${cardShell(highlighted)} h-full min-h-[7.8rem] md:min-h-[9.3rem]`}>
        <div className="relative z-[1] flex min-w-0 flex-1 gap-2 py-2 pl-2 pr-0.5 md:gap-3 md:pr-1.5">
          <div className="relative shrink-0 self-start">
            <button
              type="button"
              onClick={() => onZoom(item)}
              aria-label={`Agrandir l'affiche ${item.name}`}
              className="block cursor-zoom-in rounded-[0.8rem] outline-none focus-visible:ring-2 focus-visible:ring-kaytori-green/50"
            >
              <Poster
                item={item}
                eager={eager}
                sizes="(min-width: 768px) 114px, (min-width: 375px) 94px, 84px"
                className="h-auto w-[84px] rounded-[0.8rem] min-[375px]:w-[94px] md:w-[114px]"
              />
            </button>
            {inCart > 0 ? <InCartBadge key={inCart} count={inCart} /> : null}
          </div>
          {/* Le nom part toujours du haut de l'affiche, quelle que soit la longueur du texte. */}
          <div className="min-w-0 flex-1 pt-0.5">
            <h3 className={CARD_TITLE}>{item.name}</h3>
            {/* 4 lignes au plus : toutes les cartes ont la hauteur de la Formule Solo ; box : nombre de pièces. */}
            <div className={FORMULE_POSTER_COMPOSITION[item.id] ? "pl-0.5" : undefined}>
              <DishDescription
                text={keepQuantity(FORMULE_POSTER_COMPOSITION[item.id]?.items.join(", ") ?? item.description.trim())}
                maxLines={4}
                full="line-clamp-4"
                collapsed="line-clamp-2 min-[375px]:line-clamp-3"
              />
            </div>
          </div>
        </div>

        <div className={CARD_SIDE}>
          {/* Comme sur /menu ; le prix ne s'étire pas quand le texte est très long. */}
          {oldPrice ? (
            <p className="sr-only">
              Ancien prix : <s>{formatPriceDH(oldPrice)}</s> DH
            </p>
          ) : null}
          {/* Grande zone tactile, comme sur /menu ; pour le clavier, seuls « − » / « + » comptent. */}
          <div onClick={canOrder && !midiUnknown ? handleAdd : undefined} className="flex max-h-[5.1rem] md:max-h-[6.6rem] w-full flex-1">
            <PriceBlock price={formatPriceDH(item.priceMAD)} />
          </div>
          {canOrder ? (
            <QuantityControls
              inCart={inCart}
              onAdd={handleAdd}
              onRemove={removeOne}
              opensDialog={needsPicker}
              addLabel={`Ajouter ${item.name} au panier`}
              removeLabel={`Retirer une unité de ${item.name} du panier`}
              className={midiUnknown ? " midi-when-open" : ""}
            />
          ) : null}
          {showBlocked ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              aria-label={`${item.name} : ${FORMULE_MIDI_UNAVAILABLE_LABEL}`}
              className={`my-1.5 w-[4.5rem] cursor-not-allowed rounded-lg bg-[#5a635e] px-1 py-1 text-center font-sans text-[0.64rem] font-medium leading-[1.2] text-white [text-wrap:balance]${midiUnknown ? " midi-when-closed" : ""}`}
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

/** Formules d'une section, disposées comme les plats de /menu ; un toucher sur l'affiche l'agrandit. */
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
      <ul className={CARD_LIST}>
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
