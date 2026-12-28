import { useCallback, useState } from "react";
import { useCart } from "../cart/CartContext";
import type { YumloMenuItem } from "../data/yumloMenu";
import { CARD_TITLE, InCartBadge, QuantityControls } from "./cardParts";
import { Poster, PosterDialog } from "./FormulesGrid";
import { dishAnchorId } from "./menuSearch";
import { useDishAdd } from "./useDishAdd";

/** Dimensions des affiches New Year Box, toutes identiques. */
const POSTER_SIZE = { width: 1167, height: 1280 } as const;

/** « 99.00 » → « 99 », comme sur l'affiche ; les centimes restent s'il y en a. */
const shortPrice = (priceMAD: string) => priceMAD.replace(/\.00$/, "").replace(".", ",");

/** Carte verticale : affiche entière (agrandie au toucher), nom, nombre de pièces, prix doré et « + ». */
function NewYearBoxCard({
  item,
  highlighted,
  eager,
  onZoom,
}: {
  item: YumloMenuItem;
  highlighted: boolean;
  eager: boolean;
  onZoom: (item: YumloMenuItem) => void;
}) {
  const { handleAdd, removeOne } = useDishAdd(item);
  const { lines } = useCart();
  const inCart = lines.find((l) => l.id === item.id)?.quantity ?? 0;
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
            <Poster
              item={item}
              eager={eager}
              size={POSTER_SIZE}
              sizes="(min-width: 768px) 332px, calc(50vw - 32px)"
              className="block h-auto w-full rounded-[0.75rem] sm:rounded-[0.95rem]"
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
          <h3 className={`${CARD_TITLE} !text-home-night sm:text-[1.2rem]`}>{item.name}</h3>
          <p className="mt-0.5 font-sans text-[0.78rem] leading-snug text-kaytori-muted sm:text-[0.9rem]">{item.description}</p>
          <div className="mt-1 flex min-h-9 items-center justify-between sm:mt-1.5">
            <span className="whitespace-nowrap rounded-[0.5rem] bg-gold-price px-2 py-1.5 font-sans text-[0.82rem] font-bold leading-none tabular-nums text-home-night max-[359px]:px-1.5 sm:px-3 sm:text-[1rem]">
              {shortPrice(item.priceMAD)} DH
            </span>
            <QuantityControls
              inCart={inCart}
              onAdd={handleAdd}
              onRemove={removeOne}
              opensDialog={false}
              addLabel={`Ajouter ${item.name} au panier`}
              removeLabel={`Retirer une unité de ${item.name} du panier`}
              className=" -mr-0.5 !gap-0 !p-0 sm:!gap-1"
              fill="border-home-night bg-home-night"
            />
          </div>
        </div>
      </article>
    </li>
  );
}

/** Box du Nouvel An : toujours deux par ligne, du téléphone à l'ordinateur. */
export function NewYearBoxGrid({ items, highlightId }: { items: readonly YumloMenuItem[]; highlightId: string | null }) {
  const [zoomed, setZoomed] = useState<YumloMenuItem | null>(null);
  const closeZoom = useCallback(() => setZoomed(null), []);
  return (
    <>
      <ul className="grid list-none grid-cols-2 gap-2.5 sm:gap-5">
        {items.map((item, i) => (
          <NewYearBoxCard key={item.id} item={item} highlighted={item.id === highlightId} eager={i < 2} onZoom={setZoomed} />
        ))}
      </ul>
      {zoomed ? <PosterDialog item={zoomed} size={POSTER_SIZE} onClose={closeZoom} /> : null}
    </>
  );
}
