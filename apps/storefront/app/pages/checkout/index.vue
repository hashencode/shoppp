<script setup lang="ts">
import type { ShippingQuoteRequest } from "@shoppp/contracts";

import CartSummary from "~/features/cart/CartSummary.vue";
import CheckoutAddress from "~/features/checkout/address.vue";
import CheckoutShipping from "~/features/checkout/shipping.vue";
import TurnstileChallenge from "~/features/checkout/TurnstileChallenge.vue";
import {
  shouldRotateCheckoutIdempotencyKey,
  storeOrderAccess,
} from "~/features/checkout/session";
import { useGuestCart } from "~/features/cart/use-guest-cart";
import { catalogRelease } from "~/generated/catalog";
import { canonicalUrl } from "~/utils/seo";

const { beginCheckout, busy, cart, ensure, error, shipping } = useGuestCart();
const address = reactive<ShippingQuoteRequest["shippingAddress"]>({
  city: "",
  countryCode: "US",
  line1: "",
  name: "",
  postalCode: "",
  region: "",
});
const email = ref("");
const selectedMethod = ref<string>();
const termsAccepted = ref(false);
const turnstileToken = ref("");
const turnstileRenderKey = ref(0);
const turnstileRequired = ref(true);
const turnstileSiteKey = ref("");
const securityConfigurationLoading = ref(true);
const securityConfigurationError = ref("");
const commerceApi = useCommerceApi();

useSeoMeta({ title: "Checkout | Shoppp", robots: "noindex, nofollow" });
useHead({
  link: [{ rel: "canonical", href: canonicalUrl(catalogRelease.site.origin, "/checkout") }],
  meta: [{ name: "referrer", content: "no-referrer" }],
});
onMounted(async () => {
  const [currentResult, configurationResult] = await Promise.allSettled([
    ensure(),
    commerceApi.getPublicRuntimeConfiguration(),
  ]);
  if (currentResult.status === "fulfilled") {
    const current = currentResult.value;
    if (current?.shippingAddress) Object.assign(address, current.shippingAddress);
    selectedMethod.value = current?.selectedShippingMethodId ?? undefined;
  }
  if (configurationResult.status === "fulfilled") {
    turnstileRequired.value = configurationResult.value.data.turnstile.required;
    turnstileSiteKey.value = configurationResult.value.data.turnstile.siteKey ?? "";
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

const refreshQuote = async () => {
  try {
    const quote = await shipping({
      shippingAddress: address,
      ...(selectedMethod.value ? { shippingMethodId: selectedMethod.value } : {}),
    });
    if (!selectedMethod.value && quote.shippingMethods[0]) {
      selectedMethod.value = quote.shippingMethods[0].id;
      await shipping({ shippingAddress: address, shippingMethodId: selectedMethod.value });
    }
  } catch {
    // Cart error state is updated by useGuestCart.
  }
};

let pendingCheckoutFingerprint = "";
let pendingCheckoutKey = "";
let submittingCheckout = false;

const continueToPayment = async () => {
  if (
    submittingCheckout ||
    busy.value ||
    securityConfigurationLoading.value ||
    Boolean(securityConfigurationError.value) ||
    !cart.value?.canCheckout ||
    !selectedMethod.value ||
    !termsAccepted.value ||
    (turnstileRequired.value && !turnstileToken.value)
  ) {
    return;
  }
  const fingerprint = JSON.stringify({
    address,
    cartId: cart.value.id,
    currency: cart.value.currency,
    email: email.value,
    selectedMethod: selectedMethod.value,
  });
  if (fingerprint !== pendingCheckoutFingerprint || !pendingCheckoutKey) {
    pendingCheckoutFingerprint = fingerprint;
    pendingCheckoutKey = `checkout-${crypto.randomUUID()}`;
  }
  submittingCheckout = true;
  try {
    const session = await beginCheckout(
      {
        acceptTerms: true,
        cartId: cart.value.id,
        countryCode: address.countryCode,
        currency: cart.value.currency,
        email: email.value,
        idempotencyKey: pendingCheckoutKey,
        shippingAddress: address,
        shippingMethodId: selectedMethod.value,
      },
      turnstileToken.value || undefined,
    );
    pendingCheckoutFingerprint = "";
    pendingCheckoutKey = "";
    storeOrderAccess({
      attemptId: session.attemptId,
      checkoutUrl: session.checkoutUrl,
      token: session.orderAccessToken,
    });
    window.location.assign(session.checkoutUrl);
  } catch (cause) {
    if (shouldRotateCheckoutIdempotencyKey(cause)) {
      pendingCheckoutFingerprint = "";
      pendingCheckoutKey = "";
    }
    turnstileToken.value = "";
    turnstileRenderKey.value += 1;
  } finally {
    submittingCheckout = false;
  }
};
</script>

<template>
  <div class="commerce-shell checkout-grid">
    <form @submit.prevent="continueToPayment">
      <p class="eyebrow">Secure guest checkout</p>
      <h1>Where should it go?</h1>
      <p>Final availability, shipping, and total are confirmed before secure payment.</p>
      <label class="checkout-field">
        Email
        <input v-model="email" type="email" required autocomplete="email" />
      </label>
      <CheckoutAddress v-model="address" />
      <button class="secondary-button" type="button" :disabled="busy" @click="refreshQuote">
        Refresh delivery options
      </button>
      <CheckoutShipping
        v-if="cart"
        v-model="selectedMethod"
        :currency="cart.currency"
        :methods="cart.shippingMethods"
        @change="refreshQuote"
      />
      <label class="policy-consent">
        <input v-model="termsAccepted" type="checkbox" required />
        <span>
          I agree to the <NuxtLink to="/policies/terms">terms</NuxtLink> and
          <NuxtLink to="/policies/returns">returns policy</NuxtLink>.
        </span>
      </label>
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
        class="buy-button"
        type="submit"
        :disabled="
          busy ||
          securityConfigurationLoading ||
          Boolean(securityConfigurationError) ||
          !cart?.canCheckout ||
          !selectedMethod ||
          !termsAccepted ||
          (turnstileRequired && !turnstileToken)
        "
      >
        Continue to secure payment
      </button>
      <p class="payment-note">
        Payment is completed on Stripe. Returning here cannot approve an order.
      </p>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    </form>
    <aside v-if="cart" aria-label="Order quote">
      <CartSummary :cart="cart" :disabled="true" />
    </aside>
  </div>
</template>
