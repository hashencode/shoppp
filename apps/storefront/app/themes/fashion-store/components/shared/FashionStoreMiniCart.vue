<script setup lang="ts">
import FashionStoreIcon from "./FashionStoreIcon.vue";
import { storefrontActionAdapterKey } from "../../../../theme-engine/actions";
import { storefrontCartStateKey, type StorefrontCart } from "../../../../theme-engine/cart-state";
import { storefrontCheckoutAdapterKey } from "../../../../theme-engine/checkout";
import {
  formatCommerceMoney as money,
  liveCommerceModeKey,
} from "../../../../theme-engine/runtime-commerce";
import { useFashionStorePreviewCart } from "../../composables/useFashionStorePreviewCart";
import { fashionStoreRoutePaths } from "../../page-contracts";

const properties = defineProps<{
  sourceAsset: (sourcePath: string) => string;
}>();

const cartOpen = ref(false);
const cartTrigger = ref<HTMLButtonElement>();
const cartNavBottom = ref(0);
const actionAdapter = inject(storefrontActionAdapterKey);
const checkoutAdapter = inject(storefrontCheckoutAdapterKey);
const liveCommerceMode = inject(liveCommerceModeKey, false);
const liveCart = inject(storefrontCartStateKey, readonly(ref<StorefrontCart | null>(null)));
const previewCart = useFashionStorePreviewCart(liveCommerceMode ? [] : undefined);
const liveCartCount = computed(
  () => liveCart.value?.lines.reduce((total, line) => total + line.quantity, 0) ?? 0,
);
const cartCount = computed(() =>
  liveCommerceMode ? liveCartCount.value : previewCart.count.value,
);
const lineIds = computed(() =>
  (liveCommerceMode ? (liveCart.value?.lines ?? []) : previewCart.lines.value).map(
    (line) => line.variantId,
  ),
);
const cartReadError = ref("");
const cartRemoveError = ref("");
const liveCartError = computed(() => cartRemoveError.value || cartReadError.value);
const liveCartNotice = ref("");
const liveCartBusy = ref(false);
let cartActivationPrepared = false;
let cartOpenBeforeActivation = false;
let touchActivation = false;

watch(cartOpen, (open, _, onCleanup) => {
  const nav = cartTrigger.value?.closest("nav");
  if (!open || !nav) return;

  const measureNav = () => {
    cartNavBottom.value = nav.getBoundingClientRect().bottom;
  };
  measureNav();
  const observer = new ResizeObserver(measureNav);
  observer.observe(nav, { box: "border-box" });
  window.addEventListener("scroll", measureNav, { passive: true });
  window.addEventListener("resize", measureNav);
  onCleanup(() => {
    observer.disconnect();
    window.removeEventListener("scroll", measureNav);
    window.removeEventListener("resize", measureNav);
  });
});

watch(liveCart, (cart) => {
  if (cart) cartReadError.value = "";
});

watch(lineIds, (remainingIds) => {
  const list = cartTrigger.value?.parentElement?.querySelector(".cart-item-list");
  const active = document.activeElement;
  if (!cartOpen.value || !(active instanceof HTMLButtonElement) || !list?.contains(active)) {
    return;
  }
  const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>("[data-remove-variant]"));
  const index = buttons.indexOf(active);
  const removedId = active.dataset.removeVariant;
  if (index < 0 || !removedId || remainingIds.includes(removedId)) return;

  // Move focus while the old row is still mounted.
  const remains = (button: HTMLButtonElement) =>
    remainingIds.some((id) => id === button.dataset.removeVariant);
  const next = buttons.slice(index + 1).find(remains);
  const previous = buttons.slice(0, index).reverse().find(remains);
  (next ?? previous ?? cartTrigger.value)?.focus();
});

function handleCartFocusOut(event: FocusEvent): void {
  const cart = event.currentTarget;
  if (!(cart instanceof HTMLElement)) return;
  if (!(event.relatedTarget instanceof Node) || !cart.contains(event.relatedTarget)) {
    cartOpen.value = false;
  }
}

function prepareCartToggle(event: KeyboardEvent | PointerEvent): void {
  if (event instanceof KeyboardEvent && event.key !== "Enter" && event.key !== " ") return;
  touchActivation = event instanceof PointerEvent && event.pointerType === "touch";
  cartOpenBeforeActivation = cartOpen.value;
  cartActivationPrepared = true;
}

function toggleCart(): void {
  cartOpen.value = cartActivationPrepared ? !cartOpenBeforeActivation : !cartOpen.value;
  cartActivationPrepared = false;
  if (!cartOpen.value) touchActivation = false;
}

function handleCartMouseLeave(): void {
  if (!touchActivation) cartOpen.value = false;
}

function closeCart(): void {
  cartOpen.value = false;
  cartActivationPrepared = false;
  touchActivation = false;
}

function handleCartEscape(event: KeyboardEvent): void {
  if (!cartOpen.value) return;
  event.stopPropagation();
  cartTrigger.value?.focus();
  closeCart();
}

async function removeLine(variantId: string): Promise<void> {
  if (!liveCommerceMode) {
    previewCart.remove(variantId);
    return;
  }
  if (!actionAdapter || liveCartBusy.value) return;
  liveCartBusy.value = true;
  cartRemoveError.value = "";
  try {
    await actionAdapter({
      context: "fashion-store.live-mini-cart.remove",
      kind: "cart.remove",
      variantId,
    });
  } catch {
    cartRemoveError.value =
      checkoutAdapter?.status().error ?? "The cart could not be updated. Try again.";
  } finally {
    liveCartBusy.value = false;
  }
}

onMounted(async () => {
  if (!liveCommerceMode || !checkoutAdapter) return;
  try {
    await checkoutAdapter.ensure();
    liveCartNotice.value = checkoutAdapter.status().notice ?? "";
  } catch {
    cartReadError.value =
      checkoutAdapter.status().error ?? "Your current cart is unavailable. Try again.";
  }
});

const sourceAsset = (sourcePath: string) => properties.sourceAsset(sourcePath);

defineExpose({ closeCart });
</script>

<template>
  <div class="header-cart-icon icon" :style="{ '--cart-nav-bottom': `${cartNavBottom}px` }">
    <div
      class="header-cart dropdown"
      :class="{ open: cartOpen }"
      :data-fashion-store-commerce-mode="liveCommerceMode ? 'live' : 'fixture'"
      @mouseenter="cartOpen = true"
      @mouseleave="handleCartMouseLeave"
      @focusout="handleCartFocusOut"
      @keydown.esc="handleCartEscape"
    >
      <button
        ref="cartTrigger"
        type="button"
        class="fashion-store-source-action sf-header-bag-trigger"
        aria-label="Open cart"
        :aria-expanded="cartOpen"
        @click="toggleCart"
        @keydown="prepareCartToggle"
        @pointerdown="prepareCartToggle"
      >
        <FashionStoreIcon name="header-shopping-bag" class="sf-header-bag-icon" />
        <span class="sf-header-bag-label">Bag</span>
        <span
          v-if="cartCount > 0"
          class="cart-count alt-font sf-header-bag-badge"
          >{{ cartCount }}</span
        >
      </button>
      <div v-if="liveCommerceMode" class="cart-item-list" aria-live="polite">
        <ul class="cart-items-scroll">
          <li v-if="liveCartError" class="cart-item" role="alert">{{ liveCartError }}</li>
          <li v-else-if="liveCartNotice" class="cart-item" role="status">
            {{ liveCartNotice }}
          </li>
          <li v-else-if="!liveCart" class="cart-item" role="status">Loading cart…</li>
          <li v-else-if="liveCart.lines.length === 0" class="cart-item" role="status">
            Your cart is empty.
          </li>
          <li
            v-for="line in liveCart?.lines ?? []"
            :key="line.variantId"
            class="cart-item align-items-center live-cart-line"
          >
            <button
              type="button"
              class="alt-font close fashion-store-source-action"
              :aria-label="`Remove ${line.productName} from cart`"
              :aria-disabled="liveCartBusy || undefined"
              :data-remove-variant="line.variantId"
              @click="removeLine(line.variantId)"
            >
              ×
            </button>
            <div class="product-detail fw-600">
              <span>{{ line.productName }}</span>
              <span class="item-ammount fw-400">
                {{ line.quantity }} × {{ money(line.unitPrice.amount, liveCart!.currency) }}
              </span>
            </div>
          </li>
        </ul>
        <div v-if="liveCart" class="cart-total">
          <div class="fs-18 alt-font mb-15px">
            <span class="w-50 fw-500 text-start">Subtotal:</span>
            <span class="w-50 text-end fw-700">{{
              money(liveCart.totals.subtotal, liveCart.currency)
            }}</span>
          </div>
          <div class="cart-actions">
            <NuxtLink
              :to="fashionStoreRoutePaths.cart"
              data-fashion-store-route
              class="btn btn-large btn-transparent-light-gray border-color-extra-medium-gray"
              >View cart</NuxtLink
            >
            <NuxtLink
              v-if="liveCart.canCheckout"
              :to="fashionStoreRoutePaths.checkout"
              data-fashion-store-route
              class="btn btn-large btn-dark-gray btn-box-shadow"
              >Checkout</NuxtLink
            >
          </div>
        </div>
      </div>
      <div v-else class="cart-item-list" aria-live="polite">
        <ul class="cart-items-scroll">
          <li v-if="previewCart.lines.value.length === 0" class="cart-item" role="status">
            Your cart is empty.
          </li>
          <template v-else>
            <li
              v-for="line in previewCart.lines.value"
              :key="line.variantId"
              class="cart-item align-items-center"
            >
              <button
                type="button"
                class="alt-font close fashion-store-source-action"
                :aria-label="`Remove ${line.name} from cart`"
                :data-remove-variant="line.variantId"
                @click="removeLine(line.variantId)"
              >
                ×
              </button>
              <div v-if="line.sourceImage" class="product-image">
                <NuxtLink :to="fashionStoreRoutePaths.product" data-fashion-store-route
                  ><img class="cart-thumb" :alt="line.name" :src="sourceAsset(line.sourceImage)"
                /></NuxtLink>
              </div>
              <div class="product-detail fw-600">
                <NuxtLink :to="fashionStoreRoutePaths.product" data-fashion-store-route>{{
                  line.name
                }}</NuxtLink>
                <span class="item-ammount fw-400">{{ line.quantity }} × {{ line.price }}</span>
              </div>
            </li>
          </template>
        </ul>
        <div v-if="previewCart.lines.value.length" class="cart-total">
          <div class="fs-18 alt-font mb-15px">
            <span class="w-50 fw-500 text-start">Subtotal:</span
            ><span class="w-50 text-end fw-700">{{
              money(Math.round(previewCart.subtotal.value * 100), "USD")
            }}</span>
          </div>
          <div class="cart-actions">
            <NuxtLink
              :to="fashionStoreRoutePaths.cart"
              data-fashion-store-route
              class="btn btn-large btn-transparent-light-gray border-color-extra-medium-gray"
              >View cart</NuxtLink
            >
            <NuxtLink
              :to="fashionStoreRoutePaths.checkout"
              data-fashion-store-route
              class="btn btn-large btn-dark-gray btn-box-shadow"
              >Checkout</NuxtLink
            >
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fashion-store-source-action {
  appearance: none;
  background: transparent;
  border: 0;
  color: inherit;
  font: inherit;
  padding: 0;
}

.header-cart > .fashion-store-source-action {
  display: inline-grid;
  grid-template-columns: 1em minmax(24px, auto);
  align-items: center;
  min-height: 32px;
  padding-inline-start: 14px;
  color: var(--dark-gray);
  font-size: 17px;
  vertical-align: middle;
}

.header-cart > .fashion-store-source-action > .cart-count {
  position: static;
  display: grid;
  place-items: center;
  justify-self: start;
  width: auto;
  min-width: 17px;
  height: 17px;
  margin-inline-start: -6px;
  padding-inline: 3px;
  border-radius: 20px;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  transform: translateY(-7px);
}

@media (max-width: 991px) {
  .header-cart > .fashion-store-source-action {
    min-height: 44px;
    padding-inline-start: 10px;
  }
}

.header-cart-icon .header-cart.open .cart-item-list {
  display: flex;
  flex-direction: column;
  width: 440px;
  max-height: max(0px, calc(100dvh - var(--cart-nav-bottom)));
  padding: 8px 24px 20px;
  line-height: 1.5;
}

.cart-items-scroll {
  min-height: 0;
  padding: 0;
  margin: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  list-style: none;
}

.header-cart-icon .header-cart .cart-item-list .cart-total {
  flex-shrink: 0;
  padding-block-start: 14px;
  border-block-start: 1px solid var(--extra-medium-gray);
}

.cart-actions {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 10px;
}

.header-cart-icon .header-cart .cart-item-list .cart-actions .btn.btn-large {
  display: grid;
  place-items: center;
  min-height: 44px;
  margin: 0;
  padding: 8px 10px;
}

@media (max-width: 991px), (max-width: 1199px) and (max-height: 540px) {
  :global(html:has([data-fashion-store-header] .header-cart.open .cart-item-list)) {
    overflow-y: hidden;
  }

  .header-cart-icon.icon,
  .header-cart-icon .header-cart {
    position: static;
  }

  .header-cart-icon .header-cart.open .cart-item-list {
    inset-inline: 0;
    width: auto;
    min-width: 0;
    height: max(0px, calc(100dvh - var(--cart-nav-bottom)));
    padding: 4px max(16px, env(safe-area-inset-right))
      max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
    border-radius: 0;
  }

  .cart-items-scroll {
    flex: 1;
  }
}

.header-cart-icon .header-cart .cart-item-list .cart-item .product-detail {
  flex: 1;
  min-width: 0;
  padding-inline-end: 40px;
  color: var(--dark-gray);
  overflow-wrap: anywhere;
}

.header-cart-icon .header-cart .cart-item-list .live-cart-line .product-detail {
  padding-inline-start: 0;
}

.live-cart-line .product-detail > span {
  display: block;
}

.cart-item .fashion-store-source-action.close {
  min-width: 32px;
  min-height: 32px;
  line-height: 32px;
}
</style>
