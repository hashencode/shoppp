<script setup lang="ts">
import "./storefront-tokens.css";
import CheckoutAddress from "~/features/checkout/address.vue";
import TurnstileChallenge from "~/features/checkout/TurnstileChallenge.vue";
import { shouldRotateCheckoutIdempotencyKey } from "~/features/checkout/session";
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import {
  releasedCartProductsKey,
  storefrontCartStateKey,
  type StorefrontCart,
} from "../../../../theme-engine/cart-state";
import {
  storefrontCheckoutAdapterKey,
  type StorefrontShippingQuoteRequest,
} from "../../../../theme-engine/checkout";
import {
  formatCommerceMoney as money,
  liveCommerceModeKey,
} from "../../../../theme-engine/runtime-commerce";
import type { PresentationViewModel } from "../../../../theme-engine/view-models";
import type { FashionStoreLegacyCheckoutData } from "../../contracts/checkout";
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
const checkoutAdapter = inject(storefrontCheckoutAdapterKey, null);

const initialFixtureData =
  properties.viewModel.kind === "theme-section"
    ? (properties.viewModel.data as unknown as FashionStoreLegacyCheckoutData)
    : undefined;

const previewCart = useFashionStorePreviewCart();

const availableCountries = computed<readonly { code: string; label: string }[]>(() => {
  const countries =
    properties.viewModel.kind === "checkout" ? properties.viewModel.shippingCountries : undefined;
  return countries && countries.length > 0 ? countries : [{ code: "US", label: "United States" }];
});

const email = ref("");
const address = reactive<StorefrontShippingQuoteRequest["shippingAddress"]>({
  city: "",
  countryCode: availableCountries.value[0]?.code ?? "US",
  line1: "",
  name: "",
  postalCode: "",
  region: "",
});
const selectedMethod = ref<string>(initialFixtureData?.shipping[0]?.id ?? "");
const termsAccepted = ref(false);
const turnstileToken = ref("");
const turnstileRenderKey = ref(0);
const turnstileRequired = ref(false);
const turnstileSiteKey = ref("");
const cartLoading = ref(liveMode);
const cartLoadError = ref("");
const securityReady = ref(!liveMode);
const securityError = ref("");
const shippingBusy = ref(false);
const shippingError = ref("");
const quotedAddressFingerprint = ref("");
const submitting = ref(false);
const submitError = ref("");
const previewSubmitted = ref(false);
const mobileSummaryOpen = ref(false);
const itemCount = computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0));
let pendingCheckoutFingerprint = "";
let pendingCheckoutKey = "";
let shippingTimer: ReturnType<typeof setTimeout> | undefined;
let shippingSequence = 0;

function sourceAsset(sourcePath: string): string {
  return properties.resolveAsset(fashionStoreAssetId(sourcePath));
}

const lines = computed(() => {
  if (liveMode) {
    return (ownerCart.value?.lines ?? []).map((line) => {
      const released = releasedProducts?.value.get(line.variantId);
      return {
        id: line.variantId,
        name: line.productName,
        options: released?.options || line.variantName,
        quantity: line.quantity,
        total: money(line.lineTotal.amount, line.lineTotal.currency),
        image: released?.image,
      };
    });
  }
  if (previewCart.lines.value.length > 0) {
    return previewCart.lines.value.map((line) => ({
      id: line.variantId,
      name: line.name,
      options: line.color ? `Color: ${line.color}` : "",
      quantity: line.quantity,
      total: line.total,
      image: line.sourceImage
        ? line.sourceImage.startsWith("/") || line.sourceImage.startsWith("http")
          ? line.sourceImage
          : sourceAsset(line.sourceImage)
        : undefined,
    }));
  }
  return (initialFixtureData?.lines ?? []).map((line) => ({
    id: line.variantId,
    name: line.name,
    options: line.color ? `Color: ${line.color}` : "",
    quantity: line.quantity,
    total: line.total,
    image: undefined,
  }));
});

const currency = computed(() => ownerCart.value?.currency ?? "USD");
const subtotalLabel = computed(() => {
  if (liveMode) {
    return money(ownerCart.value?.totals.subtotal ?? 0, currency.value);
  }
  if (previewCart.lines.value.length > 0) {
    return money(Math.round(previewCart.subtotal.value * 100), currency.value);
  }
  return initialFixtureData?.totals.subtotal ?? "$0.00";
});
const totalLabel = computed(() => {
  if (liveMode) {
    return money(ownerCart.value?.totals.grandTotal ?? 0, currency.value);
  }
  if (previewCart.lines.value.length > 0) {
    return subtotalLabel.value;
  }
  return initialFixtureData?.totals.total ?? subtotalLabel.value;
});

const shippingMethods = computed(() =>
  liveMode
    ? (ownerCart.value?.shippingMethods ?? []).map((method) => ({
        id: method.id,
        label: method.name,
        price: money(method.amount, method.currency),
      }))
    : (initialFixtureData?.shipping ?? []).map((method) => ({
        id: method.id,
        label: method.label,
        price: method.amount,
      })),
);

const shippingLabel = computed(() => {
  if (!liveMode || !ownerCart.value) return null;
  const methodId = selectedMethod.value || ownerCart.value.selectedShippingMethodId;
  const method = ownerCart.value.shippingMethods.find((item) => item.id === methodId);
  if (!method) return null;
  return money(method.amount, method.currency);
});
const taxLabel = computed(() => {
  if (!liveMode) return null;
  const total = ownerCart.value?.totals.taxTotal ?? 0;
  return total > 0 ? money(total, currency.value) : null;
});
const checkoutRuntimeStatus = computed<"loading" | "ready" | "error">(() => {
  if (!liveMode) return "ready";
  if (cartLoadError.value || securityError.value) return "error";
  if (cartLoading.value || !securityReady.value) return "loading";
  return "ready";
});
const shippingAddressComplete = computed(() =>
  Boolean(
    address.name.trim() &&
      address.line1.trim() &&
      address.city.trim() &&
      availableCountries.value.some((country) => country.code === address.countryCode) &&
      (!["US", "CA"].includes(address.countryCode) || address.region?.trim()) &&
      address.postalCode.trim(),
  ),
);
const shippingAddressFingerprint = computed(() => JSON.stringify(address));
const cartAdjustments = computed(() => (liveMode ? (ownerCart.value?.adjustments ?? []) : []));
const hasCurrentShippingQuote = computed(
  () =>
    !liveMode ||
    (Boolean(selectedMethod.value) &&
      !shippingError.value &&
      quotedAddressFingerprint.value === shippingAddressFingerprint.value),
);
const canSubmitLive = computed(
  () =>
    !submitting.value &&
    !shippingBusy.value &&
    !cartLoading.value &&
    !cartLoadError.value &&
    securityReady.value &&
    !securityError.value &&
    Boolean(ownerCart.value?.canCheckout) &&
    lines.value.length > 0 &&
    shippingAddressComplete.value &&
    hasCurrentShippingQuote.value &&
    termsAccepted.value &&
    (!turnstileRequired.value || Boolean(turnstileToken.value)),
);

async function initializeCheckout(): Promise<void> {
  if (!liveMode || !checkoutAdapter) return;
  cartLoading.value = true;
  cartLoadError.value = "";
  shippingError.value = "";
  quotedAddressFingerprint.value = "";
  securityReady.value = false;
  securityError.value = "";
  try {
    const cart = await checkoutAdapter.ensure();
    if (cart?.shippingAddress) {
      Object.assign(address, cart.shippingAddress);
    }
    const countryAllowed = availableCountries.value.some(
      (country) => country.code === address.countryCode,
    );
    if (!countryAllowed) {
      address.countryCode = availableCountries.value[0]?.code ?? "US";
    }
    const hasDestinationIssue = (cart?.adjustments ?? []).some(
      (item) => item.code === "destination_changed",
    );
    if (countryAllowed && !hasDestinationIssue && cart?.selectedShippingMethodId) {
      selectedMethod.value = cart.selectedShippingMethodId;
      if (cart.shippingAddress && JSON.stringify(cart.shippingAddress) === shippingAddressFingerprint.value) {
        quotedAddressFingerprint.value = shippingAddressFingerprint.value;
      }
    } else {
      selectedMethod.value = "";
    }
  } catch {
    cartLoadError.value =
      checkoutAdapter.status().error ?? "Could not load your bag. Please try again.";
  } finally {
    cartLoading.value = false;
  }
  try {
    const config = await checkoutAdapter.configuration();
    turnstileRequired.value = config.turnstile.required;
    turnstileSiteKey.value = config.turnstile.siteKey ?? "";
    if (turnstileRequired.value && !turnstileSiteKey.value) {
      securityError.value = "Checkout verification is temporarily unavailable.";
    } else {
      securityReady.value = true;
    }
  } catch {
    securityError.value = "Checkout verification could not be loaded. Reload and try again.";
  }
}

onMounted(() => {
  void initializeCheckout();
});

onBeforeUnmount(() => {
  if (shippingTimer) {
    clearTimeout(shippingTimer);
    shippingTimer = undefined;
  }
});

async function refreshShipping(methodId?: string): Promise<void> {
  if (!liveMode || !checkoutAdapter || !shippingAddressComplete.value) return;
  if (shippingTimer) {
    clearTimeout(shippingTimer);
    shippingTimer = undefined;
  }
  const sequence = ++shippingSequence;
  const addressSnapshot = shippingAddressFingerprint.value;
  shippingBusy.value = true;
  shippingError.value = "";
  submitError.value = "";
  try {
    const quote = await checkoutAdapter.shipping({
      shippingAddress: { ...address },
      ...(methodId ? { shippingMethodId: methodId } : {}),
    });
    if (sequence !== shippingSequence) return;
    selectedMethod.value = quote.selectedShippingMethodId ?? quote.shippingMethods[0]?.id ?? "";
    if (selectedMethod.value) {
      quotedAddressFingerprint.value = addressSnapshot;
    } else {
      quotedAddressFingerprint.value = "";
      shippingError.value = "No shipping method is available for this address.";
    }
  } catch {
    if (sequence !== shippingSequence) return;
    selectedMethod.value = "";
    quotedAddressFingerprint.value = "";
    shippingError.value =
      checkoutAdapter.status().error ??
      "Could not refresh shipping options. Check your delivery address.";
  } finally {
    if (sequence === shippingSequence) {
      shippingBusy.value = false;
    }
  }
}

watch([shippingAddressFingerprint, checkoutRuntimeStatus, () => lines.value.length], () => {
  if (!liveMode) return;
  if (shippingTimer) {
    clearTimeout(shippingTimer);
    shippingTimer = undefined;
  }
  if (quotedAddressFingerprint.value !== shippingAddressFingerprint.value) {
    selectedMethod.value = "";
    shippingError.value = "";
    quotedAddressFingerprint.value = "";
  }
  if (
    checkoutRuntimeStatus.value !== "ready" ||
    lines.value.length === 0 ||
    !shippingAddressComplete.value
  ) {
    return;
  }
  const savedAddress = ownerCart.value?.shippingAddress;
  const hasDestinationIssue = (ownerCart.value?.adjustments ?? []).some(
    (item) => item.code === "destination_changed",
  );
  if (
    savedAddress &&
    !hasDestinationIssue &&
    JSON.stringify(savedAddress) === shippingAddressFingerprint.value &&
    ownerCart.value?.selectedShippingMethodId
  ) {
    selectedMethod.value = ownerCart.value.selectedShippingMethodId;
    quotedAddressFingerprint.value = shippingAddressFingerprint.value;
    return;
  }
  shippingTimer = setTimeout(() => {
    shippingTimer = undefined;
    void refreshShipping();
  }, 250);
});

async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  submitError.value = "";
  if (!termsAccepted.value) {
    submitError.value = "Please accept the terms and privacy policy to continue.";
    return;
  }
  if (!liveMode) {
    previewSubmitted.value = true;
    return;
  }
  if (!checkoutAdapter || cartLoading.value || !ownerCart.value) {
    submitError.value =
      cartLoadError.value || "Your bag is still loading. Please try again in a moment.";
    return;
  }
  if (!selectedMethod.value || !hasCurrentShippingQuote.value) {
    submitError.value =
      shippingError.value || "Confirm your delivery address and shipping method before payment.";
    return;
  }
  if (!securityReady.value || securityError.value) {
    submitError.value = securityError.value || "Checkout verification is not ready yet.";
    return;
  }
  if (turnstileRequired.value && !turnstileToken.value) {
    submitError.value = "Complete the verification check before continuing.";
    return;
  }
  const fingerprint = JSON.stringify({
    address,
    cartId: ownerCart.value.id,
    currency: ownerCart.value.currency,
    email: email.value,
    selectedMethod: selectedMethod.value,
  });
  if (fingerprint !== pendingCheckoutFingerprint || !pendingCheckoutKey) {
    pendingCheckoutFingerprint = fingerprint;
    pendingCheckoutKey = `checkout-${crypto.randomUUID()}`;
  }
  submitting.value = true;
  try {
    const session = await checkoutAdapter.begin(
      {
        acceptTerms: true,
        cartId: ownerCart.value.id,
        countryCode: address.countryCode,
        currency: ownerCart.value.currency,
        email: email.value,
        idempotencyKey: pendingCheckoutKey,
        shippingAddress: address,
        shippingMethodId: selectedMethod.value,
      },
      turnstileToken.value || undefined,
    );
    pendingCheckoutFingerprint = "";
    pendingCheckoutKey = "";
    checkoutAdapter.complete(session);
  } catch (cause) {
    if (shouldRotateCheckoutIdempotencyKey(cause)) {
      pendingCheckoutFingerprint = "";
      pendingCheckoutKey = "";
    }
    submitError.value =
      checkoutAdapter.status().error ?? "Checkout could not be started. Please try again.";
    turnstileToken.value = "";
    turnstileRenderKey.value += 1;
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <FashionStoreShell :resolve-asset="resolveAsset" :show-sticky-socials="false">
    <main
      id="fashion-store-main"
      data-sf-redesign="v2"
      data-sf-checkout-v2
      :data-runtime-status="checkoutRuntimeStatus"
      class="sf-checkout"
    >
      <div class="sf-checkout-container">
        <header class="sf-checkout-head">
          <a :href="fashionStoreRoutePaths.cart" data-fashion-store-route class="sf-back-link">
            ← Return to bag
          </a>
          <h1 class="sf-checkout-title">Checkout</h1>
          <p class="sf-checkout-sub">
            Final availability, shipping, and total are confirmed before secure payment.
          </p>
        </header>

        <div class="sf-checkout-grid">
          <!-- Left: Calm 3-Step Form -->
          <form class="sf-checkout-form" @submit.prevent="handleSubmit">
            <section class="sf-form-card">
              <h2 class="sf-step-title">1. Contact</h2>
              <label class="sf-field">
                <span>Email address</span>
                <input
                  v-model="email"
                  type="email"
                  required
                  autocomplete="email"
                  placeholder="you@example.com"
                />
              </label>
            </section>

            <section class="sf-form-card">
              <h2 class="sf-step-title">2. Delivery address</h2>
              <CheckoutAddress v-model="address" :countries="availableCountries" />
                <button
                  v-if="liveMode"
                  type="button"
                  class="sf-refresh-shipping"
                  :disabled="shippingBusy || !shippingAddressComplete"
                  @click="refreshShipping()"
                >
                  {{ shippingBusy ? "Updating delivery options…" : "Update delivery options" }}
                </button>
              <p v-if="shippingError" class="sf-error-msg" role="alert">{{ shippingError }}</p>
            </section>

            <section v-if="shippingMethods.length && !shippingError" class="sf-form-card">
              <h2 class="sf-step-title">3. Shipping method</h2>
              <div class="sf-shipping-options" role="radiogroup" aria-label="Shipping method">
                <label
                  v-for="method in shippingMethods"
                  :key="method.id"
                  class="sf-shipping-option"
                  :class="{ 'is-selected': selectedMethod === method.id }"
                >
                  <input
                    v-model="selectedMethod"
                    type="radio"
                    name="shipping-method"
                    :value="method.id"
                    @change="refreshShipping(method.id)"
                  />
                  <span class="sf-shipping-label">{{ method.label }}</span>
                  <span class="sf-shipping-price">{{ method.price }}</span>
                </label>
              </div>
            </section>

            <section class="sf-form-card">
              <TurnstileChallenge
                v-if="liveMode && turnstileRequired && turnstileSiteKey"
                :key="turnstileRenderKey"
                v-model="turnstileToken"
                :sitekey="turnstileSiteKey"
              />

              <label class="sf-terms-row">
                <input v-model="termsAccepted" type="checkbox" required />
                <span>
                  I agree to the terms of service, shipping policy, and privacy policy.
                </span>
              </label>

              <ul v-if="cartAdjustments.length" class="sf-adjustment-list" role="alert">
                <li v-for="adjustment in cartAdjustments" :key="adjustment.key">
                  {{ adjustment.message }}
                </li>
              </ul>
              <p v-if="cartLoadError" class="sf-error-msg" role="alert">
                {{ cartLoadError }}
                <button type="button" class="sf-refresh-shipping" @click="initializeCheckout">
                  Retry
                </button>
              </p>
              <p v-else-if="securityError" class="sf-error-msg" role="alert">{{ securityError }}</p>
              <p v-if="submitError" class="sf-error-msg" role="alert">{{ submitError }}</p>
              <p v-if="previewSubmitted" class="sf-success-msg" role="status">
                Preview checkout validated. Live payment opens only in published store mode.
              </p>

              <button
                type="submit"
                class="sf-pay-cta"
                :disabled="liveMode ? !canSubmitLive : submitting"
              >
                <template v-if="submitting">Preparing secure payment…</template>
                <template v-else>
                  Continue to payment<span v-if="lines.length"> · {{ totalLabel }}</span>
                </template>
              </button>
            </section>
          </form>

          <!-- Right: Sticky Order Summary -->
          <aside class="sf-checkout-summary" aria-label="Order summary">
            <div class="sf-summary-box" :class="{ 'is-mobile-open': mobileSummaryOpen }">
              <div class="sf-summary-head-row">
                <h2 class="sf-summary-heading">In your bag</h2>
                <button
                  type="button"
                  class="sf-summary-toggle"
                  :aria-expanded="mobileSummaryOpen"
                  @click="mobileSummaryOpen = !mobileSummaryOpen"
                >
                  <span>{{ itemCount }} {{ itemCount === 1 ? "item" : "items" }} · {{ totalLabel }}</span>
                  <span class="sf-summary-toggle-label">
                    {{ mobileSummaryOpen ? "Hide details" : "Show details" }}
                  </span>
                </button>
              </div>
              <div class="sf-summary-details">
              <ul v-if="lines.length" class="sf-summary-list">
                <li v-for="line in lines" :key="line.id" class="sf-summary-item">
                  <div v-if="line.image" class="sf-summary-thumb">
                    <img :src="line.image" :alt="line.name" loading="lazy" />
                  </div>
                  <div class="sf-summary-meta">
                    <span class="sf-summary-name">{{ line.name }}</span>
                    <span v-if="line.options" class="sf-summary-opt">{{ line.options }}</span>
                    <span class="sf-summary-qty">Qty {{ line.quantity }}</span>
                  </div>
                  <span class="sf-summary-price">{{ line.total }}</span>
                </li>
              </ul>

              <dl class="sf-totals">
                <div class="sf-total-row">
                  <dt>Subtotal</dt>
                  <dd>{{ subtotalLabel }}</dd>
                </div>
                <div v-if="shippingLabel" class="sf-total-row">
                  <dt>Shipping</dt>
                  <dd>{{ shippingLabel }}</dd>
                </div>
                <div v-if="taxLabel" class="sf-total-row">
                  <dt>Tax</dt>
                  <dd>{{ taxLabel }}</dd>
                </div>
                <div class="sf-total-row sf-total-grand">
                  <dt>Total</dt>
                  <dd>{{ totalLabel }}</dd>
                </div>
              </dl>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  </FashionStoreShell>
</template>

<style scoped>
.sf-checkout {
  padding: 112px 0 96px;
}

.sf-checkout-container {
  max-width: var(--sf-container-narrow, 1200px);
  margin: 0 auto;
  padding-inline: var(--sf-container-gutter, clamp(20px, 4vw, 48px));
}

.sf-checkout-head {
  margin-bottom: 32px;
}

.sf-back-link {
  display: inline-block;
  margin-bottom: 12px;
  font-size: 0.8125rem;
  color: var(--sf-ink-muted);
  text-decoration: none;
}

.sf-back-link:hover {
  color: var(--sf-ink-primary);
}

.sf-checkout-title {
  margin: 0 0 6px;
  font-size: clamp(1.75rem, 2.8vw, 2.25rem);
  font-weight: 500;
  letter-spacing: -0.025em;
}

.sf-checkout-sub {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--sf-ink-secondary);
}

.sf-checkout-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 380px);
  gap: clamp(28px, 4vw, 48px);
  align-items: start;
}

.sf-checkout-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.sf-form-card {
  padding: 24px !important;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-media);
  background: var(--sf-bg-canvas);
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sf-step-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--sf-ink-primary);
}

.sf-field {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 0.8125rem;
  font-weight: 500;
}

.sf-field input {
  width: 100%;
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
  background: var(--sf-bg-canvas);
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 400;
}

.sf-refresh-shipping {
  align-self: flex-start;
  min-height: 38px;
  padding: 0 14px;
  border: 1px solid var(--sf-border-strong);
  border-radius: var(--sf-radius-control);
  background: transparent;
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
}

.sf-shipping-options {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sf-shipping-option {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
  cursor: pointer;
}

.sf-shipping-option.is-selected {
  border-color: var(--sf-ink-primary);
  background: var(--sf-bg-subtle);
}

.sf-shipping-option input[type="radio"] {
  width: 16px !important;
  height: 16px !important;
  margin: 0 !important;
  accent-color: var(--sf-ink-primary);
}

.sf-shipping-label {
  flex: 1;
  font-size: 0.9375rem;
}

.sf-shipping-price {
  font-size: 0.9375rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.sf-terms-row {
  margin: 0;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--sf-ink-secondary);
  cursor: pointer;
}

.sf-terms-row input[type="checkbox"] {
  flex: 0 0 16px;
  width: 16px !important;
  height: 16px !important;
  margin: 2px 0 0 !important;
  accent-color: var(--sf-ink-primary);
}

.sf-error-msg {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--sf-state-danger);
}

.sf-success-msg {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--sf-state-success);
}

.sf-pay-cta {
  width: 100%;
  min-height: 52px;
  border: 0;
  border-radius: var(--sf-radius-control);
  background: var(--sf-action-primary-bg);
  color: var(--sf-action-primary-fg);
  font-size: 0.9375rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 160ms ease;
}

.sf-pay-cta:hover:not(:disabled) {
  background: var(--sf-action-primary-hover);
}

.sf-pay-cta:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sf-adjustment-list {
  margin: 0;
  padding-left: 18px;
  font-size: 0.8125rem;
  color: var(--sf-state-danger);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sf-checkout-summary {
  position: sticky;
  top: 108px;
}

.sf-summary-box {
  padding: 24px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-media);
  background: var(--sf-bg-subtle);
}

.sf-summary-heading {
  margin: 0 0 18px;
  font-size: 1rem;
  font-weight: 600;
}

.sf-summary-toggle {
  display: none;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--sf-ink-primary);
  font-size: 0.9375rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sf-summary-toggle-label {
  font-size: 0.8125rem;
  color: var(--sf-ink-secondary);
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 960px) {
  .sf-summary-heading {
    display: none;
  }

  .sf-summary-toggle {
    display: flex;
  }

  .sf-summary-details {
    display: none;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--sf-border-hairline);
  }

  .sf-summary-box.is-mobile-open .sf-summary-details {
    display: block;
  }
}

.sf-summary-list {
  list-style: none;
  margin: 0 0 20px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sf-summary-item {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sf-summary-thumb {
  flex: 0 0 56px;
  width: 56px;
  aspect-ratio: 3 / 4;
  border-radius: 6px;
  overflow: hidden;
  background: #ffffff;
}

.sf-summary-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sf-summary-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sf-summary-name {
  font-size: 0.875rem;
  font-weight: 500;
}

.sf-summary-opt,
.sf-summary-qty {
  font-size: 0.75rem;
  color: var(--sf-ink-muted);
}

.sf-summary-price {
  font-size: 0.875rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.sf-totals {
  margin: 0;
  padding-top: 16px;
  border-top: 1px solid var(--sf-border-hairline);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sf-total-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.875rem;
}

.sf-total-row dt {
  color: var(--sf-ink-secondary);
}

.sf-total-row dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.sf-total-grand {
  padding-top: 10px;
  border-top: 1px solid var(--sf-border-hairline);
  font-size: 1rem;
  font-weight: 600;
}

.sf-total-grand dt {
  color: var(--sf-ink-primary);
}

@media (max-width: 991.98px) {
  .sf-checkout {
    padding: 96px 0 80px;
  }

  .sf-checkout-grid {
    grid-template-columns: 1fr;
  }

  .sf-checkout-summary {
    position: static;
    order: -1;
  }
}
</style>
