/** Icônes de /carte : une seule grille (24), un seul trait (1,5), couleur du texte. Décoratives. */
const PATHS = {
  bag: "M5.2 8.2h13.6l-1 11a1.8 1.8 0 0 1-1.8 1.6H8a1.8 1.8 0 0 1-1.8-1.6l-1-11ZM8.8 10.6V7a3.2 3.2 0 0 1 6.4 0v3.6",
  arrow: "M7 17 17 7M8.8 7H17v8.2",
  star: "m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6Z",
  pin: "M12 21.2s7-6 7-11.3a7 7 0 0 0-14 0c0 5.3 7 11.3 7 11.3ZM12 12.4a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  phone: "M8.6 4.2 6.3 4A2.2 2.2 0 0 0 4 6.3 15.2 15.2 0 0 0 17.7 20a2.2 2.2 0 0 0 2.3-2.3l-.2-2.3-4.2-1.7-1.7 2a12.4 12.4 0 0 1-5.6-5.6l2-1.7-1.7-4.2Z",
  whatsapp: "m3.8 20.2 1.2-4a8.4 8.4 0 1 1 3 2.9l-4.2 1.1ZM9.2 8.4c.2-.4.4-.5.7-.5h.5c.2 0 .4.1.5.4l.6 1.5c.1.2 0 .4-.1.6l-.5.6c-.1.2-.1.3 0 .5a5.6 5.6 0 0 0 2.5 2.2c.2.1.4.1.5 0l.6-.7c.1-.2.3-.2.5-.1l1.5.7c.3.1.4.3.4.5 0 1.2-1.1 1.9-2.3 1.8-2.9-.3-5.4-2.9-5.5-5.4 0-.8.2-1.6.6-2.1Z",
  instagram: "M8 3.8h8A4.2 4.2 0 0 1 20.2 8v8a4.2 4.2 0 0 1-4.2 4.2H8A4.2 4.2 0 0 1 3.8 16V8A4.2 4.2 0 0 1 8 3.8ZM12 15.6a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2ZM16.6 7.4h.01",
  contact: "M12 4v10.4M8 10.6l4 4 4-4M4.4 15.6v2.6a2 2 0 0 0 2 2h11.2a2 2 0 0 0 2-2v-2.6",
  share: "M12 14.6V3.8M8.2 7.2 12 3.6l3.8 3.6M8.4 10.6H7a2 2 0 0 0-2 2v5.8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.8a2 2 0 0 0-2-2h-1.4",
  chevron: "m6.5 9.5 5.5 5.5 5.5-5.5",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.4v2.4H14zM17.6 17.6H20V20h-2.4zM20 14v.01M14 20v.01",
  close: "m6.5 6.5 11 11M17.5 6.5l-11 11",
  link: "M10 14a4 4 0 0 0 5.8.2l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.8-.2l-3 3a4 4 0 0 0 5.7 5.7l1-1",
};

export function CarteIcon({ name, className = "" }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={`nfc-icon nfc-icon-${name} ${className}`.trim()} aria-hidden focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
