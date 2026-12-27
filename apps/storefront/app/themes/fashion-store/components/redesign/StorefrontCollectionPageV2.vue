<script setup lang="ts">
import "./storefront-tokens.css";
import { storefrontActionAdapterKey } from "../../../../theme-engine/actions";
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import { storefrontEditorPathKey } from "../../../../theme-engine/editor-context";
import {
  liveCommerceModeKey,
  runtimeCommercePortKey,
  type RuntimeCatalogVariant,
} from "../../../../theme-engine/runtime-commerce";
import type { PresentationViewModel } from "../../../../theme-engine/view-models";
import {
  availableCollectionItems,
  normalizeFashionStoreCatalogPresentation,
  type CatalogSort,
  type FashionStoreCollectionCardPresentation,
  type FashionStoreShopFilterGroup,
} from "../../contracts/catalog-presentation";
import type { FashionStoreProductCardPresentation } from "../../contracts/product-card";
import { useFashionStorePreviewCart } from "../../composables/useFashionStorePreviewCart";
import { fashionStoreRoutePaths } from "../../page-contracts";
import { fashionStoreAssetId } from "../../resources";
import FashionStoreIcon from "../shared/FashionStoreIcon.vue";
import FashionStoreShell from "../shared/FashionStoreShell.vue";
import ProductCardV2 from "./ProductCardV2.vue";
import StorefrontBagDrawer from "./StorefrontBagDrawer.vue";

const properties = defineProps<{
  instance?: unknown;
  resolveAsset: ThemeAssetResolver;
  viewModel: PresentationViewModel;
}>();

const router = useRouter();
const editorPath = inject(storefrontEditorPathKey, undefined);
const liveMode = inject(liveCommerceModeKey, false);
const commerce = inject(runtimeCommercePortKey, null);
const actionAdapter = inject(storefrontActionAdapterKey, null);
const previewCart = useFashionStorePreviewCart();
const addToBagError = ref("");

const presentation = computed(() =>
  normalizeFashionStoreCatalogPresentation(
    properties.viewModel,
    editorPath?.value ?? router.currentRoute.value.path,
  ),
);

const gridPresentation = computed(() =>
  presentation.value.variant === "grid" ? presentation.value : undefined,
);

const activeFilters = reactive<Partial<Record<FashionStoreShopFilterGroup, string>>>({});
const sort = ref<CatalogSort>("featured");
const availability = shallowRef<RuntimeCatalogVariant[]>();
const availabilityStatus = ref<"idle" | "loading" | "failed">("idle");
const availabilityRetryCount = ref(0);
const filterDrawerOpen = ref(false);
const filterTriggerRef = ref<HTMLButtonElement | null>(null);
const filterDrawerRef = ref<HTMLElement | null>(null);
const filterCloseRef = ref<HTMLButtonElement | null>(null);
let previousFilterFocus: HTMLElement | null = null;
const bagDrawerOpen = ref(false);
const filterGroups = ["category", "color", "size"] as const;

function sourceAsset(sourcePath: string): string {
  return properties.resolveAsset(fashionStoreAssetId(sourcePath));
}

function cardImage(card: FashionStoreCollectionCardPresentation): string | undefined {
  return card.image?.kind === "theme-asset" ? sourceAsset(card.image.path) : card.image?.src;
}

const hasSidebar = computed(() => {
  const grid = gridPresentation.value;
  if (!grid || grid.layout === "none") return false;
  return filterGroups.some((group) => grid.filters[group]?.length);
});

const availableOptionGroups = computed(() => {
  const grid = gridPresentation.value;
  if (!grid) return [];
  if (grid.availableOptions) {
    const groups: { id: "color" | "size"; label: string; values: readonly string[] }[] = [];
    if (grid.availableOptions.color.length) {
      groups.push({ id: "color", label: "Color", values: grid.availableOptions.color });
    }
    if (grid.availableOptions.size.length) {
      groups.push({ id: "size", label: "Size", values: grid.availableOptions.size });
    }
    return groups;
  }
  return filterGroups
    .filter((group) => grid.filters[group]?.length)
    .map((group) => ({
      id: group,
      label: group.charAt(0).toUpperCase() + group.slice(1),
      values: (grid.filters[group] ?? []).map((entry) => entry.label),
    }));
});

const hasAnyFilterOptions = computed(() => availableOptionGroups.value.length > 0);

const selectedFilterEntries = computed(() =>
  (Object.entries(activeFilters) as [FashionStoreShopFilterGroup, string | undefined][])
    .filter((entry): entry is [FashionStoreShopFilterGroup, string] => Boolean(entry[1]))
    .map(([group, label]) => ({ group, label })),
);

const currency = computed(() => gridPresentation.value?.items[0]?.product.commerce?.currency);

const needsLiveAvailability = computed(() =>
  Boolean(
    gridPresentation.value?.availableOptions &&
      (activeFilters.color || activeFilters.size || sort.value !== "featured"),
  ),
);

watch(
  [needsLiveAvailability, gridPresentation, availabilityRetryCount],
  async ([requested, grid], _, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    availability.value = undefined;
    if (!requested || !grid || !currency.value || !commerce?.availableVariants) {
      availabilityStatus.value = "idle";
      return;
    }
    availabilityStatus.value = "loading";
    const ids = grid.items.map(({ product }) => product.productId);
    try {
      const variants = await commerce.availableVariants(currency.value, ids, controller.signal);
      if (controller.signal.aborted) return;
      availability.value = variants;
      availabilityStatus.value = "idle";
    } catch {
      if (!controller.signal.aborted) availabilityStatus.value = "failed";
    }
  },
);

watch(
  () => presentation.value,
  () => {
    for (const key of Object.keys(activeFilters) as FashionStoreShopFilterGroup[]) {
      delete activeFilters[key];
    }
    sort.value = "featured";
    filterDrawerOpen.value = false;
  },
);

const visibleProducts = computed(() => {
  const grid = gridPresentation.value;
  if (!grid) return [];
  if (grid.availableOptions) {
    if (needsLiveAvailability.value) {
      if (availabilityStatus.value === "failed") return [];
      if (availability.value && currency.value) {
        return availableCollectionItems(
          grid.items,
          availability.value,
          activeFilters,
          sort.value,
          currency.value,
        );
      }
    }
    return grid.items;
  }
  const filtered = grid.items.filter(({ filters }) =>
    Object.entries(activeFilters).every(([group, value]) =>
      value ? filters[group as FashionStoreShopFilterGroup]?.includes(value) : true,
    ),
  );
  if (sort.value === "price-asc" || sort.value === "price-desc") {
    const parsePrice = (label: string) => Number.parseFloat(label.replace(/[^0-9.]/g, "")) || 0;
    return [...filtered].sort((a, b) => {
      const diff = parsePrice(a.product.priceLabel) - parsePrice(b.product.priceLabel);
      return sort.value === "price-asc" ? diff : -diff;
    });
  }
  return filtered;
});

function toggleFilter(group: FashionStoreShopFilterGroup, value: string): void {
  if (activeFilters[group] === value) delete activeFilters[group];
  else activeFilters[group] = value;
}

function clearAllFilters(): void {
  for (const key of Object.keys(activeFilters) as FashionStoreShopFilterGroup[]) {
    delete activeFilters[key];
  }
  if (availabilityStatus.value === "failed") {
    availabilityStatus.value = "idle";
  }
}

function retryAvailability(): void {
  availabilityRetryCount.value += 1;
}

watch(filterDrawerOpen, async (open) => {
  if (!import.meta.client) return;
  if (open) {
    previousFilterFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    await nextTick();
    filterCloseRef.value?.focus();
  } else {
    const target = previousFilterFocus ?? filterTriggerRef.value;
    previousFilterFocus = null;
    if (target && target.isConnected) target.focus();
  }
});

function handleFilterDrawerKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.stopPropagation();
    filterDrawerOpen.value = false;
    return;
  }
  if (event.key !== "Tab" || !filterDrawerRef.value) return;
  const focusable = Array.from(
    filterDrawerRef.value.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
  if (!focusable.length) return;
  const first = focusable[0]!;
  const last = focusable[focusable.length - 1]!;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function colorSwatch(label: string): string | undefined {
  return gridPresentation.value?.availableOptions?.colorSwatches?.[label];
}

async function handleAddToBag(product: FashionStoreProductCardPresentation): Promise<void> {
  addToBagError.value = "";
  if (liveMode) {
    if (!actionAdapter || product.commerce?.staticPurchase.kind !== "direct-add") {
      addToBagError.value = `Open ${product.name} to select options and add it to your bag.`;
      return;
    }
    try {
      await actionAdapter({
        context: "storefront.collection-v2.add",
        currency: product.commerce.currency,
        input: {
          quantity: 1,
          variantId: product.commerce.staticPurchase.variantId,
        },
        kind: "cart.add",
      });
      bagDrawerOpen.value = true;
    } catch {
      addToBagError.value = `Could not add ${product.name} to your bag. Please try again.`;
    }
    return;
  }
  previewCart.add({
    color: "",
    name: product.name,
    price: product.priceLabel,
    quantity: 1,
    sourceImage: product.media?.kind === "theme-asset" ? product.media.path : product.media?.src ?? "",
    total: product.priceLabel,
    variantId: product.productId,
  });
  bagDrawerOpen.value = true;
}
</script>

<template>
  <FashionStoreShell
    :announcement="presentation.announcement"
    :resolve-asset="resolveAsset"
    :show-sticky-socials="false"
  >
    <main
      id="fashion-store-main"
      data-sf-redesign="v2"
      data-sf-collection-v2
      class="sf-catalog"
    >
      <div class="sf-catalog-container">
        <!-- Minimal Editorial Header -->
        <header class="sf-catalog-header">
          <nav class="sf-catalog-breadcrumb" aria-label="Breadcrumb">
            <ol>
              <li>
                <a :href="fashionStoreRoutePaths.home" data-fashion-store-route>Home</a>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page">{{ presentation.title }}</li>
            </ol>
          </nav>
          <h1 class="sf-catalog-title">{{ presentation.title }}</h1>
          <p v-if="gridPresentation?.description" class="sf-catalog-desc">
            {{ gridPresentation.description }}
          </p>
        </header>
        <p v-if="addToBagError" class="sf-catalog-error" role="alert">{{ addToBagError }}</p>
      </div>

      <!-- Collections Overview (Landing Variant) -->
      <div v-if="presentation.variant === 'landing'" class="sf-catalog-container">
        <section class="sf-collections-grid">
          <a
            v-for="card in presentation.cards"
            :key="card.label"
            :href="card.destination"
            data-fashion-store-route
            class="sf-collection-card"
          >
            <div class="sf-collection-media">
              <img
                v-if="card.image"
                :src="cardImage(card)"
                :alt="card.image.kind === 'url' ? card.image.alt : card.label"
                loading="lazy"
              />
              <span v-else class="sf-collection-placeholder" aria-hidden="true" />
            </div>
            <div class="sf-collection-meta">
              <span class="sf-collection-name">{{ card.label }}</span>
              <span v-if="card.count" class="sf-collection-count">{{ card.count }}</span>
            </div>
          </a>
        </section>
      </div>

      <!-- Product Grid Variant (/shop & /collections/:slug) -->
      <template v-else-if="gridPresentation">
        <!-- Full-width Toolbar Band (edge-to-edge top/bottom borders, 1360px inner controls) -->
        <div class="sf-toolbar-band">
          <div class="sf-catalog-container">
            <div class="sf-toolbar">
              <div class="sf-toolbar-left">
                <button
                  v-if="hasAnyFilterOptions"
                  ref="filterTriggerRef"
                  type="button"
                  class="sf-filter-trigger"
                  :class="{ 'sf-filter-trigger--mobile-only': hasSidebar }"
                  aria-haspopup="dialog"
                  :aria-expanded="filterDrawerOpen"
                  @click="filterDrawerOpen = true"
                >
                  <FashionStoreIcon name="sliders-horizontal" class="sf-toolbar-icon" />
                  <span>Filters</span>
                  <span v-if="selectedFilterEntries.length" class="sf-filter-count">
                    {{ selectedFilterEntries.length }}
                  </span>
                </button>
                <span v-if="availabilityStatus === 'loading'" class="sf-result-count">
                  Updating results…
                </span>
                <span v-else-if="availabilityStatus !== 'failed'" class="sf-result-count">
                  {{ visibleProducts.length }} {{ visibleProducts.length === 1 ? "item" : "items" }}
                </span>
              </div>

              <div class="sf-toolbar-right">
                <label class="sf-sort-label">
                  <span class="sf-sort-prefix">Sort</span>
                  <select v-model="sort" class="sf-sort-select" aria-label="Sort products">
                    <option value="featured">Featured</option>
                    <option value="price-asc">Price: Low to high</option>
                    <option value="price-desc">Price: High to low</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
        </div>

        <div class="sf-catalog-container">
          <!-- Active Filter Chips -->
          <div v-if="selectedFilterEntries.length" class="sf-active-chips">
            <button
              v-for="entry in selectedFilterEntries"
              :key="`${entry.group}-${entry.label}`"
              type="button"
              class="sf-chip"
              @click="toggleFilter(entry.group, entry.label)"
            >
              <span>{{ entry.label }}</span>
              <span aria-hidden="true">×</span>
            </button>
            <button type="button" class="sf-clear-btn" @click="clearAllFilters">
              Clear all
            </button>
          </div>

          <!-- Content Layout (Full-width by default, or clean 2-col when sidebar is configured) -->
          <div
            class="sf-catalog-layout"
            :class="{
              'has-sidebar-left': hasSidebar && gridPresentation.layout === 'left',
              'has-sidebar-right': hasSidebar && gridPresentation.layout === 'right',
            }"
          >
            <!-- Desktop Sidebar (only when layout is left/right) -->
            <aside v-if="hasSidebar" class="sf-sidebar" aria-label="Product filters">
              <div v-for="group in availableOptionGroups" :key="group.id" class="sf-sidebar-group">
                <h2 class="sf-sidebar-heading">{{ group.label }}</h2>
                <ul class="sf-sidebar-list">
                  <li v-for="value in group.values" :key="value">
                    <button
                      type="button"
                      class="sf-sidebar-option"
                      :class="{ 'is-active': activeFilters[group.id] === value }"
                      @click="toggleFilter(group.id, value)"
                    >
                      <span
                        v-if="group.id === 'color' && colorSwatch(value)"
                        class="sf-sidebar-swatch"
                        :style="{ backgroundColor: colorSwatch(value) }"
                      />
                      <span>{{ value }}</span>
                    </button>
                  </li>
                </ul>
              </div>
            </aside>

            <!-- Product Grid -->
            <div class="sf-grid-column">
              <div
                v-if="visibleProducts.length"
                class="sf-products-grid"
                :class="{ 'is-three-col': hasSidebar }"
              >
                <ProductCardV2
                  v-for="item in visibleProducts"
                  :key="item.product.productId"
                  :product="item.product"
                  :resolve-asset="resolveAsset"
                  @add-to-bag="handleAddToBag"
                />
              </div>

              <div v-else-if="availabilityStatus === 'failed'" class="sf-empty-state" role="alert">
                <p class="sf-empty-title">
                  Could not load live filter availability right now.
                </p>
                <div class="sf-empty-actions">
                  <button type="button" class="sf-empty-btn" @click="retryAvailability">
                    Try again
                  </button>
                  <button
                    v-if="selectedFilterEntries.length"
                    type="button"
                    class="sf-clear-btn"
                    @click="clearAllFilters"
                  >
                    Clear filters
                  </button>
                </div>
              </div>

              <div v-else class="sf-empty-state">
                <p class="sf-empty-title">No items match your current selection.</p>
                <button
                  v-if="selectedFilterEntries.length"
                  type="button"
                  class="sf-empty-btn"
                  @click="clearAllFilters"
                >
                  Clear filters
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Unified Slide-over Filter Drawer (for no-sidebar & mobile) -->
      <Teleport to="body">
        <Transition name="sf-drawer-fade">
          <div
            v-if="filterDrawerOpen"
            data-sf-redesign="v2"
            class="sf-filter-backdrop"
            @click.self="filterDrawerOpen = false"
            @keydown="handleFilterDrawerKeydown"
          >
            <aside
              ref="filterDrawerRef"
              class="sf-filter-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Filter products"
            >
              <header class="sf-filter-drawer-head">
                <h2>Filters</h2>
                <button
                  ref="filterCloseRef"
                  type="button"
                  class="sf-filter-close"
                  aria-label="Close filters"
                  @click="filterDrawerOpen = false"
                >
                  <FashionStoreIcon name="x" />
                </button>
              </header>

              <div class="sf-filter-drawer-body">
                <div
                  v-for="group in availableOptionGroups"
                  :key="group.id"
                  class="sf-drawer-group"
                >
                  <h3 class="sf-drawer-group-title">{{ group.label }}</h3>
                  <div class="sf-drawer-options">
                    <button
                      v-for="value in group.values"
                      :key="value"
                      type="button"
                      class="sf-drawer-pill"
                      :class="{ 'is-active': activeFilters[group.id] === value }"
                      @click="toggleFilter(group.id, value)"
                    >
                      <span
                        v-if="group.id === 'color' && colorSwatch(value)"
                        class="sf-sidebar-swatch"
                        :style="{ backgroundColor: colorSwatch(value) }"
                      />
                      <span>{{ value }}</span>
                    </button>
                  </div>
                </div>
              </div>

              <footer class="sf-filter-drawer-foot">
                <button
                  type="button"
                  class="sf-drawer-clear"
                  @click="clearAllFilters"
                >
                  Reset
                </button>
                <button
                  type="button"
                  class="sf-drawer-apply"
                  @click="filterDrawerOpen = false"
                >
                  Show {{ visibleProducts.length }} items
                </button>
              </footer>
            </aside>
          </div>
        </Transition>
      </Teleport>

      <StorefrontBagDrawer
        :open="bagDrawerOpen"
        :source-asset="sourceAsset"
        @close="bagDrawerOpen = false"
      />
    </main>
  </FashionStoreShell>
</template>

<style scoped>
.sf-catalog {
  padding: 116px 0 96px;
}

.sf-catalog-container {
  max-width: var(--sf-container-wide, 1360px);
  margin: 0 auto;
  padding-inline: var(--sf-container-gutter, clamp(20px, 4vw, 48px));
}

.sf-catalog-header {
  margin-bottom: 36px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sf-catalog-breadcrumb ol {
  display: flex;
  align-items: center;
  gap: 8px;
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 0.8125rem;
  color: var(--sf-ink-muted);
}

.sf-catalog-breadcrumb a {
  color: var(--sf-ink-muted);
  text-decoration: none;
}

.sf-catalog-breadcrumb a:hover {
  color: var(--sf-ink-primary);
}

.sf-catalog-title {
  margin: 0;
  font-size: clamp(1.875rem, 3vw, 2.5rem);
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: -0.025em;
  color: var(--sf-ink-primary);
}

.sf-catalog-desc {
  margin: 0;
  max-width: 620px;
  font-size: 0.9375rem;
  color: var(--sf-ink-secondary);
}

.sf-catalog-error {
  margin: 0 0 20px;
  font-size: 0.875rem;
  color: var(--sf-state-danger, #b42318);
}

/* Collections Overview Grid */
.sf-collections-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
}

.sf-collection-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-decoration: none;
  color: inherit;
}

.sf-collection-media {
  aspect-ratio: 4 / 3;
  border-radius: var(--sf-radius-media);
  overflow: hidden;
  background: var(--sf-bg-subtle);
}

.sf-collection-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sf-collection-placeholder {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--sf-bg-subtle);
}

.sf-collection-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.sf-collection-name {
  font-size: 1rem;
  font-weight: 500;
  color: var(--sf-ink-primary);
}

.sf-collection-count {
  font-size: 0.8125rem;
  color: var(--sf-ink-muted);
}

/* Toolbar */
.sf-toolbar-band {
  width: 100%;
  margin-bottom: 24px;
  border-top: 1px solid var(--sf-border-hairline);
  border-bottom: 1px solid var(--sf-border-hairline);
}

.sf-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
}

.sf-toolbar-left,
.sf-toolbar-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.sf-filter-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 14px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
  background: var(--sf-bg-canvas);
  color: var(--sf-ink-primary);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.sf-filter-trigger:hover {
  border-color: var(--sf-border-strong);
  background: var(--sf-bg-subtle);
}

.sf-filter-trigger--mobile-only {
  display: none;
}

.sf-toolbar-icon {
  width: 15px;
  height: 15px;
}

.sf-filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--sf-ink-primary);
  color: #ffffff;
  font-size: 0.75rem;
  font-weight: 600;
}

.sf-result-count {
  font-size: 0.875rem;
  color: var(--sf-ink-muted);
  font-variant-numeric: tabular-nums;
}

.sf-sort-label {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.875rem;
}

.sf-sort-prefix {
  color: var(--sf-ink-muted);
}

.sf-sort-select {
  width: auto !important;
  height: 38px;
  margin: 0 !important;
  padding: 0 28px 0 12px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
  background: var(--sf-bg-canvas);
  color: var(--sf-ink-primary);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}

/* Active Chips */
.sf-active-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 24px;
}

.sf-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: 999px;
  background: var(--sf-bg-subtle);
  color: var(--sf-ink-primary);
  font-size: 0.8125rem;
  cursor: pointer;
}

.sf-clear-btn {
  border: 0;
  background: transparent;
  color: var(--sf-ink-muted);
  font-size: 0.8125rem;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

/* Grid & Optional Sidebar */
.sf-catalog-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 40px;
  align-items: start;
}

.sf-catalog-layout.has-sidebar-left {
  grid-template-columns: 220px minmax(0, 1fr);
}

.sf-catalog-layout.has-sidebar-right {
  grid-template-columns: minmax(0, 1fr) 220px;
}

.sf-catalog-layout.has-sidebar-right .sf-sidebar {
  order: 2;
}

.sf-sidebar {
  position: sticky;
  top: 108px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.sf-sidebar-heading {
  margin: 0 0 12px;
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--sf-ink-muted);
}

.sf-sidebar-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sf-sidebar-option {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: 0;
  border-radius: var(--sf-radius-control);
  background: transparent;
  color: var(--sf-ink-secondary);
  font-size: 0.875rem;
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}

.sf-sidebar-option:hover {
  background: var(--sf-bg-subtle);
  color: var(--sf-ink-primary);
}

.sf-sidebar-option.is-active {
  background: var(--sf-ink-primary);
  color: #ffffff;
  font-weight: 500;
}

.sf-sidebar-swatch {
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 1px solid rgba(17, 17, 17, 0.18);
  flex: 0 0 14px;
}

.sf-products-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 32px 20px;
}

.sf-products-grid.is-three-col {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.sf-empty-state {
  padding: 80px 0;
  text-align: center;
}

.sf-empty-title {
  margin: 0 0 16px;
  color: var(--sf-ink-secondary);
}

.sf-empty-btn {
  min-height: 44px;
  padding: 0 20px;
  border: 1px solid var(--sf-border-strong);
  border-radius: var(--sf-radius-control);
  background: transparent;
  color: var(--sf-ink-primary);
  font-weight: 500;
  cursor: pointer;
}

/* Filter Drawer */
.sf-filter-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  justify-content: flex-start;
  background: rgba(17, 17, 17, 0.38);
}

.sf-filter-drawer {
  width: min(100vw, 380px);
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  box-shadow: var(--sf-shadow-overlay);
}

.sf-filter-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid var(--sf-border-hairline);
}

.sf-filter-drawer-head h2 {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 500;
}

.sf-filter-close {
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: var(--sf-radius-control);
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.sf-filter-drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.sf-drawer-group-title {
  margin: 0 0 12px;
  font-size: 0.875rem;
  font-weight: 500;
}

.sf-drawer-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.sf-drawer-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 14px;
  border: 1px solid var(--sf-border-hairline);
  border-radius: var(--sf-radius-control);
  background: #ffffff;
  color: var(--sf-ink-primary);
  font-size: 0.875rem;
  cursor: pointer;
}

.sf-drawer-pill.is-active {
  border-color: var(--sf-ink-primary);
  background: var(--sf-ink-primary);
  color: #ffffff;
}

.sf-filter-drawer-foot {
  display: grid;
  grid-template-columns: 1fr 2fr;
  gap: 10px;
  padding: 16px 24px 24px;
  border-top: 1px solid var(--sf-border-hairline);
}

.sf-drawer-clear,
.sf-drawer-apply {
  min-height: 46px;
  border-radius: var(--sf-radius-control);
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}

.sf-drawer-clear {
  border: 1px solid var(--sf-border-strong);
  background: transparent;
  color: var(--sf-ink-primary);
}

.sf-drawer-apply {
  border: 0;
  background: var(--sf-action-primary-bg);
  color: var(--sf-action-primary-fg);
}

.sf-drawer-fade-enter-active,
.sf-drawer-fade-leave-active {
  transition: opacity 220ms ease;
}

.sf-drawer-fade-enter-active .sf-filter-drawer,
.sf-drawer-fade-leave-active .sf-filter-drawer {
  will-change: transform;
  transition: transform 260ms ease;
}

.sf-drawer-fade-enter-from,
.sf-drawer-fade-leave-to {
  opacity: 0;
}

.sf-drawer-fade-enter-from .sf-filter-drawer,
.sf-drawer-fade-leave-to .sf-filter-drawer {
  transform: translate3d(-100%, 0, 0);
}

@media (max-width: 1199.98px) {
  .sf-products-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 991.98px) {
  .sf-catalog {
    padding: 96px 0 80px;
  }

  .sf-catalog-layout.has-sidebar-left,
  .sf-catalog-layout.has-sidebar-right {
    grid-template-columns: 1fr;
  }

  .sf-sidebar {
    display: none;
  }

  .sf-filter-trigger--mobile-only {
    display: inline-flex;
  }

  .sf-collections-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .sf-products-grid,
  .sf-products-grid.is-three-col {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 16px;
  }
}
</style>
