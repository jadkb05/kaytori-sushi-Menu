import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useCart } from "../cart/CartContext";
import { PRODUCT_CUSTOMIZATIONS } from "../data/productOptions";
import type { YumloMenuItem } from "../data/yumloMenu";
import {
  FALLBACK_COVER_SLIDE,
  coverSlideSrcSet,
  preloadCoverAutoplay,
  preloadedCoverAutoplay,
  preloadPublishedCoverSlides,
  preloadedCoverSlides,
  type CoverSlide,
} from "../data/coverBanners";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { useOptionalMenu } from "./MenuProvider";
import { useDishAdd } from "./useDishAdd";

const AUTOPLAY_MS = 3000;
const RESUME_MS = 4500;
const SWIPE_THRESHOLD_PX = 48;

const FRAME =
  "aspect-[2/1] max-h-[13.5rem] w-full overflow-hidden bg-[#0f1815] md:aspect-auto md:h-52 md:max-h-none lg:aspect-[12/5] lg:h-auto lg:max-h-[78vh]";
const IMG =
  "pointer-events-none h-full w-full select-none object-cover object-[50%_62%] md:object-[50%_40%]";

function CoverImage({
  slide,
  priority,
  defer,
  onSettled,
}: {
  slide: CoverSlide;
  priority: boolean;
  /** Prérendu / hydratation : carrousel caché par le CSS sur PC, aucune photo ne doit y être demandée. */
  defer: boolean;
  /** Image affichable (chargée) ou définitivement en échec : le défilement automatique peut y aller. */
  onSettled: (id: string) => void;
}) {
  /** Version allégée en erreur → fichier d'origine. */
  const [resizedFailed, setResizedFailed] = useState(false);
  const srcSet = resizedFailed ? undefined : coverSlideSrcSet(slide);
  const imgRef = useRef<HTMLImageElement>(null);
  // Photo du HTML prérendu déjà chargée avant l'hydratation : son événement « load » est passé.
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) onSettled(slide.id);
  }, [onSettled, slide.id]);
  return (
    <img
      ref={imgRef}
      src={slide.imageUrl}
      srcSet={srcSet}
      sizes="100vw"
      width={1280}
      height={640}
      alt={slide.productName ?? ""}
      draggable={false}
      fetchPriority={priority ? "high" : "auto"}
      loading={priority && !defer ? "eager" : "lazy"}
      decoding="async"
      onLoad={() => onSettled(slide.id)}
      onError={() => (srcSet ? setResizedFailed(true) : onSettled(slide.id))}
      className={IMG}
    />
  );
}

/** Couvertures déjà reçues (préchargées avec le menu), sinon bannière de repli. */
function initialSlides(): CoverSlide[] {
  const remote = preloadedCoverSlides();
  return remote && remote.length > 0 ? remote : [FALLBACK_COVER_SLIDE];
}

/**
 * Carrousel de couverture : auto 3 s vers la droite (si activé dans l'admin), un seul tour puis arrêt sur la
 * première photo (les suivantes ne sont plus téléchargées en boucle), pause pendant le glissement
 * (doigt / souris), reprise après interaction ; navigation manuelle toujours en boucle. Photos d'origine (object-cover, sans filtre).
 * « + » or en bas à droite quand la photo est liée à une formule (nom + prix catalogue).
 */
export function CoverCarousel({ deferImages = false }: { deferImages?: boolean }) {
  const { addItem, lines } = useCart();
  const reducedMotion = usePrefersReducedMotion();
  const [slides, setSlides] = useState<CoverSlide[]>(initialSlides);
  /** Réglage admin « défilement automatique » ; undefined tant qu'il n'est pas connu (aucun défilement). */
  const [autoplay, setAutoplay] = useState<boolean | undefined>(preloadedCoverAutoplay);
  const [index, setIndex] = useState(0);
  /** Tour automatique terminé (retour à la première photo) : plus de défilement automatique. */
  const [cycleDone, setCycleDone] = useState(false);
  const indexRef = useRef(index);
  indexRef.current = index;
  const [paused, setPaused] = useState(false);
  const [dragPx, setDragPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settledRef = useRef(new Set<string>());
  const markSettled = useCallback((slideId: string) => {
    settledRef.current.add(slideId);
  }, []);

  const current = slides[index] ?? slides[0];
  /**
   * Produit lié à l'affiche visible, pour la fenêtre de choix (Formule Duo 2 : plat obligatoire).
   * Plat du menu chargé, sinon nom + prix de l'affiche.
   */
  const menu = useOptionalMenu();
  const coverProductId = current?.productId ?? "";
  const coverItem: YumloMenuItem = menu?.items.find((it) => it.id === coverProductId) ?? {
    id: coverProductId,
    category: "",
    name: current?.productName ?? "",
    description: "",
    priceMAD: current?.productPriceMAD ?? "0",
    currency: "MAD",
    image: "",
  };
  const coverChoice = useDishAdd(coverItem);
  const needsChoice = Boolean(coverProductId && PRODUCT_CUSTOMIZATIONS[coverProductId]);

  useEffect(() => {
    if (preloadedCoverSlides() !== undefined) return;
    let cancelled = false;
    void preloadPublishedCoverSlides().then((remote) => {
      if (cancelled || remote === null) return;
      if (remote.length === 0) {
        setSlides([FALLBACK_COVER_SLIDE]);
        return;
      }
      setSlides(remote);
      setIndex(0);
      setCycleDone(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const pauseForInteraction = useCallback(() => {
    setPaused(true);
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => setPaused(false), RESUME_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (autoplay !== undefined) return;
    let cancelled = false;
    void preloadCoverAutoplay().then((value) => {
      if (!cancelled) setAutoplay(value);
    });
    return () => {
      cancelled = true;
    };
  }, [autoplay]);

  useEffect(() => {
    // Désactivé dans l'admin (ou pas encore connu) : aucune minuterie ; navigation manuelle intacte.
    // Fenêtre de choix ouverte : l'affiche (donc le produit) ne change pas sous le client.
    if (autoplay !== true || cycleDone || slides.length <= 1 || paused || reducedMotion || dragging || coverChoice.pickerOpen) return;
    const id = window.setInterval(() => {
      // Attendre que l'affiche suivante soit chargée : jamais de cadre vide en défilement automatique.
      const next = (indexRef.current + 1) % slides.length;
      if (!settledRef.current.has(slides[next].id)) return;
      setIndex(next);
      if (next === 0) setCycleDone(true);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [autoplay, cycleDone, slides, paused, reducedMotion, dragging, coverChoice.pickerOpen]);

  const goRelative = useCallback(
    (delta: number) => {
      if (slides.length <= 1) return;
      setIndex((i) => (i + delta + slides.length) % slides.length);
      pauseForInteraction();
    },
    [slides.length, pauseForInteraction],
  );

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (slides.length <= 1 || e.button !== 0) return;
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    setDragging(true);
    setDragPx(0);
    pauseForInteraction();
    trackRef.current?.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId || !dragging) return;
    setDragPx(e.clientX - startXRef.current);
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - startXRef.current;
    pointerIdRef.current = null;
    setDragging(false);
    setDragPx(0);
    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX) {
      goRelative(dx < 0 ? 1 : -1);
    } else {
      pauseForInteraction();
    }
  };

  const canAdd =
    Boolean(current?.productId && current.productName && current.productPriceMAD) && current !== undefined;
  const inCart =
    canAdd && current.productId
      ? lines.reduce((n, l) => (l.id === current.productId || l.id.startsWith(`${current.productId}:`) ? n + l.quantity : n), 0)
      : 0;

  const onAdd = (e: React.MouseEvent | React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!canAdd || !current.productId || !current.productName || !current.productPriceMAD) return;
    pauseForInteraction();
    // Produit à choix obligatoire : même fenêtre que sur le menu, jamais d'ajout direct.
    if (needsChoice) {
      coverChoice.handleAdd(e);
      return;
    }
    addItem(current.productId, current.productName, current.productPriceMAD);
  };

  const n = slides.length;
  // Piste = n × viewport ; chaque slide = 100/n % de la piste (= 100 % viewport).
  // translate % est relatif à la piste → -index × (100/n) % décale d'un viewport.
  const slidePct = 100 / Math.max(n, 1);
  const offsetPct = n <= 1 ? 0 : -index * slidePct;
  const trackWidth = trackRef.current?.clientWidth ?? 0;
  const dragPct = n <= 1 || trackWidth <= 0 ? 0 : (dragPx / trackWidth) * 100;

  return (
    <div
      className={`relative ${FRAME}`}
      role="region"
      aria-roledescription="carrousel"
      aria-label="Photos de couverture"
    >
      <div
        ref={trackRef}
        className="flex h-full touch-pan-y cursor-grab active:cursor-grabbing"
        style={{
          width: `${Math.max(n, 1) * 100}%`,
          transform: `translate3d(calc(${offsetPct}% + ${dragPct}%), 0, 0)`,
          transition: dragging || reducedMotion ? "none" : "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {slides.map((slide, i) => (
          <div key={slide.id} className="relative h-full shrink-0" style={{ width: `${slidePct}%` }} aria-hidden={i !== index}>
            {/* Affiche visible et suivante en priorité : prêtes avant le défilement automatique. */}
            <CoverImage
              slide={slide}
              priority={i === 0 || i === index || i === (index + 1) % n}
              defer={deferImages}
              onSettled={markSettled}
            />
          </div>
        ))}
      </div>

      {canAdd ? (
        <button
          type="button"
          className="absolute bottom-0.5 right-0.5 z-20 grid h-[38px] w-[38px] place-items-center rounded-full border-2 border-kaytori-black bg-kaytori-gold/[0.88] text-[1.45rem] font-normal leading-none text-kaytori-black shadow-[0_6px_18px_-6px_rgba(0,0,0,0.7)] transition-[filter,transform] active:brightness-95 active:scale-95 md:h-10 md:w-10 md:text-[1.55rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kaytori-goldLight focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f1815]"
          aria-haspopup={needsChoice ? "dialog" : undefined}
          aria-label={`Ajouter ${current.productName} au panier`}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={onAdd}
        >
          <span aria-hidden className="text-kaytori-greenMid">+</span>
          {inCart > 0 ? (
            <span
              key={inCart}
              className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-[#0f1815] bg-kaytori-black px-1 font-sans text-[0.65rem] font-bold tabular-nums text-kaytori-gold motion-safe:animate-badge-pop"
            >
              {inCart}
            </span>
          ) : null}
        </button>
      ) : null}

      {/* Une seule couverture : ni flèches ni points. */}
      {n > 1 ? (
        <>
          {(["prev", "next"] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              className={`group absolute top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-kaytori-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kaytori-goldLight md:h-11 md:w-11 ${
                dir === "prev" ? "left-0.5 md:left-4" : "right-0.5 md:right-4"
              }`}
              aria-label={dir === "prev" ? "Photo précédente" : "Photo suivante"}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => goRelative(dir === "prev" ? -1 : 1)}
            >
              {/* Mobile : pastille blanche réduite et plus transparente (zone tactile 40 px conservée). */}
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white/55 shadow-[0_3px_10px_-4px_rgba(0,0,0,0.45)] transition-[background-color,transform] group-active:scale-95 group-active:bg-white/80 md:h-11 md:w-11 md:bg-white/75 md:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.45)] md:group-active:bg-white/90">
                <svg viewBox="0 0 20 20" className="h-4 w-4 md:h-5 md:w-5" aria-hidden>
                <path
                  d={dir === "prev" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"}
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                </svg>
              </span>
            </button>
          ))}
          <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex justify-center gap-1 md:bottom-3 md:gap-2" aria-hidden>
            {slides.map((s, i) => (
              <span
                key={s.id}
                className={`h-[5px] w-[5px] rounded-full border border-white/90 transition-colors duration-300 md:h-2.5 md:w-2.5 md:border-[1.5px] md:border-white ${
                  i === index ? "bg-white" : "bg-transparent"
                }`}
              />
            ))}
          </div>
        </>
      ) : null}
      {coverChoice.variantModal}
    </div>
  );
}
