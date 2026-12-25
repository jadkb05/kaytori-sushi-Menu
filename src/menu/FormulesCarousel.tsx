import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useCart } from "../cart/CartContext";
import {
  FORMULE_MIDI_UNAVAILABLE_LABEL,
  isFormuleMidiOffer,
} from "../data/formuleMidiAvailability";
import { describedContent } from "../data/formulesComposition";
import { FORMULE_IMAGE_SIZE, FORMULE_IMAGE_SIZE_BY_ID } from "../data/formulesPromos";
import type { YumloMenuItem } from "../data/yumloMenu";
import { useFormuleMidiState, type FormuleMidiState } from "../hooks/useFormuleMidiAvailable";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { useHydrated } from "../lib/hydration";
import { mediaImageSrcSet } from "../lib/media";
import { dishImage, formatPriceDH } from "./menuDisplay";
import { dishAnchorId } from "./menuSearch";
import { useDishAdd } from "./useDishAdd";

/**
 * Ratio du cadre doré = Solo/Duo/Family (909×1024). Classe en dur pour Tailwind JIT.
 * Doit rester aligné avec FORMULE_CARD_FRAME dans formulesPromos.ts.
 */
const FORMULE_FRAME_ASPECT = "aspect-[909/1024]";

/** Largeurs servies pour les affiches de /media/ (carte de 62vw à 17rem, écrans 1x à 3x). */
const FORMULE_IMAGE_WIDTHS = [360, 540, 750, 960] as const;

/** GIF transparent 1×1 : affiche pas encore demandée (le fond du cadre reste visible, `alt` conservé). */
const POSTER_PLACEHOLDER = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * True dès que la carte arrive à moins d'une largeur de rangée de la zone visible du carrousel.
 * `loading="lazy"` ne suffit pas : les navigateurs chargent aussi les cartes hors champ d'une rangée
 * horizontale tant qu'elle est proche de l'écran (≈ 1,1 Mo d'affiches dès l'ouverture du menu).
 * `inPrerender` : affiche déjà demandée par le HTML prérendu (premières cartes du premier écran).
 * Une fois vraie, reste vraie. Sans IntersectionObserver : true immédiatement (comportement d'avant).
 */
function useNearCarouselView(cardRef: RefObject<HTMLElement | null>, scrollerRef: RefObject<HTMLElement | null>, inPrerender: boolean): boolean {
  const hydrated = useHydrated();
  const [near, setNear] = useState(() => (hydrated ? typeof IntersectionObserver === "undefined" : inPrerender));
  useEffect(() => {
    const card = cardRef.current;
    if (near || !card) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      // Marge horizontale seulement : le défilement vertical reste géré par loading="lazy".
      { root: scrollerRef.current, rootMargin: "0px 100% 0px 100%" },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, [near, cardRef, scrollerRef]);
  return near;
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden>
      <path
        d={direction === "left" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

/**
 * Carte d'une formule : même cadre extérieur pour toutes les sections (Solo/Duo/Family, Midi, Promos).
 * Affiche entière en `object-contain` (ni recadrage, ni zoom, ni déformation du fichier).
 * Cadre doré = ratio Solo/Duo/Family ; bouton aligné en bas de carte.
 * Dès 1024 px, le cadre mesure 17rem de large.
 */
function FormuleCard({
  item,
  highlighted,
  midiState,
  posterInPrerender,
  scrollerRef,
}: {
  item: YumloMenuItem;
  highlighted: boolean;
  midiState: FormuleMidiState;
  posterInPrerender: boolean;
  scrollerRef: RefObject<HTMLUListElement | null>;
}) {
  /** Même ajout au panier que les autres plats (Formule Duo 2 : fenêtre de choix du plat). */
  const { needsPicker, handleAdd, removeOne, variantModal } = useDishAdd(item);
  const { lines } = useCart();
  /** Lignes du produit, y compris celles avec un choix (`id:plat=…`). */
  const inCart = useMemo(
    () => lines.reduce((n, l) => (l.id === item.id || l.id.startsWith(`${item.id}:`) ? n + l.quantity : n), 0),
    [lines, item.id],
  );
  const imageSize = FORMULE_IMAGE_SIZE_BY_ID[item.id] ?? FORMULE_IMAGE_SIZE;
  const isMidi = isFormuleMidiOffer(item);
  /** Heure inconnue (prérendu, hydratation) : les deux états sont rendus, le CSS affiche le bon (index.css). */
  const midiUnknown = isMidi && midiState === "unknown";
  const canOrder = !isMidi || midiState !== "closed";
  const showBlocked = isMidi && midiState !== "open";
  const original = dishImage(item);
  /** Affiche allégée (même fichier redimensionné) ; erreur → fichier d'origine. */
  const [resizedFailed, setResizedFailed] = useState(false);
  const srcSet = resizedFailed ? null : mediaImageSrcSet(original, FORMULE_IMAGE_WIDTHS);
  const cardRef = useRef<HTMLLIElement>(null);
  const showPoster = useNearCarouselView(cardRef, scrollerRef, posterInPrerender);
  const hydrated = useHydrated();
  const posterSizes = "(min-width: 1024px) 260px, (min-width: 768px) 46vw, (min-width: 480px) 46vw, 62vw";
  const posterClass = "absolute inset-0 h-full w-full rounded-lg object-contain object-center md:rounded-[10px]";

  return (
    <li
      ref={cardRef}
      id={dishAnchorId(item.id)}
      className="relative w-[64%] shrink-0 scroll-mt-8 touch-manipulation min-[400px]:w-[60%] min-[480px]:w-[46%] md:w-[calc((100%-1rem)/2)] lg:w-auto"
    >
      <article
        className={`flex h-full flex-col gap-2 rounded-[1.2rem] bg-home-night p-1.5 text-kaytori-cream shadow-[0_14px_22px_-16px_rgba(0,36,27,0.8)] ring-1 transition-shadow duration-500 motion-reduce:transition-none md:gap-2.5 md:rounded-[1.4rem] md:p-2.5 ${
          highlighted ? "ring-2 ring-kaytori-gold" : "ring-kaytori-gold/25"
        }`}
      >
        <div className="relative w-full shrink-0 rounded-xl bg-kaytori-gold/10 p-1 ring-1 ring-kaytori-gold/45 md:rounded-2xl md:p-1.5 lg:w-[17rem]">
          {/* Nom et prix sont écrits sur l'affiche : le titre de la carte est son texte alternatif. */}
          <h3 className={`relative w-full ${FORMULE_FRAME_ASPECT}`}>
            <img
              src={showPoster ? original : POSTER_PLACEHOLDER}
              srcSet={showPoster ? (srcSet ?? undefined) : undefined}
              onError={showPoster && srcSet ? () => setResizedFailed(true) : undefined}
              alt={`Affiche ${[item.name, describedContent(item)].filter(Boolean).join(" : ")}, ${formatPriceDH(item.priceMAD)} DH`}
              width={imageSize.width}
              height={imageSize.height}
              loading="lazy"
              decoding="async"
              sizes={posterSizes}
              className={posterClass}
            />
            {!hydrated && !showPoster ? (
              <noscript>
                <img src={original} srcSet={srcSet ?? undefined} sizes={posterSizes} alt="" loading="lazy" className={posterClass} />
              </noscript>
            ) : null}
          </h3>
          {canOrder ? (
            /* « + » posé sur l'affiche, en bas au milieu ; dès que la formule est au panier, un « − » apparaît à côté. */
            <div className={`absolute inset-x-0 bottom-1 flex items-center justify-center gap-0.5 md:bottom-2${midiUnknown ? " midi-when-open" : ""}`}>
              {inCart > 0 ? (
                <button
                  type="button"
                  onClick={removeOne}
                  aria-label={`Retirer une unité de ${item.name} du panier`}
                  className={roundBtn}
                >
                  <span className={`${round} bg-kaytori-cream text-kaytori-greenMid`} aria-hidden>
                    <svg viewBox="0 0 20 20" className="h-[13px] w-[13px]">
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
                  <svg viewBox="0 0 20 20" className="h-[13px] w-[13px]">
                    <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                  </svg>
                </span>
              </button>
            </div>
          ) : null}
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

        {showBlocked ? (
          <button
            type="button"
            disabled
            aria-disabled="true"
            aria-label={`${item.name} : ${FORMULE_MIDI_UNAVAILABLE_LABEL}`}
            className={`mt-auto inline-flex min-h-[40px] w-full cursor-not-allowed items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#5a635e] px-3 font-sans text-[0.8rem] font-semibold text-white/75 shadow-none md:min-h-[42px] md:gap-2 md:px-4 md:text-[0.9rem]${midiUnknown ? " midi-when-closed" : ""}`}
          >
            {FORMULE_MIDI_UNAVAILABLE_LABEL}
          </button>
        ) : null}
      </article>
      {variantModal}
    </li>
  );
}

/** Ronds « + » / « − » posés sur l'affiche : un peu plus petits que ceux des plats (28 px), pleins. */
const roundBtn =
  "group/btn grid place-items-center rounded-full p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kaytori-goldLight focus-visible:ring-offset-2 focus-visible:ring-offset-home-night";
const round =
  "grid h-7 w-7 place-items-center rounded-full shadow-[0_4px_12px_-4px_rgba(0,0,0,0.55)] transition-transform group-active/btn:scale-95";

/**
 * Rangée horizontale des formules : glissement au doigt libre (sans aimantation), flèches ← / →
 * (dès 768 px ; sur téléphone, glissement seul) qui avancent d'une carte et disparaissent en bout de rangée. Une formule et l'amorce de la
 * suivante sur téléphone (cartes compactes), deux dès 768 px. Dès 1024 px la fenêtre tient trois cartes entières :
 * une carte ≈ 18,25rem (cadre 17rem + padding md:p-2.5), donc une quatrième n'entrerait que par une
 * bande coupée. La fenêtre s'arrête après la troisième, anneau compris. Flèches à côté de la rangée dès 1280 px.
 */
export function FormulesCarousel({
  items,
  label,
  highlightId,
  prerenderPosters = 0,
}: {
  items: readonly YumloMenuItem[];
  label: string;
  highlightId: string | null;
  /** Nombre de premières affiches demandées dès le HTML prérendu (rangée du premier écran). */
  prerenderPosters?: number;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const midiState = useFormuleMidiState();
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const update = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [update, items.length]);

  /** Avance ou recule d'une carte (largeur d'une carte + espacement). */
  const step = (dir: 1 | -1) => {
    const el = listRef.current;
    const card = el?.querySelector("li");
    if (!el || !card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    el.scrollBy({ left: dir * (card.getBoundingClientRect().width + gap), behavior: reducedMotion ? "auto" : "smooth" });
  };

  const arrowClass =
    "absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-kaytori-gold/50 bg-home-night/90 text-kaytori-goldLight shadow-[0_6px_16px_-6px_rgba(0,36,27,0.7)] backdrop-blur-sm transition-opacity duration-200 active:bg-home-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kaytori-gold disabled:pointer-events-none disabled:opacity-0 motion-reduce:transition-none md:grid";

  if (items.length === 0) {
    return (
      <p className="rounded-[1.2rem] border border-kaytori-gold/25 bg-home-night px-4 py-8 text-center font-sans text-sm text-kaytori-cream/85">
        Aucune formule disponible pour le moment.
      </p>
    );
  }

  return (
    <div className="relative" role="group" aria-roledescription="carrousel" aria-label={label}>
      <ul
        ref={listRef}
        className="-mb-8 -mt-2 flex w-full list-none gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-8 pt-2 md:gap-4 lg:w-[calc(3*(17rem+1.25rem)+2rem+0.25rem)] lg:max-w-full [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item, i) => (
          <FormuleCard
            key={item.id}
            item={item}
            highlighted={item.id === highlightId}
            midiState={midiState}
            posterInPrerender={i < prerenderPosters}
            scrollerRef={listRef}
          />
        ))}
      </ul>
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={!canPrev}
        aria-label="Formules précédentes"
        className={`${arrowClass} left-1 xl:-left-14`}
      >
        <Chevron direction="left" />
      </button>
      <button
        type="button"
        onClick={() => step(1)}
        disabled={!canNext}
        aria-label="Formules suivantes"
        className={`${arrowClass} right-1 xl:-right-14`}
      >
        <Chevron direction="right" />
      </button>
    </div>
  );
}
