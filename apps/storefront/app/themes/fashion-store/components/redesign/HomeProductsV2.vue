<script setup lang="ts">
import "./storefront-tokens.css";
import { storefrontActionAdapterKey } from "../../../../theme-engine/actions";
import { liveCommerceModeKey } from "../../../../theme-engine/runtime-commerce";
import type { FashionStoreProductCardPresentation } from "../../contracts/product-card";
import { useFashionStorePreviewCart } from "../../composables/useFashionStorePreviewCart";
import { fashionStoreRoutePaths } from "../../page-contracts";
import { fashionStoreAssetId } from "../../resources";
import { fashionStoreProductSectionVariant } from "../../successor/composition";
import type { FashionStoreHomeSectionProperties } from "../sections/home-section-context";
import { resolveFashionStoreHomeSectionContext } from "../sections/home-section-context";
import ProductCardV2 from "./ProductCardV2.vue";
import StorefrontBagDrawer from "./StorefrontBagDrawer.vue";

const properties = defineProps<FashionStoreHomeSectionProperties>();
const context = computed(() => resolveFashionStoreHomeSectionContext(properties.viewModel));
const liveMode = inject(liveCommerceModeKey, false);
const actionAdapter = inject(storefrontActionAdapterKey, null);
const previewCart = useFashionStorePreviewCart();
const bagDrawerOpen = ref(false);
const addToBagError = ref("");

const variant = computed(() => {
  const declared = properties.instance.settings["product-layout"];
  return declared === "best-sellers" || declared === "featured-products"
    ? declared
    : fashionStoreProductSectionVariant(properties.instance.id);
});

const sectionTitle = computed(() =>
  variant.value === "best-sellers" ? "Best sellers" : "Featured",
);

const products = computed(() => {
  const merchandising = context.value.merchandising;
  if (merchandising?.state !== "populated") return [];
  const id = variant.value === "best-sellers" ? "best-sellers" : "featured";
  return merchandising.data.groups.find((g) => g.id === id)?.products ?? [];
});

function sourceAsset(sourcePath: string): string {
  return properties.resolveAsset(fashionStoreAssetId(sourcePath));
}

async function handleAddToBag(product: FashionStoreProductCardPresentation): Promise<void> {
  addToBagError.value = "";
  if (liveMode) {
    if (!actionAdapter || product.commerce?.staticPurchase.kind !== "direct-add") {
      addToBagError.value = `Open ${product.name} to select options and add it to your bag.`;
      return;
    }
    try {
      await actionAdapter({
        context: "storefront.home-v2.add",
        currency: product.commerce.currency,
        input: {
          quantity: 1,
          variantId: product.commerce.staticPurchase.variantId,
        },
        kind: "cart.add",
      });
      bagDrawerOpen.value = true;
    } catch {
      addToBagError.value = `Could not add ${product.name} to your bag. Please try again.`;
    }
    return;
  }
  previewCart.add({
    color: "",
    name: product.name,
    price: product.priceLabel,
    quantity: 1,
    sourceImage: product.media?.kind === "theme-asset" ? product.media.path : product.media?.src ?? "",
    total: product.priceLabel,
    variantId: product.productId,
  });
  bagDrawerOpen.value = true;
}
</script>

<template>
  <section
    v-if="products.length"
    data-sf-redesign="v2"
    :data-sf-home-products-v2="variant"
    class="sf-home-products"
  >
    <div class="sf-home-container">
      <div class="sf-home-head">
        <h2 class="sf-home-title">{{ sectionTitle }}</h2>
        <a :href="fashionStoreRoutePaths.collection" data-fashion-store-route class="sf-home-link">
          Shop all →
        </a>
      </div>

      <p v-if="addToBagError" class="sf-home-error" role="alert">{{ addToBagError }}</p>

      <div class="sf-home-grid">
        <ProductCardV2
          v-for="product in products.slice(0, 8)"
          :key="product.productId"
          :product="product"
          :resolve-asset="resolveAsset"
          @add-to-bag="handleAddToBag"
        />
      </div>
    </div>

    <StorefrontBagDrawer
      :open="bagDrawerOpen"
      :source-asset="sourceAsset"
      @close="bagDrawerOpen = false"
    />
  </section>
</template>

<style scoped>
.sf-home-products {
  padding: 56px 0 !important;
}

.sf-home-container {
  max-width: var(--sf-container-wide, 1360px);
  margin: 0 auto;
  padding-inline: var(--sf-container-gutter, clamp(20px, 4vw, 48px));
}

.sf-home-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
}

.sf-home-title {
  margin: 0;
  font-size: clamp(1.375rem, 2.2vw, 1.875rem);
  font-weight: 500;
  letter-spacing: -0.02em;
  color: var(--sf-ink-primary, #111111);
}

.sf-home-link {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--sf-ink-secondary, #525252);
  text-decoration: none;
}

.sf-home-link:hover {
  color: var(--sf-ink-primary, #111111);
}

.sf-home-error {
  margin: 0 0 20px;
  font-size: 0.875rem;
  color: var(--sf-state-danger, #b42318);
}

.sf-home-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 32px 20px;
}

@media (max-width: 1199.98px) {
  .sf-home-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 767.98px) {
  .sf-home-products {
    padding: 40px 0 !important;
  }

  .sf-home-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 16px;
  }
}
</style>
