import { StrictMode } from "react";
import { App } from "../App";
import "../index.css";
import { mountPage } from "../lib/mountPage";

/** Page des box du Nouvel An (/new-year-box) : même application et même panier que /menu et /formules. */
mountPage(
  <StrictMode>
    <App page="new-year-box" />
  </StrictMode>,
);
