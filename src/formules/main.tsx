import { StrictMode } from "react";
import { App } from "../App";
import "../index.css";
import { mountPage } from "../lib/mountPage";

/** Page des formules et promotions (/formules) : même application et même panier que /menu. */
mountPage(
  <StrictMode>
    <App page="formules" />
  </StrictMode>,
);
