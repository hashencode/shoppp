<script setup lang="ts">
import { storefrontActionAdapterKey } from "../../../../theme-engine/actions";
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
import { useFashionStorePreviewCart } from "../../composables/useFashionStorePreviewCart";
import { fashionStoreRoutePaths } from "../../page-contracts";
import FashionStoreIcon from "../shared/FashionStoreIcon.vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    sourceAsset: (sourcePath: string) => string;
    freeShippingThresholdCents?: number;
  }>(),
  {
    freeShippingThresholdCents: 15000,
  },
);

const emit = defineEmits<{
  close: [];
}>();

const actionAdapter = inject(storefrontActionAdapterKey, null);
const checkoutAdapter = inject(storefrontCheckoutAdapterKey, null);
const liveCommerceMode = inject(liveCommerceModeKey, false);
const liveCart = inject(storefrontCartStateKey, readonly(ref<StorefrontCart | null>(null)));
const releasedProducts = inject(releasedCartProductsKey, null);
const previewCart = useFashionStorePreviewCart(liveCommerceMode ? [] : undefined);

const drawerRef = ref<HTMLElement | null>(null);
const closeButtonRef = ref<HTMLButtonElement | null>(null);
const busyVariantId = ref<string | null>(null);
const mutationError = ref("");

interface BagDrawerItem {
  variantId: string;
  name: string;
  variantLabel: string;
  priceLabel: string;
  quantity: number;
  image?: string;
  href?: string;
}

const items = computed<BagDrawerItem[]>(() => {
  if (liveCommerceMode) {
    return (liveCart.value?.lines ?? []).map((line) => {
      const released = releasedProducts?.value.get(line.variantId);
      return {
        variantId: line.variantId,
        name: line.productName,
        variantLabel: released?.options || line.variantName,
        priceLabel: money(line.lineTotal.amount, line.lineTotal.currency),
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
    priceLabel: line.total,
    quantity: line.quantity,
    image: line.sourceImage
      ? line.sourceImage.startsWith("/") || line.sourceImage.startsWith("http")
        ? line.sourceImage
        : props.sourceAsset(line.sourceImage)
      : undefined,
    href: fashionStoreRoutePaths.product,
  }));
});

const itemCount = computed(() => items.value.reduce((acc, item) => acc + item.quantity, 0));

const currency = computed(() => liveCart.value?.currency ?? "USD");

const subtotalCents = computed(() => {
  if (liveCommerceMode) return liveCart.value?.totals.subtotal ?? 0;
  return Math.round(previewCart.subtotal.value * 100);
});

const subtotalLabel = computed(() =>
  liveCommerceMode
    ? money(liveCart.value?.totals.subtotal ?? 0, currency.value)
    : money(Math.round(previewCart.subtotal.value * 100), currency.value),
);

const remainingForFreeShipping = computed(() =>
  Math.max(0, props.freeShippingThresholdCents - subtotalCents.value),
);

const freeShippingProgress = computed(() =>
  Math.min(100, Math.round((subtotalCents.value / Math.max(1, props.freeShippingThresholdCents)) * 100)),
);

watch(
  () => props.open,
  async (isOpen) => {
    if (!import.meta.client) return;
    document.body.style.overflow = isOpen ? "hidden" : "";
    if (isOpen) {
      mutationError.value = "";
      await nextTick();
      closeButtonRef.value?.focus();
    }
  },
);

onBeforeUnmount(() => {
  if (import.meta.client) document.body.style.overflow = "";
});

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.stopPropagation();
    emit("close");
  }
}

async function updateQuantity(variantId: string, nextQty: number): Promise<void> {
  if (busyVariantId.value) return;
  mutationError.value = "";
  if (nextQty <= 0) {
    await removeLine(variantId);
    return;
  }
  if (!liveCommerceMode) {
    previewCart.update(variantId, nextQty);
    return;
  }
  if (!actionAdapter) return;
  busyVariantId.value = variantId;
  try {
    await actionAdapter({
      context: "storefront.bag-drawer.update",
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
  if (!liveCommerceMode) {
    previewCart.remove(variantId);
    return;
  }
  if (!actionAdapter) return;
  busyVariantId.value = variantId;
  try {
    await actionAdapter({
      context: "storefront.bag-drawer.remove",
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
  <Teleport to="body">
    <Transition name="sf-drawer-fade">
      <div
        v-if="open"
        data-sf-redesign="v2"
        class="sf-bag-backdrop"
        @click.self="emit('close')"
        @keydown="handleKeydown"
      >
        <aside
          ref="drawerRef"
          class="sf-bag-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping bag"
          data-sf-bag-drawer
        >
          <header class="sf-bag-header">
            <h2 class="sf-bag-title">
              Bag <span class="sf-bag-count">({{ itemCount }})</span>
            </h2>
            <button
              ref="closeButtonRef"
              type="button"
              class="sf-bag-close"
              aria-label="Close bag"
              @click="emit('close')"
            >
              <FashionStoreIcon name="x" />
            </button>
          </header>

          <div v-if="items.length" class="sf-bag-shipping-bar">
            <p class="sf-bag-shipping-copy">
              <template v-if="remainingForFreeShipping === 0">
                Complimentary standard shipping unlocked.
              </template>
              <template v-else>
                Add {{ money(remainingForFreeShipping, currency) }} more for complimentary shipping.
              </template>
            </p>
            <div class="sf-bag-progress-track" aria-hidden="true">
              <div class="sf-bag-progress-fill" :style="{ width: `${freeShippingProgress}%` }" />
            </div>
          </div>

          <p v-if="mutationError" class="sf-bag-error" role="alert">
            {{ mutationError }}
          </p>

          <div class="sf-bag-body">
            <ul v-if="items.length" class="sf-bag-list">
              <li
                v-for="item in items"
                :key="item.variantId"
                class="sf-bag-item"
                :class="{ 'has-no-thumb': !item.image }"
              >
                <a
                  v-if="item.image"
                  :href="item.href ?? fashionStoreRoutePaths.product"
                  class="sf-bag-thumb"
                  @click="emit('close')"
                >
                  <img :src="item.image" :alt="item.name" loading="lazy" />
                </a>
                <div class="sf-bag-item-meta">
                  <div class="sf-bag-item-top">
                    <a
                      :href="item.href ?? fashionStoreRoutePaths.product"
                      class="sf-bag-item-name"
                      @click="emit('close')"
                    >
                      {{ item.name }}
                    </a>
                    <span class="sf-bag-item-price">{{ item.priceLabel }}</span>
                  </div>
                  <p v-if="item.variantLabel" class="sf-bag-item-variant">
                    {{ item.variantLabel }}
                  </p>
                  <div class="sf-bag-item-actions">
                    <div class="sf-bag-stepper" role="group" :aria-label="`Quantity for ${item.name}`">
                      <button
                        type="button"
                        class="sf-bag-step-btn"
                        :disabled="busyVariantId === item.variantId"
                        :aria-label="`Decrease ${item.name} quantity`"
                        @click="updateQuantity(item.variantId, item.quantity - 1)"
                      >
                        −
                      </button>
                      <span class="sf-bag-qty">{{ item.quantity }}</span>
                      <button
                        type="button"
                        class="sf-bag-step-btn"
                        :disabled="busyVariantId === item.variantId"
                        :aria-label="`Increase ${item.name} quantity`"
                        @click="updateQuantity(item.variantId, item.quantity + 1)"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      class="sf-bag-remove"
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

            <div v-else class="sf-bag-empty">
              <p class="sf-bag-empty-title">Your bag is empty.</p>
              <p class="sf-bag-empty-copy">
                Items added to your bag will appear here for quick review and checkout.
              </p>
              <button type="button" class="sf-bag-secondary-btn" @click="emit('close')">
                Continue shopping
              </button>
            </div>
          </div>

          <footer v-if="items.length" class="sf-bag-footer">
            <div class="sf-bag-subtotal-row">
              <span>Subtotal</span>
              <span class="sf-bag-subtotal-val">{{ subtotalLabel }}</span>
            </div>
            <p class="sf-bag-tax-note">Shipping and taxes calculated at checkout.</p>
            <div class="sf-bag-cta-group">
              <a
                :href="fashionStoreRoutePaths.checkout"
                data-fashion-store-route
                class="sf-bag-primary-btn"
                @click="emit('close')"
              >
                Checkout
              </a>
              <a
                :href="fashionStoreRoutePaths.cart"
                data-fashion-store-route
                class="sf-bag-secondary-btn"
                @click="emit('close')"
              >
                View bag
              </a>
            </div>
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sf-bag-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  justify-content: flex-end;
  background: rgba(17, 17, 17, 0.38);
}

.sf-bag-drawer {
  width: min(100vw, 430px);
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--sf-bg-elevated, #ffffff);
  color: var(--sf-ink-primary, #111111);
  box-shadow: var(--sf-shadow-overlay, 0 12px 32px rgba(17, 17, 17, 0.12));
}

.sf-bag-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid var(--sf-border-hairline, rgba(17, 17, 17, 0.1));
}

.sf-bag-title {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 500;
  letter-spacing: -0.01em;
}

.sf-bag-count {
  color: var(--sf-ink-muted, #767676);
  font-weight: 400;
}

.sf-bag-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: var(--sf-radius-control, 6px);
  background: transparent;
  color: var(--sf-ink-primary, #111111);
  cursor: pointer;
}

.sf-bag-close:hover {
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-bag-shipping-bar {
  padding: 12px 24px 16px;
  border-bottom: 1px solid var(--sf-border-hairline, rgba(17, 17, 17, 0.1));
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-bag-shipping-copy {
  margin: 0 0 8px;
  font-size: 0.8125rem;
  color: var(--sf-ink-secondary, #525252);
}

.sf-bag-progress-track {
  height: 3px;
  border-radius: 999px;
  background: rgba(17, 17, 17, 0.12);
  overflow: hidden;
}

.sf-bag-progress-fill {
  height: 100%;
  background: var(--sf-ink-primary, #111111);
  transition: width 260ms var(--sf-ease-drawer, cubic-bezier(0.32, 0.72, 0, 1));
}

.sf-bag-error {
  margin: 12px 24px 0;
  padding: 10px 12px;
  border-radius: var(--sf-radius-control, 6px);
  background: rgba(180, 35, 24, 0.08);
  color: var(--sf-state-danger, #b42318);
  font-size: 0.8125rem;
}

.sf-bag-body {
  flex: 1;
  overflow-y: auto;
  padding: 0 24px;
}

.sf-bag-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.sf-bag-item {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr);
  gap: 16px;
  padding: 20px 0;
  border-bottom: 1px solid var(--sf-border-hairline, rgba(17, 17, 17, 0.1));
}

.sf-bag-item.has-no-thumb {
  grid-template-columns: minmax(0, 1fr);
}

.sf-bag-thumb {
  display: block;
  aspect-ratio: 3 / 4;
  border-radius: var(--sf-radius-media, 8px);
  overflow: hidden;
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-bag-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sf-bag-item-meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sf-bag-item-top {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
}

.sf-bag-item-name {
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--sf-ink-primary, #111111);
  text-decoration: none;
  line-height: 1.35;
}

.sf-bag-item-price {
  font-size: 0.9375rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.sf-bag-item-variant {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--sf-ink-muted, #767676);
}

.sf-bag-item-actions {
  margin-top: auto;
  padding-top: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sf-bag-stepper {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--sf-border-hairline, rgba(17, 17, 17, 0.14));
  border-radius: var(--sf-radius-control, 6px);
}

.sf-bag-step-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--sf-ink-primary, #111111);
  cursor: pointer;
  font-size: 1rem;
  line-height: 1;
}

.sf-bag-qty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 32px;
  font-size: 0.8125rem;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.sf-bag-remove {
  border: 0;
  padding: 4px 0;
  background: transparent;
  color: var(--sf-ink-muted, #767676);
  font-size: 0.8125rem;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.sf-bag-remove:hover {
  color: var(--sf-ink-primary, #111111);
}

.sf-bag-empty {
  padding: 64px 0;
  text-align: center;
}

.sf-bag-empty-title {
  margin: 0 0 8px;
  font-size: 1rem;
  font-weight: 500;
}

.sf-bag-empty-copy {
  margin: 0 0 24px;
  font-size: 0.875rem;
  color: var(--sf-ink-secondary, #525252);
}

.sf-bag-footer {
  padding: 20px 24px 24px;
  border-top: 1px solid var(--sf-border-hairline, rgba(17, 17, 17, 0.1));
  background: var(--sf-bg-elevated, #ffffff);
}

.sf-bag-subtotal-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 0.9375rem;
  font-weight: 500;
}

.sf-bag-subtotal-val {
  font-size: 1.0625rem;
  font-variant-numeric: tabular-nums;
}

.sf-bag-tax-note {
  margin: 4px 0 16px;
  font-size: 0.8125rem;
  color: var(--sf-ink-muted, #767676);
}

.sf-bag-cta-group {
  display: grid;
  gap: 10px;
}

.sf-bag-primary-btn,
.sf-bag-secondary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 48px;
  border-radius: var(--sf-radius-control, 6px);
  font-size: 0.9375rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 150ms var(--sf-ease-micro, ease);
}

.sf-bag-primary-btn {
  border: 0;
  background: var(--sf-action-primary-bg, #111111);
  color: var(--sf-action-primary-fg, #ffffff);
}

.sf-bag-primary-btn:hover {
  background: var(--sf-action-primary-hover, #2b2b2b);
  color: var(--sf-action-primary-fg, #ffffff);
}

.sf-bag-secondary-btn {
  border: 1px solid var(--sf-border-strong, rgba(17, 17, 17, 0.28));
  background: transparent;
  color: var(--sf-ink-primary, #111111);
}

.sf-bag-secondary-btn:hover {
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-drawer-fade-enter-active,
.sf-drawer-fade-leave-active {
  transition: opacity 220ms ease;
}

.sf-drawer-fade-enter-active .sf-bag-drawer,
.sf-drawer-fade-leave-active .sf-bag-drawer {
  will-change: transform;
  transition: transform 260ms ease;
}

.sf-drawer-fade-enter-from,
.sf-drawer-fade-leave-to {
  opacity: 0;
}

.sf-drawer-fade-enter-from .sf-bag-drawer,
.sf-drawer-fade-leave-to .sf-bag-drawer {
  transform: translate3d(100%, 0, 0);
}
</style>
