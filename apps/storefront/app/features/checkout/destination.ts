import type { StorefrontShippingAddress } from "../../theme-engine/cart-state";
import type { ShippingDestination } from "../../theme-engine/checkout";

export function regionLabel(country: string): string {
  return country === "US" ? "State" : country === "CA" ? "Province" : "Region";
}

export function checkoutAddressFields(
  address: StorefrontShippingAddress,
): StorefrontShippingAddress {
  // Older cart estimates stored this exact placeholder combination.
  return address.name === "Guest" &&
    address.line1 === address.city &&
    !address.line2 &&
    !address.phone
    ? { ...address, name: "", line1: "" }
    : address;
}

export function rememberEstimate(cartId: string, destination: ShippingDestination): void {
  try {
    sessionStorage.setItem(`shoppp.shipping-estimate.${cartId}`, JSON.stringify(destination));
  } catch {
    // Estimating delivery still works if storage is disabled.
  }
}

export function previousEstimate(cartId: string): ShippingDestination | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem(`shoppp.shipping-estimate.${cartId}`) ?? "null");
    if (
      data &&
      typeof data.city === "string" &&
      typeof data.countryCode === "string" &&
      typeof data.postalCode === "string" &&
      (data.region === undefined || typeof data.region === "string")
    ) {
      return {
        city: data.city,
        countryCode: data.countryCode,
        postalCode: data.postalCode,
        region: data.region,
      };
    }
  } catch {
    // An unavailable or outdated estimate can be filled in again.
  }
}
