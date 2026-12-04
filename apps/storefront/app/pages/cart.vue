<script setup lang="ts">
import CartSummary from "~/features/cart/CartSummary.vue";
import { useGuestCart } from "~/features/cart/use-guest-cart";
import { catalogRelease } from "~/generated/catalog";
import { canonicalUrl } from "~/utils/seo";

const { busy, cart, ensure, error, remove, update } = useGuestCart();
const canCheckDelivery = computed(() => Boolean(
  cart.value?.lines.length &&
  cart.value.adjustments.every(({ code }) => code === "destination_changed"),
));

useSeoMeta({ title: "Your bag | Shoppp", robots: "noindex, nofollow" });
useHead({ link: [{ rel: "canonical", href: canonicalUrl(catalogRelease.site.origin, "/cart") }] });
onMounted(() => ensure().catch(() => undefined));
</script>

<template>
  <div class="commerce-shell">
    <p class="eyebrow">Guest cart · saved on this device</p>
    <h1>Your bag</h1>
    <p v-if="busy && !cart" role="status">Loading your bag…</p>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <template v-if="cart">
      <CartSummary
        :cart="cart"
        :disabled="busy"
        heading-level="h2"
        @remove="(variantId) => remove(variantId)"
        @update="(variantId, quantity) => update(variantId, { quantity })"
      />
      <section v-if="cart.adjustments.length" class="adjustments" aria-labelledby="adjustments">
        <h2 id="adjustments">Review changes</h2>
        <p v-for="item in cart.adjustments" :key="item.key">{{ item.message }}</p>
      </section>
      <NuxtLink v-if="canCheckDelivery" class="cta" to="/checkout">
        Check delivery options
      </NuxtLink>
    </template>
  </div>
</template>
