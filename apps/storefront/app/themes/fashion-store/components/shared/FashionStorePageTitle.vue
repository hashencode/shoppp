<script setup lang="ts">
import FashionStoreIcon from "./FashionStoreIcon.vue";
import { fashionStoreRoutePaths } from "../../page-contracts";

withDefaults(defineProps<{
  breadcrumbLabel?: string;
  collectionBreadcrumb?: boolean;
  compact?: boolean;
  title: string;
}>(), {
  breadcrumbLabel: undefined,
});

const sourceInlineGap = " ";
</script>

<template>
  <section
    class="top-space-margin half-section bg-gradient-very-light-gray"
    :class="{ 'catalog-page-title': compact }"
  >
    <div class="container">
      <div class="row align-items-center justify-content-center">
        <div class="col-12 col-xl-8 col-lg-10 text-center position-relative page-title-extra-large">
          <h1 class="alt-font fw-600 text-dark-gray mb-10px">{{ title }}</h1>
        </div>
        <nav class="col-12 breadcrumb breadcrumb-style-01 d-flex justify-content-center" aria-label="Breadcrumb">
          <ul>
            <li>
              <a :href="fashionStoreRoutePaths.home" data-fashion-store-route>Home</a
              ><FashionStoreIcon name="chevron-right" class="fashion-breadcrumb-separator" />
            </li>
            {{
              sourceInlineGap
            }}
            <li v-if="collectionBreadcrumb">
              <a :href="fashionStoreRoutePaths.collection" data-fashion-store-route>Collections</a
              ><FashionStoreIcon name="chevron-right" class="fashion-breadcrumb-separator" />
            </li>
            <li aria-current="page">{{ breadcrumbLabel ?? title }}</li>
          </ul>
        </nav>
      </div>
    </div>
  </section>
</template>

<style scoped>
section.catalog-page-title {
  padding-block: clamp(10px, 2vw, 26px);
}

.catalog-page-title h1 {
  margin-bottom: 4px !important;
  font-size: clamp(30px, 4vw, 48px);
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.catalog-page-title .breadcrumb ul {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  column-gap: 4px;
  font-size: 14px;
  line-height: 24px;
}

.catalog-page-title .fashion-breadcrumb-separator {
  margin-inline: 6px;
}

.breadcrumb a:focus-visible {
  outline: 2px solid currentcolor;
  outline-offset: 2px;
}

@media (576px <= width <= 991px) and (max-height: 500px) {
  section.catalog-page-title {
    padding-block: 8px;
  }

  .catalog-page-title .row > * {
    width: auto;
  }

  .catalog-page-title h1 {
    margin-bottom: 0 !important;
    font-size: 30px;
  }
}
</style>
