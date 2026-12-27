<script setup lang="ts">
import "~/themes/fashion-store/components/redesign/storefront-tokens.css";
import { Link2Off, RefreshCw } from "@lucide/vue";
import type { OrderAccess } from "@shoppp/contracts";

import { orderAccessMessage, orderStatusFacts } from "~/features/checkout/session";
import { catalogRelease } from "~/generated/catalog";
import {
  storefrontPlatformPresentationKey,
  storefrontPresentationShellKey,
} from "~/theme-engine/presentation-context";
import { formatCommerceMoney } from "~/theme-engine/runtime-commerce";
import { canonicalUrl } from "~/utils/seo";

const route = useRoute();
const api = useCommerceApi();
const access = ref<OrderAccess | null>(null);
const error = ref<"invalid" | "unavailable" | null>(null);
const checking = ref(false);
const heading = ref<HTMLElement>();
const shell = inject(storefrontPresentationShellKey, undefined);
const supportEmail = computed(() => shell?.value?.footer?.publicContact?.supportEmail);
const token = computed(() => String(route.params.token ?? ""));
let requestVersion = 0;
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
const canCheck = computed(() => error.value === "unavailable" || access.value?.status === "pending");
const canReturn = computed(
  () => Boolean(error.value) || access.value?.status === "expired" || access.value?.status === "failed",
);
const statusFacts = computed(() =>
  access.value?.status === "paid" ? orderStatusFacts(access.value.order) : null,
);
const money = (amount: number, currency: string) => formatCommerceMoney(amount, currency, "en");

useSeoMeta({ title: "Your order | Shoppp", robots: "noindex, nofollow" });
useHead({
  link: [{ rel: "canonical", href: canonicalUrl(catalogRelease.site.origin, "/orders/access") }],
  meta: [{ name: "referrer", content: "no-referrer" }],
});
async function loadOrder(fresh = false) {
  if (checking.value && !fresh) return;
  const requestedToken = token.value;
  const version = ++requestVersion;
  const isCurrent = () => version === requestVersion && requestedToken === token.value;
  const wasPending = access.value?.status === "pending";
  checking.value = true;
  if (fresh) {
    access.value = null;
    error.value = null;
  }
  try {
    const result = await api.getOrderAccess(requestedToken);
    if (!isCurrent()) return;
    access.value = result.data;
    error.value = null;
  } catch (cause) {
    if (!isCurrent()) return;
    access.value = null;
    error.value =
      typeof cause === "object" &&
      cause !== null &&
      "statusCode" in cause &&
      cause.statusCode === 404
        ? "invalid"
        : "unavailable";
  }
  checking.value = false;
  if (!fresh && (!wasPending || access.value?.status !== "pending")) {
    await nextTick();
    if (isCurrent()) heading.value?.focus();
  }
}

let stopTokenWatch: (() => void) | undefined;
onMounted(() => {
  stopTokenWatch = watch(token, () => loadOrder(true), { immediate: true });
});
onBeforeUnmount(() => {
  stopTokenWatch?.();
  stopTokenWatch = undefined;
  requestVersion += 1;
});
</script>

<template>
  <component
    :is="shell ? 'main' : 'section'"
    id="storefront-order-main"
    data-sf-redesign="v2"
    class="commerce-shell order-page transaction-result sf-order-page"
    :class="{ 'transaction-result--notice': canCheck || canReturn }"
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
        <p v-if="statusFacts" class="order-status-facts">
          Payment: {{ statusFacts.payment }} · Fulfillment: {{ statusFacts.fulfillment }}
        </p>
      </template>
    </div>
    <div v-if="canCheck || canReturn" class="status-actions">
      <button
        v-if="canCheck"
        type="button"
        class="status-action"
        :aria-disabled="checking"
        @click="loadOrder()"
      >
        {{ checking ? "Checking…" : error === "unavailable" ? "Try again" : "Check again" }}
      </button>
      <a
        v-else-if="error === 'invalid' && supportEmail"
        :href="`mailto:${supportEmail}`"
        class="status-action"
        >Contact support</a
      >
      <NuxtLink v-if="canReturn" class="status-action" to="/">Return to store</NuxtLink>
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
          <template v-if="access.order.shippingAddress.line2">
            {{ access.order.shippingAddress.line2 }}<br />
          </template>
          {{ access.order.shippingAddress.city }}<template v-if="access.order.shippingAddress.region">, {{ access.order.shippingAddress.region }}</template>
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
  </component>
</template>

<style scoped>
.sf-order-page {
  max-width: 720px;
  margin: 0 auto;
  padding: clamp(96px, 12vw, 136px) var(--sf-container-gutter, clamp(20px, 4vw, 48px)) 96px;
}

.sf-order-page .status-message {
  padding-bottom: 24px;
  border-bottom: 1px solid var(--sf-border-hairline);
}

.sf-order-page h1 {
  margin: 0 0 8px;
  font-size: clamp(1.5rem, 2.6vw, 2rem);
  font-weight: 500;
  letter-spacing: -0.025em;
  color: var(--sf-ink-primary);
}

.sf-order-page .status-reference,
.sf-order-page .order-email,
.sf-order-page .order-status-facts {
  margin: 4px 0 0;
  color: var(--sf-ink-secondary);
  font-size: 0.9375rem;
}

.sf-order-page .order-status-facts {
  color: var(--sf-ink-primary);
  font-weight: 500;
}

.sf-order-page .order-lines {
  list-style: none;
  margin: 24px 0;
  padding: 0;
  border-bottom: 1px solid var(--sf-border-hairline);
}

.sf-order-page .order-lines li {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-top: 1px solid var(--sf-border-hairline);
  font-variant-numeric: tabular-nums;
}

.sf-order-page .order-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sf-order-page .order-item small {
  color: var(--sf-ink-muted);
  font-size: 0.8125rem;
}

.sf-order-page .totals {
  margin: 0 0 28px;
  padding: 20px 24px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-media);
  background: var(--sf-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-variant-numeric: tabular-nums;
}

.sf-order-page .totals > div {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: 0.9375rem;
}

.sf-order-page .totals > div.total {
  padding-top: 10px;
  border-top: 1px solid var(--sf-border-hairline);
  font-weight: 600;
  color: var(--sf-ink-primary);
}

.sf-order-page .totals dt,
.sf-order-page .totals dd {
  margin: 0;
}

.sf-order-page .order-shipping {
  padding-top: 20px;
  border-top: 1px solid var(--sf-border-hairline);
}

.sf-order-page .order-shipping h2 {
  margin: 0 0 8px;
  font-size: 1rem;
  font-weight: 600;
}

.sf-order-page .order-shipping address {
  font-style: normal;
  color: var(--sf-ink-secondary);
  line-height: 1.6;
}

.sf-order-page .status-actions {
  margin-top: 24px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.sf-order-page .status-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 20px;
  border-radius: var(--sf-radius-control);
  border: 1px solid var(--sf-border-strong);
  background: var(--sf-bg-canvas);
  color: var(--sf-ink-primary);
  font-size: 0.9375rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}
</style>
