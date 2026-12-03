<script setup lang="ts">
import { visibleBlockId } from "../../../../theme-engine/section-blocks";
import { useStorefrontEditorBlockId } from "../../../../theme-engine/editor-context";
import type { FashionStoreHomeSectionProperties } from "./home-section-context";
import {
  resolveFashionStoreHomeEditorial,
  resolveFashionStoreHomeSectionContext,
  resolveHomeAsset,
} from "./home-section-context";

const properties = defineProps<FashionStoreHomeSectionProperties>();
const editorBlockId = useStorefrontEditorBlockId(() => properties.instance);
const context = computed(() => resolveFashionStoreHomeSectionContext(properties.viewModel));
const editorial = computed(() =>
  resolveFashionStoreHomeEditorial(properties.viewModel, properties.instance),
);

function sourceAsset(sourcePath: string): string {
  return resolveHomeAsset(properties.resolveAsset, sourcePath);
}
</script>

<template>
  <section
    class="pt-0 pb-0 ps-7 pe-7 lg-ps-3 lg-pe-3 xs-p-0"
    data-home-section="categories"
    :data-presentation-variant="context.presentation.categories"
  >
    <div class="container-fluid">
      <div
        class="row row-cols-1 row-cols-xl-4 row-cols-lg-2 row-cols-md-2"
        data-anime='{ "el": "childs", "translateY": [-15, 0], "perspective": [1200,1200], "scale": [1.1, 1], "rotateX": [50, 0], "opacity": [0,1], "duration": 400, "delay": 100, "staggervalue": 200, "easing": "easeOutQuad" }'
      >
        <div
          v-for="(category, index) in editorial.categories" :data-editor-instance="editorBlockId('fashion-store.category', index)"
          :key="visibleBlockId(properties.instance, 'fashion-store.category', index) ?? category.name"
          class="col categories-style-02"
          :class="{ 'lg-mb-30px': index < 2, 'sm-mb-30px': index === 2 }"
        >
          <div class="categories-box">
            <a
              v-if="category.href"
              :href="category.href"
              :data-resource-id="category.resourceId"
              data-fashion-store-route
              :aria-label="`View ${category.name}`"
            >
              <img class="sm-w-100" alt="" :src="sourceAsset(category.sourceImage) || undefined" />
            </a>
            <div v-else>
              <img class="sm-w-100" alt="" :src="sourceAsset(category.sourceImage) || undefined" />
            </div>
            <div
              v-if="category.itemCount"
              class="border-color-transparent-dark-very-light border alt-font fw-500 text-dark-gray text-uppercase ps-15px pe-15px fs-11 lh-26 border-radius-100px d-inline-block position-absolute right-20px top-20px"
            >
              {{ category.itemCount }}
            </div>
            <div class="absolute-bottom-center bottom-40px md-bottom-25px">
              <a
                v-if="category.href"
                :href="category.href"
                :data-resource-id="category.resourceId"
                data-fashion-store-route
                class="btn btn-white btn-switch-text btn-round-edge btn-box-shadow fs-18 text-uppercase-inherit p-5 min-w-150px"
              >
                <span>
                  <span class="btn-double-text ls-0px" :data-text="category.name">{{
                    category.name
                  }}</span>
                </span>
              </a>
              <span
                v-else
                class="btn btn-white btn-switch-text btn-round-edge btn-box-shadow fs-18 text-uppercase-inherit p-5 min-w-150px"
                >{{ category.name }}</span
              >
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
