<script setup lang="ts">
export interface GalleryV2Image {
  src: string;
  alt: string;
}

const props = defineProps<{
  images: readonly GalleryV2Image[];
  activeIndex: number;
  productName: string;
}>();

const emit = defineEmits<{
  select: [index: number];
  zoom: [index: number];
}>();

const currentImage = computed(() => props.images[props.activeIndex] ?? props.images[0]);

function handleStep(delta: number): void {
  if (!props.images.length) return;
  const next = (props.activeIndex + delta + props.images.length) % props.images.length;
  emit("select", next);
}
</script>

<template>
  <div class="sf-gallery" data-sf-gallery>
    <!-- Viewport-fitted primary stage: fits 100% inside one screen (min 460px, max 740px) -->
    <div class="sf-gallery-stage" :class="{ 'sf-gallery-stage--single': images.length <= 1 }">
      <div v-if="images.length > 1" class="sf-gallery-thumbs" role="group" aria-label="Product views">
        <button
          v-for="(image, index) in images"
          :key="`${image.src}-${index}`"
          type="button"
          class="sf-gallery-thumb"
          :class="{ 'is-active': index === activeIndex }"
          :aria-label="`View image ${index + 1} of ${images.length}`"
          :aria-current="index === activeIndex ? 'true' : undefined"
          @click="emit('select', index)"
        >
          <img :src="image.src" :alt="image.alt || productName" loading="lazy" />
        </button>
      </div>

      <div class="sf-gallery-primary-wrap">
        <button
          v-if="currentImage"
          type="button"
          class="sf-gallery-primary"
          :aria-label="`Zoom ${currentImage.alt || productName}`"
          @click="emit('zoom', activeIndex)"
        >
          <Transition name="sf-img-fade" mode="out-in">
            <img
              :key="currentImage.src"
              :src="currentImage.src"
              :alt="currentImage.alt || productName"
              fetchpriority="high"
            />
          </Transition>
        </button>
        <div v-else class="sf-gallery-empty" aria-hidden="true" />

        <div v-if="images.length > 1" class="sf-gallery-controls">
          <span class="sf-gallery-counter">{{ activeIndex + 1 }} / {{ images.length }}</span>
          <div class="sf-gallery-arrows">
            <button
              type="button"
              class="sf-gallery-arrow"
              aria-label="Previous image"
              @click="handleStep(-1)"
            >
              ←
            </button>
            <button
              type="button"
              class="sf-gallery-arrow"
              aria-label="Next image"
              @click="handleStep(1)"
            >
              →
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Secondary editorial frames below the fold (COS / Fellow rhythm) -->
    <div v-if="images.length > 2" class="sf-gallery-editorial-grid">
      <button
        v-for="(image, idx) in images.slice(1, 5)"
        :key="`editorial-${image.src}-${idx}`"
        type="button"
        class="sf-gallery-editorial-tile"
        :aria-label="`Inspect detail view ${idx + 2}`"
        @click="emit('zoom', idx + 1)"
      >
        <img :src="image.src" :alt="image.alt || productName" loading="lazy" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.sf-gallery {
  --sf-gallery-stage-height: clamp(460px, calc(100svh - 196px), 740px);
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.sf-gallery-stage {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.sf-gallery-stage--single {
  grid-template-columns: minmax(0, 1fr);
}

.sf-gallery-thumbs {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: var(--sf-gallery-stage-height);
  overflow-y: auto;
  scrollbar-width: thin;
}

.sf-gallery-thumb {
  flex: 0 0 auto;
  width: 76px;
  aspect-ratio: 3 / 4;
  padding: 0;
  border: 1.5px solid transparent;
  border-radius: var(--sf-radius-media, 8px);
  overflow: hidden;
  background: var(--sf-bg-subtle, #f5f5f7);
  cursor: pointer;
  opacity: 0.72;
  transition:
    opacity 150ms var(--sf-ease-micro, ease),
    border-color 150ms var(--sf-ease-micro, ease);
}

.sf-gallery-thumb:hover,
.sf-gallery-thumb.is-active {
  opacity: 1;
}

.sf-gallery-thumb.is-active {
  border-color: var(--sf-ink-primary, #111111);
}

.sf-gallery-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sf-gallery-primary-wrap {
  position: relative;
  width: 100%;
  height: var(--sf-gallery-stage-height);
  border-radius: var(--sf-radius-media, 8px);
  overflow: hidden;
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-gallery-primary {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
}

.sf-gallery-primary img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
}

.sf-img-fade-enter-active,
.sf-img-fade-leave-active {
  transition: opacity 200ms ease;
}

.sf-img-fade-enter-from,
.sf-img-fade-leave-to {
  opacity: 0;
}

.sf-gallery-empty {
  width: 100%;
  height: 100%;
  background: var(--sf-bg-subtle, #f5f5f7);
}

.sf-gallery-controls {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  pointer-events: none;
}

.sf-gallery-counter {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 7px 12px;
  border-radius: var(--sf-radius-pill, 999px);
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(8px);
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--sf-ink-primary, #111111);
}

.sf-gallery-arrows {
  display: flex;
  gap: 8px;
  pointer-events: auto;
}

.sf-gallery-arrow {
  width: 38px;
  height: 38px;
  padding: 0;
  border: 1px solid rgba(17, 17, 17, 0.08);
  border-radius: var(--sf-radius-pill, 999px);
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(8px);
  color: var(--sf-ink-primary, #111111);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.9375rem;
  line-height: 1;
  transition: background-color 150ms ease, transform 150ms ease;
}

.sf-gallery-arrow:hover {
  background: #ffffff;
}

.sf-gallery-editorial-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.sf-gallery-editorial-tile {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  padding: 0;
  border: 0;
  border-radius: var(--sf-radius-media, 8px);
  overflow: hidden;
  background: var(--sf-bg-subtle, #f5f5f7);
  cursor: zoom-in;
}

.sf-gallery-editorial-tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

@media (max-width: 991.98px) {
  .sf-gallery-stage {
    grid-template-columns: 1fr;
  }

  .sf-gallery-primary-wrap {
    height: auto;
    aspect-ratio: 3 / 4;
  }

  .sf-gallery-thumbs {
    order: 2;
    flex-direction: row;
    max-height: none;
    overflow-x: auto;
    padding-bottom: 4px;
  }

  .sf-gallery-thumb {
    flex: 0 0 64px;
    width: 64px;
  }

  .sf-gallery-editorial-grid {
    display: none;
  }
}
</style>
