import type { Cart } from "@shoppp/contracts";
import { formatCommerceMoney } from "~/theme-engine/runtime-commerce";

export function authoritativeTotalLabel(cart: Cart): string {
  return formatCommerceMoney(cart.totals.grandTotal, cart.currency, "en");
}
