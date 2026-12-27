<script setup lang="ts">
import type { ExperienceSnapshot } from "@shoppp/contracts";

import {
  activeExperienceSnapshot,
  activePreviewOrigin,
  activeThemeAssets,
  activeThemeId,
  activeThemeRegistry,
  activeThemeRoutes,
} from "./generated/active-theme";
import {
  activeCatalogSearchIndex,
  activeExperienceProviderInput,
  activeFixtureRegistry,
  composeActiveExperienceShell,
  composeActivePlatformRoutePresentation,
  createActiveLivePresentationProvider,
} from "./generated/active-experience";
import { createThemeAssetResolver } from "./theme-engine/assets";
import { createFixturePresentationProvider } from "./theme-engine/providers/fixture-preview";
import { selectLivePort, selectPresentationProvider } from "./theme-engine/providers/select";
import { resolveThemeRoute, themeRoutePaths } from "./theme-engine/routes";
import ThemeRenderer from "./theme-engine/renderer.vue";
import { useGuestCart } from "./features/cart/use-guest-cart";
import { checkoutReturnCartRefreshKey, storeOrderAccess } from "./features/checkout/session";
import { storefrontActionAdapterKey, type StorefrontActionAdapter } from "./theme-engine/actions";
import {
  storefrontCheckoutAdapterKey,
  type StorefrontCheckoutAdapter,
} from "./theme-engine/checkout";
import { releasedCartProducts } from "./theme-engine/composer";
import { releasedCartProductsKey, storefrontCartStateKey } from "./theme-engine/cart-state";
import {
  coalesceRuntimeCommerceRevalidations,
  liveCommerceModeKey,
  runtimeCommercePortKey,
  toRuntimeProductState,
} from "./theme-engine/runtime-commerce";
import {
  canonicalUrl,
  productStructuredData,
  resolveReleasedContentSeo,
  serializeJsonLd,
  storefrontShareImage,
} from "./utils/seo";
import { catalogSearchIndexKey } from "./theme-engine/search";
import {
  storefrontPlatformPresentationKey,
  storefrontPresentationShellKey,
} from "./theme-engine/presentation-context";
import type { ThemeRegistry } from "./theme-engine/registry";
import { resolveStorefrontRedesignRegistry } from "./themes/fashion-store/redesign-registry";

const resolveThemeAsset = createThemeAssetResolver(activeThemeId, activeThemeAssets);
const themeRegistry: ThemeRegistry = activeThemeRegistry;
const router = useRouter();
const currentRoute = computed(() => router.currentRoute.value);
const effectiveThemeRegistry = computed<ThemeRegistry>(() =>
  resolveStorefrontRedesignRegistry(themeRegistry, currentRoute.value.query),
);
const routeMode =
  activeExperienceProviderInput.mode === "live" ? "live" : ("fixture-preview" as const);
const themePaths = themeRoutePaths(activeThemeRoutes, routeMode);
const releaseInput =
  activeExperienceProviderInput.mode === "live" ||
  activeExperienceProviderInput.mode === "fixture-preview"
    ? activeExperienceProviderInput.release
    : undefined;
const experienceSnapshot: ExperienceSnapshot | null = activeExperienceSnapshot;
const fixturePresentationProvider = createFixturePresentationProvider({
  bindingAliases: themeRegistry.fixtureBindingAliases,
  bindings: experienceSnapshot?.bindings.filter((binding) => binding.kind === "fixture") ?? [],
  fixtures: activeFixtureRegistry,
});
const pageContract = computed(() =>
  resolveThemeRoute(currentRoute.value.path, activeThemeRoutes, releaseInput, routeMode),
);
const presentationProvider = computed(() => {
  const productUsesRelease = pageContract.value?.pageType === "product" && releaseInput;
  const liveInput =
    releaseInput &&
    activeExperienceSnapshot &&
    pageContract.value &&
    (activeExperienceProviderInput.mode === "live" || productUsesRelease)
      ? {
          adapter: themeRegistry.composition,
          experience: activeExperienceSnapshot,
          locale: "en-US",
          path: currentRoute.value.path,
          release: releaseInput,
          route: pageContract.value,
          sectionComposition: themeRegistry.sectionComposition,
          themePaths,
        }
      : undefined;
  return selectPresentationProvider({
    fixtureProvider: fixturePresentationProvider,
    liveProvider: liveInput ? createActiveLivePresentationProvider(liveInput) : undefined,
    mode: productUsesRelease ? "live" : activeExperienceProviderInput.mode,
  });
});
const {
  add: addGuestCartLine,
  beginCheckout,
  cart: guestCart,
  error: guestCartError,
  ensure: ensureGuestCart,
  estimate: estimateGuestShipping,
  notice: guestCartNotice,
  remove: removeGuestCartLine,
  shipping: quoteGuestCartShipping,
  update: updateGuestCartLine,
} = useGuestCart();
const commerceApi = useCommerceApi();
const runtimeCommercePort = coalesceRuntimeCommerceRevalidations({
  availableVariants: commerceApi.getCatalogAvailability,
  async revalidateProduct(input) {
    const product = (await commerceApi.getLiveProductById(input.productId, input.currency)).data;
    if (product.id !== input.productId) {
      throw new Error("Commerce returned a different product than the selected Catalog Release.");
    }
    return toRuntimeProductState(product, input.currency);
  },
});
if (activeExperienceProviderInput.mode === "live") {
  const defaultCurrency = activeExperienceProviderInput.release.site.defaultCurrency;
  provide(catalogSearchIndexKey, activeCatalogSearchIndex);
  provide(runtimeCommercePortKey, runtimeCommercePort);
  provide(liveCommerceModeKey, true);
  provide(storefrontCartStateKey, readonly(guestCart));
  const catalogRelease = activeExperienceProviderInput.release;
  provide(releasedCartProductsKey, computed(() => releasedCartProducts(catalogRelease)));
  provide(checkoutReturnCartRefreshKey, async () => {
    await ensureGuestCart(defaultCurrency);
  });
}
const storefrontActionAdapter: StorefrontActionAdapter = async (dispatch) => {
  if (dispatch.kind === "cart.add") {
    return addGuestCartLine(
      activeExperienceProviderInput.mode === "live"
        ? {
            ...dispatch.input,
            releaseId: activeExperienceProviderInput.identity.catalogReleaseId,
          }
        : dispatch.input,
      dispatch.currency,
    );
  }
  if (dispatch.kind === "cart.remove") return removeGuestCartLine(dispatch.variantId);
  if (dispatch.kind === "cart.shipping") return quoteGuestCartShipping(dispatch.input);
  return updateGuestCartLine(dispatch.variantId, dispatch.input);
};
const storefrontCheckoutAdapter: StorefrontCheckoutAdapter = {
  begin: beginCheckout,
  estimate: estimateGuestShipping,
  complete(session) {
    storeOrderAccess({
      attemptId: session.attemptId,
      checkoutUrl: session.checkoutUrl,
      token: session.orderAccessToken,
    });
    window.location.assign(session.checkoutUrl);
  },
  async configuration() {
    return (await commerceApi.getPublicRuntimeConfiguration()).data;
  },
  async ensure() {
    return ensureGuestCart(
      activeExperienceProviderInput.mode === "live"
        ? activeExperienceProviderInput.release.site.defaultCurrency
        : "USD",
    );
  },
  shipping: quoteGuestCartShipping,
  status() {
    return { error: guestCartError.value, notice: guestCartNotice.value };
  },
};
const themeActionAdapter = selectLivePort(
  activeExperienceProviderInput.mode,
  storefrontActionAdapter,
);
const themeCheckoutAdapter = selectLivePort(
  activeExperienceProviderInput.mode,
  storefrontCheckoutAdapter,
);
if (themeActionAdapter) provide(storefrontActionAdapterKey, themeActionAdapter);
if (themeCheckoutAdapter) provide(storefrontCheckoutAdapterKey, themeCheckoutAdapter);

const previewTemplate = computed(() =>
  pageContract.value
    ? activeExperienceSnapshot?.resolvedTemplates.find(
        (template) => template.pageType === pageContract.value?.pageType,
      )
    : undefined,
);
const rendersPlatformRoute = computed(() => {
  const path = currentRoute.value.path;
  return (
    path === "/checkout/complete" || path.startsWith("/orders/") || path.startsWith("/policies/")
  );
});
const liveRelease = releaseInput;
const experienceShell = computed(() =>
  activeExperienceSnapshot && liveRelease
    ? composeActiveExperienceShell({
        adapter: themeRegistry.composition,
        experience: activeExperienceSnapshot,
        release: liveRelease,
        sectionComposition: themeRegistry.sectionComposition,
      })
    : undefined,
);
const platformPresentation = computed(() =>
  activeExperienceProviderInput.mode === "live" && activeExperienceSnapshot && liveRelease
    ? composeActivePlatformRoutePresentation({
        adapter: themeRegistry.composition,
        experience: activeExperienceSnapshot,
        path: currentRoute.value.path,
        release: liveRelease,
      })
    : undefined,
);
provide(storefrontPresentationShellKey, experienceShell);
provide(storefrontPlatformPresentationKey, platformPresentation);
const routeSeo = computed(() => {
  const contract = pageContract.value;
  const normalizedPath = currentRoute.value.path.replace(/\/+$/, "") || "/";
  const product = contract?.parameters?.productId
    ? liveRelease?.products.find(({ id }) => id === contract.parameters?.productId)
    : undefined;
  const collection = contract?.parameters?.collectionId
    ? liveRelease?.collections.find(({ id }) => id === contract.parameters?.collectionId)
    : undefined;
  const contentSeo =
    contract?.pageType === "content" && liveRelease?.schemaVersion === 3
      ? resolveReleasedContentSeo(liveRelease, normalizedPath)
      : undefined;
  const title =
    product?.seoTitle ??
    collection?.seoTitle ??
    contentSeo?.title ??
    (contract
      ? {
          cart: "Shopping cart",
          checkout: "Checkout",
          collection: "Shop",
          content: contract.id.replaceAll("-", " "),
          home: liveRelease?.site.name ?? "Fashion Store",
          order: "Order",
          policy: "Policy",
          product: "Product",
        }[contract.pageType]
      : "Page not found");
  return {
    canonicalPath: contract?.canonicalPath ?? normalizedPath,
    description:
      product?.seoDescription ??
      collection?.seoDescription ??
      contentSeo?.description ??
      "Browse the published Fashion Store Experience.",
    product,
    title,
  };
});
const previewOrigin = activePreviewOrigin;
if (activeExperienceSnapshot && liveRelease?.schemaVersion === 3) {
  useHead(() => ({
    link: liveRelease.identity.faviconMedia
      ? [{ href: liveRelease.identity.faviconMedia.src, key: "storefront-favicon", rel: "icon" }]
      : [],
  }));
}

if (activeExperienceSnapshot && liveRelease && !previewOrigin) {
  const shareImage = () => storefrontShareImage(liveRelease, routeSeo.value.product);
  useSeoMeta({
    description: () => routeSeo.value.description,
    ogImage: shareImage,
    twitterImage: shareImage,
    robots: () => (pageContract.value?.indexing === "noindex" ? "noindex, nofollow" : undefined),
    title: () => routeSeo.value.title,
  });
  useHead(() => ({
    link: [
      {
        rel: "canonical",
        href: canonicalUrl(liveRelease.site.origin, routeSeo.value.canonicalPath),
      },
    ],
    script: routeSeo.value.product
      ? [
          {
            type: "application/ld+json",
            innerHTML: serializeJsonLd(
              productStructuredData(routeSeo.value.product, liveRelease.site.origin),
            ),
          },
        ]
      : [],
  }));
}
if (activeExperienceSnapshot && previewOrigin) {
  const seoOrigin = liveRelease?.site.origin ?? previewOrigin;
  useSeoMeta({
    description: () => routeSeo.value.description,
    robots: "noindex, nofollow",
    title: () => `${routeSeo.value.title} · Private preview`,
  });
  useHead(() => ({
    link: [
      {
        rel: "canonical",
        href: canonicalUrl(seoOrigin, routeSeo.value.canonicalPath),
      },
    ],
    script: routeSeo.value.product
      ? [
          {
            type: "application/ld+json",
            innerHTML: serializeJsonLd(productStructuredData(routeSeo.value.product, seoOrigin)),
          },
        ]
      : [],
  }));
}

const routeUnavailable = computed(() =>
  Boolean(activeExperienceSnapshot && !pageContract.value && !rendersPlatformRoute.value),
);
const isLegacyMode = computed(
  () => currentRoute.value.query.legacy === "1" || currentRoute.value.query.legacy === "true",
);
if (activeExperienceSnapshot && (activeThemeId as string) === "fashion-store") {
  useHead(() => ({
    bodyAttrs: {
      "data-fashion-store-shell": "true",
      "data-sf-redesign-shell": isLegacyMode.value ? undefined : "v2",
    },
    htmlAttrs: {
      "data-fashion-store-document": "true",
    },
  }));
}
function handleStorefrontRouteClick(event: MouseEvent): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const target = event.target;
  const link =
    target instanceof Element
      ? target.closest<HTMLAnchorElement>("a[data-fashion-store-route]")
      : null;
  if (!link || !link.hasAttribute("href") || link.hasAttribute("download")) return;
  const linkTarget = link.getAttribute("target");
  if (linkTarget && linkTarget !== "_self") return;

  let destination: URL;
  try {
    destination = new URL(link.href, window.location.href);
  } catch {
    return;
  }
  if (destination.origin !== window.location.origin) return;

  event.preventDefault();
  if (destination.href === window.location.href) return;
  void router.push(`${destination.pathname}${destination.search}${destination.hash}`);
}
if (import.meta.server && routeUnavailable.value) {
  throw createError({ statusCode: 404, statusMessage: "Page not found" });
}
if (import.meta.client) {
  watch(
    routeUnavailable,
    (unavailable) => {
      if (unavailable) showError({ statusCode: 404, statusMessage: "Page not found" });
    },
    { immediate: true },
  );
}
</script>

<template>
  <div class="app-shell" @click="handleStorefrontRouteClick">
    <ThemeRenderer
      v-if="previewTemplate && presentationProvider"
      :action-adapter="themeActionAdapter"
      :checkout-adapter="themeCheckoutAdapter"
      :provider="presentationProvider"
      :registry="effectiveThemeRegistry"
      :resolve-asset="resolveThemeAsset"
      :template="previewTemplate"
    />
    <component
      :is="themeRegistry.platformShell"
      v-else-if="activeExperienceSnapshot && rendersPlatformRoute && themeRegistry.platformShell"
      :resolve-asset="resolveThemeAsset"
      :show-sticky-socials="false"
      variant="document"
    >
      <NuxtPage />
    </component>
    <NuxtLayout v-else-if="activeExperienceSnapshot && rendersPlatformRoute"
      ><NuxtPage
    /></NuxtLayout>
    <main v-else-if="activeExperienceSnapshot">
      <h1>{{ previewOrigin ? "Preview template unavailable" : "Page unavailable" }}</h1>
      <p>The selected theme does not declare this presentation surface.</p>
    </main>
    <NuxtLayout v-else>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
