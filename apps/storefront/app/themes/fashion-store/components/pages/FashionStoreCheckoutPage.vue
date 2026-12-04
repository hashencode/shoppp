<script setup lang="ts">
import { checkoutAddressFields, previousEstimate, regionLabel } from "../../../../features/checkout/destination";
import { storefrontEditorModeKey } from "../../../../theme-engine/editor-context";
import FashionStoreIcon from "../shared/FashionStoreIcon.vue";
import CheckoutAddress from "~/features/checkout/address.vue";
import TurnstileChallenge from "~/features/checkout/TurnstileChallenge.vue";
import { recordPreviewIntent } from "../../../../theme-engine/actions";
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import { releasedCartProductsKey, storefrontCartStateKey, type StorefrontCart } from "../../../../theme-engine/cart-state";
import {
  storefrontCheckoutAdapterKey,
  type StorefrontShippingMethodQuote,
  type StorefrontShippingQuoteRequest,
} from "../../../../theme-engine/checkout";
import type { PresentationViewModel } from "../../../../theme-engine/view-models";
import { formatCommerceMoney as money, liveCommerceModeKey } from "../../../../theme-engine/runtime-commerce";
import type { FashionStoreLegacyCheckoutData } from "../../contracts/checkout";
import { fashionStoreRoutePaths } from "../../page-contracts";
import { fashionStoreAssetId } from "../../resources";
import FashionStoreShell from "../shared/FashionStoreShell.vue";

const properties = defineProps<{
  instance?: unknown;
  resolveAsset: ThemeAssetResolver;
  viewModel: PresentationViewModel;
}>();

const editorMode = inject(storefrontEditorModeKey, false);
const commerceMode = inject(liveCommerceModeKey, false);
const editingStore = editorMode && commerceMode;
const isLive = computed(() => properties.viewModel.kind === "checkout");
const submitLabel = computed(() =>
  properties.viewModel.kind === "checkout" ? properties.viewModel.action.label : "Place order",
);
const initialFixtureData =
  properties.viewModel.kind === "theme-section"
    ? (properties.viewModel.data as unknown as FashionStoreLegacyCheckoutData)
    : undefined;
const fixtureLinesByVariant = new Map(
  (initialFixtureData?.lines ?? []).map((line) => [line.variantId, line]),
);
const checkoutAdapter = inject(storefrontCheckoutAdapterKey);
const form = ref<HTMLFormElement>();
const ownerCart = inject(storefrontCartStateKey);
const releasedProducts = inject(releasedCartProductsKey);
const localCart = ref<StorefrontCart | null>(null);
const cart = computed(() => ownerCart?.value ?? localCart.value);
const firstName = ref("");
const lastName = ref("");
const company = ref("");
const email = ref("");
const accountOpen = ref(false);
const accountUsername = ref("");
const accountPassword = ref("");
const alternateShippingOpen = ref(false);
const orderNotes = ref("");
const helperPanel = ref<"coupon" | "login" | null>(null);
const helperValue = ref("");
const helperInvalid = ref(false);
const selectedMethod = ref(initialFixtureData?.shipping[0]?.id);
const paymentOptions: FashionStoreLegacyCheckoutData["payment"] = initialFixtureData?.payment ?? [
  {
    detail: "You will continue to the platform's secure hosted payment page.",
    id: "hosted-payment",
    label: "Secure payment",
  },
];
const selectedPayment = ref(paymentOptions[0]?.id ?? "hosted-payment");
const countryOptions = initialFixtureData?.countries ??
  (properties.viewModel.kind === "checkout" ? properties.viewModel.shippingCountries ?? [] : []);
const initialCountry = initialFixtureData ? "US" : countryOptions.length === 1 ? countryOptions[0]!.code : "";
const termsAccepted = ref(false);
const submitting = ref(false);
const hydrated = ref(false);
const liveTransactionDisabled = computed(() => editingStore || (isLive.value && !hydrated.value));
const noScriptNavigation =
  '<div class="container pt-15px pb-15px"><a href="/cart">Return to bag</a></div>';
const shippingBusy = ref(false);
const loadError = ref("");
const loadNotice = ref("");
const submitError = ref("");
const shippingError = ref("");
const cartStatus = ref<"error" | "loading" | "ready">("loading");
const hasCartItems = computed(() => cartStatus.value === "ready" && Boolean(cart.value?.lines.length));
const securityConfigurationLoading = ref(true);
const securityConfigurationError = ref("");
const turnstileRequired = ref(true);
const turnstileSiteKey = ref("");
const turnstileToken = ref("");
const turnstileRenderKey = ref(0);
const localActionCount = ref(0);
const sessionCount = ref(0);
let disposed = false;
let shippingTimer: ReturnType<typeof setTimeout> | undefined;
let shippingSequence = 0;
let restoredDelivery: { address: string; methodId: string } | undefined;

const billingAddress = reactive<StorefrontShippingQuoteRequest["shippingAddress"]>({
  city: "",
  countryCode: initialCountry,
  line1: "",
  line2: "",
  name: "",
  phone: "",
  postalCode: "",
  region: "",
});
const alternateAddress = reactive<StorefrontShippingQuoteRequest["shippingAddress"]>({
  city: "",
  countryCode: initialCountry,
  line1: "",
  line2: "",
  name: "",
  phone: "",
  postalCode: "",
  region: "",
});

const activeShippingAddress = computed<StorefrontShippingQuoteRequest["shippingAddress"]>(() => {
  const address = alternateShippingOpen.value ? alternateAddress : billingAddress;
  return {
    ...address,
    name: alternateShippingOpen.value
      ? address.name.trim()
      : `${firstName.value} ${lastName.value}`.trim(),
  };
});
const shippingAddressComplete = computed(() => {
  const address = activeShippingAddress.value;
  return Boolean(
    address.name.trim() &&
    address.line1.trim() &&
    address.city.trim() &&
    countryOptions.some(({ code }) => code === address.countryCode) &&
    (!(["US", "CA"].includes(address.countryCode)) || address.region?.trim()) &&
    address.postalCode.trim(),
  );
});
const shippingAddressFingerprint = computed(() => JSON.stringify(activeShippingAddress.value));
const cartContentsFingerprint = computed(() =>
  JSON.stringify(
    cart.value?.lines.map(({ quantity, unitPrice, variantId }) => ({
      quantity,
      unitPrice,
      variantId,
    })) ?? [],
  ),
);

const displayedLines = computed(() => {
  const rows = cart.value?.lines.map((line) => ({
    color: fixtureLinesByVariant.get(line.variantId)?.color ?? line.variantName,
    name: line.productName,
    quantity: line.quantity,
    total: money(line.lineTotal.amount, line.lineTotal.currency),
    variantId: line.variantId,
  })) ?? initialFixtureData?.lines ?? [];
  return rows.map((line) => {
    const product = releasedProducts?.value.get(line.variantId);
    return {
      ...line,
      href: product?.href ?? (initialFixtureData ? fashionStoreRoutePaths.product : undefined),
      image: product?.image,
      options: initialFixtureData ? `Color: ${line.color}` : product?.options || line.color,
    };
  });
});
const displayedTotals = computed(() =>
  cart.value
    ? {
        subtotal: money(cart.value.totals.subtotal, cart.value.currency),
        tax: `(Includes ${money(cart.value.totals.taxTotal, cart.value.currency)} tax)`,
        total: money(cart.value.totals.grandTotal, cart.value.currency),
      }
    : (initialFixtureData?.totals ?? {
        subtotal: "$0.00",
        tax: "(Includes $0.00 tax)",
        total: "$0.00",
      }),
);
const shippingMethods = computed<StorefrontShippingMethodQuote[]>(() =>
  cart.value === null
    ? (initialFixtureData?.shipping ?? []).map((method) => ({
        amount: method.id === initialFixtureData?.shipping[1]?.id ? 1200 : 0,
        currency: "USD",
        estimatedDaysMax: 5,
        estimatedDaysMin: 3,
        id: method.id,
        name: method.label,
      }))
    : selectedMethod.value ? [...cart.value.shippingMethods] : [],
);
function sourceAsset(sourcePath: string): string {
  return properties.resolveAsset(fashionStoreAssetId(sourcePath));
}

function applyCart(nextCart: StorefrontCart, hydrateAddress = false): void {
  if (!ownerCart) localCart.value = nextCart;
  if (hydrateAddress) {
    const saved = nextCart.shippingAddress ? checkoutAddressFields(nextCart.shippingAddress) : previousEstimate(nextCart.id);
    if (saved) {
      Object.assign(billingAddress, saved);
      if (!countryOptions.some(({ code }) => code === saved.countryCode)) {
        billingAddress.countryCode = "";
        billingAddress.region = "";
      }
      const nameParts = billingAddress.name.trim().split(/\s+/);
      firstName.value = nameParts.shift() ?? "";
      lastName.value = nameParts.join(" ");
      if (nextCart.selectedShippingMethodId && shippingAddressComplete.value) {
        restoredDelivery = {
          address: shippingAddressFingerprint.value,
          methodId: nextCart.selectedShippingMethodId,
        };
      }
    }
  } else {
    selectedMethod.value = nextCart.selectedShippingMethodId ?? undefined;
  }
}

function toggleHelper(panel: "coupon" | "login"): void {
  helperPanel.value = helperPanel.value === panel ? null : panel;
  helperInvalid.value = false;
  localActionCount.value += 1;
}

function validateHelper(): void {
  helperInvalid.value = helperValue.value.trim().length === 0;
  localActionCount.value += 1;
  if (helperInvalid.value) {
    void nextTick(() =>
      document.querySelector<HTMLInputElement>("#fashion-checkout-helper")?.focus(),
    );
  }
}

function toggleAccount(): void {
  accountOpen.value = !accountOpen.value;
  localActionCount.value += 1;
}

function toggleAlternateShipping(): void {
  alternateShippingOpen.value = !alternateShippingOpen.value;
  localActionCount.value += 1;
}

function selectPayment(id: string): void {
  selectedPayment.value = id;
  localActionCount.value += 1;
}

async function requestShipping(shippingMethodId?: string): Promise<void> {
  if (!isLive.value || !checkoutAdapter || !hasCartItems.value || !shippingAddressComplete.value) return;
  const sequence = ++shippingSequence;
  selectedMethod.value = undefined;
  shippingBusy.value = true;
  shippingError.value = "";
  try {
    const nextCart = await checkoutAdapter.shipping({
      shippingAddress: { ...activeShippingAddress.value },
      ...(shippingMethodId ? { shippingMethodId } : {}),
    });
    if (sequence === shippingSequence) applyCart(nextCart);
  } catch {
    if (sequence === shippingSequence) {
      shippingError.value = (checkoutAdapter.status().error ?? "Delivery options are unavailable.") + " Check the destination and try again.";
    }
  } finally {
    if (sequence === shippingSequence) shippingBusy.value = false;
  }
}

function updateShipping(): void {
  if (shippingTimer) {
    clearTimeout(shippingTimer);
    shippingTimer = undefined;
  }
  shippingSequence += 1;
  void requestShipping(selectedMethod.value);
}

watch([shippingAddressFingerprint, cartContentsFingerprint, hasCartItems], () => {
  if (!isLive.value) return;
  if (shippingTimer) {
    clearTimeout(shippingTimer);
    shippingTimer = undefined;
  }
  shippingSequence += 1;
  selectedMethod.value = undefined;
  shippingError.value = "";
  if (!hasCartItems.value || !shippingAddressComplete.value) {
    shippingBusy.value = false;
    return;
  }
  const method = restoredDelivery?.address === shippingAddressFingerprint.value ? restoredDelivery.methodId : undefined;
  restoredDelivery = undefined;
  shippingTimer = setTimeout(() => {
    shippingTimer = undefined;
    void requestShipping(method);
  }, 300);
});

async function continueCheckout(): Promise<void> {
  submitError.value = "";
  if (!form.value?.reportValidity()) return;
  if (initialFixtureData) {
    recordPreviewIntent(initialFixtureData.action, "fashion-store.checkout.session");
    localActionCount.value += 1;
    return;
  }
  if (!checkoutAdapter || !cart.value?.canCheckout) {
    submitError.value = "Checkout is unavailable for this cart.";
    return;
  }
  if (!shippingAddressComplete.value || shippingBusy.value || shippingError.value || !selectedMethod.value) {
    submitError.value = "Choose a delivery option before continuing.";
    await nextTick();
    document.querySelector<HTMLInputElement>(".shipping-methods input")?.focus();
    return;
  }
  if (turnstileRequired.value && !turnstileToken.value) return;
  if (submitting.value) return;

  const address = alternateShippingOpen.value ? alternateAddress : billingAddress;
  billingAddress.name = `${firstName.value} ${lastName.value}`.trim();
  submitting.value = true;
  try {
    const session = await checkoutAdapter.begin(
      {
        acceptTerms: true,
        cartId: cart.value.id,
        countryCode: address.countryCode,
        currency: cart.value.currency,
        email: email.value,
        idempotencyKey: `fashion-checkout-${crypto.randomUUID()}`,
        shippingAddress: {
          ...address,
          name: alternateShippingOpen.value ? address.name : billingAddress.name,
        },
        shippingMethodId: selectedMethod.value,
      },
      turnstileToken.value || undefined,
    );
    if (disposed) return;
    sessionCount.value += 1;
    checkoutAdapter.complete(session);
  } catch {
    submitError.value =
      checkoutAdapter.status().error ?? "Checkout could not continue. Please try again.";
    turnstileToken.value = "";
    turnstileRenderKey.value += 1;
  } finally {
    submitting.value = false;
  }
}

async function loadCart(): Promise<void> {
  if (!checkoutAdapter) return;
  cartStatus.value = "loading";
  try {
    applyCart(await checkoutAdapter.ensure(), true);
    loadNotice.value = checkoutAdapter.status().notice ?? "";
    loadError.value = "";
    cartStatus.value = "ready";
  } catch {
    loadError.value = checkoutAdapter.status().error ?? "The cart could not be loaded. Please try again.";
    cartStatus.value = "error";
  }
}

onMounted(async () => {
  hydrated.value = true;
  if (editingStore || !checkoutAdapter) {
    if (!editingStore && isLive.value) {
      loadError.value = "Checkout is unavailable for this cart.";
      cartStatus.value = "error";
    }
    turnstileRequired.value = false;
    securityConfigurationLoading.value = false;
    return;
  }
  void loadCart();
  const [configurationResult] = await Promise.allSettled([checkoutAdapter.configuration()]);
  if (configurationResult.status === "fulfilled") {
    turnstileRequired.value = configurationResult.value.turnstile.required;
    turnstileSiteKey.value = configurationResult.value.turnstile.siteKey ?? "";
    if (turnstileRequired.value && !turnstileSiteKey.value) {
      securityConfigurationError.value =
        "Checkout security is not configured. Please try again later.";
    }
  } else {
    securityConfigurationError.value =
      "Checkout security could not be verified. Refresh the page before continuing.";
  }
  securityConfigurationLoading.value = false;
});

onBeforeUnmount(() => {
  disposed = true;
  if (shippingTimer) clearTimeout(shippingTimer);
  shippingSequence += 1;
});
</script>

<template>
  <FashionStoreShell
    :announcement="initialFixtureData?.announcement"
    :resolve-asset="resolveAsset"
    :show-sticky-socials="false"
  >
    <main
      id="fashion-store-main"
      data-fashion-store-checkout
      :data-runtime-status="editingStore || initialFixtureData ? 'ready' : cartStatus"
      :data-local-action-count="localActionCount"
      :data-session-count="sessionCount"
    >
      <noscript v-if="isLive" v-html="noScriptNavigation" />
      <section class="top-space-margin half-section bg-gradient-very-light-gray">
        <div class="container">
          <div class="row align-items-center justify-content-center">
            <div
              class="col-12 col-xl-8 col-lg-10 text-center position-relative page-title-extra-large"
            >
              <h1 class="alt-font fw-600 text-dark-gray mb-10px">Checkout</h1>
              <p v-if="viewModel.kind === 'checkout' && viewModel.helpCopy" class="mb-5px">
                {{ viewModel.helpCopy }}
                <a
                  v-if="viewModel.policyLink"
                  :href="viewModel.policyLink.href"
                  data-fashion-store-route
                  class="ms-5px text-decoration-line-bottom"
                  >{{ viewModel.policyLink.label }}</a
                >
              </p>
            </div>
            <nav
              class="col-12 breadcrumb breadcrumb-style-01 d-flex justify-content-center"
              aria-label="Breadcrumb"
            >
              <ul>
                <li>
                  <a :href="fashionStoreRoutePaths.home" data-fashion-store-route>Home</a
                  ><FashionStoreIcon name="chevron-right" class="fashion-breadcrumb-separator" />
                </li>
                {{
                  " "
                }}
                <li>Checkout</li>
              </ul>
            </nav>
          </div>
        </div>
      </section>

      <section class="pt-0 fashion-checkout-body">
        <div class="container">
          <div v-if="isLive && loadError" class="fashion-retry-notice">
            <p class="mb-0" role="alert">{{ loadError }}</p>
            <button type="button" class="fashion-retry-button"
              :disabled="cartStatus === 'loading' || !checkoutAdapter" @click="loadCart">Retry loading cart</button>
          </div>
          <div v-else-if="isLive && cartStatus === 'ready' && !hasCartItems" class="text-center">
            <p v-if="loadNotice" role="status">{{ loadNotice }}</p>
            <p class="text-dark-gray mb-15px">Your shopping cart is empty.</p>
            <a :href="fashionStoreRoutePaths['shop-left']" data-fashion-store-route
              class="btn btn-small border-1 btn-transparent-light-gray btn-round-edge text-transform-none">Continue shopping</a>
          </div>
          <div
            v-if="initialFixtureData && !editingStore"
            class="row justify-content-center mb-8 lg-mb-10 align-items-center fashion-checkout-helpers"
          >
            <div class="col-auto icon-with-text-style-08 lg-mb-10px">
              <div class="feature-box feature-box-left-icon">
                <div class="feature-box-icon me-5px">
                  <FashionStoreIcon
                    name="user"
                    class="top-9px position-relative text-dark-gray icon-small"
                  />
                </div>
                <div class="feature-box-content">
                  <span class="d-inline-block text-dark-gray align-middle alt-font fw-500"
                    >Returning customer?
                    <button
                      type="button"
                      class="fashion-checkout-helper-trigger text-decoration-line-bottom fw-600 text-dark-gray"
                      :aria-expanded="helperPanel === 'login'"
                      @click="toggleHelper('login')"
                    >
                      Click here to login
                    </button></span
                  >
                </div>
              </div>
            </div>
            <div class="col-auto d-none d-lg-inline-block">
              <span class="w-1px h-20px bg-extra-medium-gray d-block"></span>
            </div>
            <div class="col-auto icon-with-text-style-08">
              <div class="feature-box feature-box-left-icon">
                <div class="feature-box-icon me-5px">
                  <FashionStoreIcon
                    name="scissors"
                    class="top-9px position-relative text-dark-gray icon-small"
                  />
                </div>
                <div class="feature-box-content">
                  <span class="d-inline-block text-dark-gray align-middle alt-font fw-500"
                    >Have a coupon?
                    <button
                      type="button"
                      class="fashion-checkout-helper-trigger text-decoration-line-bottom fw-600 text-dark-gray"
                      :aria-expanded="helperPanel === 'coupon'"
                      @click="toggleHelper('coupon')"
                    >
                      Click here to enter your code
                    </button></span
                  >
                </div>
              </div>
            </div>
            <div v-if="helperPanel" class="col-12 fashion-checkout-helper-panel mt-20px">
              <label class="visually-hidden" for="fashion-checkout-helper">{{
                helperPanel === "login" ? "Account email" : "Coupon code"
              }}</label>
              <input
                id="fashion-checkout-helper"
                v-model="helperValue"
                class="border-radius-4px input-small"
                :aria-invalid="helperInvalid"
                :type="helperPanel === 'login' ? 'email' : 'text'"
              />
              <button
                type="button"
                class="btn btn-dark-gray btn-small btn-round-edge"
                @click="validateHelper"
              >
                Apply
              </button>
            </div>
          </div>

          <form
            v-if="!isLive || editingStore || (!loadError && (cartStatus === 'loading' || hasCartItems))"
            ref="form"
            class="row align-items-start"
            @submit.prevent="continueCheckout"
          >
            <fieldset
              class="col-lg-7 pe-50px md-pe-15px md-mb-50px xs-mb-35px fashion-checkout-billing"
              :disabled="isLive && !editingStore && cartStatus === 'loading'"
              aria-labelledby="fashion-billing-heading"
            >
              <span id="fashion-billing-heading" class="fs-26 alt-font fw-600 text-dark-gray mb-20px d-block"
                >Billing details</span
              >
              <div class="row">
                <div class="col-md-6 mb-20px">
                  <label class="mb-10px" for="fashion-first-name"
                    >First name <span class="text-red">*</span></label
                  >
                  <input
                    id="fashion-first-name"
                    v-model="firstName"
                    class="border-radius-4px input-small"
                    type="text"
                    required
                    autocomplete="given-name"
                  />
                </div>
                <div class="col-md-6 mb-20px">
                  <label class="mb-10px" for="fashion-last-name"
                    >Last name <span class="text-red">*</span></label
                  >
                  <input
                    id="fashion-last-name"
                    v-model="lastName"
                    class="border-radius-4px input-small"
                    type="text"
                    required
                    autocomplete="family-name"
                  />
                </div>
                <div v-if="initialFixtureData && !editingStore" class="col-12 mb-20px">
                  <label class="mb-10px" for="fashion-company">Company name (optional)</label>
                  <input
                    id="fashion-company"
                    v-model="company"
                    class="border-radius-4px input-small"
                    type="text"
                    autocomplete="organization"
                  />
                </div>
                <div class="col-12 mb-20px">
                  <label class="mb-10px" for="fashion-country"
                    >Country <span class="text-red">*</span></label
                  >
                  <select
                    id="fashion-country"
                    v-model="billingAddress.countryCode"
                    @change="billingAddress.region = ''"
                    class="form-select select-small"
                    required
                    autocomplete="country"
                  >
                    <option value="">Select a country</option>
                    <option
                      v-for="country in countryOptions"
                      :key="country.code"
                      :value="country.code"
                    >
                      {{ country.label }}
                    </option>
                  </select>
                  <p v-if="isLive && !countryOptions.length" class="form-error">
                    Delivery destinations are unavailable. Refresh the page or contact the store.
                  </p>
                </div>
                <div class="col-12 mb-20px">
                  <label class="mb-10px" for="fashion-address"
                    >Street address <span class="text-red">*</span></label
                  >
                  <input
                    id="fashion-address"
                    v-model="billingAddress.line1"
                    class="border-radius-4px input-small mb-20px"
                    type="text"
                    required
                    autocomplete="shipping address-line1"
                    placeholder="House number and street name"
                  />
                  <input
                    v-model="billingAddress.line2"
                    class="border-radius-4px input-small"
                    type="text"
                    autocomplete="shipping address-line2"
                    placeholder="Apartment,suite,unit etc. (optional)"
                  />
                </div>
                <div class="col-12 mb-20px">
                  <label class="mb-10px" for="fashion-city"
                    >Town / City <span class="text-red">*</span></label
                  >
                  <input
                    id="fashion-city"
                    v-model="billingAddress.city"
                    class="border-radius-4px input-small"
                    type="text"
                    required
                    autocomplete="shipping address-level2"
                  />
                </div>
                <div class="col-12 mb-20px">
                  <label class="mb-10px" for="fashion-state"
                    >{{ isLive ? regionLabel(billingAddress.countryCode) : "State" }} <span v-if="!isLive || ['US', 'CA'].includes(billingAddress.countryCode)" class="text-red">*</span></label
                  >
                  <input
                    v-if="isLive"
                    id="fashion-state"
                    v-model="billingAddress.region"
                    class="border-radius-4px input-small"
                    :required="['US', 'CA'].includes(billingAddress.countryCode)"
                    maxlength="120"
                    autocomplete="shipping address-level1"
                  />
                  <select
                    v-else
                    id="fashion-state"
                    v-model="billingAddress.region"
                    class="form-select select-small border-radius-4px"
                    required
                    autocomplete="shipping address-level1"
                  >
                    <option value="">Select a state</option>
                    <option value="CA">California</option>
                    <option value="NY">New York</option>
                    <option value="TX">Texas</option>
                  </select>
                </div>
                <div class="col-12 mb-20px">
                  <label class="mb-10px" for="fashion-postal"
                    >{{ isLive && billingAddress.countryCode !== "US" ? "Postal code" : "ZIP" }} <span class="text-red">*</span></label
                  >
                  <input
                    id="fashion-postal"
                    v-model="billingAddress.postalCode"
                    class="border-radius-4px input-small"
                    type="text"
                    required
                    autocomplete="shipping postal-code"
                  />
                </div>
                <div class="col-12 mb-20px">
                  <label class="mb-10px" for="fashion-phone">Phone (optional)</label>
                  <input
                    id="fashion-phone"
                    v-model="billingAddress.phone"
                    class="border-radius-4px input-small"
                    type="tel"
                    maxlength="40"
                    autocomplete="tel"
                  />
                </div>
                <div class="col-12 mb-20px">
                  <label class="mb-10px" for="fashion-email"
                    >Email address <span class="text-red">*</span></label
                  >
                  <input
                    id="fashion-email"
                    v-model="email"
                    class="border-radius-4px input-small"
                    type="email"
                    required
                    autocomplete="email"
                  />
                </div>

                <div v-if="!isLive" class="col-md-12 mb-5px checkout-accordion">
                  <div
                    class="position-relative terms-condition-box text-start d-flex align-items-center"
                  >
                    <label>
                      <input
                        id="fashion-create-account"
                        :checked="accountOpen"
                        type="checkbox"
                        class="check-box align-middle"
                        @change="toggleAccount"
                      />
                      <span
                        class="box"
                        role="checkbox"
                        tabindex="0"
                        :aria-checked="accountOpen"
                        @keydown.space.prevent="toggleAccount"
                        >Create an account?</span
                      >
                    </label>
                  </div>
                  <div class="collapse" :class="{ show: accountOpen }">
                    <div class="ps-30px mb-30px mt-15px">
                      <label class="mb-10px" for="fashion-account-username"
                        >Account username <span class="text-red">*</span></label
                      >
                      <input
                        id="fashion-account-username"
                        v-model="accountUsername"
                        class="border-radius-4px input-small mb-15px"
                        type="email"
                        :required="accountOpen"
                        autocomplete="off"
                      />
                      <label class="mb-10px" for="fashion-account-password"
                        >Create account password <span class="text-red">*</span></label
                      >
                      <input
                        id="fashion-account-password"
                        v-model="accountPassword"
                        class="border-radius-4px input-small"
                        type="password"
                        :required="accountOpen"
                        autocomplete="new-password"
                      />
                    </div>
                  </div>
                </div>

                <div class="col-md-12 mb-20px checkout-accordion">
                  <div
                    class="position-relative terms-condition-box text-start d-flex align-items-center"
                  >
                    <label>
                      <input
                        id="fashion-alternate-shipping"
                        :checked="alternateShippingOpen"
                        type="checkbox"
                        class="check-box align-middle"
                        @change="toggleAlternateShipping"
                      />
                      <span
                        class="box"
                        role="checkbox"
                        tabindex="0"
                        :aria-checked="alternateShippingOpen"
                        @keydown.space.prevent="toggleAlternateShipping"
                        >Ship to a different address?</span
                      >
                    </label>
                  </div>
                  <div class="collapse" :class="{ show: alternateShippingOpen }">
                    <div class="ps-30px mb-30px mt-15px">
                      <CheckoutAddress
                        v-model="alternateAddress"
                        :countries="countryOptions"
                        :disabled="!alternateShippingOpen"
                        :show-legend="false"
                      />
                    </div>
                  </div>
                </div>

                <div v-if="initialFixtureData && !editingStore" class="col-12">
                  <label class="mb-10px" for="fashion-order-notes">Order notes (optional)</label>
                  <textarea
                    id="fashion-order-notes"
                    v-model="orderNotes"
                    class="border-radius-4px textarea-small"
                    rows="5"
                    cols="5"
                    placeholder="Notes about your order, e.g. special notes for delivery."
                  ></textarea>
                </div>
              </div>
            </fieldset>

            <div class="col-lg-5">
              <div class="bg-very-light-gray border-radius-6px p-50px lg-p-25px your-order-box">
                <span class="fs-26 alt-font fw-600 text-dark-gray mb-5px d-block">Your order</span>
                <table class="w-100 total-price-table your-order-table">
                  <tbody>
                    <tr>
                      <th class="fw-600 text-dark-gray alt-font">Product</th>
                      <td class="fw-600 text-dark-gray alt-font">Total</td>
                    </tr>
                    <tr v-if="editingStore && !displayedLines.length">
                      <td colspan="2">No items in this order.</td>
                    </tr>
                    <tr v-for="line in displayedLines" :key="line.variantId" class="product">
                      <td class="product-thumbnail">
                        <div class="order-item">
                          <img v-if="line.image" :src="line.image" alt="" width="40" height="48" />
                          <div>
                            <a v-if="line.href" :href="line.href" data-fashion-store-route
                              class="text-dark-gray fw-500">{{ line.name }}</a>
                            <span v-else class="text-dark-gray fw-500">{{ line.name }}</span>
                            <span class="fs-14 d-block">{{ line.options }}</span>
                            <span class="order-quantity">× {{ line.quantity }}</span>
                          </div>
                        </div>
                      </td>
                      <td class="product-price" data-title="Price">{{ line.total }}</td>
                    </tr>
                    <tr>
                      <th class="fw-600 text-dark-gray alt-font">Subtotal</th>
                      <td class="text-dark-gray fw-600">{{ displayedTotals.subtotal }}</td>
                    </tr>
                    <tr class="shipping">
                      <th class="fw-600 text-dark-gray alt-font">Shipping</th>
                      <td data-title="Shipping">
                        <ul class="shipping-methods fashion-checkout-shipping-methods p-0">
                          <li v-if="isLive && !shippingAddressComplete">
                            <span role="status">
                              Complete the shipping address to calculate delivery automatically.
                            </span>
                          </li>
                          <li v-else-if="isLive && shippingBusy">
                            <span role="status">Calculating delivery options…</span>
                          </li>
                          <li
                            v-for="method in shippingMethods"
                            :key="method.id"
                            class="d-flex align-items-center"
                          >
                            <input
                              :id="`fashion-checkout-shipping-${method.id}`"
                              v-model="selectedMethod"
                              type="radio"
                              name="shipping-method"
                              class="d-block w-auto mb-0 me-10px p-0"
                              :value="method.id"
                              :disabled="liveTransactionDisabled"
                              @change="updateShipping"
                            />
                            <label
                              class="md-line-height-18px"
                              :for="`fashion-checkout-shipping-${method.id}`"
                              >{{ method.name
                              }}<template v-if="method.amount > 0"
                                >: {{ money(method.amount, method.currency) }}</template
                              ></label
                            >
                          </li>
                        </ul>
                      </td>
                    </tr>
                    <tr class="total-amount">
                      <th class="fw-600 text-dark-gray alt-font">Total</th>
                      <td data-title="Total">
                        <h6 class="d-block fw-700 mb-0 text-dark-gray alt-font">
                          {{ displayedTotals.total }}
                        </h6>
                        <span class="fs-14">{{ displayedTotals.tax }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div v-if="shippingError" class="delivery-error">
                  <p role="alert">{{ shippingError }}</p>
                  <button type="button" class="btn btn-small btn-transparent-light-gray btn-round-edge text-transform-none"
                    @click="requestShipping()">Retry delivery options</button>
                </div>

                <div
                  class="p-40px lg-p-25px bg-white border-radius-6px box-shadow-large mt-10px mb-30px sm-mb-25px checkout-accordion"
                >
                  <div id="fashion-payment-accordion" class="w-100">
                    <div
                      v-for="payment in paymentOptions"
                      :key="payment.id"
                      class="fashion-payment-option"
                    >
                      <div class="heading active-accordion">
                        <label class="mb-5px">
                          <input
                            v-model="selectedPayment"
                            class="d-inline w-auto me-5px mb-0 p-0"
                            type="radio"
                            name="payment-option"
                            :value="payment.id"
                            @change="selectPayment(payment.id)"
                          />
                          <span class="d-inline-block text-dark-gray fw-500"
                            >{{ payment.label }}
                            <img
                              v-if="payment.sourceImage"
                              :src="sourceAsset(payment.sourceImage)"
                              class="w-120px ms-10px"
                              alt=""
                          /></span>
                        </label>
                      </div>
                      <div class="collapse" :class="{ show: selectedPayment === payment.id }">
                        <div class="p-25px bg-very-light-gray mt-20px mb-20px fs-14 lh-24">
                          {{ payment.detail }}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <p class="fs-14 lh-24">
                  Your personal data will be used to process your order, support your experience
                  throughout this website, and for other purposes described in our
                  <a
                    class="text-decoration-line-bottom text-dark-gray fw-500"
                    href="/policies/privacy"
                    data-fashion-store-route
                    >privacy policy.</a
                  >
                </p>
                <div
                  class="position-relative terms-condition-box text-start d-flex align-items-center"
                >
                  <label>
                    <input
                      id="fashion-checkout-terms"
                      v-model="termsAccepted"
                      type="checkbox"
                      required
                      class="check-box align-middle"
                    />
                    <span class="box fs-14 lh-28"
                      >I agree to the
                      <a
                        href="/policies/terms"
                        data-fashion-store-route
                        class="text-decoration-line-bottom text-dark-gray fw-500"
                        >terms and conditions.</a
                      ></span
                    >
                  </label>
                </div>
                <TurnstileChallenge
                  v-if="!securityConfigurationLoading && turnstileRequired && turnstileSiteKey"
                  :key="turnstileRenderKey"
                  v-model="turnstileToken"
                  :sitekey="turnstileSiteKey"
                />
                <p v-if="securityConfigurationError" class="form-error" role="alert">
                  {{ securityConfigurationError }}
                </p>
                <button
                  class="fashion-checkout-submit btn btn-dark-gray btn-large btn-switch-text btn-round-edge btn-box-shadow w-100 mt-30px"
                  type="submit"
                  :disabled="
                    liveTransactionDisabled ||
                    submitting ||
                    shippingBusy ||
                    securityConfigurationLoading ||
                    Boolean(securityConfigurationError) ||
                    (isLive && (!cart?.canCheckout || !selectedMethod || Boolean(shippingError))) ||
                    (turnstileRequired && !turnstileToken)
                  "
                >
                  <span
                    ><span class="btn-double-text" :data-text="submitLabel">{{ submitLabel }}</span></span
                  >
                </button>
                <p v-if="submitError || (!isLive && loadError)" class="form-error mt-15px" role="alert">
                  {{ submitError || loadError }}
                </p>
                <p v-if="loadNotice" class="mt-15px" role="status" aria-live="polite">
                  {{ loadNotice }}
                </p>
              </div>
            </div>
          </form>
        </div>
      </section>
    </main>
  </FashionStoreShell>
</template>

<style scoped>
.order-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-inline-end: 10px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.order-item img {
  flex: none;
  width: 40px;
  height: 48px;
  object-fit: cover;
}

.order-quantity {
  font-size: 14px;
  white-space: nowrap;
}

@media (max-width: 575px) {
  .your-order-table,
  .your-order-table tbody {
    display: block;
  }

  .your-order-table tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content;
  }

  .your-order-table tr.shipping,
  .your-order-table tr.total-amount {
    grid-template-columns: max-content minmax(0, 1fr);
  }

  .fashion-checkout-submit.btn-switch-text.btn-large > span {
    padding-inline: 0.25em;
  }
}

@media (min-width: 576px) {
  .your-order-table tr:first-child th {
    width: 60%;
  }
}

.your-order-table td:last-child {
  text-align: end;
}

.your-order-table .shipping-methods li {
  justify-content: flex-end;
}

.delivery-error {
  margin-block: 0 16px;
  padding: 10px 14px;
  border-inline-start: 3px solid #956d00;
  background: #fff8e3;
}

.delivery-error p {
  margin: 0 0 6px;
  color: var(--dark-gray);
  line-height: 1.45;
}
</style>
