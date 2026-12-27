<script setup lang="ts">
import "./storefront-tokens.css";
import { storefrontEditorSelectionKey } from "../../../../theme-engine/editor-context";
import { campaignPresentation } from "../../contracts/block-destinations";
import { fashionStoreRoutePaths } from "../../page-contracts";
import type { FashionStoreHomeSectionProperties } from "../sections/home-section-context";
import {
  homeBlockDestinations,
  homeBlockImage,
  resolveHomeAsset,
} from "../sections/home-section-context";

const properties = defineProps<FashionStoreHomeSectionProperties>();
const route = useRoute();
const destinations = computed(() => homeBlockDestinations(properties.viewModel));
const selectedId = inject(storefrontEditorSelectionKey, undefined);

const heroVariant = computed<"framed" | "full-bleed">(() => {
  const queryVariant = route.query.hero;
  if (queryVariant === "full-bleed" || queryVariant === "framed") {
    return queryVariant;
  }
  const settingVariant =
    properties.instance.settings["hero-layout"] ??
    properties.instance.settings["hero-presentation"];
  return settingVariant === "full-bleed" ? "full-bleed" : "framed";
});

const slides = computed(() =>
  properties.instance.blocks
    .filter(({ visible, type }) => visible && type === "fashion-store.hero-slide")
    .map((block) => {
      const product = homeBlockImage(properties.viewModel, block.settings["product-image"]);
      const title = typeof block.settings.title === "string" ? block.settings.title : "";
      const campaign = campaignPresentation(block, destinations.value);
      return {
        ctaHref: campaign.href || fashionStoreRoutePaths.collection,
        ctaLabel: campaign.buttonLabel || "Explore collection",
        id: block.id,
        image: resolveHomeAsset(properties.resolveAsset, product),
        subtitle: campaign.price || "New season essentials",
        title: title || "Designed for everyday clarity.",
      };
    }),
);

const activeIndex = ref(0);

const activeSlide = computed(() => {
  const editorMatch = slides.value.find((s) => s.id === selectedId?.value);
  return editorMatch ?? slides.value[activeIndex.value] ?? slides.value[0];
});
</script>

<template>
  <section
    v-if="activeSlide"
    data-sf-redesign="v2"
    data-sf-home-hero-v2
    :data-sf-hero-variant="heroVariant"
    class="sf-hero"
    :class="`sf-hero--${heroVariant}`"
  >
    <div class="sf-hero-container">
      <div class="sf-hero-card">
        <div class="sf-hero-copy">
          <p class="sf-hero-eyebrow">{{ activeSlide.subtitle }}</p>
          <h1 class="sf-hero-title">{{ activeSlide.title }}</h1>
          <div class="sf-hero-actions">
            <a
              :href="activeSlide.ctaHref"
              data-fashion-store-route
              class="sf-hero-cta"
            >
              {{ activeSlide.ctaLabel }}
            </a>
            <a
              :href="fashionStoreRoutePaths.collection"
              data-fashion-store-route
              class="sf-hero-secondary"
            >
              Shop all
            </a>
          </div>

          <div v-if="slides.length > 1" class="sf-hero-dots" role="tablist" aria-label="Featured highlights">
            <button
              v-for="(slide, idx) in slides"
              :key="slide.id"
              type="button"
              role="tab"
              class="sf-hero-dot"
              :class="{ 'is-active': slide.id === activeSlide.id }"
              :aria-label="`Show slide ${idx + 1}`"
              :aria-selected="slide.id === activeSlide.id"
              @click="activeIndex = idx"
            />
          </div>
        </div>

        <div class="sf-hero-media">
          <Transition name="sf-hero-fade" mode="out-in">
            <img
              v-if="activeSlide.image"
              :key="activeSlide.image"
              :src="activeSlide.image"
              :alt="activeSlide.title"
              fetchpriority="high"
            />
          </Transition>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sf-hero {
  padding: 112px 0 40px !important;
}

.sf-hero--full-bleed {
  padding: 76px 0 0 !important;
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-hero-container {
  max-width: var(--sf-container-wide, 1360px);
  margin: 0 auto;
  padding-inline: var(--sf-container-gutter, clamp(20px, 4vw, 48px));
}

.sf-hero-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  align-items: center;
  gap: clamp(24px, 4.5vw, 56px);
  min-height: clamp(460px, calc(100svh - 208px), 640px);
  padding: clamp(28px, 4.5vw, 56px);
  border-radius: var(--sf-radius-media, 8px);
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-hero--full-bleed .sf-hero-card {
  padding: clamp(40px, 5vw, 72px) 0;
  min-height: clamp(500px, calc(100svh - 140px), 700px);
  border-radius: 0;
  background: transparent;
}

.sf-hero-copy {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 540px;
}

.sf-hero-eyebrow {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--sf-ink-muted, #767676);
}

.sf-hero-title {
  margin: 0;
  font-size: clamp(2.125rem, 4.2vw, 3.5rem);
  font-weight: 500;
  line-height: 1.08;
  letter-spacing: -0.03em;
  color: var(--sf-ink-primary, #111111);
}

.sf-hero-actions {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.sf-hero-cta,
.sf-hero-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 0 24px;
  border-radius: var(--sf-radius-control, 6px);
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1;
  text-decoration: none;
  transition: background-color 180ms ease, border-color 180ms ease;
}

.sf-hero-cta {
  background: var(--sf-action-primary-bg, #111111);
  color: var(--sf-action-primary-fg, #ffffff);
}

.sf-hero-cta:hover {
  background: var(--sf-action-primary-hover, #2b2b2b);
  color: #ffffff;
}

.sf-hero-secondary {
  border: 1px solid var(--sf-border-strong, rgba(17, 17, 17, 0.28));
  color: var(--sf-ink-primary, #111111);
}

.sf-hero-secondary:hover {
  background: rgba(17, 17, 17, 0.04);
}

.sf-hero-dots {
  margin-top: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.sf-hero-dot {
  width: 24px;
  height: 4px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: rgba(17, 17, 17, 0.18);
  cursor: pointer;
  transition: background-color 180ms ease, width 180ms ease;
}

.sf-hero-dot.is-active {
  width: 40px;
  background: var(--sf-ink-primary, #111111);
}

.sf-hero-media {
  display: flex;
  align-items: center;
  justify-content: center;
  height: clamp(320px, 52vh, 520px);
}

.sf-hero-media img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  display: block;
}

.sf-hero-fade-enter-active,
.sf-hero-fade-leave-active {
  transition: opacity 200ms ease;
}

.sf-hero-fade-enter-from,
.sf-hero-fade-leave-to {
  opacity: 0;
}

@media (max-width: 991.98px) {
  .sf-hero {
    padding: 92px 0 28px !important;
  }

  .sf-hero-card {
    grid-template-columns: 1fr;
    min-height: auto;
    padding: 28px 20px;
  }

  .sf-hero-media {
    height: 300px;
  }
}
</style>
