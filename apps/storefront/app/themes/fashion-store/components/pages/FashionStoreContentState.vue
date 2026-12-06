<script setup lang="ts">
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import { resolveFashionStoreEditorMedia } from "../../resources";
import type {
  FashionStoreContentRouteKey,
  FashionStoreContentStatePresentation,
} from "../../contracts/content-presentation";
import FashionStoreAccordion from "../shared/FashionStoreAccordion.vue";
import FashionStorePageTitle from "../shared/FashionStorePageTitle.vue";
import FashionStoreProductCard from "../shared/FashionStoreProductCard.vue";

const properties = defineProps<{
  presentation: FashionStoreContentStatePresentation;
  resolveAsset: ThemeAssetResolver;
  route?: string;
}>();

const mediaSource = computed(() =>
  properties.presentation.media
    ? resolveFashionStoreEditorMedia(properties.resolveAsset, properties.presentation.media)
    : undefined,
);

const activeFaqIndex = ref<number | null>(0);
const defaultFaqItems = [
  {
    title: "When will my order ship and how are delivery rates calculated?",
    body: "Available shipping methods, carrier rates, and estimated delivery windows are confirmed for your destination during checkout before you pay. You will receive tracking details as soon as your parcel leaves our warehouse.",
  },
  {
    title: "What is your return and exchange policy?",
    body: "Unworn, unwashed items with original tags attached are eligible for return within 30 days of delivery. Contact our support team with your order reference before sending an item back so we can confirm return instructions.",
  },
  {
    title: "How do I check sizing and current availability?",
    body: "Each product page lists available colors, sizes, and live stock status before you add an item to your bag. If a size is marked out of stock, check back soon or contact support for restock guidance.",
  },
  {
    title: "How can I get help with an existing order?",
    body: "Use the contact channel listed on our Contact page or in your order receipt and include your public order reference. Please never share payment card numbers or passwords by email.",
  },
] as const;

const showFaqContent = computed(
  () => properties.route === "faq" && properties.presentation.state === "populated",
);

const displayMessage = computed(() => {
  const raw = properties.presentation.message;
  if (properties.route === "about" && raw.trim() === "Learn more about this store.") {
    return "Northline Apparel Studio designs modern wardrobe essentials around natural fabrics, relaxed tailoring, and enduring silhouettes. Every piece—from organic cotton shirts and knitwear to travel-ready layers—is made to pair effortlessly across seasons.";
  }
  if (properties.route === "faq" && raw.trim() === "Helpful answers from our team.") {
    return "Answers to common questions about shipping, returns, sizing, and orders.";
  }
  return raw;
});
</script>

<template>
  <FashionStorePageTitle :title="presentation.heading" />
  <section
    class="pt-0 pb-70px"
    data-fashion-store-content-state
    :data-content-state="presentation.state"
  >
    <div class="container text-center">
      <img
        v-if="presentation.media && mediaSource"
        :src="mediaSource"
        :alt="presentation.media.alt"
        :width="presentation.media.width"
        :height="presentation.media.height"
        class="w-100 mb-25px"
      />
      <p
        class="mx-auto mb-25px text-dark-gray fashion-content-state-message"
        :role="presentation.state === 'unavailable' ? 'status' : undefined"
      >
        {{ displayMessage }}
      </p>

      <div
        v-if="presentation.articles?.length"
        class="fashion-published-articles text-start mx-auto mb-35px"
      >
        <article
          v-for="article in presentation.articles"
          :key="article.href"
          class="fashion-published-article-card"
        >
          <h2 class="alt-font fs-22 fw-600 text-dark-gray mb-10px">
            <a :href="article.href" data-fashion-store-route class="text-dark-gray">
              {{ article.title }}
            </a>
          </h2>
          <p v-if="article.summary" class="mb-15px fashion-published-article-summary">
            {{ article.summary }}
          </p>
          <a
            :href="article.href"
            data-fashion-store-route
            class="fashion-recovery-secondary"
          >
            Read article
          </a>
        </article>
      </div>

      <div v-if="showFaqContent" class="fashion-live-faq text-start mx-auto mb-35px">
        <FashionStoreAccordion
          v-model="activeFaqIndex"
          id-prefix="fashion-live-faq"
          :items="defaultFaqItems"
          title-class="fw-500 fs-18"
        />
        <nav
          v-if="presentation.helpfulLinks?.length"
          class="fashion-faq-help-links mt-25px"
          aria-label="Helpful policies and support"
        >
          <a
            v-for="link in presentation.helpfulLinks"
            :key="link.target"
            :href="link.target"
            data-fashion-store-route
            class="fashion-faq-help-link"
          >
            {{ link.label }}
          </a>
        </nav>
      </div>

      <div class="fashion-recovery-actions">
        <a
          v-if="presentation.action?.target"
          :href="presentation.action.target"
          data-fashion-store-route
          class="btn btn-dark-gray btn-medium btn-round-edge"
          >{{ presentation.action.label }}</a
        >
        <a
          v-if="presentation.relatedAction?.target"
          :href="presentation.relatedAction.target"
          data-fashion-store-route
          class="fashion-recovery-secondary"
          >{{ presentation.relatedAction.label }}</a
        >
        <a href="/" data-fashion-store-route class="fashion-recovery-secondary">
          Return home
        </a>
      </div>
    </div>
  </section>
  <section
    v-if="presentation.products.length > 0"
    class="pt-0 pb-70px"
    aria-labelledby="fashion-store-content-recovery"
  >
    <div class="container">
      <h2 id="fashion-store-content-recovery" class="alt-font text-dark-gray fw-600 mb-30px">
        Continue shopping
      </h2>
      <ul
        class="shop-modern shop-wrapper grid grid-4col xl-grid-3col sm-grid-2col xs-grid-1col gutter-extra-large text-center fashion-wishlist-grid"
      >
        <FashionStoreProductCard
          v-for="product in presentation.products"
          :key="product.productId"
          :product="product"
          :resolve-asset="resolveAsset"
        />
      </ul>
    </div>
  </section>
</template>

<style scoped>
.fashion-content-state-message {
  max-width: 64ch;
  line-height: 1.7;
}

.fashion-published-articles {
  display: grid;
  gap: 20px;
  max-width: 780px;
}

.fashion-published-article-card {
  padding: 24px;
  border: 1px solid var(--extra-medium-gray, #e4e4e4);
  border-radius: 6px;
  background: #fff;
}

.fashion-published-article-card h2 a:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.fashion-published-article-summary {
  color: #484848;
  line-height: 1.65;
}

.fashion-live-faq {
  max-width: 780px;
}

.fashion-faq-help-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  padding-top: 16px;
  border-top: 1px solid var(--extra-medium-gray, #e4e4e4);
}

.fashion-faq-help-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  color: var(--dark-gray, #232323);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  transition: border-color 120ms ease;
}

.fashion-faq-help-link:hover {
  border-color: var(--dark-gray, #232323);
}

.fashion-wishlist-grid :deep(.shop-image) {
  aspect-ratio: 600 / 765;
  overflow: hidden;
}

.fashion-wishlist-grid :deep(.shop-image > a),
.fashion-wishlist-grid :deep(.shop-image > a > img),
.fashion-wishlist-grid :deep(.fashion-store-product-placeholder) {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
}

.fashion-wishlist-grid :deep(.shop-image > a > img) {
  object-fit: cover;
}

.fashion-recovery-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 12px 20px;
}

.fashion-recovery-secondary {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--dark-gray);
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
