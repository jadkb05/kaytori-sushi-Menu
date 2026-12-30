import type { CSSProperties, ReactNode } from "react";
import { SITE, whatsappHref } from "../config/site";
import { FORMULES_PATH, MENU_PATH } from "../home/homeContent";
import { CarteIcon } from "./CarteIcons";
import { CarteIntro, CarteIntroStart, Enso } from "./CarteIntro";
import { CARTE_URL, PHOTOS, QR_PNG_PATH, QR_SVG_PATH, REVIEW_URL, VCARD_PATH, schedule } from "./carteContent";
import { parseDays } from "./hours";

/** Lien vers un autre site : nouvel onglet annoncé, sans accès à cette page. */
const external = { target: "_blank", rel: "noopener noreferrer" } as const;
const NewTab = () => <span className="nfc-sr"> (nouvel onglet)</span>;

/** Bloc de l'entrée en scène ; `step` : rang, 50 ms d'écart. */
const Rise = ({ step, className = "", children }: { step: number; className?: string; children: ReactNode }) => (
  <div className={`nfc-rise ${className}`.trim()} style={{ "--step": step } as CSSProperties}>
    {children}
  </div>
);

const photo = (p: (typeof PHOTOS)[keyof typeof PHOTOS]) => ({ src: p.src, srcSet: p.srcSet, width: p.width, height: p.height });

/**
 * Carte de visite digitale (/carte), ouverte par les cartes NFC et le QR code.
 * Composant statique : rendu au build seulement. React n'est pas envoyé au téléphone, main.ts (quelques Ko)
 * ajoute le statut d'ouverture, le partage, la fenêtre du QR code et l'animation des horaires.
 */
export function CartePage() {
  return (
    <>
      <CarteIntro />
      <main className="nfc-card">
        <header className="nfc-header">
          <span className="nfc-logo nfc-rise" style={{ "--step": 0 } as CSSProperties}>
            <span className="nfc-fly">
              <Enso />
              <img src={SITE.logoUrl} alt="" width={48} height={48} fetchPriority="high" />
            </span>
          </span>
          <div className="nfc-brand">
            <h1>{SITE.nameAccent} Sushi</h1>
            <p className="nfc-status" data-status hidden>
              <span className="nfc-dot" />
              <span data-status-text />
            </p>
          </div>
          <button type="button" className="nfc-round nfc-press needs-js" data-share aria-label={`Partager ${SITE.nameAccent} Sushi`}>
            <CarteIcon name="share" />
          </button>
        </header>

        <Rise step={1} className="nfc-hero">
          <img {...photo(PHOTOS.hero)} sizes="(min-width: 480px) 408px, calc(100vw - 32px)" alt="Nigiri et makis de saumon dressés sur une table du restaurant, à la lueur des bougies" fetchPriority="high" />
          <div className="nfc-hero-text">
            <p className="nfc-place">Californie <span aria-hidden>·</span> Casablanca</p>
            <p className="nfc-title">Sushi, Wok<br />&amp; Thaï</p>
          </div>
        </Rise>

        <nav aria-label="Accès rapides" className="nfc-actions">
          <Rise step={2}>
            <a href={MENU_PATH} className="nfc-order nfc-press">
              <CarteIcon name="bag" />
              <span>Commander en ligne</span>
              <CarteIcon name="arrow" />
            </a>
          </Rise>

          <div className="nfc-bento">
            <Rise step={3}>
              <a href={REVIEW_URL} {...external} className="nfc-tile nfc-review nfc-press">
                <CarteIcon name="star" />
                <CarteIcon name="arrow" />
                <span className="nfc-tile-label">
                  Laisser un avis{" "}
                  <small>sur Google</small>
                </span>
                <NewTab />
              </a>
            </Rise>
            <Rise step={4}>
              <a href={SITE.mapsUrl} {...external} className="nfc-tile nfc-find nfc-press">
                <img {...photo(PHOTOS.lieu)} sizes="(min-width: 480px) 198px, calc(50vw - 22px)" alt="" />
                <CarteIcon name="pin" />
                <CarteIcon name="arrow" />
                <span className="nfc-tile-label">
                  Nous trouver{" "}
                  <small>Google Maps</small>
                </span>
                <NewTab />
              </a>
            </Rise>
          </div>

          <Rise step={5}>
            <a href={FORMULES_PATH} className="nfc-offers nfc-press">
              <span className="nfc-offers-photo">
                <img {...photo(PHOTOS.box)} sizes="92px" alt="" />
              </span>
              <span>Formules &amp; Promotions</span>
              <CarteIcon name="arrow" />
            </a>
          </Rise>

          <Rise step={6}>
            <ul className="nfc-quick">
              <li>
                <a href={`tel:+${SITE.phoneFixeE164}`} className="nfc-press"><span><CarteIcon name="phone" /></span>Appeler</a>
              </li>
              <li>
                <a href={whatsappHref()} {...external} className="nfc-press"><span><CarteIcon name="whatsapp" /></span>WhatsApp<NewTab /></a>
              </li>
              <li>
                <a href={SITE.instagram} {...external} className="nfc-press"><span><CarteIcon name="instagram" /></span>Instagram<NewTab /></a>
              </li>
            </ul>
          </Rise>

          <Rise step={7}>
            {/* Sans attribut download : iOS ouvre directement la fiche contact, Android télécharge puis propose Contacts. */}
            <a href={VCARD_PATH} className="nfc-save nfc-press" data-vcard>
              <CarteIcon name="contact" />
              Enregistrer le contact
            </a>
          </Rise>
        </nav>

        <Rise step={8}>
          <details className="nfc-hours" data-hours>
            <summary>
              Horaires et adresse
              <CarteIcon name="chevron" />
            </summary>
            <div className="nfc-fold">
              <div className="nfc-fold-inner">
                <p className="nfc-now" data-now hidden />
                <dl>
                  {SITE.hours.map(({ days, range }) => (
                    <div key={days} data-days={parseDays(days).join(" ")}>
                      <dt>{days}</dt>
                      <dd>{range}</dd>
                    </div>
                  ))}
                </dl>
                <address>
                  <a href={SITE.mapsUrl} {...external}>{SITE.address}<NewTab /></a>
                  <a href={`tel:+${SITE.phoneFixeE164}`}>{SITE.phoneFixeDisplay}</a>
                </address>
              </div>
            </div>
          </details>
          <button type="button" className="nfc-qr-link needs-js" data-qr aria-haspopup="dialog">
            <CarteIcon name="qr" />
            Afficher le QR code
          </button>
        </Rise>
      </main>

      <CarteIntroStart />

      <dialog className="nfc-dialog" data-dialog aria-labelledby="nfc-qr-title">
        {/* Reçoit le focus à l'ouverture : pas d'anneau sur « Fermer » après un simple toucher. */}
        <div className="nfc-sheet" tabIndex={-1} autoFocus>
          <button type="button" className="nfc-round nfc-close nfc-press" data-close aria-label="Fermer">
            <CarteIcon name="close" />
          </button>
          <h2 id="nfc-qr-title">Partager {SITE.nameAccent}</h2>
          <p>Scannez ce code avec l’appareil photo d’un téléphone.</p>
          <img src={QR_SVG_PATH} alt={`QR code vers ${CARTE_URL}`} width={240} height={240} loading="lazy" className="nfc-qr" />
          <p className="nfc-url">{CARTE_URL.replace("https://", "")}</p>
          <button type="button" className="nfc-copy nfc-press" data-copy>
            <CarteIcon name="link" />
            <span data-copy-label>Copier le lien</span>
          </button>
          <p className="nfc-sr" role="status" data-copy-status />
          <p className="nfc-downloads">
            Télécharger <a href={QR_PNG_PATH} download="kaytori-qr.png">PNG</a> <a href={QR_SVG_PATH} download="kaytori-qr.svg">SVG</a>
          </p>
        </div>
      </dialog>

      <script type="application/json" id="carte-schedule" dangerouslySetInnerHTML={{ __html: JSON.stringify(schedule).replace(/</g, "\\u003c") }} />
    </>
  );
}
