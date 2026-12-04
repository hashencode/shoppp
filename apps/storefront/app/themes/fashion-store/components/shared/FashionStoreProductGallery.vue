<script setup lang="ts">
import { Autoplay, Keyboard } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper/types";
import { Swiper, SwiperSlide } from "swiper/vue";
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import { fashionStoreAssetId } from "../../resources";

type PauseReason = "document-hidden" | "focus" | "hover" | "lightbox" | "reduced-motion";
interface ProductGalleryImage {
  alt: string;
  height: number;
  src: string;
  width: number;
}
const properties = defineProps<{
  images: readonly (ProductGalleryImage | string)[];
  paused: boolean;
  resolveAsset: ThemeAssetResolver;
}>();

const emit = defineEmits<{
  activeIndexChange: [index: number];
  open: [];
}>();

const productGalleryAutoplayDelayMs = 5_000;
const mainSwiper = shallowRef<SwiperInstance>();
const thumbnailSwiper = shallowRef<SwiperInstance>();
const activeIndex = ref(0);
const pauseReasons = reactive(new Set<PauseReason>());
const loopEnabled = computed(() => properties.images.length > 1);
let reducedMotionQuery: MediaQueryList | undefined;
let touchStart: { x: number; y: number } | undefined;

function sourceAsset(image: ProductGalleryImage | string): string {
  return typeof image === "string"
    ? properties.resolveAsset(fashionStoreAssetId(image))
    : image.src;
}

function imageAlt(image: ProductGalleryImage | string): string {
  return typeof image === "string" ? "" : image.alt;
}

function imageHeight(image: ProductGalleryImage | string): number {
  return typeof image === "string" ? 765 : image.height;
}

function imageKey(image: ProductGalleryImage | string): string {
  return typeof image === "string" ? image : image.src;
}

function imageWidth(image: ProductGalleryImage | string): number {
  return typeof image === "string" ? 600 : image.width;
}

function useHistoricalAssetFallback(image: ProductGalleryImage | string, event: Event): void {
  if (typeof image === "string") return;
  const element = event.currentTarget as HTMLImageElement;
  if (element.dataset.historicalFallback === "true") return;
  const filename = new URL(image.src, window.location.href).pathname
    .split("/")
    .at(-1)
    ?.replace(/^\d+-/, "");
  if (!filename || !/^demo-fashion-store-product-detail-\d+\.(?:jpe?g|webp)$/i.test(filename))
    return;
  element.dataset.historicalFallback = "true";
  element.src = properties.resolveAsset(fashionStoreAssetId(`images/${filename}`));
}

function syncAutoplay(): void {
  const swiper = mainSwiper.value;
  if (!swiper?.autoplay || !loopEnabled.value) return;
  if (pauseReasons.size > 0) swiper.autoplay.stop();
  else swiper.autoplay.start();
}

function setPause(reason: PauseReason, paused: boolean): void {
  if (pauseReasons.has(reason) === paused) return;
  if (paused) pauseReasons.add(reason);
  else pauseReasons.delete(reason);
  syncAutoplay();
}

function revealActiveThumbnail(swiper = thumbnailSwiper.value): void {
  const slide = swiper?.slides[activeIndex.value];
  if (!swiper || !slide) return;
  if (swiper.animating) {
    const renderedTranslate = Number(swiper.getTranslate());
    swiper.setTransition(0);
    swiper.setTranslate(renderedTranslate);
    swiper.animating = false;
  }
  const fullyVisibleClass = swiper.params.slideFullyVisibleClass;
  if (fullyVisibleClass && slide.classList.contains(fullyVisibleClass)) return;

  const viewportBox = swiper.el.getBoundingClientRect();
  const slideBox = slide.getBoundingClientRect();
  const horizontal = swiper.isHorizontal();
  const viewportStart = horizontal ? viewportBox.left : viewportBox.top;
  const viewportEnd = horizontal ? viewportBox.right : viewportBox.bottom;
  const slideStart = horizontal ? slideBox.left : slideBox.top;
  const slideEnd = horizontal ? slideBox.right : slideBox.bottom;
  if (slideStart >= viewportStart && slideEnd <= viewportEnd) return;

  const viewportDelta =
    slideStart < viewportStart ? viewportStart - slideStart : viewportEnd - slideEnd;
  const translateDelta = horizontal && swiper.rtlTranslate ? -viewportDelta : viewportDelta;
  swiper.translateTo(swiper.translate + translateDelta, Number(swiper.params.speed), false, true);
}

function syncActiveIndex(swiper = mainSwiper.value): void {
  if (!swiper) return;
  const index = swiper.realIndex;
  const changed = activeIndex.value !== index;
  activeIndex.value = index;
  if (changed) revealActiveThumbnail();
  emit("activeIndexChange", index);
}

function handleMainSwiper(swiper: SwiperInstance): void {
  mainSwiper.value = swiper;
  syncActiveIndex(swiper);
  syncAutoplay();
}

function handleThumbnailSwiper(swiper: SwiperInstance): void {
  thumbnailSwiper.value = swiper;
  revealActiveThumbnail(swiper);
}

function handleThumbnailResize(swiper: SwiperInstance): void {
  void nextTick(() => {
    if (!swiper.destroyed) revealActiveThumbnail(swiper);
  });
}

function select(index: number): void {
  const swiper = mainSwiper.value;
  if (!swiper || properties.images.length === 0) return;
  const normalizedIndex =
    ((index % properties.images.length) + properties.images.length) % properties.images.length;
  if (loopEnabled.value) swiper.slideToLoop(normalizedIndex);
  else swiper.slideTo(normalizedIndex);
}

function restoreImageFocus(hiddenPreview: Element | null): void {
  // Swiper selects a looped slide on the next frame. Its previous opener can then become inert.
  requestAnimationFrame(async () => {
    await nextTick();
    const slides = mainSwiper.value?.slidesEl;
    const focused = document.activeElement;
    const inactiveSlide = focused?.closest(".gallery-box[inert]");
    const canRestoreFocus =
      focused === document.body ||
      hiddenPreview?.contains(focused) ||
      slides?.contains(inactiveSlide ?? null);
    if (!slides || !canRestoreFocus) return;
    slides
      .querySelector<HTMLButtonElement>(".gallery-box:not([inert]) > button")
      ?.focus();
  });
}

function handleVisibility(): void {
  setPause("document-hidden", document.hidden);
}

function handleReducedMotion(): void {
  setPause("reduced-motion", reducedMotionQuery?.matches === true);
}

function handleFocusIn(): void {
  setPause("focus", true);
  mainSwiper.value?.keyboard?.enable();
}

function handleFocusOut(event: FocusEvent): void {
  const currentTarget = event.currentTarget as HTMLElement | null;
  if (currentTarget?.contains(event.relatedTarget as Node | null)) return;
  setPause("focus", false);
  mainSwiper.value?.keyboard?.disable();
}

function handleImageTouchStart(event: TouchEvent): void {
  const touch = event.changedTouches[0];
  if (touch) touchStart = { x: touch.clientX, y: touch.clientY };
}

function handleImageTouchEnd(event: TouchEvent): void {
  const start = touchStart;
  touchStart = undefined;
  const touch = event.changedTouches[0];
  if (!start || !touch) return;
  if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) <= 10) emit("open");
}

watch(
  () => properties.paused,
  (paused) => setPause("lightbox", paused),
  { immediate: true },
);

onMounted(() => {
  reducedMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  setPause("reduced-motion", reducedMotionQuery.matches);
  setPause("document-hidden", document.hidden);
  reducedMotionQuery.addEventListener("change", handleReducedMotion);
  document.addEventListener("visibilitychange", handleVisibility);
});

onBeforeUnmount(() => {
  reducedMotionQuery?.removeEventListener("change", handleReducedMotion);
  document.removeEventListener("visibilitychange", handleVisibility);
});

defineExpose({ restoreImageFocus, select });
</script>

<template>
  <div class="row overflow-hidden position-relative">
    <div
      class="col-12 col-lg-10 ps-30px md-ps-15px position-relative order-lg-2 product-image"
    >
      <Swiper
        class="product-image-slider"
        tabindex="0"
        role="group"
        aria-label="Product gallery"
        :modules="[Autoplay, Keyboard]"
        :loop="loopEnabled"
        :autoplay="
          loopEnabled
            ? { delay: productGalleryAutoplayDelayMs, disableOnInteraction: false }
            : false
        "
        :keyboard="{ enabled: false, onlyInViewport: true }"
        :speed="300"
        :watch-overflow="true"
        :prevent-clicks="true"
        :prevent-clicks-propagation="true"
        :data-gallery-index="activeIndex"
        :data-autoplay-delay="loopEnabled ? productGalleryAutoplayDelayMs : undefined"
        @swiper="handleMainSwiper"
        @slide-change="syncActiveIndex"
        @mouseenter="setPause('hover', true)"
        @mouseleave="setPause('hover', false)"
        @focusin="handleFocusIn"
        @focusout="handleFocusOut"
        @keydown.enter.prevent="emit('open')"
        @keydown.space.prevent="emit('open')"
      >
        <SwiperSlide
          v-for="(image, index) in images"
          :key="imageKey(image)"
          class="gallery-box"
          :inert="index !== activeIndex"
          :aria-hidden="index === activeIndex ? undefined : 'true'"
        >
          <button
            type="button"
            aria-label="Open product image preview"
            @click="emit('open')"
            @touchstart.passive="handleImageTouchStart"
            @touchend="handleImageTouchEnd"
            @touchcancel="touchStart = undefined"
          >
            <img
              class="w-100"
              :src="sourceAsset(image)"
              :alt="imageAlt(image)"
              :width="imageWidth(image)"
              :height="imageHeight(image)"
              draggable="false"
              @error="useHistoricalAssetFallback(image, $event)"
            />
          </button>
        </SwiperSlide>
      </Swiper>
    </div>
    <div class="col-12 col-lg-2 order-lg-1 position-relative single-product-thumb">
      <Swiper
        class="product-image-thumb slider-vertical"
        slides-per-view="auto"
        :space-between="15"
        :breakpoints="{ 992: { direction: 'vertical' } }"
        :speed="300"
        :watch-slides-progress="true"
        :watch-overflow="true"
        @swiper="handleThumbnailSwiper"
        @breakpoint="revealActiveThumbnail"
        @resize="handleThumbnailResize"
      >
        <SwiperSlide
          v-for="(image, index) in images"
          :key="imageKey(image)"
          :data-active="index === activeIndex ? 'true' : undefined"
        >
          <img
            class="w-100"
            :src="sourceAsset(image)"
            alt=""
            :width="imageWidth(image)"
            :height="imageHeight(image)"
            draggable="false"
            @error="useHistoricalAssetFallback(image, $event)"
          />
          <button
            type="button"
            class="fashion-product-thumb-control"
            :aria-label="`View product image ${index + 1}`"
            :aria-current="index === activeIndex ? 'true' : undefined"
            @click="select(index)"
          ></button>
        </SwiperSlide>
      </Swiper>
    </div>
  </div>
</template>

<style scoped>
.gallery-box > button:focus-visible {
  outline: 2px solid #232323;
  outline-offset: -4px;
}

.fashion-product-thumb-control:focus-visible {
  outline: 2px solid #232323;
  outline-offset: -3px;
}
</style>
