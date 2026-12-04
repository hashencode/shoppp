<script setup lang="ts">
import { Autoplay, EffectFade, Keyboard } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper/types";
import { Swiper, SwiperSlide } from "swiper/vue";

import type { ThemeAssetResolver } from "../../../theme-engine/assets";
import { storefrontEditorModeKey } from "../../../theme-engine/editor-context";
import type { FashionStoreDecorHeroSlide } from "../contracts/home-hero";
import { fashionStoreDecorHeroContract, fashionStoreDecorHeroSlides } from "../contracts/home-hero";
import { useFashionStoreDecorHeroMotion } from "../composables/useFashionStoreDecorHeroMotion";
import { useFashionStoreMotionViewport } from "../composables/useFashionStoreMotionViewport";
import plusJakartaFontUrl from "../assets/hero/plus-jakarta-sans-latin.woff2?url";
import FashionStoreIcon from "./shared/FashionStoreIcon.vue";

type HeroSlide = FashionStoreDecorHeroSlide & { customContent?: boolean };

useHead({
  link: [
    {
      as: "font",
      crossorigin: "anonymous",
      href: plusJakartaFontUrl,
      key: "fashion-store-plus-jakarta-font",
      rel: "preload",
      type: "font/woff2",
    },
  ],
});

const properties = defineProps<{
  resolveAsset: ThemeAssetResolver;
  slides?: readonly HeroSlide[];
}>();
const slides = computed<readonly HeroSlide[]>(() =>
  properties.slides ?? fashionStoreDecorHeroSlides.map((slide) => ({
    ...slide,
    product: properties.resolveAsset(slide.product),
  })),
);
const root = ref<HTMLElement>();
const editorMode = inject(storefrontEditorModeKey, false);
const swiper = shallowRef<SwiperInstance>();
const activeIndex = ref(0);
const initialized = ref(false);
const completedCycle = ref(false);
const documentHidden = ref(false);
const motion = useFashionStoreDecorHeroMotion(root);
const viewportVisible = useFashionStoreMotionViewport(root);
type MotionPauseReason = "document-hidden" | "reduced-motion" | "viewport-hidden";
const motionPauseReasons = computed(() => {
  const reasons = new Set<MotionPauseReason>();
  if (documentHidden.value) reasons.add("document-hidden");
  if (motion.reducedMotion.value) reasons.add("reduced-motion");
  if (!viewportVisible.value) reasons.add("viewport-hidden");
  return reasons;
});
const motionPauseReason = computed(() => [...motionPauseReasons.value].join(","));
const runtimeStatus = computed(() =>
  initialized.value && motion.ready.value ? "operational" : "static",
);

function handleSwiper(instance: SwiperInstance): void {
  swiper.value = instance;
  instance.autoplay?.stop();
  initialized.value = true;
  syncSuspension();
  syncInputBoundary();
}

function syncSuspension(): void {
  const instance = swiper.value;
  if (!instance?.autoplay) return;
  if (runtimeStatus.value !== "operational" || motionPauseReasons.value.size > 0) {
    instance.autoplay.stop();
  } else if (!completedCycle.value) instance.autoplay.start();
  motion.setSuspended(motionPauseReasons.value.size > 0);
}

function syncInputBoundary(): void {
  const instance = swiper.value;
  if (!instance) return;
  const enabled = runtimeStatus.value === "operational" && motion.phase.value === "idle";
  instance.allowTouchMove = enabled;
  instance.allowSlideNext = enabled;
  instance.allowSlidePrev = enabled;
  if (enabled) instance.keyboard.enable();
  else instance.keyboard.disable();
}

function handleSlideChange(instance: SwiperInstance): void {
  if (!motion.ready.value) {
    instance.slideTo(0, 0, false);
    return;
  }
  const prior = activeIndex.value;
  activeIndex.value = instance.realIndex;
  if (prior === slides.value.length - 1 && activeIndex.value === 0) {
    completedCycle.value = true;
    instance.autoplay?.stop();
  }
  const slide = instance.slides[instance.activeIndex] as HTMLElement | undefined;
  if (!slide) return;
  instance.autoplay?.stop();
  motion.animate(
    slide,
    () => {
      syncSuspension();
      syncInputBoundary();
    },
    () => {
      instance.slideTo(0, 0, false);
      activeIndex.value = 0;
      instance.autoplay?.stop();
      syncInputBoundary();
    },
  );
}

function requestNext(): void {
  if (runtimeStatus.value !== "operational" || motion.phase.value !== "idle") return;
  swiper.value?.slideNext();
}

function updateDocumentVisibility(): void {
  documentHidden.value = document.hidden;
}

onMounted(() => {
  updateDocumentVisibility();
  document.addEventListener("visibilitychange", updateDocumentVisibility);
});
onBeforeUnmount(() => document.removeEventListener("visibilitychange", updateDocumentVisibility));
watch([motion.ready, motionPauseReasons], syncSuspension);
watch([motion.ready, motion.phase], syncInputBoundary, { flush: "sync" });
</script>

<template>
  <section ref="root" class="fashion-store-decor-hero" aria-label="Featured furniture">
    <Swiper
      id="fashion-store-decor-hero"
      :modules="[Autoplay, EffectFade, Keyboard]"
      :slides-per-view="1"
      :speed="fashionStoreDecorHeroContract.transitionMs"
      :threshold="fashionStoreDecorHeroContract.swipeThresholdPx"
      :autoplay="{
        delay: fashionStoreDecorHeroContract.autoplayMs,
        disableOnInteraction: false,
        pauseOnMouseEnter: false,
      }"
      :keyboard="{ enabled: motion.ready.value, onlyInViewport: true }"
      :allow-touch-move="motion.ready.value"
      :lazy-preload-prev-next="fashionStoreDecorHeroContract.lazyPreloadPrevNext"
      :rewind="true"
      effect="fade"
      :fade-effect="{ crossFade: true }"
      class="fashion-store-decor-hero__swiper full-screen"
      :data-action-phase="motion.phase.value"
      :data-active-slide="activeIndex + 1"
      :data-motion-active-index="activeIndex"
      :data-motion-phase="motion.phase.value"
      :data-motion-ready="runtimeStatus === 'operational' ? 'true' : 'false'"
      :data-motion-paused="motionPauseReason"
      :data-runtime-status="runtimeStatus"
      @swiper="handleSwiper"
      @real-index-change="handleSlideChange"
    >
      <SwiperSlide
        v-for="(slide, index) in slides"
        :key="slide.id"
        class="fashion-store-hero-slide"
        :data-active="activeIndex === index ? 'true' : 'false'"
      >
        <article
          class="fashion-store-decor-hero__slide"
          :class="{ 'fashion-store-decor-hero__slide--custom': slide.customContent }"
          :data-editor-instance="editorMode ? slide.id : undefined"
          :data-hero-slide="index + 1"
          :style="{ backgroundColor: slide.background, color: slide.foreground }"
        >
          <div class="fashion-store-decor-hero__shape" data-hero-layer="shape"></div>
          <picture class="fashion-store-decor-hero__pattern" data-hero-layer="pattern">
            <source
              media="(max-width: 778px)"
              :srcset="properties.resolveAsset(slide.patternMobile)"
            />
            <img
              :src="properties.resolveAsset(slide.patternDesktop)"
              alt=""
              :loading="index === 0 ? 'eager' : 'lazy'"
              :fetchpriority="index === 0 ? 'high' : 'auto'"
            />
          </picture>
          <img
            class="fashion-store-decor-hero__product"
            data-hero-layer="product"
            :src="slide.product || undefined"
            alt=""
            :loading="index === 0 ? 'eager' : 'lazy'"
            :fetchpriority="index === 0 ? 'high' : 'auto'"
          />
          <div class="fashion-store-decor-hero__copy">
            <component :is="index === 0 ? 'h1' : 'h2'" data-hero-layer="title">{{
              slide.title
            }}</component>
            <p v-if="slide.price" data-hero-layer="price">
              Price starting from <strong>{{ slide.price }}</strong>
            </p>
            <a
              v-if="slide.href"
              :href="slide.href"
              class="btn btn-dark-gray btn-large btn-round-edge btn-box-shadow"
              data-fashion-store-route
              data-hero-layer="cta"
              ><FashionStoreIcon name="shopping-bag" />{{ slide.buttonLabel || "Shop Now" }}</a
            >
          </div>
          <div v-if="slides.length > 1" class="fashion-store-decor-hero__next">
            <button
              type="button"
              data-hero-layer="next"
              aria-label="Show next Hero slide"
              @click="requestNext"
            >
              Next
            </button>
            <button
              type="button"
              class="fashion-store-decor-hero__thumb"
              data-hero-layer="thumbnail"
              aria-label="Show next Hero slide"
              :style="{
                backgroundImage:
                  activeIndex === index
                    ? `url('${properties.resolveAsset(
                        slides[(index + 1) % slides.length]!.thumb,
                      )}')`
                    : 'none',
              }"
              @click="requestNext"
            ></button>
          </div>
        </article>
      </SwiperSlide>
    </Swiper>
  </section>
</template>

<style scoped>
@media (max-width: 480px), (481px <= width <= 1023px) and (max-height: 500px) {
  .fashion-store-decor-hero__slide--custom {
    display: grid;
    padding: calc(var(--fashion-store-shell-main-offset, 80px) + 12px) 16px 60px;
  }

  .fashion-store-decor-hero__slide--custom .fashion-store-decor-hero__copy {
    position: relative;
    inset: auto;
    width: auto;
    min-width: 0;
    transform: none;
  }

  .fashion-store-decor-hero__slide--custom [data-hero-layer="title"] {
    padding: 0;
    font-size: clamp(32px, 9vw, 44px);
    line-height: 1.08;
    letter-spacing: -0.025em;
    overflow-wrap: anywhere;
  }

  .fashion-store-decor-hero__slide--custom [data-hero-layer="price"] {
    margin: 8px 0 12px;
    font-size: 16px;
    line-height: 1.4;
  }

  .fashion-store-decor-hero__slide--custom .fashion-store-decor-hero__product {
    position: relative;
    inset: auto;
    width: 100%;
    height: 100%;
    min-height: 0;
    object-fit: contain;
    transform: none;
  }

  .fashion-store-decor-hero__slide--custom .fashion-store-decor-hero__next {
    height: 52px;
  }
}

@media (max-width: 480px) {
  .fashion-store-decor-hero,
  .fashion-store-decor-hero__swiper,
  .fashion-store-decor-hero__swiper :deep(.swiper-wrapper) {
    height: auto;
  }

  .fashion-store-hero-slide {
    display: flex;
    height: auto;
  }

  .fashion-store-decor-hero__slide {
    display: grid;
    grid-template: auto 1fr / minmax(0, 1fr);
    height: auto;
    padding: calc(var(--fashion-store-shell-main-offset, 80px) + 12px) 0 90px;
  }

  .fashion-store-decor-hero__slide--custom {
    padding-inline: 16px;
    padding-bottom: 60px;
  }

  .fashion-store-decor-hero__slide .fashion-store-decor-hero__copy {
    position: relative;
    inset: auto;
    grid-row: 1;
    width: 100%;
    transform: none;
  }

  .fashion-store-decor-hero__slide .fashion-store-decor-hero__product {
    position: relative;
    inset: auto;
    grid-row: 2;
    align-self: center;
    justify-self: center;
    width: 100%;
    height: 46vw;
    object-fit: contain;
    transform: none;
  }

  .fashion-store-decor-hero__slide:not(.fashion-store-decor-hero__slide--custom) .fashion-store-decor-hero__product {
    width: round(nearest, calc(100vw * 500 / 480), 1px);
    height: auto;
    transform: translateX(calc(100vw * 15 / 480));
  }
}

@media (481px <= width <= 1023px) and (max-height: 500px) {
  .fashion-store-decor-hero:has([data-hero-slide="1"].fashion-store-decor-hero__slide--custom) {
    height: 100svh;
    min-height: 0;
  }

  .fashion-store-decor-hero__slide--custom {
    grid-template: minmax(0, 1fr) / minmax(0, 4fr) minmax(0, 5fr);
    align-items: center;
    gap: 20px;
    padding-inline: clamp(24px, 5vw, 56px);
  }

  .fashion-store-decor-hero__slide--custom .fashion-store-decor-hero__copy {
    grid-area: 1 / 1;
  }

  .fashion-store-decor-hero__slide--custom .fashion-store-decor-hero__product {
    grid-area: 1 / 2;
  }
}
</style>
