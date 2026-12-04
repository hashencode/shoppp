<script setup lang="ts">
import { Link2Off, RefreshCw } from "@lucide/vue";
import type { OrderAccess } from "@shoppp/contracts";

import { orderAccessMessage } from "~/features/checkout/session";
import { catalogRelease } from "~/generated/catalog";
import {
  storefrontPlatformPresentationKey,
  storefrontPresentationShellKey,
} from "~/theme-engine/presentation-context";
import { canonicalUrl } from "~/utils/seo";

const route = useRoute();
const api = useCommerceApi();
const access = ref<OrderAccess | null>(null);
const error = ref<"invalid" | "unavailable" | null>(null);
const heading = ref<HTMLElement>();
const shell = inject(storefrontPresentationShellKey, undefined);
const supportEmail = computed(() => shell?.value?.footer?.publicContact?.supportEmail);
const token = computed(() => String(route.params.token ?? ""));
// The Worker serves the same prerendered shell for every guest order URL.
// Let Nuxt hydrate from the browser URL instead of navigating to the shell's build-time path.
if (import.meta.server) delete useNuxtApp().payload.path;
const platformPresentation = inject(storefrontPlatformPresentationKey, undefined);
const presentation = computed(() =>
  platformPresentation?.value?.kind === "order-presentation"
    ? platformPresentation.value
    : undefined,
);
const orderHeading = computed(() => {
  if (error.value === "invalid") return "Order link unavailable";
  if (error.value === "unavailable") return "Unable to load order";
  return access.value ? orderAccessMessage(access.value) : "Loading order";
});
const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en", { style: "currency", currency }).format(amount / 100);

useSeoMeta({ title: "Your order | Shoppp", robots: "noindex, nofollow" });
useHead({
  link: [{ rel: "canonical", href: canonicalUrl(catalogRelease.site.origin, "/orders/access") }],
  meta: [{ name: "referrer", content: "no-referrer" }],
});
async function loadOrder() {
  error.value = null;
  try {
    access.value = (await api.getOrderAccess(token.value)).data;
  } catch (cause) {
    error.value =
      typeof cause === "object" &&
      cause !== null &&
      "statusCode" in cause &&
      cause.statusCode === 404
        ? "invalid"
        : "unavailable";
  }
}

onMounted(loadOrder);

async function retryOrder() {
  await loadOrder();
  await nextTick();
  heading.value?.focus();
}
</script>

<template>
  <main
    id="storefront-order-main"
    class="commerce-shell order-page transaction-result"
    :class="{ 'transaction-result--notice': error }"
    aria-live="polite"
  >
    <div class="status-message">
      <span v-if="error" class="status-symbol" aria-hidden="true">
        <Link2Off v-if="error === 'invalid'" />
        <RefreshCw v-else />
      </span>
      <h1 ref="heading" tabindex="-1">
        {{ orderHeading }}
      </h1>
      <p v-if="error === 'invalid'">This order link is invalid or has expired.</p>
      <p v-else-if="error === 'unavailable'">Please try again in a moment.</p>
      <template v-else-if="access?.status === 'paid'">
        <p class="status-reference">Order <span>{{ access.order.publicReference }}</span></p>
        <p class="order-email">{{ access.order.email }}</p>
      </template>
    </div>
    <div v-if="error" class="status-actions">
      <button
        v-if="error === 'unavailable'"
        type="button"
        class="status-action"
        @click="retryOrder"
      >
        Try again
      </button>
      <a v-else-if="supportEmail" :href="`mailto:${supportEmail}`" class="status-action"
        >Contact support</a
      >
      <NuxtLink class="status-action" to="/">Return to store</NuxtLink>
    </div>
    <template v-if="access?.status === 'paid'">
      <ul class="order-lines">
        <li v-for="line in access.order.lines" :key="line.sku">
          <div class="order-item">
            <span>{{ line.productName }}</span>
            <small
              >{{ line.variantName }}
              <span class="order-quantity">× {{ line.quantity }}</span></small
            >
          </div>
          <strong>{{ money(line.lineTotalAmount, line.currency) }}</strong>
        </li>
      </ul>
      <dl class="totals">
        <div>
          <dt>Subtotal</dt>
          <dd>{{ money(access.order.totals.subtotal, access.order.currency) }}</dd>
        </div>
        <div>
          <dt>Shipping</dt>
          <dd>{{ money(access.order.totals.shippingTotal, access.order.currency) }}</dd>
        </div>
        <div>
          <dt>Tax</dt>
          <dd>{{ money(access.order.totals.taxTotal, access.order.currency) }}</dd>
        </div>
        <div class="total">
          <dt>Total</dt>
          <dd>{{ money(access.order.totals.grandTotal, access.order.currency) }}</dd>
        </div>
      </dl>
      <section class="order-shipping">
        <h2>Shipping to</h2>
        <address>
          {{ access.order.shippingAddress.name }}<br />
          {{ access.order.shippingAddress.line1 }}<br />
          {{ access.order.shippingAddress.city }}, {{ access.order.shippingAddress.region }}
          {{ access.order.shippingAddress.postalCode }}<br />
          {{ access.order.shippingAddress.countryCode }}
        </address>
      </section>
    </template>
    <p
      v-if="
        (error || access) &&
        presentation?.helpCopy &&
        (presentation.policyLink || presentation.helpCopy !== 'Questions about this order?')
      "
      class="order-help"
      data-order-presentation-help
    >
      {{ presentation.helpCopy }}
      <a
        v-if="presentation.policyLink"
        :href="presentation.policyLink.href"
        :target="presentation.policyLink.targetBehavior === 'new-window' ? '_blank' : undefined"
        :rel="
          presentation.policyLink.targetBehavior === 'new-window'
            ? 'noopener noreferrer'
            : undefined
        "
        data-order-presentation-policy-link
        >{{ presentation.policyLink.label }}</a
      >
    </p>
  </main>
</template>
