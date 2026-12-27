<script setup lang="ts">
import "./storefront-tokens.css";
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import { storefrontEditorModeKey } from "../../../../theme-engine/editor-context";
import type { ProductPageModel } from "../../../../theme-engine/view-models";
import {
  normalizeFashionStoreProductPresentation,
  type FashionStoreProductPresentation,
  type FashionStoreProductRuntimeState,
} from "../../contracts/product-card";
import {
  useFashionStoreProductActionPort,
  validateFashionStoreProductReview,
} from "../../composables/useFashionStoreProductActionPort";
import { fashionStoreRoutePaths } from "../../page-contracts";
import { fashionStoreAssetId } from "../../resources";
import FashionStoreIcon from "../shared/FashionStoreIcon.vue";
import FashionStoreProductLightbox from "../shared/FashionStoreProductLightbox.vue";
import FashionStoreShell from "../shared/FashionStoreShell.vue";
import ProductCardV2 from "./ProductCardV2.vue";
import ProductDetailsAccordionV2, {
  type AccordionSectionItem,
} from "./ProductDetailsAccordionV2.vue";
import ProductGalleryV2, { type GalleryV2Image } from "./ProductGalleryV2.vue";
import ProductStickyBarV2 from "./ProductStickyBarV2.vue";
import StorefrontBagDrawer from "./StorefrontBagDrawer.vue";

const properties = defineProps<{
  instance?: unknown;
  resolveAsset: ThemeAssetResolver;
  viewModel: ProductPageModel;
}>();

const presentation = computed(() => normalizeFashionStoreProductPresentation(properties.viewModel));
const actionPort = useFashionStoreProductActionPort(presentation);
const canSubmitReview = !inject(storefrontEditorModeKey, false);

const runtimeProduct = ref<FashionStoreProductRuntimeState | null>(null);
const runtimeState = ref<{
  kind: "checking" | "error" | "ready";
  message: string;
}>({
  kind: actionPort.authoritative ? "checking" : "ready",
  message: actionPort.authoritative ? "Checking availability…" : "",
});
const hydrated = ref(false);
let revalidationVersion = 0;

// Option selection
const displayedOptionGroups = computed(() =>
  presentation.value.optionGroups.map((group) => {
    const releasedValues = group.values.filter((value) =>
      presentation.value.variants.some(({ optionValues }) => optionValues[group.name] === value),
    );
    return releasedValues.length === 1 ? { ...group, values: releasedValues } : group;
  }),
);

const fixedOptions = computed(() =>
  Object.fromEntries(
    displayedOptionGroups.value.flatMap(({ name, values }) =>
      values.length === 1 ? [[name, values[0]!] as const] : [],
    ),
  ),
);

function initialOptions(): Record<string, string> {
  return {
    ...fixedOptions.value,
    ...presentation.value.variants.find(({ selected }) => selected)?.optionValues,
  };
}

const selectedOptions = ref<Record<string, string>>(initialOptions());
const quantity = ref(1);
const optionError = ref("");
const galleryIndex = ref(0);
const pendingCartAdd = ref(false);
const bagDrawerOpen = ref(false);
const shareCopied = ref(false);
const showStickyBar = ref(false);
const primaryCtaRef = ref<HTMLElement | null>(null);
const lightbox = ref<InstanceType<typeof FashionStoreProductLightbox>>();

// Reviews form state
const reviewRating = ref(0);
const hoveredReviewRating = ref(0);
const reviewName = ref("");
const reviewEmail = ref("");
const reviewBody = ref("");
const reviewConsentAccepted = ref(false);
const reviewErrors = ref<Partial<Record<"rating" | "name" | "email" | "body" | "consent", string>>>(
  {},
);
const reviewFormState = ref<{ kind: "idle" | "saving" | "success" | "error"; message: string }>({
  kind: "idle",
  message: "",
});
let reviewSubmissionKey: string | null = null;

function sourceAsset(sourcePath: string): string {
  return properties.resolveAsset(fashionStoreAssetId(sourcePath));
}

function mediaSource(item: FashionStoreProductPresentation["gallery"][number] | undefined): string {
  if (!item) return "";
  return item.kind === "theme-asset" ? sourceAsset(item.path) : item.src;
}

const displayedVariants = computed(
  () => runtimeProduct.value?.variants ?? presentation.value.variants,
);

const displayedGallery = computed(
  () =>
    presentation.value.colorGalleries?.[selectedOptions.value.color ?? ""] ??
    presentation.value.gallery,
);

const galleryV2Images = computed<GalleryV2Image[]>(() =>
  displayedGallery.value.map((item) => ({
    alt: item.alt ?? presentation.value.name,
    src: mediaSource(item),
  })),
);

const activeLightboxImage = computed(() => {
  const item = displayedGallery.value[galleryIndex.value] ?? displayedGallery.value[0];
  if (!item) return { alt: presentation.value.name, height: 1200, src: "", width: 900 };
  return {
    alt: item.alt ?? presentation.value.name,
    height: item.kind === "url" ? item.height : 1200,
    src: mediaSource(item),
    width: item.kind === "url" ? item.width : 900,
  };
});

function openLightboxAt(index: number): void {
  galleryIndex.value = index;
  lightbox.value?.open();
}

function stepLightbox(delta: number): void {
  const total = displayedGallery.value.length;
  if (!total) return;
  galleryIndex.value = (galleryIndex.value + delta + total) % total;
}

const selectedVariant = computed(() =>
  displayedVariants.value.find((variant) =>
    displayedOptionGroups.value.every(
      ({ name }) => variant.optionValues[name] === selectedOptions.value[name],
    ),
  ),
);

const displayedPrice = computed(
  () => selectedVariant.value?.priceLabel ?? presentation.value.priceLabel,
);

const displayedCompareAtPrice = computed(() =>
  runtimeProduct.value
    ? selectedVariant.value?.compareAtPriceLabel
    : (selectedVariant.value?.compareAtPriceLabel ?? presentation.value.compareAtPriceLabel),
);

const selectedVariantSummary = computed(() =>
  displayedOptionGroups.value
    .map(({ name }) => selectedOptions.value[name])
    .filter(Boolean)
    .join(" / "),
);

const isOutOfStock = computed(
  () =>
    runtimeProduct.value?.availability === "out-of-stock" ||
    runtimeProduct.value?.availability === "unavailable" ||
    selectedVariant.value?.availability === "out-of-stock",
);

const productRuntimeStatus = computed<"checking" | "error" | "ready">(() => {
  if (runtimeState.value.kind === "error") return "error";
  if (actionPort.authoritative && (!hydrated.value || runtimeState.value.kind === "checking")) {
    return "checking";
  }
  return "ready";
});

const isVariantUnavailable = computed(
  () => displayedOptionGroups.value.length > 0 && !selectedVariant.value,
);

const addDisabled = computed(
  () =>
    presentation.value.purchaseStatus === "unverified" ||
    (actionPort.authoritative && !hydrated.value) ||
    (runtimeState.value.kind === "checking" && !pendingCartAdd.value) ||
    isOutOfStock.value ||
    isVariantUnavailable.value ||
    pendingCartAdd.value,
);

const primaryCtaLabel = computed(() => {
  if (pendingCartAdd.value) return "Adding…";
  if (isOutOfStock.value) return "Out of stock";
  if (isVariantUnavailable.value) return "Unavailable";
  if (runtimeState.value.kind === "checking" && actionPort.authoritative) {
    return "Checking availability…";
  }
  return "Add to bag";
});

// Truthful assurance lines — never render "Not available"
const assuranceLines = computed(() => {
  const lines: { icon: "truck" | "archive"; text: string }[] = [];
  const delivery = presentation.value.assurance?.deliverySummary?.trim();
  const returns = presentation.value.assurance?.shippingReturnsSummary?.trim();
  if (delivery && delivery.toLowerCase() !== "not available") {
    lines.push({ icon: "truck", text: delivery });
  }
  if (returns && returns.toLowerCase() !== "not available") {
    lines.push({ icon: "archive", text: returns });
  }
  return lines;
});

const accordionSections = computed<AccordionSectionItem[]>(() => {
  const sections: AccordionSectionItem[] = [];
  const descParagraphs = [
    presentation.value.descriptionDetail.text || presentation.value.description,
    ...presentation.value.descriptionDetail.bullets,
  ].filter(Boolean);

  if (descParagraphs.length) {
    sections.push({
      id: "description",
      title: "Description & materials",
      paragraphs: descParagraphs,
      defaultOpen: true,
    });
  }

  if (presentation.value.specifications.length) {
    sections.push({
      id: "details",
      title: "Specifications & care",
      specs: presentation.value.specifications,
    });
  }

  if (presentation.value.shipping) {
    sections.push({
      id: "shipping",
      title: "Shipping & returns",
      paragraphs: [
        presentation.value.shipping.standard,
        presentation.value.shipping.returnBody,
      ].filter(Boolean),
    });
  }

  return sections;
});

const hasPublishedReviews = computed(() => presentation.value.reviews.length > 0);
const showReviewsSection = computed(() => hasPublishedReviews.value || canSubmitReview);

function optionSwatchColor(groupName: string, value: string): string | undefined {
  const definition = presentation.value.optionDefinitions.find(
    (def) => def.name.toLowerCase() === groupName.toLowerCase(),
  );
  return definition?.values.find((entry) => entry.label === value)?.swatch;
}

function isOptionValueAvailable(groupName: string, value: string): boolean {
  return displayedVariants.value.some(
    (variant) =>
      variant.availability !== "out-of-stock" &&
      variant.optionValues[groupName] === value &&
      displayedOptionGroups.value.every(
        ({ name }) =>
          name === groupName ||
          !selectedOptions.value[name] ||
          variant.optionValues[name] === selectedOptions.value[name],
      ),
  );
}

function selectOption(groupName: string, value: string): void {
  selectedOptions.value = { ...selectedOptions.value, [groupName]: value };
  optionError.value = "";
  if (groupName.toLowerCase() === "color") {
    galleryIndex.value = 0;
  }
}

async function revalidateRuntime(): Promise<void> {
  if (!actionPort.authoritative || !actionPort.revalidate) return;
  const version = ++revalidationVersion;
  runtimeState.value = { kind: "checking", message: "Checking availability…" };
  try {
    const next = await actionPort.revalidate();
    if (version !== revalidationVersion) return;
    runtimeProduct.value = next;
    runtimeState.value = { kind: "ready", message: "" };
  } catch {
    if (version !== revalidationVersion) return;
    runtimeState.value = {
      kind: "error",
      message: "Live availability could not be verified. Please refresh and try again.",
    };
  }
}

async function addToBag(): Promise<void> {
  if (addDisabled.value) return;
  const missing = displayedOptionGroups.value.find(({ name }) => !selectedOptions.value[name]);
  if (missing || !selectedVariant.value) {
    optionError.value = `Please select a ${missing?.name.toLowerCase() ?? "variant"} before adding to your bag.`;
    return;
  }
  optionError.value = "";
  pendingCartAdd.value = true;
  try {
    const result = await actionPort.addToCart({
      currency: presentation.value.currency,
      media: displayedGallery.value[0],
      optionValues: selectedOptions.value,
      priceLabel: displayedPrice.value,
      productId: presentation.value.productId,
      productName: presentation.value.name,
      quantity: quantity.value,
      slug: presentation.value.slug,
      variantId: selectedVariant.value.id,
    });
    if (result.kind === "succeeded") {
      bagDrawerOpen.value = true;
    } else {
      runtimeState.value = { kind: "error", message: result.message };
    }
  } finally {
    pendingCartAdd.value = false;
  }
}

async function addRelatedToBag(
  related: FashionStoreProductPresentation["relatedProducts"][number],
): Promise<void> {
  const result = await actionPort.addToCart({
    currency: related.commerce?.currency ?? presentation.value.currency,
    media: related.media,
    optionValues: {},
    priceLabel: related.priceLabel,
    productId: related.productId,
    productName: related.name,
    quantity: 1,
    slug: related.commerce?.slug ?? related.productId,
    variantId:
      related.commerce?.staticPurchase.kind === "direct-add"
        ? related.commerce.staticPurchase.variantId
        : related.productId,
  });
  if (result.kind === "succeeded") {
    bagDrawerOpen.value = true;
  }
}

let shareResetTimer: ReturnType<typeof setTimeout> | undefined;
let reviewSubmissionFingerprint = "";

async function shareProduct(): Promise<void> {
  if (!import.meta.client) return;
  const url = window.location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title: presentation.value.name, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    shareCopied.value = true;
    if (shareResetTimer) clearTimeout(shareResetTimer);
    shareResetTimer = setTimeout(() => {
      shareCopied.value = false;
      shareResetTimer = undefined;
    }, 2200);
  } catch {
    // Ignore user cancellation
  }
}

async function submitReview(): Promise<void> {
  const errors = validateFashionStoreProductReview({
    body: reviewBody.value,
    consentAccepted: reviewConsentAccepted.value,
    displayName: reviewName.value,
    email: reviewEmail.value,
    rating: reviewRating.value,
  });
  reviewErrors.value = errors;
  if (Object.keys(errors).length) return;
  if (!actionPort.submitReview) return;

  if (!reviewConsentAccepted.value) return;
  const payload = {
    body: reviewBody.value.trim(),
    consentAccepted: true as const,
    displayName: reviewName.value.trim(),
    email: reviewEmail.value.trim(),
    rating: reviewRating.value,
  };
  const fingerprint = JSON.stringify(payload);
  if (!reviewSubmissionKey || fingerprint !== reviewSubmissionFingerprint) {
    reviewSubmissionFingerprint = fingerprint;
    reviewSubmissionKey = `review-${crypto.randomUUID()}`;
  }
  reviewFormState.value = { kind: "saving", message: "" };
  try {
    const result = await actionPort.submitReview(payload, reviewSubmissionKey);
    reviewSubmissionKey = null;
    reviewSubmissionFingerprint = "";
    reviewFormState.value = { kind: "success", message: result.message };
    reviewRating.value = 0;
    reviewName.value = "";
    reviewEmail.value = "";
    reviewBody.value = "";
    reviewConsentAccepted.value = false;
  } catch {
    reviewFormState.value = {
      kind: "error",
      message: "Your review could not be submitted right now. Please try again.",
    };
  }
}

let ctaObserver: IntersectionObserver | undefined;

onMounted(() => {
  hydrated.value = true;
  void revalidateRuntime();
  if (primaryCtaRef.value && typeof IntersectionObserver !== "undefined") {
    ctaObserver = new IntersectionObserver(
      (entries) => {
        showStickyBar.value = Boolean(entries[0] && !entries[0].isIntersecting);
      },
      { threshold: 0 },
    );
    ctaObserver.observe(primaryCtaRef.value);
  }
});

onBeforeUnmount(() => {
  ctaObserver?.disconnect();
  if (shareResetTimer) {
    clearTimeout(shareResetTimer);
    shareResetTimer = undefined;
  }
});

watch(
  () => presentation.value.productId,
  () => {
    selectedOptions.value = initialOptions();
    galleryIndex.value = 0;
    optionError.value = "";
    void revalidateRuntime();
  },
);
</script>

<template>
  <FashionStoreShell
    :resolve-asset="resolveAsset"
    :published-routes="presentation.publishedRoutes"
    :show-sticky-socials="false"
  >
    <main
      id="fashion-store-main"
      data-sf-redesign="v2"
      data-sf-product-v2
      :data-runtime-status="productRuntimeStatus"
      class="sf-pdp"
    >
      <div class="sf-pdp-container">
        <!-- Minimal Breadcrumb -->
        <nav class="sf-pdp-breadcrumb" aria-label="Breadcrumb">
          <ol>
            <li>
              <a :href="fashionStoreRoutePaths.home" data-fashion-store-route>Home</a>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <a :href="fashionStoreRoutePaths.collection" data-fashion-store-route>Shop</a>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page">{{ presentation.name }}</li>
          </ol>
        </nav>

        <!-- Core 2-Column Editorial + Sticky Buy Box -->
        <section class="sf-pdp-grid" aria-label="Product details">
          <ProductGalleryV2
            :images="galleryV2Images"
            :active-index="galleryIndex"
            :product-name="presentation.name"
            @select="galleryIndex = $event"
            @zoom="openLightboxAt"
          />

          <div class="sf-buybox">
            <div class="sf-buybox-sticky">
              <header class="sf-buybox-header">
                <p v-if="presentation.brand" class="sf-buybox-eyebrow">
                  {{ presentation.brand }}
                </p>
                <h1 class="sf-buybox-title">{{ presentation.name }}</h1>

                <div class="sf-buybox-price-row">
                  <span class="sf-buybox-price">{{ displayedPrice }}</span>
                  <span v-if="displayedCompareAtPrice" class="sf-buybox-compare">
                    {{ displayedCompareAtPrice }}
                  </span>
                  <span
                    v-if="hasPublishedReviews && presentation.reviewSummary.count > 0"
                    class="sf-buybox-rating"
                  >
                    <span class="sf-star-glyph" aria-hidden="true">★</span>
                    {{ presentation.reviewSummary.averageRating.toFixed(1) }}
                    <a href="#sf-reviews" class="sf-buybox-rating-link">
                      ({{ presentation.reviewSummary.count }})
                    </a>
                  </span>
                </div>

                <p v-if="presentation.description" class="sf-buybox-lead">
                  {{ presentation.description }}
                </p>
              </header>

              <!-- Variant Selectors -->
              <div v-if="displayedOptionGroups.length" class="sf-options">
                <fieldset
                  v-for="group in displayedOptionGroups"
                  :key="group.name"
                  class="sf-option-group"
                >
                  <legend class="sf-option-legend">
                    <span>{{ group.name }}</span>
                    <span v-if="selectedOptions[group.name]" class="sf-option-selected">
                      {{ selectedOptions[group.name] }}
                    </span>
                  </legend>

                  <div
                    :class="
                      group.name.toLowerCase() === 'color' ? 'sf-swatch-row' : 'sf-size-grid'
                    "
                  >
                    <button
                      v-for="value in group.values"
                      :key="value"
                      type="button"
                      :class="[
                        group.name.toLowerCase() === 'color' ? 'sf-swatch-btn' : 'sf-size-btn',
                        {
                          'is-selected': selectedOptions[group.name] === value,
                          'is-unavailable': !isOptionValueAvailable(group.name, value),
                        },
                      ]"
                      :aria-pressed="selectedOptions[group.name] === value"
                      :aria-label="`${group.name}: ${value}`"
                      @click="selectOption(group.name, value)"
                    >
                      <template v-if="group.name.toLowerCase() === 'color'">
                        <span
                          class="sf-swatch-dot"
                          :style="{
                            backgroundColor: optionSwatchColor(group.name, value) ?? '#d4d4d4',
                          }"
                        />
                      </template>
                      <template v-else>{{ value }}</template>
                    </button>
                  </div>
                </fieldset>
              </div>

              <p v-if="optionError" class="sf-inline-error" role="alert">
                {{ optionError }}
              </p>

              <!-- Primary Purchase Controls -->
              <div
                v-if="presentation.purchaseStatus !== 'unverified'"
                ref="primaryCtaRef"
                class="sf-purchase-row"
              >
                <div class="sf-qty-control" role="group" aria-label="Quantity">
                  <button
                    type="button"
                    class="sf-qty-btn"
                    :disabled="quantity <= 1"
                    aria-label="Decrease quantity"
                    @click="quantity = Math.max(1, quantity - 1)"
                  >
                    −
                  </button>
                  <span class="sf-qty-val">{{ quantity }}</span>
                  <button
                    type="button"
                    class="sf-qty-btn"
                    :disabled="quantity >= 20"
                    aria-label="Increase quantity"
                    @click="quantity = Math.min(20, quantity + 1)"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  class="sf-add-to-bag-btn"
                  :disabled="addDisabled"
                  data-sf-add-to-bag
                  @click="addToBag"
                >
                  {{ primaryCtaLabel }}
                </button>
              </div>

              <div
                v-if="runtimeState.kind === 'error' && runtimeState.message"
                class="sf-status-banner"
                role="alert"
              >
                <span class="sf-status-banner-text">{{ runtimeState.message }}</span>
                <button
                  type="button"
                  class="sf-status-retry-btn"
                  @click="revalidateRuntime"
                >
                  Try again
                </button>
              </div>

              <!-- Calm Assurance Strip -->
              <ul v-if="assuranceLines.length" class="sf-assurance-list" aria-label="Shipping and return highlights">
                <li v-for="line in assuranceLines" :key="line.text" class="sf-assurance-item">
                  <FashionStoreIcon :name="line.icon" class="sf-assurance-icon" />
                  <span>{{ line.text }}</span>
                </li>
              </ul>

              <!-- Utility Action: Functional Share -->
              <div class="sf-utility-row">
                <button type="button" class="sf-share-btn" @click="shareProduct">
                  <FashionStoreIcon name="share-2" class="sf-share-icon" />
                  <span>{{ shareCopied ? "Link copied" : "Share" }}</span>
                </button>
                <button
                  type="button"
                  class="sf-share-btn"
                  @click="bagDrawerOpen = true"
                >
                  <FashionStoreIcon name="shopping-bag" class="sf-share-icon" />
                  <span>Open bag</span>
                </button>
              </div>

              <!-- Details Accordion -->
              <ProductDetailsAccordionV2 :sections="accordionSections" />
            </div>
          </div>
        </section>
      </div>

      <!-- Reviews Section (full-width top divider, 1360px inner content rail) -->
      <section v-if="showReviewsSection" id="sf-reviews" class="sf-section sf-reviews-section">
        <div class="sf-pdp-container">
          <div class="sf-section-head">
            <h2 class="sf-section-title">Reviews</h2>
            <p v-if="hasPublishedReviews" class="sf-section-sub">
              {{ presentation.reviewSummary.averageRating.toFixed(1) }} out of 5 ·
              {{ presentation.reviewSummary.count }} reviews
            </p>
          </div>

          <div v-if="hasPublishedReviews" class="sf-reviews-grid">
            <article
              v-for="review in presentation.reviews.slice(0, 6)"
              :key="review.id ?? `${review.author}-${review.date}`"
              class="sf-review-card"
            >
              <div class="sf-review-top">
                <span class="sf-review-author">{{ review.author }}</span>
                <span class="sf-review-date">{{ review.date }}</span>
              </div>
              <p v-if="review.rating" class="sf-review-stars" :aria-label="`${review.rating} out of 5 stars`">
                {{ "★".repeat(review.rating) }}{{ "☆".repeat(5 - review.rating) }}
              </p>
              <p class="sf-review-text">{{ review.text }}</p>
            </article>
          </div>

          <form
            v-if="canSubmitReview && actionPort.submitReview"
            class="sf-review-form"
            novalidate
            @submit.prevent="submitReview"
          >
            <h3 class="sf-review-form-title">Write a review</h3>
            <div class="sf-review-form-grid">
              <label class="sf-field">
                <span>Name</span>
                <input v-model="reviewName" type="text" placeholder="Your name" required />
                <span v-if="reviewErrors.name" class="sf-field-error">{{ reviewErrors.name }}</span>
              </label>
              <label class="sf-field">
                <span>Email</span>
                <input v-model="reviewEmail" type="email" placeholder="you@example.com" required />
                <span v-if="reviewErrors.email" class="sf-field-error">{{ reviewErrors.email }}</span>
              </label>
              <div class="sf-field">
                <span>Rating</span>
                <div
                  class="sf-star-picker"
                  role="group"
                  aria-label="Choose rating"
                  @mouseleave="hoveredReviewRating = 0"
                >
                  <button
                    v-for="star in 5"
                    :key="star"
                    type="button"
                    class="sf-star-btn"
                    :class="{
                      'is-filled': star <= (hoveredReviewRating || reviewRating),
                      'is-hovered': hoveredReviewRating > 0 && star <= hoveredReviewRating,
                    }"
                    :aria-label="`${star} star${star > 1 ? 's' : ''}`"
                    :aria-pressed="reviewRating === star"
                    @mouseenter="hoveredReviewRating = star"
                    @focus="hoveredReviewRating = star"
                    @blur="hoveredReviewRating = 0"
                    @click="reviewRating = star"
                  >
                    ★
                  </button>
                </div>
                <span v-if="reviewErrors.rating" class="sf-field-error">{{ reviewErrors.rating }}</span>
              </div>
            </div>
            <label class="sf-field">
              <span>Your review</span>
              <textarea
                v-model="reviewBody"
                rows="4"
                placeholder="Share details on fit, finish, or daily use."
                required
              />
              <span v-if="reviewErrors.body" class="sf-field-error">{{ reviewErrors.body }}</span>
            </label>
            <label class="sf-consent">
              <input v-model="reviewConsentAccepted" type="checkbox" />
              <span>I agree to the terms and privacy policy for publishing this review.</span>
            </label>
            <span v-if="reviewErrors.consent" class="sf-field-error">{{ reviewErrors.consent }}</span>

            <p
              v-if="reviewFormState.message"
              :class="reviewFormState.kind === 'error' ? 'sf-inline-error' : 'sf-inline-success'"
              role="status"
            >
              {{ reviewFormState.message }}
            </p>

            <button
              type="submit"
              class="sf-submit-review-btn"
              :disabled="reviewFormState.kind === 'saving'"
            >
              {{ reviewFormState.kind === "saving" ? "Submitting…" : "Submit review" }}
            </button>
          </form>
        </div>
      </section>

      <!-- Related Products (full-width top divider, 1360px inner content rail) -->
      <section v-if="presentation.relatedProducts.length" class="sf-section sf-related-section">
        <div class="sf-pdp-container">
          <div class="sf-section-head">
            <h2 class="sf-section-title">You may also like</h2>
          </div>
          <div class="sf-related-grid">
            <ProductCardV2
              v-for="related in presentation.relatedProducts.slice(0, 4)"
              :key="related.productId"
              :product="related"
              :resolve-asset="resolveAsset"
              @add-to-bag="addRelatedToBag"
            />
          </div>
        </div>
      </section>

      <ProductStickyBarV2
        :visible="showStickyBar && presentation.purchaseStatus !== 'unverified'"
        :product-name="presentation.name"
        :price-label="displayedPrice"
        :variant-summary="selectedVariantSummary"
        :disabled="addDisabled"
        :cta-label="primaryCtaLabel"
        @add="addToBag"
      />

      <StorefrontBagDrawer
        :open="bagDrawerOpen"
        :source-asset="sourceAsset"
        @close="bagDrawerOpen = false"
      />

      <FashionStoreProductLightbox
        ref="lightbox"
        :alt="activeLightboxImage.alt"
        :current="galleryIndex + 1"
        :height="activeLightboxImage.height"
        :src="activeLightboxImage.src"
        :total="displayedGallery.length"
        :width="activeLightboxImage.width"
        @next="stepLightbox(1)"
        @previous="stepLightbox(-1)"
      />
    </main>
  </FashionStoreShell>
</template>

<style scoped>
.sf-pdp {
  padding: 112px 0 80px;
}

.sf-pdp-container {
  max-width: var(--sf-container-wide, 1360px);
  margin: 0 auto;
  padding-inline: var(--sf-container-gutter, clamp(20px, 4vw, 48px));
}

.sf-pdp-breadcrumb {
  margin-bottom: 18px;
}

.sf-pdp-breadcrumb ol {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 0.8125rem;
  line-height: 1.4;
  color: var(--sf-ink-muted);
}

.sf-pdp-breadcrumb a {
  color: var(--sf-ink-muted);
  text-decoration: none;
}

.sf-pdp-breadcrumb a:hover {
  color: var(--sf-ink-primary);
}

.sf-pdp-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(350px, 430px);
  gap: clamp(28px, 4vw, 52px);
  align-items: start;
}

.sf-buybox {
  align-self: stretch;
}

.sf-buybox-sticky {
  position: sticky;
  top: 108px;
  max-height: calc(100svh - 128px);
  overflow-y: auto;
  overscroll-behavior: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.sf-buybox-sticky::-webkit-scrollbar {
  display: none;
}

.sf-buybox-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sf-buybox-eyebrow {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--sf-ink-muted);
}

.sf-buybox-title {
  margin: 0;
  font-size: clamp(1.625rem, 2.4vw, 2.125rem);
  font-weight: 500;
  line-height: 1.18;
  letter-spacing: -0.025em;
  color: var(--sf-ink-primary);
}

.sf-buybox-price-row {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 10px;
}

.sf-buybox-price {
  font-size: 1.25rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--sf-ink-primary);
}

.sf-buybox-compare {
  font-size: 1rem;
  color: var(--sf-ink-muted);
  text-decoration: line-through;
  font-variant-numeric: tabular-nums;
}

.sf-buybox-rating {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.875rem;
  color: var(--sf-ink-primary);
}

.sf-star-glyph {
  color: #f59e0b;
}

.sf-buybox-rating-link {
  color: var(--sf-ink-muted);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.sf-buybox-lead {
  margin: 4px 0 0;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--sf-ink-secondary);
}

.sf-options {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.sf-option-group {
  margin: 0;
  padding: 0;
  border: 0;
}

.sf-option-legend {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--sf-ink-primary);
}

.sf-option-legend > span:first-child {
  text-transform: capitalize;
}

.sf-option-selected {
  font-weight: 400;
  color: var(--sf-ink-muted);
}

.sf-swatch-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.sf-swatch-btn {
  width: 40px;
  height: 40px;
  padding: 4px;
  border: 1.5px solid transparent;
  border-radius: 999px;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: border-color 150ms var(--sf-ease-micro);
}

.sf-swatch-btn.is-selected {
  border-color: var(--sf-ink-primary);
}

.sf-swatch-dot {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid rgba(17, 17, 17, 0.14);
}

.sf-size-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
  gap: 8px;
}

.sf-size-btn {
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
  background: var(--sf-bg-canvas);
  color: var(--sf-ink-primary);
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 150ms var(--sf-ease-micro),
    background-color 150ms var(--sf-ease-micro),
    color 150ms var(--sf-ease-micro);
}

.sf-size-btn:hover {
  border-color: var(--sf-border-strong);
}

.sf-size-btn.is-selected {
  border-color: var(--sf-action-primary-bg);
  background: var(--sf-action-primary-bg);
  color: var(--sf-action-primary-fg);
}

.sf-size-btn.is-unavailable {
  color: var(--sf-ink-muted);
  text-decoration: line-through;
  opacity: 0.6;
}

.sf-purchase-row {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 12px;
  align-items: stretch;
}

.sf-qty-control {
  display: grid;
  grid-template-columns: 36px 1fr 36px;
  align-items: stretch;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
  height: 52px;
}

.sf-qty-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--sf-ink-primary);
  font-size: 1.0625rem;
  line-height: 1;
  cursor: pointer;
}

.sf-qty-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.sf-qty-val {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-size: 0.9375rem;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.sf-add-to-bag-btn {
  min-height: 52px;
  padding: 0 24px;
  border: 0;
  border-radius: var(--sf-radius-control);
  background: var(--sf-action-primary-bg);
  color: var(--sf-action-primary-fg);
  font-size: 0.9375rem;
  font-weight: 500;
  letter-spacing: -0.005em;
  cursor: pointer;
  transition:
    background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
}

.sf-add-to-bag-btn:hover:not(:disabled) {
  background: var(--sf-action-primary-hover);
}

.sf-add-to-bag-btn:active:not(:disabled) {
  transform: scale(0.985);
}

.sf-add-to-bag-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.sf-assurance-list {
  list-style: none;
  margin: 0;
  padding: 16px 0 0;
  border-top: 1px solid var(--sf-border-hairline);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sf-assurance-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--sf-ink-secondary);
}

.sf-assurance-icon {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  color: var(--sf-ink-primary);
}

.sf-utility-row {
  display: flex;
  align-items: center;
  gap: 20px;
}

.sf-share-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--sf-ink-secondary);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
}

.sf-share-btn:hover {
  color: var(--sf-ink-primary);
}

.sf-share-icon {
  width: 15px;
  height: 15px;
}

.sf-status-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid rgba(180, 35, 24, 0.2);
  border-radius: var(--sf-radius-control);
  background: rgba(180, 35, 24, 0.04);
}

.sf-status-banner-text {
  font-size: 0.8125rem;
  line-height: 1.45;
  color: var(--sf-state-danger);
}

.sf-status-retry-btn {
  flex: 0 0 auto;
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid var(--sf-border-strong);
  border-radius: var(--sf-radius-control);
  background: var(--sf-bg-canvas);
  color: var(--sf-ink-primary);
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
}

.sf-status-retry-btn:hover {
  background: var(--sf-bg-subtle);
}

.sf-inline-error {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--sf-state-danger);
}

.sf-inline-success {
  margin: 0;
  font-size: 0.875rem;
  color: var(--sf-state-success);
}

.sf-section {
  margin-top: 72px;
  padding-top: 48px !important;
  border-top: 1px solid var(--sf-border-hairline);
}

.sf-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 28px;
}

.sf-section-title {
  margin: 0;
  font-size: clamp(1.375rem, 2vw, 1.75rem);
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: var(--sf-ink-primary);
}

.sf-section-sub {
  margin: 0;
  font-size: 0.875rem;
  color: var(--sf-ink-muted);
}

.sf-reviews-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  margin-bottom: 36px;
}

.sf-review-card {
  padding: 24px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-media);
  background: var(--sf-bg-canvas);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sf-review-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  font-size: 0.8125rem;
}

.sf-review-author {
  font-weight: 600;
  color: var(--sf-ink-primary);
}

.sf-review-date {
  color: var(--sf-ink-muted);
  font-variant-numeric: tabular-nums;
}

.sf-review-stars {
  margin: 0;
  font-size: 0.9375rem;
  line-height: 1;
  letter-spacing: 0.08em;
  color: #f59e0b;
}

.sf-review-text {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.65;
  color: var(--sf-ink-secondary);
}

.sf-review-form {
  max-width: 760px;
  padding: 28px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-media);
  background: var(--sf-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.sf-review-form-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 500;
  line-height: 1.3;
  letter-spacing: -0.015em;
  color: var(--sf-ink-primary);
}

.sf-review-form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.sf-field {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.4;
  color: var(--sf-ink-primary);
}

.sf-field input,
.sf-field textarea {
  width: 100%;
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
  background: var(--sf-bg-canvas);
  color: var(--sf-ink-primary);
  font-family: inherit;
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 1.5;
  transition: border-color 150ms ease;
}

.sf-field input:focus,
.sf-field textarea:focus {
  border-color: var(--sf-ink-primary);
}

.sf-field-error {
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--sf-state-danger);
}

.sf-star-picker {
  display: flex;
  gap: 2px;
  height: 44px;
  align-items: center;
}

.sf-star-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 1.375rem;
  line-height: 1;
  color: rgba(17, 17, 17, 0.2);
  cursor: pointer;
  transition: color 150ms ease, transform 150ms ease;
}

.sf-star-btn.is-filled {
  color: #f59e0b;
}

.sf-star-btn.is-hovered {
  color: #d97706;
  transform: scale(1.1);
}

.sf-consent {
  margin: 0;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--sf-ink-secondary);
  cursor: pointer;
}

.sf-consent input[type="checkbox"] {
  flex: 0 0 16px;
  width: 16px !important;
  height: 16px !important;
  margin: 2px 0 0 !important;
  padding: 0 !important;
  accent-color: var(--sf-ink-primary);
  cursor: pointer;
}

.sf-submit-review-btn {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 24px;
  border: 0;
  border-radius: var(--sf-radius-control);
  background: var(--sf-action-primary-bg);
  color: var(--sf-action-primary-fg);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.sf-submit-review-btn:hover:not(:disabled) {
  background: var(--sf-action-primary-hover);
}

.sf-related-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
}

@media (max-width: 991.98px) {
  .sf-pdp {
    padding: 88px 0 112px;
  }

  .sf-pdp-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .sf-buybox-sticky {
    position: static;
    max-height: none;
    overflow: visible;
    padding-right: 0;
  }

  .sf-reviews-grid,
  .sf-review-form-grid {
    grid-template-columns: 1fr;
  }

  .sf-related-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
}
</style>
