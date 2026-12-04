<script setup lang="ts">
import FashionStoreIcon from "./FashionStoreIcon.vue";
import {
  catalogSearchIndexKey,
  resolveCatalogSearchState,
  type CatalogSearchState,
} from "../../../../theme-engine/search";

type BootstrapModal = {
  dispose(): void;
  hide(): void;
  show(relatedTarget?: Element): void;
};

const searchOpen = defineModel<boolean>({ default: false });
const catalogIndex = inject(catalogSearchIndexKey, null);
const searchError = ref(false);
const searchQuery = ref("");
const searchDialog = ref<HTMLElement>();
const searchInput = ref<HTMLInputElement>();
const searchTrigger = ref<HTMLAnchorElement>();
const searchResultList = ref<HTMLUListElement>();
const searchState = ref<CatalogSearchState>({ results: [], status: "idle" });
const searchResults = computed(() => searchState.value.results);
const searchStatus = computed(() => searchState.value.status);
const activeResult = ref(0);
let modal: BootstrapModal | undefined;
let openRequested = false;
let restoreFocusOnClose = true;

async function openSearch(): Promise<void> {
  if (openRequested) return;
  openRequested = true;
  if (!modal) {
    // @ts-expect-error bootstrap/js/dist/modal has no declaration file.
    const { default: Modal } = await import("bootstrap/js/dist/modal").catch((error) => {
      openRequested = false;
      throw error;
    });
    const element = searchDialog.value;
    if (!openRequested || !element) return;
    modal = new Modal(element, { backdrop: false }) as BootstrapModal;
    element.addEventListener("shown.bs.modal", focusSearchInput);
    element.addEventListener("hidden.bs.modal", handleClosed);
  }
  restoreFocusOnClose = true;
  searchOpen.value = true;
  await nextTick();
  if (openRequested) modal.show(searchTrigger.value);
}

function closeSearch(restoreFocus = false): void {
  openRequested = false;
  restoreFocusOnClose = restoreFocus;
  modal?.hide();
  searchOpen.value = false;
}

function focusSearchInput(): void {
  searchInput.value?.focus();
}

function handleClosed(): void {
  openRequested = false;
  searchOpen.value = false;
  resetSearchResults();
  if (restoreFocusOnClose) searchTrigger.value?.focus();
}

async function submitSearch(): Promise<void> {
  const query = searchQuery.value.trim();
  searchError.value = query.length === 0;
  if (!query) {
    searchState.value = { results: [], status: "empty" };
    return;
  }
  if (!catalogIndex) {
    searchState.value = { results: [], status: "unavailable" };
    return;
  }
  searchState.value = { results: [], status: "loading" };
  await nextTick();
  searchState.value = resolveCatalogSearchState(catalogIndex, query);
  activeResult.value = 0;
}

function resetSearchResults(): void {
  searchError.value = false;
  searchState.value = { results: [], status: "idle" };
  activeResult.value = 0;
}

function clearSearch(): void {
  searchQuery.value = "";
  resetSearchResults();
  focusSearchInput();
}

async function moveResult(direction: 1 | -1): Promise<void> {
  if (searchResults.value.length === 0) return;
  activeResult.value =
    (activeResult.value + direction + searchResults.value.length) % searchResults.value.length;
  await nextTick();
  searchResultList.value
    ?.querySelector('a[aria-current="true"]')
    ?.scrollIntoView({ block: "nearest" });
}

async function openActiveResult(): Promise<void> {
  const result = searchResults.value[activeResult.value];
  if (!result) {
    await submitSearch();
    return;
  }
  closeSearch(false);
  await navigateTo(result.href);
}

onBeforeUnmount(() => {
  searchDialog.value?.removeEventListener("shown.bs.modal", focusSearchInput);
  searchDialog.value?.removeEventListener("hidden.bs.modal", handleClosed);
  closeSearch();
  modal?.dispose();
});

defineExpose({ closeSearch, openSearch });
</script>

<template>
  <div class="header-search-icon icon alt-font">
    <a
      ref="searchTrigger"
      href="/"
      class="search-form-icon header-search-form fashion-store-header-labeled-action"
      aria-label="Search"
      aria-controls="fashion-store-search"
      aria-haspopup="dialog"
      :aria-expanded="searchOpen"
      @click.prevent="openSearch"
      ><FashionStoreIcon name="header-search" class="me-5px" /><span
        class="d-none d-xxl-inline-block"
        >Search</span
      ></a
    >
    <div
      ref="searchDialog"
      id="fashion-store-search"
      class="modal search-form-wrapper"
      tabindex="-1"
      aria-hidden="true"
      aria-labelledby="fashion-store-search-title"
      @click.self="closeSearch(true)"
    >
      <div class="modal-dialog">
        <button
          aria-label="Close search"
          type="button"
          class="search-close alt-font"
          @click="closeSearch(true)"
        >
          ×
        </button>
        <form
          id="search-form"
          role="search"
          class="search-form text-left"
          @submit.prevent="submitSearch"
        >
          <div class="search-form-box">
            <h2
              id="fashion-store-search-title"
              class="text-dark-gray text-center mb-4 fw-600 alt-font ls-minus-1px"
            >
              What are you looking for?
            </h2>
            <div class="search-input-row" :class="{ 'search-error': searchError }">
              <input
                ref="searchInput"
                v-model="searchQuery"
                class="search-input alt-font"
                id="search-form-input5e219ef164995"
                aria-label="Search keywords"
                :aria-invalid="searchError || undefined"
                placeholder="Enter your keywords..."
                name="s"
                type="text"
                autocomplete="off"
                @input="resetSearchResults"
                @keydown.down.prevent="moveResult(1)"
                @keydown.up.prevent="moveResult(-1)"
                @keydown.enter.prevent="openActiveResult"
              />
              <button
                v-if="searchQuery"
                type="button"
                class="search-clear"
                aria-label="Clear search"
                @click="clearSearch"
              >
                <FashionStoreIcon name="x" />
              </button>
              <button type="submit" class="search-button" aria-label="Search catalog">
                <FashionStoreIcon name="header-search" aria-hidden="true" />
              </button>
            </div>
            <p v-if="searchStatus === 'loading'" class="search-feedback" role="status">
              Searching published catalog…
            </p>
            <p v-else-if="searchStatus === 'empty'" class="search-feedback" role="status">
              No published catalog results match this search.
            </p>
            <p v-else-if="searchStatus === 'unavailable'" class="search-feedback" role="status">
              Catalog search is unavailable. Browse the published catalog instead.
            </p>
            <ul
              v-else-if="searchStatus === 'results'"
              ref="searchResultList"
              class="search-feedback search-results"
              aria-label="Catalog search results"
            >
              <li v-for="(result, index) in searchResults" :key="`${result.kind}:${result.id}`">
                <a
                  :href="result.href"
                  data-fashion-store-route
                  :aria-current="index === activeResult ? 'true' : undefined"
                  @focus="activeResult = index"
                >
                  {{ result.label }} <span class="visually-hidden">({{ result.kind }})</span>
                </a>
              </li>
            </ul>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.search-form-wrapper:not(.show) {
  display: none !important;
}

.search-form-wrapper.show,
.search-form-wrapper.show .search-form {
  opacity: 1;
  visibility: visible;
  transition-property: opacity;
}

.search-form-wrapper .modal-dialog {
  display: contents;
  pointer-events: auto;
}

.search-form-wrapper .search-form {
  height: 50%;
  max-height: 85dvh;
}

.search-form-wrapper :is(.search-close, .search-clear, .search-button):focus-visible {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}

.search-form-icon {
  display: inline-flex;
  min-width: 24px;
  min-height: 24px;
  align-items: center;
  justify-content: center;
}

.search-form-box {
  max-height: 100%;
  overflow-y: auto;
}

.search-input-row {
  display: flex;
  align-items: center;
  padding: 4px;
  border: 1px solid #d4d0c9;
  border-radius: 8px;
  background: #faf9f7;
}

.search-input-row:focus-within {
  border-color: #75716b;
  box-shadow: 0 0 0 2px #e9e6e1;
}

.search-form-wrapper .search-form .search-input {
  flex: 1;
  min-width: 0;
  height: 48px;
  margin: 0;
  padding: 0 12px;
  border: 0;
  font-size: 16px;
  line-height: 1.4;
}

.search-form-wrapper .search-form .search-input::placeholder {
  color: #68645f;
  opacity: 1;
}

.search-form-wrapper .search-form :is(.search-clear, .search-button) {
  position: static;
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--dark-gray);
  font-size: 18px;
  cursor: pointer;
}

.search-form-wrapper .search-form .search-clear:hover {
  background: #ece9e4;
}

.search-form-wrapper .search-form .search-button {
  background: var(--dark-gray);
  color: var(--white);
}

.search-form-wrapper .search-form .search-button:hover {
  background: #41403e;
}

.search-form-wrapper .search-form .search-button:focus-visible {
  outline-offset: -4px;
}

.search-feedback {
  margin: 12px 0 0;
  line-height: 1.5;
  color: var(--dark-gray);
  overflow-wrap: anywhere;
  text-align: start;
}

.search-results {
  padding: 0;
  list-style: none;
}

.search-results a {
  display: block;
  padding: 8px 12px;
  color: inherit;
}

.search-results a[aria-current="true"] {
  background-color: var(--very-light-gray);
  font-weight: 600;
}

.search-results a:focus-visible {
  outline-offset: -2px;
}

@media (max-width: 991px) {
  .search-form-icon {
    min-width: 44px;
    min-height: 44px;
  }

  .search-form-icon > .fashion-store-icon {
    margin-inline-end: 0 !important;
  }
}

@media (max-height: 480px) {
  .search-form-wrapper .search-form {
    min-height: min(216px, 100dvh);
  }

  .search-form-wrapper .search-form-box {
    padding-block: 10px;
  }

  #fashion-store-search-title {
    font-size: 26px;
    margin-bottom: 10px !important;
  }

  .search-input-row {
    padding-block: 0;
  }
}
</style>
