import { defineNuxtPlugin } from "#app";
import { activeExperienceProviderInput } from "~/generated/active-experience";
import { createTrafficClient } from "~/utils/traffic";

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig().public;
  if (!config.analyticsEnabled) return;
  const releaseId = String(config.releaseId);
  const client = createTrafficClient({
    releaseId,
    initialize: (operation) =>
      navigator.locks ? navigator.locks.request("shoppp-traffic-identity", operation) : operation(),
  });
  const resolveProductId = (slug: string): { matched: boolean; productId?: string } => {
    const page = nuxtApp.payload.data[`catalog-product:${slug}`] as
      | { product?: { id?: string }; releaseId?: string }
      | undefined;
    if (page) {
      return page.releaseId === releaseId
        ? { matched: true, productId: page.product?.id }
        : { matched: false };
    }
    if (
      activeExperienceProviderInput.mode === "live" &&
      activeExperienceProviderInput.release.releaseId === releaseId
    ) {
      const product = activeExperienceProviderInput.release.products.find(
        (entry) => entry.slug === slug && entry.status === "published",
      );
      return product ? { matched: true, productId: product.id } : { matched: false };
    }
    return { matched: false };
  };
  let lastTrackedPath: string | null = null;
  const visit = (path = nuxtApp.$router.currentRoute.value.path) => {
    if (path === lastTrackedPath) return;
    lastTrackedPath = path;
    const slug = path.startsWith("/products/")
      ? path.slice("/products/".length).replace(/\/$/, "")
      : null;
    if (slug) {
      const resolved = resolveProductId(slug);
      if (!resolved.matched) return;
      void client.visit(path, resolved.productId);
      return;
    }
    void client.visit(path);
  };
  nuxtApp.hook("app:mounted", () => visit());
  nuxtApp.$router.afterEach((to) => visit(to.path));
});
