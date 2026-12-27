<script setup lang="ts">
import { Check } from "@lucide/vue";
import type { OrderAccess } from "@shoppp/contracts";

import {
  checkoutReturnCartRefreshKey,
  markPaymentReturnVisit,
  PAYMENT_RETURN_POLL_DELAYS_MS,
  readOrderAccess,
  resolvePaymentReturnState,
  type PaymentReturnState,
  type StoredOrderAccess,
} from "~/features/checkout/session";
import { catalogRelease } from "~/generated/catalog";
import { canonicalUrl } from "~/utils/seo";

const api = useCommerceApi();
const route = useRoute();
// Keep the payment provider's return query when hydrating this prerendered page.
if (import.meta.server) delete useNuxtApp().payload.path;
const returnIntent = computed(() => (route.query.return === "canceled" ? "canceled" : "success"));
const refreshAuthoritativeCart = inject(checkoutReturnCartRefreshKey, undefined);
const stored = ref<StoredOrderAccess | null>(null);
const access = ref<OrderAccess | null>(null);
const loading = ref(true);
const paymentState = ref<PaymentReturnState | null>(null);
const duplicateReturn = ref(false);
const heading = ref<HTMLElement | null>(null);
const cartRefreshFailed = ref(false);
let disposed = false;
let runVersion = 0;
let cancelDelay: (() => void) | undefined;
const message = computed(() => {
  if (loading.value || !paymentState.value) return "Checking payment status";
  const labels: Record<PaymentReturnState["kind"], string> = {
    canceled: "Payment was not confirmed",
    confirmed: "Payment confirmed",
    duplicate:
      access.value?.status === "paid"
        ? "Order already confirmed"
        : "Payment return already received",
    expired: "Payment session expired",
    failed: "Payment was not completed",
    invalid: "Payment status is unavailable",
    pending: "Payment confirmation is pending",
    retry: "Payment status could not be checked",
  };
  return labels[paymentState.value.kind];
});

useSeoMeta({ title: "Payment status | Shoppp", robots: "noindex, nofollow" });
useHead({
  link: [
    {
      rel: "canonical",
      href: canonicalUrl(catalogRelease.site.origin, "/checkout/complete"),
    },
  ],
  meta: [{ name: "referrer", content: "no-referrer" }],
});

async function focusResult(): Promise<void> {
  await nextTick();
  heading.value?.focus();
}

function waitForPollDelay(delay: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      cancelDelay = undefined;
      resolve();
    }, delay);
    cancelDelay = () => {
      window.clearTimeout(timer);
      cancelDelay = undefined;
      resolve();
    };
  });
}

async function checkPaymentStatus(): Promise<void> {
  const currentRun = ++runVersion;
  cancelDelay?.();
  const isCurrent = () => !disposed && runVersion === currentRun;
  loading.value = true;
  paymentState.value = null;
  cartRefreshFailed.value = false;
  if (!stored.value) {
    paymentState.value = resolvePaymentReturnState({});
    loading.value = false;
    await focusResult();
    return;
  }
  const delays = returnIntent.value === "canceled" ? ([0] as const) : PAYMENT_RETURN_POLL_DELAYS_MS;
  let requestFailed = false;
  for (const delay of delays) {
    if (delay) await waitForPollDelay(delay);
    if (!isCurrent()) return;
    try {
      const nextAccess = (await api.getOrderAccess(stored.value.token)).data;
      if (!isCurrent()) return;
      access.value = nextAccess;
      if (access.value.status !== "pending") break;
    } catch {
      if (!isCurrent()) return;
      requestFailed = true;
      break;
    }
  }
  if (!isCurrent()) return;
  paymentState.value = resolvePaymentReturnState({
    ...(access.value ? { access: access.value } : {}),
    duplicateReturn: duplicateReturn.value,
    requestFailed,
    returnIntent: returnIntent.value,
  });
  if (paymentState.value.cartDisposition === "refresh" && refreshAuthoritativeCart) {
    try {
      await refreshAuthoritativeCart();
    } catch {
      if (!isCurrent()) return;
      cartRefreshFailed.value = true;
    }
  }
  if (!isCurrent()) return;
  loading.value = false;
  await focusResult();
}

onMounted(async () => {
  const querySessionId =
    typeof route.query.session_id === "string" ? route.query.session_id : undefined;
  stored.value = readOrderAccess(querySessionId);
  if (stored.value) duplicateReturn.value = markPaymentReturnVisit(stored.value.attemptId);
  await checkPaymentStatus();
});

onBeforeUnmount(() => {
  disposed = true;
  runVersion += 1;
  cancelDelay?.();
});
</script>

<template>
  <main
    id="storefront-checkout-status-main"
    class="commerce-shell status-page transaction-result transaction-result--notice"
  >
    <section class="status-message" role="status" aria-live="polite" aria-atomic="true">
      <span
        v-if="!loading && access?.status === 'paid'"
        class="status-symbol status-symbol--success"
        aria-hidden="true"
      >
        <Check />
      </span>
      <h1 ref="heading" tabindex="-1">{{ message }}</h1>
      <template v-if="!loading && paymentState">
        <p v-if="paymentState.announcement">{{ paymentState.announcement }}</p>
        <p v-if="access?.status === 'paid'" class="status-reference">
          Order reference: <span>{{ access.order.publicReference }}.</span>
        </p>
        <p v-if="cartRefreshFailed">
          Your bag couldn't be refreshed. You can still view your order.
        </p>
      </template>
    </section>

    <div v-if="!loading" class="status-actions">
      <NuxtLink
        v-if="stored && access?.status === 'paid'"
        class="status-action"
        :to="`/orders/${stored.token}`"
      >
        View order
      </NuxtLink>
      <button
        v-if="
          paymentState?.kind === 'pending' ||
          paymentState?.kind === 'retry' ||
          (paymentState?.kind === 'duplicate' && access?.status === 'pending')
        "
        type="button"
        class="status-action"
        @click="checkPaymentStatus"
      >
        Retry status check
      </button>
      <NuxtLink v-if="access?.status !== 'paid'" class="status-action" to="/cart">
        Return to bag
      </NuxtLink>
    </div>
  </main>
</template>
