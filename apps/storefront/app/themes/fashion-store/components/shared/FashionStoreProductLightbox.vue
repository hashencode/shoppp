<script setup lang="ts">
import FashionStoreIcon from "./FashionStoreIcon.vue";
const properties = defineProps<{
  alt: string;
  current: number;
  height: number;
  src: string;
  total: number;
  width: number;
}>();

const emit = defineEmits<{
  closed: [];
  next: [];
  opened: [];
  previous: [];
  unavailable: [];
}>();

type BootstrapModal = {
  dispose(): void;
  hide(): void;
  show(relatedTarget?: Element): void;
};

const modal = ref<HTMLElement | null>(null);
const retryButton = ref<HTMLButtonElement | null>(null);
const loadFailed = ref(false);
let instance: BootstrapModal | undefined;
let loading: Promise<void> | undefined;
let mounted = false;
let openRequested = false;
let returnFocus: HTMLElement | undefined;

function rememberReturnFocus(): void {
  const activeElement = document.activeElement;
  if (activeElement instanceof HTMLElement && activeElement !== modal.value) {
    returnFocus = activeElement;
  }
}

function restoreFocus(): void {
  const target = returnFocus;
  returnFocus = undefined;
  if (target?.isConnected && !modal.value?.contains(target)) target.focus();
}

function handleOpened(): void {
  emit("opened");
}

function handleClosed(): void {
  restoreFocus();
  emit("closed");
}

async function createAndShow(): Promise<void> {
  const element = modal.value;
  if (!element) return;
  // Bootstrap publishes types for its package entry, not its independently loadable JS module.
  // @ts-expect-error bootstrap/js/dist/modal has no declaration file.
  const { default: Modal } = await import("bootstrap/js/dist/modal");
  if (!mounted || !openRequested || !modal.value) return;
  const nextInstance = new Modal(element, {
    backdrop: true,
    focus: true,
    keyboard: true,
  }) as BootstrapModal;
  instance = nextInstance;
  element.addEventListener("shown.bs.modal", handleOpened);
  element.addEventListener("hidden.bs.modal", handleClosed);
  nextInstance.show(returnFocus);
}

function open(): void {
  if (!mounted) return;
  openRequested = true;
  rememberReturnFocus();
  if (instance) {
    instance.show(returnFocus);
    return;
  }
  if (loading) return;
  loading = createAndShow()
    .catch(async () => {
      // Keep the gallery usable when the optional client module is unavailable.
      openRequested = false;
      loadFailed.value = true;
      emit("unavailable");
      await nextTick();
      retryButton.value?.focus();
    })
    .finally(() => {
      loading = undefined;
    });
}

function reloadForRetry(): void {
  window.location.reload();
}

function close(): void {
  openRequested = false;
  instance?.hide();
}

onMounted(() => {
  mounted = true;
});

onBeforeUnmount(() => {
  mounted = false;
  openRequested = false;
  const element = modal.value;
  element?.removeEventListener("shown.bs.modal", handleOpened);
  element?.removeEventListener("hidden.bs.modal", handleClosed);
  instance?.hide();
  instance?.dispose();
  instance = undefined;
});

defineExpose({ open });
</script>

<template>
  <div v-if="loadFailed" class="fashion-retry-notice fashion-product-lightbox-error" role="alert">
    <span>Product image preview could not load.</span>
    <button
      ref="retryButton"
      type="button"
      class="fashion-retry-button"
      @click="reloadForRetry"
    >Reload and retry</button>
  </div>
  <div
    ref="modal"
    class="modal fashion-product-lightbox"
    tabindex="-1"
    aria-label="Product image preview"
    @keydown.left.prevent="emit('previous')"
    @keydown.right.prevent="emit('next')"
  >
    <div class="modal-dialog modal-fullscreen m-0">
      <div class="modal-content border-0 rounded-0">
        <figure
          class="fashion-product-lightbox-figure"
          :style="{ '--preview-ratio': properties.width / properties.height }"
        >
          <img
            :src="properties.src"
            :alt="properties.alt"
            :width="properties.width"
            :height="properties.height"
          />
          <figcaption class="fashion-product-lightbox-caption">
            <span>{{ properties.alt }}</span>
            <span>{{ properties.current }} of {{ properties.total }}</span>
          </figcaption>
        </figure>

        <button
          class="fashion-product-lightbox-close"
          type="button"
          aria-label="Close product image preview"
          @click="close"
        >
          <FashionStoreIcon name="x" aria-hidden="true" />
        </button>
        <button
          v-if="properties.total > 1"
          class="fashion-product-lightbox-previous"
          type="button"
          aria-label="Previous preview image"
          @click="emit('previous')"
        >
          <FashionStoreIcon name="arrow-left" aria-hidden="true" />
        </button>
        <button
          v-if="properties.total > 1"
          class="fashion-product-lightbox-next"
          type="button"
          aria-label="Next preview image"
          @click="emit('next')"
        >
          <FashionStoreIcon name="arrow-right" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fashion-product-lightbox {
  overflow: hidden;
  background: transparent;
  color: #fff;
}

.fashion-product-lightbox-error {
  margin-top: 1rem;
}

.fashion-product-lightbox .modal-content {
  display: grid;
  place-items: center;
  height: 100%;
  background: rgb(11 11 11 / 80%);
}

:global(.modal-backdrop) {
  --bs-backdrop-opacity: 1;
  background: rgb(11 11 11 / 80%);
}

.fashion-product-lightbox-figure {
  display: flex;
  flex-direction: column;
  width: min(calc(100vw - 180px), calc((100dvh - 116px) * var(--preview-ratio)));
  max-height: calc(100dvh - 100px);
  margin: 0;
  animation: fashion-product-lightbox-fade 0.4s both;
}

.fashion-product-lightbox-figure img {
  display: block;
  width: 100%;
  height: auto;
  min-height: 0;
  object-fit: contain;
}

.fashion-product-lightbox-caption {
  display: flex;
  gap: 8px;
  justify-content: space-between;
  margin-top: 6px;
  color: #f3f3f3;
  font-size: 12px;
  line-height: 18px;
}

.fashion-product-lightbox-caption span:first-child {
  overflow-wrap: anywhere;
}

.fashion-product-lightbox-caption span:last-child {
  flex-shrink: 0;
  white-space: nowrap;
}

.fashion-product-lightbox button {
  position: absolute;
  z-index: 1;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: #fff;
  cursor: pointer;
}

.fashion-product-lightbox-close {
  top: 40px;
  right: 40px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: #fff !important;
  color: #232323 !important;
  font-size: 16px;
}

.fashion-product-lightbox-close:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.fashion-product-lightbox-previous,
.fashion-product-lightbox-next {
  top: 50%;
  width: 60px;
  height: 60px;
  font-size: 20px;
  transform: translateY(-50%);
}

.fashion-product-lightbox-previous {
  left: 30px;
}

.fashion-product-lightbox-next {
  right: 30px;
}

@keyframes fashion-product-lightbox-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (max-width: 800px) {
  .fashion-product-lightbox-figure {
    width: min(calc(100vw - 24px), calc((100dvh - 116px) * var(--preview-ratio)));
  }

  .fashion-product-lightbox-close {
    top: 8px;
    right: 12px;
    width: 44px;
    height: 44px;
    border-radius: 0;
    background: transparent !important;
  }

  .fashion-product-lightbox-close::before {
    position: absolute;
    inset: 7px;
    border-radius: 50%;
    background: rgb(255 255 255 / 74%);
    content: "";
  }

  .fashion-product-lightbox-close :deep(svg) {
    position: relative;
  }

  .fashion-product-lightbox-previous,
  .fashion-product-lightbox-next {
    top: auto;
    bottom: 8px;
    width: 44px;
    height: 44px;
    transform: none;
  }

  .fashion-product-lightbox-previous {
    left: 12px;
  }

  .fashion-product-lightbox-next {
    right: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fashion-product-lightbox-figure {
    animation: none;
  }
}
</style>
