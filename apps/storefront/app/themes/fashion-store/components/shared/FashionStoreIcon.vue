<script setup lang="ts">
import { computed } from "vue";
import { fashionStoreBrandIcons } from "../../icons/brands";
import {
  fashionStoreHeaderIcons,
  fashionStoreUiIcons,
  type FashionStoreIconName,
} from "../../icons/ui";

const properties = withDefaults(
  defineProps<{ name: FashionStoreIconName; filled?: boolean; strokeWidth?: number }>(),
  {
    filled: false,
    strokeWidth: 2,
  },
);
const uiIcon = computed(
  () => fashionStoreUiIcons[properties.name as keyof typeof fashionStoreUiIcons],
);
const headerIcon = computed(
  () => fashionStoreHeaderIcons[properties.name as keyof typeof fashionStoreHeaderIcons],
);
const brandIcon = computed(
  () => fashionStoreBrandIcons[properties.name as keyof typeof fashionStoreBrandIcons],
);
</script>

<template>
  <i class="fashion-store-icon" :data-fashion-store-icon="name" aria-hidden="true">
    <component
      :is="uiIcon"
      v-if="uiIcon"
      width="1em"
      height="1em"
      :fill="filled ? 'currentColor' : 'none'"
      :stroke-width="strokeWidth"
      aria-hidden="true"
      focusable="false"
    />
    <svg
      v-else-if="headerIcon"
      viewBox="0 -896 1024 1024"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path :d="headerIcon" transform="scale(1 -1)" />
    </svg>
    <svg
      v-else-if="brandIcon"
      :viewBox="brandIcon.viewBox"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path :d="brandIcon.path" />
    </svg>
  </i>
</template>

<style scoped>
.fashion-store-icon {
  display: inline-block;
  width: 1em;
  height: 1em;
  line-height: 1;
  font-style: normal;
  vertical-align: -0.125em;
  flex-shrink: 0;
}
.fashion-store-icon > svg {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
