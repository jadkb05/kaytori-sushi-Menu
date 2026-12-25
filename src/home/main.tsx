import { StrictMode } from "react";
import "../index.css";
import { mountPage } from "../lib/mountPage";
import { HomePage } from "./HomePage";
import { legacyMenuUrl } from "./legacyMenuHash";
import { warmMenu } from "./warmMenu";

/** Page d'accueil (/). Les anciens liens du menu (« /#formules-midi »…) repartent vers /menu ou /formules. */
const menuUrl = legacyMenuUrl(window.location.hash);
if (menuUrl) {
  window.location.replace(menuUrl);
} else {
  mountPage(
    <StrictMode>
      <HomePage />
    </StrictMode>,
  );
  warmMenu();
}
