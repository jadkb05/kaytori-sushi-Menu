import { Fragment, Suspense, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "../components/BrandLogo";
import { CartAnnouncer } from "../cart/CartAnnouncer";
import { CartBar } from "../components/CartBar";
import { PhoneIcon } from "../components/Icons";
import { MenuFooter } from "../components/MenuFooter";
import { MenuSearch } from "../components/MenuSearch";
import { ReassuranceBand } from "../components/ReassuranceBand";
import { SITE } from "../config/site";
import { FORMULE_MIDI_SCHEDULE_HINT, isFormuleMidiOffer } from "../data/formuleMidiAvailability";
import { preloadPublishedCoverSlides } from "../data/coverBanners";
import { isFormuleCarouselCategory } from "../data/formulesPromos";
import { MENU_PAGE_PATHS, menuForPage, pageOfItem, type MenuPageId } from "../data/menuPages";
import type { MenuSnapshot } from "../data/menuSource";
import { menuCategoryDisplayMode, menuCategoryPcsHeadings } from "../data/menuRows";
import { groupItemsForMenuTab } from "../data/menuTabSections";
import { useIsDesktopCover } from "../hooks/useIsDesktopCover";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { CoverCarousel } from "../menu/CoverCarousel";
import { DesktopCoverBanner } from "../menu/DesktopCoverBanner";
import { DishRow } from "../menu/DishRow";
import { FormulesGrid } from "../menu/FormulesGrid";
import { ArrowIcon, Seigaiha } from "../home/HomeDecor";
import { HERO_PHOTO } from "../home/homeContent";
import { useMenu } from "../menu/MenuProvider";
import { categoryAnchorId, categoryDisplayTitle, formuleSectionSubtitle } from "../menu/menuDisplay";
import { otherPageUrl, resolveDishDeepLink, resolveMenuDeepLink } from "../menu/menuDeepLinks";
import { dishAnchorId, type SearchMatch } from "../menu/menuSearch";

/** Colonne de /formules : deux cartes d'environ 255 px sur tablette et ordinateur. */
const FORMULES_WIDTH = "max-w-[580px]";

/** Durée de la mise en évidence d'un plat trouvé par la recherche (ms). */
const HIGHLIGHT_MS = 2400;

/** Sections dans l'ordre client (catégories du menu), catégories vides ignorées. */
function toSections(menu: MenuSnapshot) {
  return menu.categories
    .map((category) => ({
      category,
      items: menu.items.filter((it) => it.category === category),
    }))
    .filter((s) => s.items.length > 0);
}

/** Sections et leurs groupes affichés (intertitres du menu). */
function withGroups(menu: MenuSnapshot, sections: ReturnType<typeof toSections>) {
  return sections.map((s) => ({
    ...s,
    groups: groupItemsForMenuTab(s.category, [...s.items], menuCategoryDisplayMode(menu, s.category), menuCategoryPcsHeadings(menu, s.category)),
  }));
}

/**
 * Bannière fixe sur PC / tablette, carrousel sur mobile. Largeur inconnue au prérendu (null) : les deux
 * sont dans le HTML et le CSS affiche la bonne (md: = DESKTOP_COVER_QUERY). Après l'hydratation, seule
 * la couverture utile reste montée.
 */
function MenuCover() {
  const isDesktopCover = useIsDesktopCover();
  useEffect(() => {
    void preloadPublishedCoverSlides();
  }, []);
  return (
    <>
      {isDesktopCover !== true ? (
        <div key="cover-mobile" className="md:hidden">
          <CoverCarousel deferImages={isDesktopCover === null} />
        </div>
      ) : null}
      {isDesktopCover !== false ? (
        <div key="cover-desktop" className="hidden md:block">
          <DesktopCoverBanner deferImage={isDesktopCover === null} />
        </div>
      ) : null}
    </>
  );
}

/** /menu : passage vers les formules, sous la couverture ; même allure que « NOS FORMULES » sur la bannière. */
function FormulesLink() {
  return (
    <div className="flex flex-col items-center bg-kaytori-page py-1">
      <a
        href={MENU_PAGE_PATHS.formules}
        className="group inline-flex min-h-[44px] items-center gap-2.5 rounded-full px-4 font-display text-[1.25rem] font-black leading-tight text-kaytori-gold outline-none focus-visible:ring-2 focus-visible:ring-kaytori-gold sm:text-[1.4rem]"
      >
        <span className="border-b-2 border-kaytori-gold pb-0.5">Formules et promotions</span>
        <ArrowIcon className="h-5 w-5 [stroke-width:2.2] transition-transform group-hover:translate-x-1" />
      </a>
    </div>
  );
}

/** /formules : bannière (photo de l'accueil, préchargée dans formules/index.html), titre et retour au menu. */
function FormulesBanner() {
  return (
    <section aria-labelledby="formules-titre" className="relative isolate overflow-hidden bg-home-night">
      <img
        src={HERO_PHOTO.src}
        srcSet={HERO_PHOTO.srcSet}
        sizes="(min-width: 400px) 100vw, 400px"
        width={HERO_PHOTO.width}
        height={HERO_PHOTO.height}
        alt=""
        fetchPriority="high"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[50%_60%] sm:object-[50%_52%]"
      />
      {/* Filtre : assombrit toute la photo, un peu plus derrière le texte. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_48%_75%_at_50%_45%,rgba(4,15,10,0.6),rgba(4,15,10,0.1))]" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-home-night/30 via-transparent to-home-night/40" />
      <div className="flex min-h-[200px] flex-col items-center justify-center gap-4 px-4 py-8 text-center sm:min-h-[260px] sm:gap-5 lg:min-h-[300px]">
        <h1
          id="formules-titre"
          className="font-display text-[clamp(1.65rem,7.6vw,2.1rem)] font-bold leading-tight tracking-tight text-kaytori-cream [text-shadow:0_2px_16px_rgba(0,0,0,0.75)] sm:text-[2.7rem] lg:text-[3.1rem]"
        >
          Formules et promotions
        </h1>
        <span aria-hidden className="h-px w-20 bg-gradient-to-r from-transparent via-kaytori-gold to-transparent sm:w-28" />
        <a
          href={MENU_PAGE_PATHS.menu}
          className="group inline-flex min-h-[46px] items-center gap-2.5 rounded-full border border-kaytori-gold/80 bg-home-night px-6 font-sans text-[0.95rem] font-semibold text-kaytori-goldLight shadow-[0_10px_24px_-12px_rgba(0,0,0,0.9)] outline-none transition-colors hover:border-kaytori-gold hover:bg-home-velvet focus-visible:ring-2 focus-visible:ring-kaytori-goldLight"
        >
          Voir le menu
          <ArrowIcon className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </a>
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-kaytori-gold/70 to-transparent" />
    </section>
  );
}

/**
 * Sections du menu. Composant mémoïsé : l'onglet actif change sans re-rendre les plats, et le menu
 * prérendu s'hydrate section par section (Suspense), le haut de page d'abord.
 */
const MenuSections = memo(function MenuSections({
  menu,
  sections,
  highlightId,
}: {
  menu: MenuSnapshot;
  sections: ReturnType<typeof withGroups>;
  highlightId: string | null;
}) {
  return (
    <>
      {sections.map(({ category, items, groups }, sectionIndex) => {
        const sectionSubtitle = formuleSectionSubtitle(menu.formuleSectionDescriptions, category);
        return (
        <Suspense key={category} fallback={null}>
        <section
          id={categoryAnchorId(category)}
          // Onglet touché avant React : le navigateur défile seul, titre sous les barres fixes.
          className="scroll-mt-8"
          aria-labelledby={`heading-${categoryAnchorId(category)}`}
        >
          <h2
            id={`heading-${categoryAnchorId(category)}`}
            className="mb-3 border-b-2 border-kaytori-gold/40 pb-2 font-display text-[1.25rem] font-bold leading-tight tracking-tight text-kaytori-black sm:text-[1.45rem]"
          >
            <span className="flex items-baseline gap-2">
              <span className="min-w-0">{categoryDisplayTitle(category)}</span>
              <span className="ml-auto shrink-0 whitespace-nowrap font-sans text-[0.68rem] font-medium uppercase tracking-[0.14em] text-kaytori-muted">
                {items.length} plat{items.length !== 1 ? "s" : ""}
              </span>
            </span>
            {sectionSubtitle ? (
              <span className="mt-1 block font-sans text-[0.68rem] font-medium normal-case tracking-[0.04em] text-kaytori-muted">
                {sectionSubtitle}
              </span>
            ) : null}
          </h2>
          {items.length > 0 && items.every(isFormuleMidiOffer) ? (
            <p className="-mt-1.5 mb-3 flex items-center gap-1.5 font-sans text-[0.72rem] font-medium text-kaytori-green sm:text-[0.78rem]">
              <span className="h-1.5 w-1.5 shrink-0 rotate-45 bg-kaytori-gold" aria-hidden />
              {FORMULE_MIDI_SCHEDULE_HINT}
            </p>
          ) : null}
          {/* Formules (/formules) : cartes compactes, deux par ligne ; plats (/menu) : cartes en liste. */}
          {isFormuleCarouselCategory(category, menu.formuleSectionNames) ? (
            <FormulesGrid items={items} highlightId={highlightId} eagerPosters={sectionIndex === 0 ? 2 : 0} />
          ) : (
            <ul className="grid list-none grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
              {groups.map((g, gi) => (
                <Fragment key={`${category}-${g.title || "all"}-${gi}`}>
                  {g.title ? (
                    <li className="col-span-full list-none">
                      <h3 className="mt-2 border-b border-kaytori-black/[0.08] pb-1.5 text-center font-display text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-kaytori-black/80">
                        {g.title}
                      </h3>
                    </li>
                  ) : null}
                  {g.items.map((item) => (
                    <DishRow
                      key={item.id}
                      item={item}
                      highlighted={item.id === highlightId}
                      headingLevel={g.title ? "h4" : "h3"}
                    />
                  ))}
                </Fragment>
              ))}
            </ul>
          )}
        </section>
        </Suspense>
        );
      })}
    </>
  );
});

/**
 * Menu digital — un seul scroll, catégories sticky. /menu (point d'entrée QR code) affiche les plats,
 * /formules les formules et promotions : même menu, même panier, mêmes composants.
 */
export function MenuPage({ page = "menu" }: { page?: MenuPageId }) {
  /** Menu complet, lu via la couche d'accès (MenuProvider) : la recherche couvre les deux pages. */
  const fullMenu = useMenu();
  const menu = useMemo(() => menuForPage(fullMenu, page), [fullMenu, page]);
  const SECTIONS = useMemo(() => toSections(menu), [menu]);
  const reducedMotion = usePrefersReducedMotion();
  const headerRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLUListElement>(null);
  /** Barre sous l'onglet actif : position et largeur du libellé actif. */
  const [indicator, setIndicator] = useState<{ x: number; w: number } | null>(null);
  const [active, setActive] = useState<string>(SECTIONS[0]?.category ?? "");
  /**
   * Catégorie cliquée : elle reste active pendant tout le défilement animé, et le scrollspy
   * ne reprend la main qu'à la fin réelle du scroll (ou dès que l'utilisateur fait défiler lui-même).
   */
  const clicked = useRef<{ category: string; locked: boolean; target: number; at: number } | null>(
    null,
  );
  const settleTimer = useRef<number | null>(null);
  const releaseRef = useRef<() => void>(() => {});
  /** Plat mis en évidence après une recherche. */
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightTimer = useRef<number | null>(null);

  /** Hauteur des barres fixes une fois la page défilée : header + sommaire. */
  const stickyOffset = useCallback(
    () => (headerRef.current?.offsetHeight ?? 0) + (stickyRef.current?.offsetHeight ?? 0) + 8,
    [],
  );

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      if (clicked.current?.locked) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      // Catégorie active : dernière section dont le haut a passé la barre sticky (tolérance 24 px).
      const limit = stickyOffset() + 24;
      let current: string = SECTIONS[0]?.category ?? "";
      for (const { category } of SECTIONS) {
        const el = document.getElementById(categoryAnchorId(category));
        if (el && el.getBoundingClientRect().top <= limit) current = category;
        else break;
      }
      // Bas de page : les dernières sections sont trop courtes pour atteindre la barre.
      if (window.scrollY >= max - 2) {
        current = clicked.current?.category ?? SECTIONS[SECTIONS.length - 1]?.category ?? current;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (clicked.current?.locked) {
        // Défilement animé en cours : on attend 150 ms sans mouvement pour conclure qu'il est fini.
        if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
        settleTimer.current = window.setTimeout(release, 150);
      }
      if (!frame) frame = requestAnimationFrame(update);
    };
    /**
     * Fin du défilement animé : uniquement quand la page a réellement atteint la cible
     * (Chrome émet parfois un scroll/scrollend sans mouvement juste après le clic).
     * Garde-fou : libération forcée après 2,5 s.
     */
    const release = () => {
      if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
      settleTimer.current = null;
      const c = clicked.current;
      if (c?.locked) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const reached = Math.abs(window.scrollY - Math.min(c.target, max)) <= 2;
        if (!reached && performance.now() - c.at < 2500) {
          settleTimer.current = window.setTimeout(release, 150);
          return;
        }
        c.locked = false;
      }
      update();
    };
    releaseRef.current = release;
    /** L'utilisateur reprend la main : le clic précédent ne compte plus. */
    const onUserScroll = () => {
      if (!clicked.current) return;
      clicked.current = null;
      if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
      settleTimer.current = null;
      update();
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scrollend", release);
    window.addEventListener("resize", onScroll, { passive: true });
    window.addEventListener("wheel", onUserScroll, { passive: true });
    window.addEventListener("touchstart", onUserScroll, { passive: true });
    window.addEventListener("keydown", onUserScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("scrollend", release);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("wheel", onUserScroll);
      window.removeEventListener("touchstart", onUserScroll);
      window.removeEventListener("keydown", onUserScroll);
      if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [stickyOffset, SECTIONS]);

  // Place la barre sous l'onglet actif (au changement d'onglet, au redimensionnement, au chargement des polices).
  useLayoutEffect(() => {
    const place = () => {
      const link = navRef.current?.querySelector<HTMLElement>(`[data-cat="${CSS.escape(active)}"]`);
      if (link) setIndicator({ x: link.offsetLeft, w: link.offsetWidth });
    };
    place();
    window.addEventListener("resize", place);
    document.fonts?.ready.then(place).catch(() => {});
    return () => window.removeEventListener("resize", place);
  }, [active]);

  // Garde la catégorie active visible dans la navigation horizontale (sans bouger la page).
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector<HTMLElement>(`[data-cat="${CSS.escape(active)}"]`);
    if (!nav || !link) return;
    const left = link.offsetLeft - nav.clientWidth / 2 + link.offsetWidth / 2;
    nav.scrollTo({ left, behavior: reducedMotion ? "instant" : "smooth" });
  }, [active, reducedMotion]);

  /**
   * Défile jusqu'à `el` sous les barres fixes ; `category` reste l'onglet actif pendant le défilement.
   * `instant` : arrivée directe (lien partagé ouvert), sans animation.
   */
  const scrollToElement = (el: HTMLElement, category: string, instant = false) => {
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - stickyOffset());
    setActive(category);
    clicked.current = { category, locked: true, target: top, at: performance.now() };
    // Si la page est déjà à la bonne position, aucun scroll n'aura lieu : on vérifie quand même.
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => releaseRef.current(), 150);
    window.scrollTo({ top, behavior: instant || reducedMotion ? "instant" : "smooth" });
  };

  const goTo = (category: string) => {
    const el = document.getElementById(categoryAnchorId(category));
    if (el) scrollToElement(el, category);
  };

  /** Plat trouvé par la recherche (ou lien direct #plat-<id>) : défilement jusqu'à sa carte, puis brève mise en évidence. */
  const goToDish = (id: string, instant = false) => {
    const el = document.getElementById(dishAnchorId(id));
    const item = menu.items.find((it) => it.id === id);
    if (!el || !item) return;
    scrollToElement(el, item.category, instant);
    setHighlightId(id);
    if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
  };
  useEffect(() => () => {
    if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
  }, []);

  /**
   * Lien direct (#formules-solo-duo-family, #formules-midi, #promos) : arrivée sur la section ;
   * lien vers un plat (#plat-<id>, page d'accueil) : arrivée sur sa carte, mise en évidence.
   * À l'ouverture (menu déjà chargé : MenuProvider n'affiche
   * la page qu'avec les données), après les polices (hauteurs définitives), et à chaque changement de hash.
   * Sans hash reconnu : aucun effet, navigation inchangée.
   */
  const deepLinkMenu = useRef(menu);
  deepLinkMenu.current = menu;
  const openDeepLinkRef = useRef<() => void>(() => {});
  openDeepLinkRef.current = () => {
    const dishId = resolveDishDeepLink(window.location.hash, deepLinkMenu.current);
    if (dishId) return goToDish(dishId, true);
    const category = resolveMenuDeepLink(window.location.hash, deepLinkMenu.current);
    if (!category) return;
    const el = document.getElementById(categoryAnchorId(category));
    if (el) scrollToElement(el, category, true);
  };
  /** Ancre d'une section ou d'un plat de l'autre page (ancien lien « /menu#menu-cat-formules-midi »…). */
  const leaveForOtherPage = useCallback(() => {
    const url = otherPageUrl(window.location.hash, fullMenu, page);
    if (url) window.location.replace(url);
    return url !== null;
  }, [fullMenu, page]);
  useEffect(() => {
    if (leaveForOtherPage()) return;
    const hash = window.location.hash;
    if (!resolveMenuDeepLink(hash, deepLinkMenu.current) && !resolveDishDeepLink(hash, deepLinkMenu.current)) return;
    // Onglet touché avant React : déjà en place, et le client a pu défiler depuis.
    if (window.__anchorPicked) return;
    // La page gère elle-même la position : pas de restauration de l'ancien scroll au rechargement.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    let cancelled = false;
    const frame = requestAnimationFrame(() => openDeepLinkRef.current());
    document.fonts?.ready
      .then(() => {
        // Recalage si les polices ont changé les hauteurs, sauf si le client a déjà fait défiler.
        if (!cancelled && clicked.current !== null) requestAnimationFrame(() => openDeepLinkRef.current());
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [leaveForOtherPage]);
  useEffect(() => {
    const onHashChange = () => {
      if (!leaveForOtherPage()) openDeepLinkRef.current();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [leaveForOtherPage]);

  /** Choix d'une suggestion : section (catégorie) ou plat ; navigation après la fermeture du panneau. */
  const onSearchSelect = (match: SearchMatch) => {
    const item = match.kind === "category" ? fullMenu.items.find((it) => it.category === match.category)! : match.item;
    const target = pageOfItem(item, fullMenu);
    if (target !== page) {
      const anchor = match.kind === "category" ? categoryAnchorId(match.category) : dishAnchorId(item.id);
      window.location.assign(`${MENU_PAGE_PATHS[target]}#${anchor}`);
      return;
    }
    requestAnimationFrame(() => {
      if (match.kind === "category") goTo(match.category);
      else goToDish(match.item.id);
    });
  };
  const headerHeight = useCallback(() => headerRef.current?.offsetHeight ?? 56, []);

  const sections = useMemo(() => withGroups(menu, SECTIONS), [SECTIONS, menu]);

  /** Seul H1 de la page : la marque sur /menu, le titre visible sur /formules. */
  const Brand = page === "menu" ? "h1" : "p";

  return (
    <div className="min-h-dvh bg-kaytori-page">
      <header ref={headerRef} className="sticky top-0 z-30 isolate bg-home-night">
        {/* Même habillage que l'en-tête de la vitrine : vert profond + seigaiha en fondu à droite. */}
        <Seigaiha className="right-0 top-0 -z-10 h-full w-[55%] [mask-image:linear-gradient(to_left,black,transparent)]" opacity={0.4} />
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2.5 px-3 sm:gap-3 sm:px-6">
          {/* Logo : retour à la page d'accueil du restaurant (/). */}
          <a
            href="/"
            aria-label="Accueil Kaytôri Sushi"
            className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-kaytori-gold/70"
          >
            <BrandLogo size={36} className="ring-1 ring-kaytori-gold/30" />
          </a>
          <div className="min-w-0 flex-1 leading-none">
            <Brand className="truncate font-display text-[1.1rem] font-semibold tracking-tight text-kaytori-cream">
              {SITE.nameAccent} Sushi
            </Brand>
            <p className="mt-1.5 whitespace-nowrap font-sans text-[0.625rem] font-semibold uppercase tracking-[0.18em] text-kaytori-gold/85">
              Sushi · Wok · Thaï
            </p>
          </div>
          <MenuSearch menu={fullMenu} headerHeight={headerHeight} onSelect={onSearchSelect} />
          <a
            href={`tel:+${SITE.callE164}`}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-kaytori-gold/40 px-3.5 font-sans text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-kaytori-goldLight transition-colors hover:border-kaytori-gold/70 active:bg-white/10 sm:min-h-[40px] sm:px-4 sm:text-[0.72rem]"
            aria-label={`Appeler ${SITE.callDisplay}`}
          >
            <PhoneIcon className="h-4 w-4 shrink-0" />
            <span className="max-[359px]:sr-only">Appeler</span>
          </a>
        </div>
        <div
          className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-kaytori-gold/55 to-transparent"
          aria-hidden
        />
      </header>

      <ReassuranceBand />

      {/* Couverture : bannière fixe sur PC / tablette ; carrousel (photos de l'admin) sur mobile. */}
      {page === "menu" ? <MenuCover /> : null}

      {page === "menu" ? <FormulesLink /> : <FormulesBanner />}

      <div ref={stickyRef} className="sticky top-14 z-20 shadow-[0_6px_16px_-10px_rgba(10,15,13,0.25)]">
        <nav className="border-b border-kaytori-black/[0.06] bg-[#fbf8f1]" aria-label="Catégories du menu">
          <ul
            ref={navRef}
            className={`relative mx-auto flex ${page === "menu" ? "max-w-5xl" : FORMULES_WIDTH} list-none gap-5 overflow-x-auto overscroll-x-contain px-4 [-ms-overflow-style:none] [scrollbar-width:none] sm:gap-7 sm:px-6 [&::-webkit-scrollbar]:hidden`}
          >
            {SECTIONS.map(({ category }) => {
              const isActive = category === active;
              return (
                <li key={category} className="shrink-0">
                  <a
                    href={`#${categoryAnchorId(category)}`}
                    data-cat={category}
                    onClick={(e) => {
                      e.preventDefault();
                      goTo(category);
                    }}
                    aria-current={isActive ? "true" : undefined}
                    className={`grid min-h-[48px] items-center whitespace-nowrap font-sans text-[0.925rem] text-kaytori-black ${
                      isActive ? "font-bold" : "font-normal"
                    }`}
                  >
                    {/* Réserve la largeur du gras : pas de décalage quand l'onglet devient actif. */}
                    <span aria-hidden className="invisible col-start-1 row-start-1 h-0 font-bold">
                      {category}
                    </span>
                    <span className="col-start-1 row-start-1 text-center">{category}</span>
                  </a>
                </li>
              );
            })}
            {indicator ? (
              <li
                aria-hidden
                className="pointer-events-none absolute bottom-0 left-0 h-[3px] rounded-full bg-kaytori-black transition-[transform,width] duration-200 ease-out motion-reduce:transition-none"
                style={{ transform: `translateX(${indicator.x}px)`, width: indicator.w }}
              />
            ) : null}
          </ul>
        </nav>
      </div>

      <main
        id="contenu-principal"
        className={`mx-auto ${page === "menu" ? "max-w-5xl" : FORMULES_WIDTH} px-3 pb-12 pt-4 sm:px-6`}
      >
        <div className="space-y-8">
          <MenuSections menu={menu} sections={sections} highlightId={highlightId} />
        </div>

      </main>

      <MenuFooter />

      <CartBar />
      <CartAnnouncer />
    </div>
  );
}
