import type { ReactNode } from "react";
import { SITE, whatsappHref } from "../config/site";
import { Seigaiha } from "../home/HomeDecor";
import { BrandLogo } from "./BrandLogo";
import { WhatsAppIcon } from "./Icons";

/** Barre d'en-tête commune à l'accueil, /menu et /formules ; `children` : contrôles propres à la page, avant WhatsApp. */
export function SiteHeaderBar({
  Brand,
  children,
  end,
}: {
  /** « h1 » seulement là où la marque est le titre de la page (/menu). */
  Brand: "h1" | "p";
  children?: ReactNode;
  /** Après le bouton WhatsApp (menu ☰ de l'accueil). */
  end?: ReactNode;
}) {
  return (
    <>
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
        {children}
        <a
          href={whatsappHref()}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-kaytori-gold/40 px-3.5 font-sans text-[0.8rem] font-semibold text-kaytori-goldLight transition-colors hover:border-kaytori-gold/70 active:bg-white/10 sm:min-h-[40px] sm:px-4 sm:text-[0.85rem]"
          aria-label={`WhatsApp ${SITE.phoneMobileDisplay} (nouvel onglet)`}
        >
          <WhatsAppIcon className="h-[18px] w-[18px] shrink-0" />
          <span className="max-[359px]:sr-only">WhatsApp</span>
        </a>
        {end}
      </div>
      <div
        className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-kaytori-gold/55 to-transparent"
        aria-hidden
      />
    </>
  );
}
