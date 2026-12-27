<script setup lang="ts">
import "./storefront-tokens.css";
import { storefrontActionAdapterKey } from "../../../../theme-engine/actions";
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import {
  releasedCartProductsKey,
  storefrontCartStateKey,
  type StorefrontCart,
} from "../../../../theme-engine/cart-state";
import { storefrontCheckoutAdapterKey } from "../../../../theme-engine/checkout";
import {
  formatCommerceMoney as money,
  liveCommerceModeKey,
} from "../../../../theme-engine/runtime-commerce";
import type { PresentationViewModel } from "../../../../theme-engine/view-models";
import type { FashionStoreLegacyCartData } from "../../contracts/cart";
import { useFashionStorePreviewCart } from "../../composables/useFashionStorePreviewCart";
import { fashionStoreRoutePaths } from "../../page-contracts";
import { fashionStoreAssetId } from "../../resources";
import FashionStoreShell from "../shared/FashionStoreShell.vue";

const properties = defineProps<{
  instance?: unknown;
  resolveAsset: ThemeAssetResolver;
  viewModel: PresentationViewModel;
}>();

const liveMode = inject(liveCommerceModeKey, false);
const ownerCart = inject(storefrontCartStateKey, readonly(ref<StorefrontCart | null>(null)));
const releasedProducts = inject(releasedCartProductsKey, null);
const actionAdapter = inject(storefrontActionAdapterKey, null);
const checkoutAdapter = inject(storefrontCheckoutAdapterKey, null);

const initialFixtureData =
  properties.viewModel.kind === "theme-section"
    ? (properties.viewModel.data as unknown as FashionStoreLegacyCartData)
    : undefined;

const previewCart = useFashionStorePreviewCart(initialFixtureData?.lines ?? []);
const cartStatus = ref<"loading" | "ready" | "error">(liveMode ? "loading" : "ready");
const cartLoadError = ref("");
const busyVariantId = ref<string | null>(null);
const mutationError = ref("");

async function loadCart(): Promise<void> {
  if (!liveMode) {
    cartStatus.value = "ready";
    return;
  }
  if (!checkoutAdapter) {
    cartLoadError.value = "Could not load your bag.";
    cartStatus.value = "error";
    return;
  }
  cartStatus.value = "loading";
  cartLoadError.value = "";
  try {
    await checkoutAdapter.ensure();
    cartStatus.value = "ready";
  } catch {
    cartLoadError.value =
      checkoutAdapter.status().error ?? "Could not load your bag. Please try again.";
    cartStatus.value = "error";
  }
}

onMounted(() => {
  void loadCart();
});

function sourceAsset(sourcePath: string): string {
  return properties.resolveAsset(fashionStoreAssetId(sourcePath));
}

interface BagPageItem {
  variantId: string;
  name: string;
  variantLabel: string;
  unitPriceLabel: string;
  totalLabel: string;
  quantity: number;
  image?: string;
  href?: string;
}

const items = computed<BagPageItem[]>(() => {
  if (liveMode) {
    return (ownerCart.value?.lines ?? []).map((line) => {
      const released = releasedProducts?.value.get(line.variantId);
      return {
        variantId: line.variantId,
        name: line.productName,
        variantLabel: released?.options || line.variantName,
        unitPriceLabel: money(line.unitPrice.amount, line.unitPrice.currency),
        totalLabel: money(line.lineTotal.amount, line.lineTotal.currency),
        quantity: line.quantity,
        image: released?.image,
        href: released?.href,
      };
    });
  }
  return previewCart.lines.value.map((line) => ({
    variantId: line.variantId,
    name: line.name,
    variantLabel: line.color ? `Color: ${line.color}` : "",
    unitPriceLabel: line.price,
    totalLabel: line.total,
    quantity: line.quantity,
    image: line.sourceImage
      ? line.sourceImage.startsWith("/") || line.sourceImage.startsWith("http")
        ? line.sourceImage
        : sourceAsset(line.sourceImage)
      : undefined,
    href: fashionStoreRoutePaths.product,
  }));
});

const itemCount = computed(() => items.value.reduce((acc, item) => acc + item.quantity, 0));
const currency = computed(() => ownerCart.value?.currency ?? "USD");

const subtotalCents = computed(() =>
  liveMode ? (ownerCart.value?.totals.subtotal ?? 0) : Math.round(previewCart.subtotal.value * 100),
);

const subtotalLabel = computed(() => money(subtotalCents.value, currency.value));
const totalLabel = computed(() =>
  liveMode
    ? money(ownerCart.value?.totals.grandTotal ?? subtotalCents.value, currency.value)
    : subtotalLabel.value,
);

const adjustments = computed(() => (liveMode ? (ownerCart.value?.adjustments ?? []) : []));
const adjustmentByVariant = computed(() => {
  const map = new Map<string, string>();
  for (const adjustment of adjustments.value) {
    if (adjustment.variantId) map.set(adjustment.variantId, adjustment.message);
  }
  return map;
});
const generalAdjustments = computed(() =>
  adjustments.value.filter((adjustment) => !adjustment.variantId),
);
const hasItemBlockingAdjustment = computed(() =>
  adjustments.value.some((adjustment) => adjustment.code !== "destination_changed"),
);

async function updateQuantity(variantId: string, nextQty: number): Promise<void> {
  if (busyVariantId.value) return;
  mutationError.value = "";
  if (nextQty <= 0) {
    await removeLine(variantId);
    return;
  }
  if (!liveMode) {
    previewCart.update(variantId, nextQty);
    return;
  }
  if (!actionAdapter) return;
  busyVariantId.value = variantId;
  try {
    await actionAdapter({
      context: "storefront.bag-page-v2.update",
      input: { quantity: nextQty },
      kind: "cart.update",
      variantId,
    });
  } catch {
    mutationError.value =
      checkoutAdapter?.status().error ?? "Could not update bag quantity. Please try again.";
  } finally {
    busyVariantId.value = null;
  }
}

async function removeLine(variantId: string): Promise<void> {
  if (busyVariantId.value) return;
  mutationError.value = "";
  if (!liveMode) {
    previewCart.remove(variantId);
    return;
  }
  if (!actionAdapter) return;
  busyVariantId.value = variantId;
  try {
    await actionAdapter({
      context: "storefront.bag-page-v2.remove",
      kind: "cart.remove",
      variantId,
    });
  } catch {
    mutationError.value =
      checkoutAdapter?.status().error ?? "Could not remove item. Please try again.";
  } finally {
    busyVariantId.value = null;
  }
}
</script>

<template>
  <FashionStoreShell :resolve-asset="resolveAsset" :show-sticky-socials="false">
    <main
      id="fashion-store-main"
      data-sf-redesign="v2"
      data-sf-cart-v2
      :data-runtime-status="cartStatus"
      class="sf-bag-page"
    >
      <div class="sf-bag-container">
        <header class="sf-bag-page-head">
          <h1 class="sf-bag-page-title">
            Bag <span v-if="itemCount" class="sf-bag-page-count">({{ itemCount }})</span>
          </h1>
          <a :href="fashionStoreRoutePaths.collection" data-fashion-store-route class="sf-continue">
            Continue shopping
          </a>
        </header>

        <p v-if="cartLoadError || mutationError" class="sf-bag-alert" role="alert">
          {{ cartLoadError || mutationError }}
        </p>

        <div v-if="items.length" class="sf-bag-grid">
          <!-- Left: Items List -->
          <section class="sf-bag-items" aria-label="Bag items">
            <ul v-if="generalAdjustments.length" class="sf-bag-alert sf-bag-adjustment-list" role="alert">
              <li v-for="adjustment in generalAdjustments" :key="adjustment.key">
                {{ adjustment.message }}
              </li>
            </ul>

            <ul class="sf-line-list">
              <li
                v-for="item in items"
                :key="item.variantId"
                class="sf-line-row"
                :class="{ 'has-no-thumb': !item.image }"
              >
                <a
                  v-if="item.image"
                  :href="item.href ?? fashionStoreRoutePaths.product"
                  data-fashion-store-route
                  class="sf-line-thumb"
                >
                  <img :src="item.image" :alt="item.name" loading="lazy" />
                </a>

                <div class="sf-line-info">
                  <div class="sf-line-top">
                    <a
                      :href="item.href ?? fashionStoreRoutePaths.product"
                      data-fashion-store-route
                      class="sf-line-name"
                    >
                      {{ item.name }}
                    </a>
                    <span class="sf-line-total">{{ item.totalLabel }}</span>
                  </div>
                  <p v-if="item.variantLabel" class="sf-line-variant">{{ item.variantLabel }}</p>
                  <p class="sf-line-unit">{{ item.unitPriceLabel }} each</p>
                  <p v-if="adjustmentByVariant.get(item.variantId)" class="sf-line-issue" role="alert">
                    {{ adjustmentByVariant.get(item.variantId) }}
                  </p>

                  <div class="sf-line-controls">
                    <div class="sf-qty-box" role="group" :aria-label="`Quantity for ${item.name}`">
                      <button
                        type="button"
                        class="sf-qty-btn"
                        :disabled="busyVariantId === item.variantId"
                        :aria-label="`Decrease ${item.name} quantity`"
                        @click="updateQuantity(item.variantId, item.quantity - 1)"
                      >
                        −
                      </button>
                      <span class="sf-qty-val">{{ item.quantity }}</span>
                      <button
                        type="button"
                        class="sf-qty-btn"
                        :disabled="busyVariantId === item.variantId"
                        :aria-label="`Increase ${item.name} quantity`"
                        @click="updateQuantity(item.variantId, item.quantity + 1)"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      class="sf-remove-link"
                      :disabled="busyVariantId === item.variantId"
                      :aria-label="`Remove ${item.name}`"
                      @click="removeLine(item.variantId)"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            </ul>
          </section>

          <!-- Right: Sticky Summary -->
          <aside class="sf-bag-summary" aria-label="Order summary">
            <div class="sf-summary-card">
              <h2 class="sf-summary-title">Order summary</h2>
              <dl class="sf-summary-rows">
                <div class="sf-summary-row">
                  <dt>Subtotal</dt>
                  <dd>{{ subtotalLabel }}</dd>
                </div>
                <div class="sf-summary-row">
                  <dt>Shipping</dt>
                  <dd>Calculated at checkout</dd>
                </div>
                <div class="sf-summary-row sf-summary-total">
                  <dt>Estimated total</dt>
                  <dd>{{ totalLabel }}</dd>
                </div>
              </dl>
              <button
                v-if="hasItemBlockingAdjustment"
                type="button"
                class="sf-checkout-cta"
                disabled
              >
                Update unavailable items to checkout
              </button>
              <a
                v-else
                :href="fashionStoreRoutePaths.checkout"
                data-fashion-store-route
                class="sf-checkout-cta"
              >
                Checkout
              </a>
              <p class="sf-summary-note">
                Final shipping, taxes, and currency are confirmed before secure payment.
              </p>
            </div>
          </aside>
        </div>

        <!-- Empty State -->
        <section v-else-if="cartStatus === 'ready'" class="sf-bag-empty">
          <h2>Your bag is empty.</h2>
          <p>Explore our latest pieces and add items to begin checkout.</p>
          <a
            :href="fashionStoreRoutePaths.collection"
            data-fashion-store-route
            class="sf-checkout-cta sf-empty-cta"
          >
            Explore collection
          </a>
        </section>
      </div>
    </main>
  </FashionStoreShell>
</template>

<style scoped>
.sf-bag-page {
  padding: 116px 0 96px;
}

.sf-bag-container {
  max-width: var(--sf-container-narrow, 1200px);
  margin: 0 auto;
  padding-inline: var(--sf-container-gutter, clamp(20px, 4vw, 48px));
}

.sf-bag-page-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 32px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--sf-border-hairline);
}

.sf-bag-page-title {
  margin: 0;
  font-size: clamp(1.75rem, 2.8vw, 2.25rem);
  font-weight: 500;
  letter-spacing: -0.025em;
}

.sf-bag-page-count {
  color: var(--sf-ink-muted);
  font-weight: 400;
}

.sf-continue {
  font-size: 0.875rem;
  color: var(--sf-ink-secondary);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.sf-bag-alert {
  margin: 0 0 24px;
  padding: 12px 16px;
  border: 1px solid rgba(180, 35, 24, 0.2);
  border-radius: var(--sf-radius-control);
  background: rgba(180, 35, 24, 0.04);
  color: var(--sf-state-danger);
  font-size: 0.875rem;
}

.sf-bag-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 370px);
  gap: clamp(28px, 4vw, 48px);
  align-items: start;
}

.sf-bag-adjustment-list {
  padding-left: 32px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sf-line-issue {
  margin: 6px 0 0;
  font-size: 0.8125rem;
  color: var(--sf-state-danger);
}

.sf-checkout-cta:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sf-line-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.sf-line-row {
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr);
  gap: 20px;
  padding: 24px 0;
  border-bottom: 1px solid var(--sf-border-hairline);
}

.sf-line-row.has-no-thumb {
  grid-template-columns: minmax(0, 1fr);
}

.sf-line-thumb {
  aspect-ratio: 3 / 4;
  border-radius: var(--sf-radius-media);
  overflow: hidden;
  background: var(--sf-bg-subtle);
}

.sf-line-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sf-line-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sf-line-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
}

.sf-line-name {
  font-size: 1rem;
  font-weight: 500;
  color: var(--sf-ink-primary);
  text-decoration: none;
}

.sf-line-total {
  font-size: 1rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.sf-line-variant,
.sf-line-unit {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--sf-ink-muted);
}

.sf-line-controls {
  margin-top: auto;
  padding-top: 12px;
  display: flex;
  align-items: center;
  gap: 18px;
}

.sf-qty-box {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
}

.sf-qty-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 1rem;
  line-height: 1;
  color: var(--sf-ink-primary);
  cursor: pointer;
}

.sf-qty-val {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 34px;
  font-size: 0.875rem;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.sf-remove-link {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--sf-ink-muted);
  font-size: 0.8125rem;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.sf-bag-summary {
  position: sticky;
  top: 108px;
}

.sf-summary-card {
  padding: 28px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-media);
  background: var(--sf-bg-subtle);
}

.sf-summary-title {
  margin: 0 0 20px;
  font-size: 1.125rem;
  font-weight: 500;
}

.sf-summary-rows {
  margin: 0 0 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sf-summary-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 0.9375rem;
}

.sf-summary-row dt {
  color: var(--sf-ink-secondary);
  font-weight: 400;
}

.sf-summary-row dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
  color: var(--sf-ink-primary);
}

.sf-summary-total {
  padding-top: 14px;
  border-top: 1px solid var(--sf-border-hairline);
  font-weight: 600;
}

.sf-summary-total dt {
  color: var(--sf-ink-primary);
  font-weight: 600;
}

.sf-checkout-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 50px;
  border: 0;
  border-radius: var(--sf-radius-control);
  background: var(--sf-action-primary-bg);
  color: var(--sf-action-primary-fg);
  font-size: 0.9375rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 160ms ease;
}

.sf-checkout-cta:hover {
  background: var(--sf-action-primary-hover);
  color: #ffffff;
}

.sf-summary-note {
  margin: 14px 0 0;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--sf-ink-muted);
}

.sf-bag-empty {
  padding: 72px 0;
  text-align: center;
}

.sf-bag-empty h2 {
  margin: 0 0 8px;
  font-size: 1.375rem;
  font-weight: 500;
}

.sf-bag-empty p {
  margin: 0 0 24px;
  color: var(--sf-ink-secondary);
}

.sf-empty-cta {
  width: auto;
  padding: 0 28px;
}

@media (max-width: 991.98px) {
  .sf-bag-page {
    padding: 96px 0 80px;
  }

  .sf-bag-grid {
    grid-template-columns: 1fr;
  }

  .sf-bag-summary {
    position: static;
  }
}
</style>
