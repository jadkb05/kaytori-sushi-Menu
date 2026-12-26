import { useMemo, useState } from "react";
import { useCart } from "../cart/CartContext";
import { useHydrated } from "../lib/hydration";
import type { YumloMenuItem } from "../data/yumloMenu";
import { CARD_SIDE, CARD_TITLE, DishDescription, InCartBadge, PriceBlock, QuantityControls, TAG, cardShell } from "./cardParts";
import { dishImage, dishThumbs, formatPriceDH, dishPhotoAlt, getDisplayProductName, lowestPriceMAD } from "./menuDisplay";
import { dishAnchorId } from "./menuSearch";
import { useDishAdd } from "./useDishAdd";

/**
 * Description très courte (« Saumon », « Crevettes ») : affichée en badge, comme un type de produit.
 * Au-delà de 3 mots, ou avec ponctuation / chiffres, c'est une vraie description (texte).
 */
function isTagDescription(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && t.length <= 24 && t.split(/\s+/).length <= 3 && !/[\d.,:;!?()—–-]/.test(t);
}

/** Affichage seulement : « 5 pcs » ne se coupe pas en fin de ligne. */
function keepQuantityTogether(name: string): string {
  return name.replace(/(\d+)\s+(pcs?|pièces?)\b/gi, "$1\u00a0$2");
}

/**
 * Carte plat compacte pour /menu — vignette, nom, description, prix, bouton +.
 * `highlighted` : brève mise en évidence quand la recherche mène à ce plat.
 */
export function DishRow({
  item,
  highlighted = false,
  headingLevel: Heading = "h3",
}: {
  item: YumloMenuItem;
  highlighted?: boolean;
  /** h4 quand le plat est rangé sous un intertitre (h3) de sa catégorie. */
  headingLevel?: "h3" | "h4";
}) {
  const hydrated = useHydrated();
  const { hasVariants, pickerOpen, openPicker, handleAdd, removeOne, variantModal } = useDishAdd(item);
  const { lines } = useCart();
  /** Nom affiché sous le titre de catégorie (le panier garde le nom complet). */
  const displayName = getDisplayProductName(item, item.category);
  const tagDescription = isTagDescription(item.description);
  const original = dishImage(item);
  const thumbs = dishThumbs(original);
  /** Vignette absente ou en erreur → retour à l'image d'origine. */
  const [thumbFailed, setThumbFailed] = useState(false);
  const useThumb = thumbs !== null && !thumbFailed;

  /** Quantité déjà au panier pour ce plat (toutes variantes confondues) — lecture seule. */
  const inCart = useMemo(
    () =>
      lines.reduce(
        (n, l) => (l.id === item.id || l.id.startsWith(`${item.id}:`) ? n + l.quantity : n),
        0,
      ),
    [lines, item.id],
  );

  const photo = (
    <div className="h-[84px] w-[84px] overflow-hidden rounded-[0.9rem] bg-[#0f1815] min-[375px]:h-[96px] min-[375px]:w-[96px] md:h-[112px] md:w-[112px]">
      <img
        src={useThumb ? thumbs.small : original}
        srcSet={useThumb ? thumbs.srcSet : undefined}
        sizes={useThumb ? "(min-width: 768px) 112px, (min-width: 375px) 96px, 84px" : undefined}
        onError={useThumb ? () => setThumbFailed(true) : undefined}
        alt={dishPhotoAlt(item)}
        width={104}
        height={104}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover object-center"
      />
    </div>
  );

  const media = (
    <div className="relative shrink-0">
      {hasVariants ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={openPicker}
          className="block rounded-[0.9rem] outline-none"
        >
          {photo}
        </button>
      ) : (
        photo
      )}
      {inCart > 0 ? <InCartBadge key={inCart} count={inCart} /> : null}
    </div>
  );

  const title = (
    <Heading className={CARD_TITLE}>
      {keepQuantityTogether(displayName)}
    </Heading>
  );

  const body = (
    <div className="flex w-full items-center gap-3">
      {media}

      <div className="min-w-0 flex-1 py-0.5">
        {hasVariants ? (
          <button
            type="button"
            onClick={openPicker}
            className="block w-full bg-transparent text-left outline-none focus-visible:ring-2 focus-visible:ring-kaytori-green/40"
            aria-haspopup="dialog"
            aria-expanded={pickerOpen}
            aria-label={`Choisir une option pour ${displayName}`}
          >
            {title}
          </button>
        ) : (
          title
        )}
        {item.description && !tagDescription ? <DishDescription text={item.description} /> : null}
        {tagDescription || hasVariants ? (
          <p className="mt-2 flex flex-wrap gap-1.5">
            {tagDescription ? <span className={TAG}>{item.description.trim()}</span> : null}
            {hasVariants ? <span className={TAG}>{item.variants?.length} choix</span> : null}
          </p>
        ) : null}
        {/* Sans JavaScript, la fenêtre de choix ne s'ouvre pas : mêmes options et prix, en texte. */}
        {!hydrated && hasVariants ? (
          <noscript>
            <p className="mt-1.5 font-sans text-[0.72rem] text-kaytori-muted">
              {item.variants?.map((v) => `${v.label} ${formatPriceDH(v.priceMAD)} DH`).join(" · ")}
            </p>
          </noscript>
        ) : null}
      </div>
    </div>
  );

  return (
    <li id={dishAnchorId(item.id)} className="scroll-mt-8 touch-manipulation">
      <article className={cardShell(highlighted)}>
        <div className="relative z-[1] flex min-w-0 flex-1 items-center py-2.5 pl-2.5 pr-2">{body}</div>

        <div className={CARD_SIDE}>
          {/* Le prix reste une grande zone tactile (même action que « + ») ; pour le clavier, seuls « − » / « + » comptent. */}
          <button type="button" tabIndex={-1} aria-hidden onClick={handleAdd} className="flex w-full flex-1 outline-none">
            <PriceBlock price={formatPriceDH(lowestPriceMAD(item))} />
          </button>
          <QuantityControls
            inCart={inCart}
            onAdd={handleAdd}
            onRemove={removeOne}
            opensDialog={hasVariants}
            addLabel={hasVariants ? `Choisir une option pour ${displayName}` : `Ajouter ${displayName} au panier`}
            removeLabel={`Retirer une unité de ${displayName} du panier`}
          />
        </div>
      </article>
      {variantModal}
    </li>
  );
}
