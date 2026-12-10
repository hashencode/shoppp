<script setup lang="ts">
defineProps<{
  visible: boolean;
  productName: string;
  priceLabel: string;
  variantSummary?: string;
  disabled: boolean;
  ctaLabel: string;
}>();

const emit = defineEmits<{
  add: [];
}>();
</script>

<template>
  <Transition name="sf-sticky-slide">
    <div v-if="visible" class="sf-sticky-bar" data-sf-mobile-sticky-bar>
      <div class="sf-sticky-meta">
        <span class="sf-sticky-name">{{ productName }}</span>
        <span class="sf-sticky-sub">
          <strong>{{ priceLabel }}</strong>
          <template v-if="variantSummary"> · {{ variantSummary }}</template>
        </span>
      </div>
      <button
        type="button"
        class="sf-sticky-cta"
        :disabled="disabled"
        @click="emit('add')"
      >
        {{ ctaLabel }}
      </button>
    </div>
  </Transition>
</template>

<style scoped>
.sf-sticky-bar {
  display: none;
}

@media (max-width: 991.98px) {
  .sf-sticky-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 950;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
    background: var(--sf-bg-glass, rgba(255, 255, 255, 0.92));
    backdrop-filter: saturate(180%) blur(18px);
    border-top: 1px solid var(--sf-border-hairline, rgba(17, 17, 17, 0.1));
    box-shadow: 0 -6px 24px rgba(17, 17, 17, 0.08);
  }

  .sf-sticky-meta {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .sf-sticky-name {
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--sf-ink-primary, #111111);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sf-sticky-sub {
    font-size: 0.8125rem;
    color: var(--sf-ink-secondary, #525252);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sf-sticky-cta {
    flex: 0 0 auto;
    min-height: 44px;
    padding: 0 20px;
    border: 0;
    border-radius: var(--sf-radius-control, 6px);
    background: var(--sf-action-primary-bg, #111111);
    color: var(--sf-action-primary-fg, #ffffff);
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
  }

  .sf-sticky-cta:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.sf-sticky-slide-enter-active,
.sf-sticky-slide-leave-active {
  transition: transform 220ms var(--sf-ease-drawer, cubic-bezier(0.32, 0.72, 0, 1)), opacity 180ms ease;
}
.sf-sticky-slide-enter-from,
.sf-sticky-slide-leave-to {
  transform: translateY(100%);
  opacity: 0;
}
</style>
