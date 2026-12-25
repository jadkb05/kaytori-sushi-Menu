import { CartProvider } from "./cart/CartContext";
import type { MenuPageId } from "./data/menuPages";
import { MenuProvider } from "./menu/MenuProvider";
import { MenuPage } from "./pages/MenuPage";

/** Menu digital Kaytôri : /menu (plats) ou /formules (formules et promotions), même panier. */
export function App({ page = "menu" }: { page?: MenuPageId }) {
  return (
    <MenuProvider>
      <CartProvider>
        <MenuPage page={page} />
      </CartProvider>
    </MenuProvider>
  );
}
