import type { CSSProperties, ReactNode } from "react";
import { SITE, whatsappHref } from "../config/site";
import { FORMULES_PATH, MENU_PATH } from "../home/homeContent";
import { CarteBrand, CarteDecor, CarteDefs, CarteWaves } from "./CarteDecor";
import { CarteIcon } from "./CarteIcons";
import { INTRO_START_SCRIPT } from "./intro";
import { CARTE_URL, ORDER_PATH, PLATTER, QR_PNG_PATH, QR_SVG_PATH, REVIEW_URL, VCARD_PATH, schedule } from "./carteContent";
import { parseDays } from "./hours";

/** Bloc de l'entrée en scène ; `step` : rang d'apparition. */
const step = (n: number) => ({ "--step": n }) as CSSProperties;
const Rise = ({ at, className = "", children }: { at: number; className?: string; children: ReactNode }) => (
  <div className={`nfc-rise ${className}`.trim()} style={step(at)}>{children}</div>
);

/** Bouton capsule : icône à gauche, texte centré sur le même axe pour tous. */
const Capsule = ({ at, href, icon, className = "", children }: { at: number; href: string; icon: Parameters<typeof CarteIcon>[0]["name"]; className?: string; children: ReactNode }) => (
  <Rise at={at}>
    <a href={href} className={`nfc-capsule nfc-press ${className}`.trim()}>
      <CarteIcon name={icon} />
      <span>{children}</span>
    </a>
  </Rise>
);

/**
 * Carte de visite digitale (/carte), ouverte par les cartes NFC et le QR code. Direction « Japanese Luxury » (M07) :
 * le premier écran reproduit la maquette du client ; avis, formules, appel, partage, QR code et horaires suivent dessous.
 * Tous les liens s'ouvrent dans le même onglet, y compris vers Google, WhatsApp et Instagram : le bouton Retour du
 * téléphone ramène ainsi toujours ici (un nouvel onglet n'a pas d'historique, Retour n'y mène nulle part).
 * Composant statique : rendu au build seulement. React n'est pas envoyé au téléphone, main.ts (quelques Ko)
 * ajoute le statut d'ouverture, le partage, la fenêtre du QR code et l'animation des horaires.
 */
export function CartePage() {
  return (
    <>
      <CarteDefs />
      {/* Capte les touchers pendant l'ouverture : un toucher l'abrège, sans activer un bouton encore caché. */}
      <div className="nfc-stage" aria-hidden />
      <main className="nfc-card">
        <div className="nfc-scene">
          <CarteDecor />
          <header className="nfc-header">
            <h1>
              <span className="nfc-sr">{SITE.nameAccent} Sushi</span>
              <span className="nfc-logo"><CarteBrand /></span>
            </h1>
            <p className="nfc-tagline nfc-rise" style={step(0)}>Sushi – Wok &amp; Thaï</p>
            <p className="nfc-ville nfc-rise" style={step(1)}><span>{SITE.city}</span></p>
          </header>

          <div className="nfc-plateau">
            <img src={PLATTER.src} srcSet={PLATTER.srcSet} width={PLATTER.width} height={PLATTER.height} sizes="(min-width: 430px) 430px, 100vw" alt="California rolls au saumon, œufs de poisson et sésame, servis sur une ardoise avec wasabi et gingembre" fetchPriority="high" />
          </div>

          <nav aria-label="Accès rapides" className="nfc-actions">
            <Capsule at={2} href={MENU_PATH} icon="book" className="nfc-gold">Voir le menu</Capsule>
            <Capsule at={3} href={ORDER_PATH} icon="scooter" className="nfc-order">Commander</Capsule>
            <Capsule at={4} href={whatsappHref()} icon="whatsapp">WhatsApp</Capsule>
            <Capsule at={5} href={SITE.mapsUrl} icon="pin">Nous trouver</Capsule>
            <Capsule at={6} href={SITE.instagram} icon="instagram">Instagram</Capsule>
            <Rise at={7}>
              {/* Sans attribut download : iOS ouvre directement la fiche contact, Android télécharge puis propose Contacts. */}
              <a href={VCARD_PATH} className="nfc-save nfc-press" data-vcard>
                <CarteIcon name="contact" />
                <span>Enregistrer le contact</span>
              </a>
            </Rise>
          </nav>
          <CarteWaves />
        </div>

        <section aria-label="Avis, formules et informations pratiques" className="nfc-suite">
          <p className="nfc-status" data-status hidden>
            <span className="nfc-dot" />
            <span data-status-text />
          </p>
          <Capsule at={8} href={REVIEW_URL} icon="star" className="nfc-review">Laisser un avis Google</Capsule>
          <Capsule at={8} href={FORMULES_PATH} icon="gift" className="nfc-offers">Formules &amp; Promotions</Capsule>
          <ul className="nfc-quick">
            <li>
              <a href={`tel:+${SITE.phoneFixeE164}`} className="nfc-press"><span><CarteIcon name="phone" /></span>Appeler</a>
            </li>
            <li className="needs-js">
              <button type="button" className="nfc-press" data-share aria-label={`Partager ${SITE.nameAccent} Sushi`}><span><CarteIcon name="share" /></span>Partager</button>
            </li>
            <li className="needs-js">
              <button type="button" className="nfc-press" data-qr aria-haspopup="dialog" aria-label="Afficher le QR code"><span><CarteIcon name="qr" /></span>QR code</button>
            </li>
          </ul>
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
                  <a href={SITE.mapsUrl}>{SITE.address}</a>
                  <a href={`tel:+${SITE.phoneFixeE164}`}>{SITE.phoneFixeDisplay}</a>
                </address>
              </div>
            </div>
          </details>
        </section>
      </main>

      {/* Mesure et départ de l'ouverture : après la page, quand la signature a sa place définitive. */}
      <script dangerouslySetInnerHTML={{ __html: INTRO_START_SCRIPT }} />

      <dialog className="nfc-dialog" data-dialog aria-labelledby="nfc-qr-title">
        {/* Reçoit le focus à l'ouverture : pas d'anneau sur « Fermer » après un simple toucher. */}
        <div className="nfc-sheet" tabIndex={-1} autoFocus>
          <button type="button" className="nfc-close nfc-press" data-close aria-label="Fermer">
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
