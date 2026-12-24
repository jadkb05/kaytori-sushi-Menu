import { StrictMode } from "react";
import { App } from "./App";
import "./index.css";
import { mountPage } from "./lib/mountPage";

// « Chaque chargement repart comme une première visite » : script en tête de menu/index.html, exécuté
// avant l'affichage pour ne jamais ramener en haut un client qui fait déjà défiler le menu prérendu.
mountPage(
  <StrictMode>
    <App />
  </StrictMode>,
);
