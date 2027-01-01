/** Icônes de /carte, grille de 24, dorées par le dégradé #nfc-or (CarteDecor.tsx) ou à la couleur du texte. Décoratives. */
import type { ReactNode } from "react";

const line = (d: string, width = 1.9) => <path d={d} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
const solid = (d: string) => <path d={d} fill="currentColor" fillRule="evenodd" />;

const ICONS = {
  book: <>{line("M12 6.3C9.6 4.6 6 4.2 2.3 4.6v14c3.7-.4 7.3 0 9.7 1.7 2.4-1.7 6-2.1 9.7-1.7v-14C18 4.2 14.4 4.6 12 6.3Zm0 0v13.6", 2.1)}{line("M15 9.3c1.2-.4 2.4-.6 3.7-.7M15 12.6c1.2-.4 2.4-.6 3.7-.7", 1.6)}</>,
  scooter: solid("M14.7 3.6a1 1 0 0 1 1-1h2.1a1 1 0 0 1 1 .8l.2 1.1h1.1a.9.9 0 0 1 0 1.8h-.8l.9 3.6c2 .6 3.4 2.4 3.6 4.7.1.7-.4 1.2-1.1 1.2h-.3a3.4 3.4 0 0 1-6.7 0H8.3a3.4 3.4 0 0 1-6.7 0H.9c-.6 0-1-.5-1-1.1.2-2.9 1.6-5.2 3.6-6.4H2.3a1.4 1.4 0 0 1-1.4-1.2l-.1-.6c-.1-.6.4-1.1 1-1.1h7.5c.7 0 1.2.6 1.2 1.2 0 .8-.6 1.6-1.4 1.6.9 1.3 1.2 2.7 1.3 4.2.1.5.5.8 1 .8h1.7c.6 0 1-.4 1.1-1 .2-2 .8-3.7 2-5l-.7-2.8h-.8a1 1 0 0 1-1-.8ZM5 13.7a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm14 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"),
  whatsapp: <>{line("m2.9 21.1 1.4-4.7a9.1 9.1 0 1 1 3.5 3.3l-4.9 1.4Z", 2.1)}{solid("M8.3 6.9c.3-.3.7-.4 1.1-.3.3 0 .5.2.6.5l.9 2.1c.1.3.1.6-.1.8l-.7.9c-.1.2-.1.4 0 .6a6.6 6.6 0 0 0 2.9 2.6c.2.1.4.1.6-.1l.9-1c.2-.2.5-.3.7-.2l2.1 1c.3.1.5.4.4.7-.1 1.6-1.5 2.6-3 2.5-3.7-.3-7.2-3.6-7.4-7.1-.1-1.2.3-2.3 1-3Z")}</>,
  pin: solid("M12 1.5a7.6 7.6 0 0 1 7.6 7.6c0 4.9-4.5 8.8-6.9 13a.8.8 0 0 1-1.4 0c-2.4-4.2-6.9-8.1-6.9-13A7.6 7.6 0 0 1 12 1.5Zm0 4.6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"),
  instagram: <>{line("M7.7 2.3h8.6a5.4 5.4 0 0 1 5.4 5.4v8.6a5.4 5.4 0 0 1-5.4 5.4H7.7a5.4 5.4 0 0 1-5.4-5.4V7.7a5.4 5.4 0 0 1 5.4-5.4ZM12 16.3a4.3 4.3 0 1 0 0-8.6 4.3 4.3 0 0 0 0 8.6Z", 2.2)}{solid("M17.4 5.2a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z")}</>,
  star: solid("M12 1.6c.5 0 .9.3 1.1.7l2.7 5.6 6.1.8c1 .2 1.4 1.4.7 2.1l-4.5 4.3 1.1 6.1c.2 1-.8 1.7-1.7 1.3L12 19.6l-5.5 2.9c-.9.4-1.9-.3-1.7-1.3l1.1-6.1-4.5-4.3c-.7-.7-.3-1.9.7-2.1l6.1-.8 2.7-5.6c.2-.4.6-.7 1.1-.7Z"),
  contact: line("M10 11.6a4.4 4.4 0 1 0 0-8.8 4.4 4.4 0 0 0 0 8.8ZM14.4 21H2.6c0-3.7 3-6.3 7-6.3 1.7 0 3.2.4 4.4 1.2M18.9 15v6.4M15.7 18.2h6.4", 1.9),
} satisfies Record<string, ReactNode>;

export function CarteIcon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" className={`nfc-icon nfc-icon-${name}`} aria-hidden focusable="false">
      {ICONS[name]}
    </svg>
  );
}
