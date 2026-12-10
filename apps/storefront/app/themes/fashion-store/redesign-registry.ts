import type { Component } from "vue";
import type { LocationQuery } from "vue-router";
import type { ThemeRegistry } from "../../theme-engine/registry";
import HomeEmptySectionV2 from "./components/redesign/HomeEmptySectionV2.vue";
import HomeHeroV2 from "./components/redesign/HomeHeroV2.vue";
import HomeProductsV2 from "./components/redesign/HomeProductsV2.vue";
import StorefrontCartPageV2 from "./components/redesign/StorefrontCartPageV2.vue";
import StorefrontCheckoutPageV2 from "./components/redesign/StorefrontCheckoutPageV2.vue";
import StorefrontCollectionPageV2 from "./components/redesign/StorefrontCollectionPageV2.vue";
import StorefrontProductPageV2 from "./components/redesign/StorefrontProductPageV2.vue";

const redesignOverrides: Record<string, Component> = {
  "fashion-store.cart": StorefrontCartPageV2,
  "fashion-store.checkout": StorefrontCheckoutPageV2,
  "fashion-store.collection": StorefrontCollectionPageV2,
  "fashion-store.hero": HomeHeroV2,
  "fashion-store.marquee": HomeEmptySectionV2,
  "fashion-store.product": StorefrontProductPageV2,
  "fashion-store.products": HomeProductsV2,
};

/**
 * Mounts the redesigned V2 storefront pages and home sections by default while
 * preserving every untouched legacy Crafto page behind `?legacy=1` for instant
 * A/B comparison and zero-risk rollback.
 */
export function resolveStorefrontRedesignRegistry(
  baseRegistry: ThemeRegistry,
  query: LocationQuery,
): ThemeRegistry {
  if (query.legacy === "1" || query.legacy === "true") {
    return baseRegistry;
  }
  const nextSections = { ...baseRegistry.sections };
  let changed = false;
  for (const [key, component] of Object.entries(redesignOverrides)) {
    if (key in nextSections) {
      nextSections[key] = component;
      changed = true;
    }
  }
  return changed ? { ...baseRegistry, sections: nextSections } : baseRegistry;
}
