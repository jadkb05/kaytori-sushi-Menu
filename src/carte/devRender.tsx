/** `npm run dev` seulement (pas de prérendu) : affiche la page avec React. Absent du build. */
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { CartePage } from "./CartePage";

export function renderCarte() {
  const root = createRoot(document.getElementById("root")!);
  flushSync(() => root.render(<CartePage />));
}
