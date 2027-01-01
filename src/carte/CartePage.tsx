import type { CSSProperties, ReactNode } from "react";
import { SITE, whatsappHref } from "../config/site";
import { CarteBrand, CarteDecor, CarteDefs, CarteWaves } from "./CarteDecor";
import { CarteIcon } from "./CarteIcons";
import { INTRO_START_SCRIPT } from "./intro";
import { BUTTONS, MENU_PDF_URL, ORDER_PATH, PLATTER, REVIEW_URL, VCARD_PATH } from "./carteContent";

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
 * Carte de visite digitale (/carte), ouverte par les cartes NFC et le QR code. Direction « Japanese Luxury » (M07),
 * d'après la maquette du client.
 * Tous les liens s'ouvrent dans le même onglet, y compris vers Google, WhatsApp et Instagram : le bouton Retour du
 * téléphone ramène ainsi toujours ici (un nouvel onglet n'a pas d'historique, Retour n'y mène nulle part).
 * Composant statique : rendu au build seulement. React n'est pas envoyé au téléphone.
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

          <nav aria-label="Accès rapides" className={`nfc-actions nfc-actions-${BUTTONS}`}>
            <Capsule at={2} href={MENU_PDF_URL} icon="book" className="nfc-gold">Voir le menu</Capsule>
            <Capsule at={3} href={ORDER_PATH} icon="scooter" className="nfc-order">Commander</Capsule>
            <Capsule at={4} href={whatsappHref()} icon="whatsapp">WhatsApp</Capsule>
            <Capsule at={5} href={SITE.mapsUrl} icon="pin">Nous trouver</Capsule>
            <Capsule at={6} href={SITE.instagram} icon="instagram">Instagram</Capsule>
            <Capsule at={7} href={REVIEW_URL} icon="star" className="nfc-avis">Avis Google</Capsule>
            <Rise at={8} className="nfc-bas">
              {/* Sans attribut download : iOS ouvre directement la fiche contact, Android télécharge puis propose Contacts. */}
              <a href={VCARD_PATH} className="nfc-save nfc-press" data-vcard>
                <CarteIcon name="contact" />
                <span>Enregistrer le contact</span>
              </a>
            </Rise>
          </nav>
          <CarteWaves />
        </div>
      </main>

      {/* Mesure et départ de l'ouverture : après la page, quand la signature a sa place définitive. */}
      <script dangerouslySetInnerHTML={{ __html: INTRO_START_SCRIPT }} />
    </>
  );
}
