import type { CanonicalCatalogRelease, CatalogReleaseV3 } from "@shoppp/contracts";

import { themeRoutePaths } from "../app/theme-engine/routes";
import { fashionStoreThemeRoutes } from "../app/themes/fashion-store/page-contracts";

export const previewPlatformRoutes = ["/checkout/complete", "/orders/access"] as const;
export const productionPlatformRoutes = [
  "/cart",
  "/checkout",
  "/checkout/complete",
  "/orders/access",
] as const;

export interface PrerenderExperienceInput {
  catalogRelease?: CanonicalCatalogRelease | CatalogReleaseV3;
  environment: "preview" | "production" | "public";
  presentationMode?: "live";
  themeId?: string;
}

export function resolveStorefrontPrerenderRoutes(input: {
  experience?: PrerenderExperienceInput;
  previewBuild: boolean;
  productionRoutes: readonly string[];
}): string[] {
  if (!input.previewBuild && input.experience?.environment !== "public") {
    return [...input.productionRoutes, ...productionPlatformRoutes];
  }
  const routes = fashionStoreThemeRoutes;
  const liveRelease =
    input.experience?.presentationMode === "live" && input.experience.catalogRelease
      ? input.experience.catalogRelease
      : undefined;
  const previewRoutes = liveRelease
    ? themeRoutePaths(routes, "live", liveRelease)
    : themeRoutePaths(routes, "fixture-preview");
  const policyRoutes = liveRelease?.policies.map(({ slug }) => `/policies/${slug}`) ?? [];
  const platformRoutes = input.previewBuild ? previewPlatformRoutes : productionPlatformRoutes;
  return [...new Set([...previewRoutes, ...policyRoutes, ...platformRoutes])];
}
