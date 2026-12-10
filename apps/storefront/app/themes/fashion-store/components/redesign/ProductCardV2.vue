<script setup lang="ts">
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import type { FashionStoreProductCardPresentation } from "../../contracts/product-card";
import { fashionStoreRoutePaths } from "../../page-contracts";
import { fashionStoreAssetId } from "../../resources";

const props = defineProps<{
  product: FashionStoreProductCardPresentation;
  resolveAsset: ThemeAssetResolver;
}>();

const emit = defineEmits<{
  addToBag: [product: FashionStoreProductCardPresentation];
}>();

const href = computed(() =>
  props.product.destination.kind === "available"
    ? props.product.destination.href
    : fashionStoreRoutePaths.product,
);

const imageSrc = computed(() => {
  const media = props.product.media;
  if (!media) return "";
  return media.kind === "url"
    ? media.src
    : props.resolveAsset(fashionStoreAssetId(media.path));
});

const imageAlt = computed(() => props.product.media?.alt ?? props.product.name);

const isDirectAdd = computed(
  () =>
    props.product.commerce?.staticPurchase.kind === "direct-add" ||
    props.product.controls.includes("add-to-cart"),
);
</script>

<template>
  <article class="sf-card" data-sf-product-card-v2>
    <div class="sf-card-media">
      <a :href="href" data-fashion-store-route class="sf-card-img-link">
        <img
          v-if="imageSrc"
          :src="imageSrc"
          :alt="imageAlt"
          loading="lazy"
        />
        <span v-else class="sf-card-placeholder" aria-hidden="true" />
      </a>
      <span v-if="product.badge" class="sf-card-badge">{{ product.badge }}</span>
      <button
        v-if="isDirectAdd"
        type="button"
        class="sf-card-quick-add"
        @click="emit('addToBag', product)"
      >
        Add to bag
      </button>
      <a
        v-else
        :href="href"
        data-fashion-store-route
        class="sf-card-quick-add"
      >
        View product
      </a>
    </div>

    <div class="sf-card-meta">
      <a :href="href" data-fashion-store-route class="sf-card-title">
        {{ product.name }}
      </a>
      <div class="sf-card-prices">
        <span class="sf-card-price">{{ product.priceLabel }}</span>
        <span v-if="product.compareAtPriceLabel" class="sf-card-compare">
          {{ product.compareAtPriceLabel }}
        </span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.sf-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sf-card-media {
  position: relative;
  aspect-ratio: 3 / 4;
  border-radius: var(--sf-radius-media, 8px);
  overflow: hidden;
  isolation: isolate;
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-card-img-link {
  display: block;
  width: 100%;
  height: 100%;
}

.sf-card-img-link img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sf-card-placeholder {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-card-badge {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 4px 10px;
  border-radius: var(--sf-radius-pill, 999px);
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(6px);
  color: var(--sf-ink-primary, #111111);
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.2;
}

.sf-card-quick-add {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--sf-radius-control, 6px);
  background: rgba(17, 17, 17, 0.94);
  color: #ffffff;
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  opacity: 0;
  transform: translate3d(0, 8px, 0);
  will-change: opacity, transform;
  transition:
    opacity 240ms ease,
    transform 240ms ease,
    background-color 160ms ease;
}

.sf-card:hover .sf-card-quick-add,
.sf-card:focus-within .sf-card-quick-add {
  opacity: 1;
  transform: translate3d(0, 0, 0);
}

.sf-card-quick-add:hover {
  background: #111111;
  color: #ffffff;
}

.sf-card-quick-add:active {
  transform: translate3d(0, 0, 0) scale(0.98);
}

.sf-card-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sf-card-title {
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1.35;
  color: var(--sf-ink-primary, #111111);
  text-decoration: none;
}

.sf-card-title:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.sf-card-prices {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-variant-numeric: tabular-nums;
}

.sf-card-price {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--sf-ink-primary, #111111);
}

.sf-card-compare {
  font-size: 0.8125rem;
  color: var(--sf-ink-muted, #767676);
  text-decoration: line-through;
}

@media (hover: none) {
  .sf-card-quick-add {
    opacity: 1;
    transform: none;
  }
}
</style>
