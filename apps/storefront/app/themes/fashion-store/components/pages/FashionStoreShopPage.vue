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

function colorSwatch(label: string): string | undefined {
  return properties.presentation.availableOptions?.colorSwatches?.[label];
}

function removeFilter(group: "color" | "size", event: MouseEvent): void {
  if (document.activeElement === event.currentTarget) filterToggle.value?.focus();
  delete activeFilters[group];
}

function clearActiveFilters(event: MouseEvent): void {
  if (document.activeElement === event.currentTarget) filterToggle.value?.focus();
  delete activeFilters.color;
  delete activeFilters.size;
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
            <div
              class="catalog-toolbar"
              :class="{ 'catalog-toolbar--sortable-only': !hasFilterOptions }"
            >
              <button
                v-if="hasFilterOptions"
                ref="filterToggle"
                type="button"
                class="catalog-filter-toggle"
                :class="{ 'is-active': selectedFilters.length > 0 }"
                :aria-controls="filterFieldsId"
                :aria-label="selectedFilters.length ? `Filters (${selectedFilters.length})` : 'Filters'"
                aria-haspopup="dialog"
                @click="openFilters"
              >
                <FashionStoreIcon name="sliders-horizontal" />
                <span>Filters</span>
                <span v-if="selectedFilters.length" class="catalog-filter-badge" aria-hidden="true">{{
                  selectedFilters.length
                }}</span>
              </button>
              <div v-if="selectedFilters.length" class="catalog-active-filters">
                <button
                  v-for="{ group, label } in selectedFilters"
                  :key="group"
                  type="button"
                  class="catalog-active-chip"
                  :aria-label="`Remove ${liveFilterLabels[group].toLowerCase()} filter: ${label}`"
                  @click="removeFilter(group, $event)"
                >
                  <span
                    v-if="group === 'color' && colorSwatch(label)"
                    class="catalog-swatch-dot"
                    :style="{ backgroundColor: colorSwatch(label) }"
                    aria-hidden="true"
                  ></span>
                  <span>{{ label }}</span>
                  <FashionStoreIcon name="x" />
                </button>
                <button
                  type="button"
                  class="catalog-active-clear"
                  @click="clearActiveFilters"
                >Clear</button>
              </div>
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
                          <span
                            v-if="group === 'color' && colorSwatch(option)"
                            class="catalog-swatch-dot"
                            :style="{ backgroundColor: colorSwatch(option) }"
                            aria-hidden="true"
                          ></span>
                          <span>{{ option }}</span>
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
                    <button
                      type="button"
                      class="catalog-clear"
                      :disabled="!draftHasSelection"
                      @click="clearDraftFilters"
                    >Clear filters</button>
                    <button type="button" class="catalog-filter-apply" :disabled="draftProductCount === undefined" @click="applyFilters">
                      {{ draftProductCount === undefined
                        ? (availabilityStatus === "failed" ? "View products" : "Checking availability…")
                        : `View ${draftProductCount} ${draftProductCount === 1 ? "product" : "products"}` }}
                    </button>
                  </div>
                </footer>
              </div>
            </dialog>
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
  margin-block-end: 20px;
  color: var(--dark-gray, #232323);
}

.catalog-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.catalog-filter-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 36px;
  padding: 0 13px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  background: #fff;
  color: inherit;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
}

.catalog-filter-toggle:hover {
  border-color: var(--dark-gray, #232323);
}

.catalog-filter-toggle.is-active {
  border-color: var(--dark-gray, #232323);
  box-shadow: inset 0 0 0 0.5px var(--dark-gray, #232323);
  background: #f5f5f5;
  font-weight: 600;
}

.catalog-filter-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--dark-gray, #232323);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
}

.catalog-active-filters {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.catalog-active-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px;
  border: 1px solid #dedede;
  border-radius: 4px;
  background: #f5f5f5;
  color: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  transition: border-color 120ms ease;
}

.catalog-active-chip:hover {
  border-color: var(--dark-gray, #232323);
}

.catalog-active-chip :deep(.fashion-store-icon) {
  width: 12px;
  height: 12px;
  color: #666;
}

.catalog-active-clear {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: #666;
  font-size: 13px;
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
  white-space: nowrap;
}

.catalog-active-clear:hover {
  color: var(--dark-gray, #232323);
}

.catalog-swatch-dot {
  flex: none;
  width: 11px;
  height: 11px;
  border-radius: 2px;
  box-shadow: inset 0 0 0 1px rgb(35 35 35 / 16%);
}

.catalog-result-count {
  margin-inline-start: auto;
  padding-inline-end: 4px;
  color: #707070;
  font-size: 13px;
  white-space: nowrap;
}

.catalog-toolbar--sortable-only .catalog-result-count {
  margin-inline-start: 0;
}

.catalog-controls .catalog-sort {
  width: auto;
  min-width: 0;
  height: 36px;
  min-height: 36px;
  margin: 0;
  padding: 0 32px 0 12px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  background-color: #fff;
  background-position: right 11px center;
  background-size: 12px;
  color: inherit;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.2;
  text-align: start;
  transition: border-color 120ms ease;
}

.catalog-toolbar--sortable-only .catalog-sort {
  margin-inline-start: auto;
}

.catalog-controls .catalog-sort:hover {
  border-color: var(--dark-gray, #232323);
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
  border-block-end: 1px solid #e8e8e8;
}

.catalog-filter-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.2;
}

.catalog-filter-header button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font-size: 20px;
}

.catalog-filter-header button:hover {
  background: #f3f3f3;
}

.catalog-filter-header button:focus-visible {
  outline: 2px solid var(--dark-gray, #232323);
  outline-offset: 0;
}

.catalog-filter-fields {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px 24px;
}

.catalog-filter-fields fieldset {
  min-width: 0;
  margin: 20px 0;
  padding: 0;
  border: 0;
}

.catalog-filter-fields legend {
  float: none;
  width: auto;
  margin-block-end: 10px;
  padding: 0;
  color: var(--dark-gray, #232323);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
}

.catalog-filter-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.catalog-filter-options button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-width: 44px;
  height: 36px;
  padding: 0 13px;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  background: #fff;
  color: var(--dark-gray, #232323);
  font-size: 13px;
  font-weight: 400;
  line-height: 1;
  white-space: nowrap;
  transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
}

.catalog-filter-options button:hover {
  border-color: var(--dark-gray, #232323);
}

.catalog-filter-options button[aria-pressed="true"] {
  border-color: var(--dark-gray, #232323);
  box-shadow: inset 0 0 0 0.5px var(--dark-gray, #232323);
  background: #f5f5f5;
  font-weight: 600;
}

.catalog-filter-footer {
  padding-block-end: max(16px, env(safe-area-inset-bottom));
  border-block-start: 1px solid #e8e8e8;
}

.catalog-filter-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.catalog-clear {
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dark-gray, #232323);
  font-size: 13.5px;
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.catalog-clear:disabled {
  color: #b0b0b0;
  text-decoration: none;
  cursor: default;
}

.catalog-filter-apply {
  width: 12rem;
  min-height: 44px;
  padding: 6px 16px;
  border: 1px solid var(--dark-gray, #232323);
  border-radius: 6px;
  background: var(--dark-gray, #232323);
  color: #fff;
  font-family: var(--alt-font);
  font-size: 14px;
  font-weight: 500;
}

.catalog-filter-apply:disabled {
  opacity: 0.6;
}

.catalog-controls :is(select, button):focus-visible {
  outline: 2px solid var(--dark-gray, #232323);
  outline-offset: 2px;
}

@media (max-width: 767px) {
  .catalog-filter-dialog {
    width: 100%;
  }

  .catalog-filter-options button {
    min-width: 48px;
    height: 44px;
    padding: 0 15px;
    font-size: 14px;
  }

  .catalog-filter-apply {
    flex: 1;
    min-width: 0;
  }
}

@media (max-width: 640px) {
  .catalog-filter-toggle {
    order: 1;
    flex: 1 1 calc(50% - 4px);
    min-width: 0;
    height: 44px;
    font-size: 14px;
  }

  .catalog-controls .catalog-sort {
    order: 2;
    flex: 1 1 calc(50% - 4px);
    width: calc(50% - 4px);
    height: 44px;
    min-height: 44px;
    margin-inline-start: 0;
    font-size: 14px;
  }

  .catalog-toolbar--sortable-only .catalog-sort {
    flex-basis: 100%;
    width: 100%;
  }

  .catalog-result-count {
    order: 3;
    margin-inline-start: 0;
    margin-inline-end: auto;
    padding: 2px 0;
    font-size: 13px;
  }

  .catalog-active-filters {
    order: 4;
    gap: 6px;
  }

  .catalog-active-chip {
    height: 32px;
    padding: 0 10px;
    font-size: 12.5px;
  }

  .catalog-active-clear {
    min-height: 32px;
    font-size: 12.5px;
  }
}

@media (max-width: 480px) {
  .catalog-filter-header,
  .catalog-filter-fields,
  .catalog-filter-footer {
    padding-inline: 16px;
  }
}
</style>
