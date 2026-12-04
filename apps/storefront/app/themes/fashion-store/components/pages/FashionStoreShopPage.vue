<script setup lang="ts">
import { runtimeCommercePortKey, type RuntimeCatalogVariant } from "../../../../theme-engine/runtime-commerce";
import { availableCollectionItems, type CatalogSort } from "../../contracts/catalog-presentation";
import FashionStoreIcon from "../shared/FashionStoreIcon.vue";
import { recordPreviewIntent } from "../../../../theme-engine/actions";
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import type {
  FashionStoreCatalogGridPresentation,
  FashionStoreShopFilterGroup,
} from "../../contracts/catalog-presentation";
import { fashionStoreRoutePaths } from "../../page-contracts";
import { fashionStoreAssetId } from "../../resources";
import FashionStoreCarousel from "../shared/FashionStoreCarousel.vue";
import FashionStorePageTitle from "../shared/FashionStorePageTitle.vue";
import FashionStoreProductCard from "../shared/FashionStoreProductCard.vue";
import FashionStoreShell from "../shared/FashionStoreShell.vue";

const properties = defineProps<{
  presentation: FashionStoreCatalogGridPresentation;
  resolveAsset: ThemeAssetResolver;
}>();

const activeFilters = reactive<Partial<Record<FashionStoreShopFilterGroup, string>>>({});
const filterGroups = ["category", "color", "size"] as const;
const commerce = inject(runtimeCommercePortKey);
const hydrated = ref(false);
onMounted(() => { hydrated.value = true; });
const sort = ref<CatalogSort>("featured");
const availability = shallowRef<RuntimeCatalogVariant[]>();
const availabilityStatus = ref<"idle" | "loading" | "failed">("idle");
const retryCount = ref(0);
const sortSelect = ref<HTMLSelectElement | null>(null);
const filterToggle = ref<HTMLButtonElement | null>(null);
const liveFilterGroups = ["color", "size"] as const;
const liveFilterLabels = { color: "Color", size: "Size" };
const filtersExpanded = ref(false);
const filterDialog = ref<HTMLDialogElement | null>(null);
const filterClose = ref<HTMLButtonElement | null>(null);
const draftFilters = reactive<{ color?: string; size?: string }>({});
const draftHasSelection = computed(() => Boolean(draftFilters.color || draftFilters.size));
const filterFieldsId = useId();
const hasFilterOptions = computed(() => Boolean(
  properties.presentation.availableOptions?.color.length ||
  properties.presentation.availableOptions?.size.length,
));
const selectedFilters = computed(() => liveFilterGroups.flatMap((group) => {
  const label = activeFilters[group];
  return label ? [{ group, label }] : [];
}));
const hasLiveSelection = computed(() => Boolean(properties.presentation.availableOptions &&
  (activeFilters.color || activeFilters.size || sort.value !== "featured")));
const currency = computed(() => properties.presentation.items[0]?.product.commerce?.currency);
const requestsAvailability = computed(() =>
  hasLiveSelection.value || (filtersExpanded.value && draftHasSelection.value),
);
watch([requestsAvailability, () => properties.presentation, retryCount], async ([requested], _, onCleanup) => {
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  availability.value = undefined;
  if (!requested || !currency.value || !commerce?.availableVariants) {
    availabilityStatus.value = "idle";
    return;
  }
  availabilityStatus.value = "loading";
  const ids = properties.presentation.items.map(({ product }) => product.productId);
  try {
    const variants = await commerce.availableVariants(currency.value, ids, controller.signal);
    if (controller.signal.aborted) return;
    availability.value = variants;
    availabilityStatus.value = "idle";
  } catch {
    if (!controller.signal.aborted) availabilityStatus.value = "failed";
  }
});
const visibleProducts = computed(() => {
  if (properties.presentation.availableOptions) {
    return hasLiveSelection.value && availability.value && currency.value
      ? availableCollectionItems(properties.presentation.items, availability.value, activeFilters, sort.value, currency.value)
      : properties.presentation.items;
  }
  return properties.presentation.items.filter(({ filters }) =>
    Object.entries(activeFilters).every(([group, value]) =>
      value ? filters[group as FashionStoreShopFilterGroup]?.includes(value) : true,
    ),
  );
});
function restoreFilterFocus(event: MouseEvent): void {
  if (document.activeElement === event.currentTarget) {
    (filtersExpanded.value ? filterClose.value : sortSelect.value)?.focus();
  }
}

const draftProductCount = computed(() => {
  if (!draftHasSelection.value) return properties.presentation.items.length;
  if (!availability.value || !currency.value) return undefined;
  return availableCollectionItems(
    properties.presentation.items, availability.value, draftFilters, "featured", currency.value,
  ).length;
});

function openFilters(): void {
  draftFilters.color = activeFilters.color;
  draftFilters.size = activeFilters.size;
  filterDialog.value?.showModal();
  filtersExpanded.value = true;
}

function closeFilters(): void {
  filterDialog.value?.close();
  filtersExpanded.value = false;
}

function applyFilters(): void {
  if (draftProductCount.value === undefined) return;
  activeFilters.color = draftFilters.color;
  activeFilters.size = draftFilters.size;
  closeFilters();
}

function clearDraftFilters(): void {
  delete draftFilters.color;
  delete draftFilters.size;
}

function toggleDraftFilter(group: "color" | "size", label: string): void {
  if (draftFilters[group] === label) delete draftFilters[group];
  else draftFilters[group] = label;
}

function removeFilter(group: "color" | "size", event: MouseEvent): void {
  if (document.activeElement === event.currentTarget) filterToggle.value?.focus();
  delete activeFilters[group];
}

function retryAvailability(event: MouseEvent): void {
  restoreFilterFocus(event);
  retryCount.value += 1;
}

const currentPage = ref(2);
const actionCount = ref(0);
const arrivalIndex = ref(0);
const arrivalCarousel = ref<{ next(): void; previous(): void }>();

const hasSidebar = computed(
  () =>
    properties.presentation.layout !== "none" &&
    (filterGroups.some((group) => properties.presentation.filters[group]?.length) ||
      properties.presentation.filters.tag?.length ||
      properties.presentation.arrivals.length > 0),
);
const rowClass = computed(() =>
  hasSidebar.value && properties.presentation.layout === "left" ? "row flex-row-reverse" : "row",
);
const gridColumnClass = computed(() =>
  !hasSidebar.value
    ? "col-12 md-mb-60px"
    : properties.presentation.layout === "left"
      ? "col-xxl-10 col-lg-9 ps-5 md-ps-15px md-mb-60px"
      : "col-xxl-10 col-lg-9 pe-5 md-pe-15px md-mb-60px",
);
const arrivalGroups = computed(() => properties.presentation.arrivals);

watch(
  () => properties.presentation,
  () => {
    for (const group of Object.keys(activeFilters) as FashionStoreShopFilterGroup[]) {
      delete activeFilters[group];
    }
    sort.value = "featured";
    closeFilters();
    currentPage.value = 2;
    arrivalIndex.value = 0;
  },
);

function sourceAsset(sourcePath: string): string {
  return properties.resolveAsset(fashionStoreAssetId(sourcePath));
}

function arrivalGroup(index: number) {
  const group = arrivalGroups.value[index];
  if (!group) throw new Error(`Missing Fashion Store arrival group ${index}.`);
  return group;
}

function toggleFilter(group: FashionStoreShopFilterGroup, label: string): void {
  if (activeFilters[group] === label) delete activeFilters[group];
  else activeFilters[group] = label;
}

function recordProductIntent(kind: "cart" | "quickView" | "wishlist"): void {
  const action = properties.presentation.productActions?.[kind];
  if (!action) return;
  recordPreviewIntent(action, "fashion-store.catalog.product");
  actionCount.value += 1;
}
</script>

<template>
  <FashionStoreShell
    v-bind="{ announcement: presentation.announcement }"
    :resolve-asset="resolveAsset"
    :show-sticky-socials="false"
  >
    <main
      id="fashion-store-main"
      data-fashion-store-shop
      data-runtime-status="ready"
      data-fashion-store-catalog-grid
      :data-layout="presentation.layout"
      :data-preview-intent-count="actionCount"
      :data-visible-product-count="visibleProducts.length"
      :data-active-tag="activeFilters.tag || undefined"
    >
      <FashionStorePageTitle
        :collection-breadcrumb="presentation.collectionBreadcrumb"
        :title="presentation.title"
        compact
      />
      <section class="catalog-body pt-0 ps-6 pe-6 lg-ps-2 lg-pe-2 sm-ps-0 sm-pe-0">
        <div class="container-fluid">
          <p v-if="presentation.description" class="text-center mb-3">
            {{ presentation.description }}
          </p>
          <div
            v-if="hydrated && commerce?.availableVariants && presentation.availableOptions && presentation.items.length"
            class="catalog-controls"
          >
            <div class="catalog-toolbar">
              <button
                v-if="hasFilterOptions"
                ref="filterToggle"
                type="button"
                class="catalog-filter-toggle"
                :aria-controls="filterFieldsId"
                aria-haspopup="dialog"
                @click="openFilters"
              >
                {{ selectedFilters.length ? `Filters (${selectedFilters.length})` : "Filters" }}
                <FashionStoreIcon name="plus" />
              </button>
              <span class="catalog-result-count">
                {{ visibleProducts.length }} {{ visibleProducts.length === 1 ? "product" : "products" }}
              </span>
              <select ref="sortSelect" v-model="sort" class="catalog-sort form-select" aria-label="Sort by">
                <option value="featured">Sort by: Featured</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
              </select>
            </div>
            <dialog
              v-if="hasFilterOptions"
              :id="filterFieldsId"
              ref="filterDialog"
              class="catalog-filter-dialog"
              :aria-labelledby="`${filterFieldsId}-title`"
              @cancel.prevent="closeFilters"
              @click.self="closeFilters"
            >
              <div class="catalog-filter-drawer">
                <header class="catalog-filter-header">
                  <h2 :id="`${filterFieldsId}-title`">Filters</h2>
                  <button ref="filterClose" type="button" aria-label="Close filters" autofocus @click="closeFilters">
                    <FashionStoreIcon name="x" />
                  </button>
                </header>
                <div class="catalog-filter-fields">
                  <template v-for="group in liveFilterGroups" :key="group">
                    <fieldset v-if="presentation.availableOptions[group].length">
                      <legend>{{ liveFilterLabels[group] }}</legend>
                      <div class="catalog-filter-options" :class="`catalog-filter-options--${group}`">
                        <button
                          v-for="option in presentation.availableOptions[group]"
                          :key="option"
                          type="button"
                          :aria-pressed="draftFilters[group] === option"
                          @click="toggleDraftFilter(group, option)"
                        >
                          {{ option }}
                          <FashionStoreIcon v-if="group === 'color' && draftFilters.color === option" name="check" />
                        </button>
                      </div>
                    </fieldset>
                  </template>
                </div>
                <footer class="catalog-filter-footer">
                  <p v-if="draftHasSelection && availabilityStatus === 'failed'" class="fashion-retry-notice">
                    <span>Couldn’t check availability.</span>
                    <button type="button" class="fashion-retry-button" @click="retryAvailability">Try again</button>
                  </p>
                  <div class="catalog-filter-actions">
                    <button type="button" class="catalog-clear text-decoration-underline" @click="clearDraftFilters">Clear filters</button>
                    <button type="button" class="catalog-filter-apply" :disabled="draftProductCount === undefined" @click="applyFilters">
                      {{ draftProductCount === undefined
                        ? (availabilityStatus === "failed" ? "View products" : "Checking availability…")
                        : `View ${draftProductCount} ${draftProductCount === 1 ? "product" : "products"}` }}
                    </button>
                  </div>
                </footer>
              </div>
            </dialog>
            <div v-if="selectedFilters.length" class="catalog-active-filters">
              <button
                v-for="{ group, label } in selectedFilters"
                :key="group"
                type="button"
                :aria-label="`Remove ${liveFilterLabels[group].toLowerCase()} filter: ${label}`"
                @click="removeFilter(group, $event)"
              >{{ label }} <FashionStoreIcon name="x" /></button>
            </div>
          </div>
          <p v-if="hasLiveSelection && availabilityStatus === 'loading'" role="status">Checking availability…</p>
          <p v-if="hasLiveSelection && availabilityStatus === 'failed'" class="fashion-retry-notice" role="status">
            <span>Couldn’t check availability. Showing the full collection.</span>
            <button
              type="button"
              class="fashion-retry-button"
              @click="retryAvailability"
            >Try again</button>
          </p>
          <div :class="rowClass">
            <div :class="gridColumnClass">
              <ul
                class="shop-modern shop-wrapper grid grid-4col xl-grid-3col sm-grid-2col xs-grid-1col gutter-extra-large text-center"
                aria-live="polite"
              >
                <li class="grid-sizer" aria-hidden="true"></li>
                <FashionStoreProductCard
                  v-for="product in visibleProducts"
                  :key="product.product.productId"
                  :product="product.product"
                  :resolve-asset="resolveAsset"
                  @intent="recordProductIntent"
                />
              </ul>
              <p v-if="visibleProducts.length === 0" class="text-center" role="status">
                {{ hasLiveSelection ? "No products match your selection." : presentation.emptyMessage }}
              </p>
              <div
                v-if="presentation.pagination && visibleProducts.length > 0"
                class="w-100 d-flex mt-4 justify-content-center md-mt-30px"
              >
                <ul class="pagination pagination-style-01 fs-13 fw-500 mb-0">
                  <li class="page-item">
                    <button
                      class="page-link"
                      type="button"
                      aria-label="Previous page"
                      @click="currentPage = Math.max(1, currentPage - 1)"
                    >
                      <FashionStoreIcon name="arrow-left" class="fs-18 d-xs-none" />
                    </button>
                  </li>
                  <li
                    v-for="number in 4"
                    :key="number"
                    class="page-item"
                    :class="{ active: currentPage === number }"
                  >
                    <button
                      class="page-link"
                      type="button"
                      :aria-current="currentPage === number ? 'page' : undefined"
                      @click="currentPage = number"
                    >
                      0{{ number }}
                    </button>
                  </li>
                  <li class="page-item">
                    <button
                      class="page-link"
                      type="button"
                      aria-label="Next page"
                      @click="currentPage = Math.min(4, currentPage + 1)"
                    >
                      <FashionStoreIcon name="arrow-right" class="fs-18 d-xs-none" />
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            <div v-if="hasSidebar" class="col-xxl-2 col-lg-3 shop-sidebar">
              <div v-for="group in filterGroups" :key="group" class="mb-30px">
                <span class="alt-font fw-500 fs-19 text-dark-gray d-block mb-10px"
                  >Filter by {{ group === "category" ? "categories" : group }}</span
                >
                <ul class="shop-filter fs-16" :class="`${group}-filter`">
                  <li v-for="option in presentation.filters[group] || []" :key="option.label">
                    <button
                      type="button"
                      :class="{ active: activeFilters[group] === option.label }"
                      :aria-pressed="activeFilters[group] === option.label"
                      @click="toggleFilter(group, option.label)"
                    >
                      <span
                        class="product-cb"
                        :class="group === 'color' ? 'product-color-cb' : 'product-category-cb'"
                        :style="option.swatch ? { backgroundColor: option.swatch } : undefined"
                      ></span
                      >{{ option.label }}
                    </button>
                    <span class="item-qty">{{ option.count }}</span>
                  </li>
                </ul>
              </div>

              <div v-if="arrivalGroups.length" class="mb-30px">
                <div class="d-flex align-items-center mb-20px">
                  <span class="alt-font fw-500 fs-19 text-dark-gray">New arrivals</span>
                  <div class="d-flex ms-auto">
                    <button
                      class="slider-one-slide-prev-1 icon-very-small swiper-button-prev slider-navigation-style-08 me-5px"
                      type="button"
                      aria-label="Previous arrivals"
                      @click="arrivalCarousel?.previous()"
                    >
                      <FashionStoreIcon name="arrow-left" class="text-dark-gray" />
                    </button>
                    <button
                      class="slider-one-slide-next-1 icon-very-small swiper-button-next slider-navigation-style-08 ms-5px"
                      type="button"
                      aria-label="Next arrivals"
                      @click="arrivalCarousel?.next()"
                    >
                      <FashionStoreIcon name="arrow-right" class="text-dark-gray" />
                    </button>
                  </div>
                </div>
                <FashionStoreCarousel
                  ref="arrivalCarousel"
                  class="slider-one-slide"
                  :slide-count="arrivalGroups.length"
                  :semantic-slide-count="arrivalGroups.length"
                  :autoplay-ms="5_000"
                  :speed-ms="300"
                  :loop="arrivalGroups.length > 1"
                  :slide-motion-layers="true"
                  :data-arrival-index="arrivalIndex"
                  tabindex="0"
                  aria-label="New arrivals carousel"
                  @active-index-change="arrivalIndex = $event"
                >
                  <template #default="{ index: groupIndex }">
                    <div class="shop-filter new-arribals">
                      <div
                        v-for="(product, index) in arrivalGroup(groupIndex)"
                        :key="product.id"
                        class="d-flex align-items-center"
                        :class="{ 'mb-20px': index < arrivalGroup(groupIndex).length - 1 }"
                      >
                        <figure class="mb-0">
                          <a
                            :href="fashionStoreRoutePaths.product"
                            data-fashion-store-route
                            :aria-label="product.name"
                            ><img
                              class="border-radius-4px w-80px"
                              :src="sourceAsset(product.sourceImage)"
                              alt=""
                              width="600"
                              height="765"
                          /></a>
                        </figure>
                        <div class="col ps-25px">
                          <a
                            :href="fashionStoreRoutePaths.product"
                            data-fashion-store-route
                            class="text-dark-gray alt-font fw-500 d-inline-block lh-normal"
                            >{{ product.name }}</a
                          >
                          <div class="fs-15 lh-normal">
                            <del class="me-5px fashion-store-compare-at-price">{{
                              product.originalPrice
                            }}</del
                            >{{ product.price }}
                          </div>
                        </div>
                      </div>
                    </div>
                  </template>
                </FashionStoreCarousel>
              </div>

              <div v-if="presentation.filters.tag?.length">
                <span class="alt-font fw-500 fs-19 text-dark-gray d-block mb-10px"
                  >Filter by tags</span
                >
                <div class="shop-filter tag-cloud fs-16">
                  <button
                    v-for="option in presentation.filters.tag"
                    :key="option.label"
                    type="button"
                    :class="{ active: activeFilters.tag === option.label }"
                    :aria-pressed="activeFilters.tag === option.label"
                    @click="toggleFilter('tag', option.label)"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  </FashionStoreShell>
</template>

<style scoped>
main[data-fashion-store-shop] > section.catalog-body {
  margin-top: 12px !important;
}

.catalog-controls {
  margin-block-end: 12px;
  color: var(--dark-gray, #232323);
}

.catalog-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 16px;
  min-height: 48px;
  border-block: 1px solid var(--extra-medium-gray, #e4e4e4);
}

.catalog-filter-toggle,
.catalog-active-filters button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font-weight: 500;
}

.catalog-filter-toggle {
  white-space: nowrap;
}

.catalog-result-count {
  color: var(--medium-gray, #666);
  font-size: 14px;
  white-space: nowrap;
}

.catalog-controls .catalog-sort {
  width: auto;
  min-width: 0;
  min-height: 44px;
  margin: 0;
  margin-inline-start: auto;
  padding: 4px 22px 4px 0;
  border: 0;
  background-position: right center;
  background-size: 12px;
  color: inherit;
  font-size: 16px;
  font-weight: 500;
  text-align: end;
}

:global(html:has(.catalog-filter-dialog[open])) {
  overflow: hidden;
}

.catalog-filter-dialog {
  position: fixed;
  inset: 0 0 0 auto;
  width: min(100%, 30rem);
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: #fff;
  color: inherit;
}

.catalog-filter-dialog::backdrop {
  background: rgb(0 0 0 / 40%);
}

.catalog-filter-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.catalog-filter-header,
.catalog-filter-footer {
  flex: none;
  padding: 16px 24px;
}

.catalog-filter-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-block-end: 1px solid var(--extra-medium-gray, #e4e4e4);
}

.catalog-filter-header h2 {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
}

.catalog-filter-header button,
.catalog-filter-options button,
.catalog-clear {
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
}

.catalog-filter-header button {
  font-size: 22px;
}

.catalog-filter-fields {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 24px;
}

.catalog-filter-fields fieldset {
  min-width: 0;
  margin: 18px 0;
}

.catalog-filter-fields legend {
  margin-block-end: 6px;
  font-size: 16px;
  font-weight: 600;
}

.catalog-filter-options,
.catalog-active-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.catalog-filter-options--color {
  flex-direction: column;
  gap: 0;
}

.catalog-filter-options--color button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  border-block-end: 1px solid var(--extra-medium-gray, #e4e4e4);
  text-align: start;
}

.catalog-filter-options button[aria-pressed="true"] {
  font-weight: 600;
}

.catalog-filter-options--size button[aria-pressed="true"] {
  text-decoration: underline;
  text-underline-offset: 5px;
}

.catalog-filter-footer {
  padding-block-end: max(16px, env(safe-area-inset-bottom));
  border-block-start: 1px solid var(--extra-medium-gray, #e4e4e4);
}

.catalog-filter-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.catalog-filter-apply {
  width: 12rem;
  min-height: 44px;
  padding: 6px 16px;
  border: 1px solid var(--dark-gray, #232323);
  border-radius: 8px;
  background: var(--dark-gray, #232323);
  color: #fff;
  font-family: var(--alt-font);
  font-weight: 500;
}

.catalog-filter-apply:disabled {
  opacity: 0.6;
}

@media (max-width: 767px) {
  .catalog-filter-dialog { width: 100%; }

  .catalog-filter-apply {
    flex: 1;
    min-width: 0;
  }
}

.catalog-active-filters button {
  min-width: 44px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.catalog-controls :is(select, button):focus-visible {
  outline: 2px solid #232323;
  outline-offset: 2px;
}

@media (max-width: 480px) {
  .catalog-toolbar {
    column-gap: 8px;
  }

  .catalog-filter-toggle,
  .catalog-controls .catalog-sort {
    font-size: 14px;
  }

  .catalog-filter-toggle {
    gap: 4px;
  }

  .catalog-result-count {
    font-size: 13px;
  }

  .catalog-controls .catalog-sort {
    padding-inline-end: 17px;
  }

  .catalog-filter-header,
  .catalog-filter-fields,
  .catalog-filter-footer {
    padding-inline: 16px;
  }
}
</style>
