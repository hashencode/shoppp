import type { Cart } from "@shoppp/contracts";

export function authoritativeTotalLabel(cart: Cart): string {
  return new Intl.NumberFormat("en", {
    currency: cart.currency,
    style: "currency",
  }).format(cart.totals.grandTotal / 100);
}
