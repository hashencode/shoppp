<script setup lang="ts">
import { storefrontEditorModeKey } from "../../../../theme-engine/editor-context";
const editorMode = inject(storefrontEditorModeKey, false);
import type { ThemeAssetResolver } from "../../../../theme-engine/assets";
import type { PresentationViewModel } from "../../../../theme-engine/view-models";
import { liveCommerceModeKey } from "../../../../theme-engine/runtime-commerce";
import { fashionStoreLiveCapabilities } from "../../capability-matrix";
import { fashionStoreAssetId, resolveFashionStoreEditorMedia } from "../../resources";
import FashionStoreIcon from "./FashionStoreIcon.vue";
import FashionStoreLegacyHeaderNavigation from "./FashionStoreLegacyHeaderNavigation.vue";
import FashionStoreMiniCart from "./FashionStoreMiniCart.vue";
import FashionStoreSearchOverlay from "./FashionStoreSearchOverlay.vue";

type MiniCartHandle = { closeCart(): void };
type SearchOverlayHandle = { closeSearch(restoreFocus?: boolean): void };
type LegacyNavigationHandle = { close(): void };
type HomeViewModel = Extract<PresentationViewModel, { kind: "home" }>;

const properties = defineProps<{
  announcement?: string;
  announcementLink?: HomeViewModel["announcementLink"];
  background?: "solid" | "transparent-overlay";
  brandName?: string;
  configuration?: HomeViewModel["shell"]["header"];
  publishedRoutes?: readonly string[];
  resolveAsset: ThemeAssetResolver;
}>();
const emit = defineEmits<{ searchOpenChange: [open: boolean] }>();

const liveMode = inject(liveCommerceModeKey, false);
const route = useRoute();
const menuOpen = ref(false);
const menuToggle = ref<HTMLButtonElement>();
const legacyNavigation = ref<LegacyNavigationHandle>();
const miniCart = ref<MiniCartHandle>();
const searchOpen = ref(false);
const searchOverlay = ref<SearchOverlayHandle>();
const publicContact = computed(() =>
  liveMode ? properties.configuration?.publicContact : undefined,
);
const accountVisible = computed(() => !liveMode || fashionStoreLiveCapabilities.account);
const wishlistVisible = computed(() => !liveMode || fashionStoreLiveCapabilities.wishlist);
const searchVisible = computed(() => !liveMode || fashionStoreLiveCapabilities.catalogSearch);
const unavailableHref = undefined;

function sourceAsset(sourcePath: string): string {
  return properties.resolveAsset(fashionStoreAssetId(sourcePath));
}

function configuredLogo(): string | undefined {
  const logo = properties.configuration?.logo;
  return logo ? resolveFashionStoreEditorMedia(properties.resolveAsset, logo) : undefined;
}

const configuredBrandName = computed(
  () => properties.brandName || properties.configuration?.logo?.alt.trim() || "Shoppp",
);

function routeHref(path: string): string | undefined {
  return properties.publishedRoutes && !properties.publishedRoutes.includes(path)
    ? undefined
    : path;
}

function fallbackLogo(): string {
  return sourceAsset("images/demo-fashion-store-logo-black.png");
}

function fallbackLogoAt2x(): string {
  return sourceAsset("images/demo-fashion-store-logo-black@2x.png");
}

function fallbackLogoSrcSet(): string {
  return `${fallbackLogo()} 1x, ${fallbackLogoAt2x()} 2x`;
}

watch(searchOpen, (open) => {
  if (open) miniCart.value?.closeCart();
  emit("searchOpenChange", open);
});

const expandedMenuId = ref<string>();

function setExpanded(menuId: string, expanded: boolean): void {
  if (expanded) expandedMenuId.value = menuId;
  else if (expandedMenuId.value === menuId) expandedMenuId.value = undefined;
}

function setHovered(event: PointerEvent, menuId: string, expanded: boolean): void {
  if (event.pointerType !== "mouse" || !window.matchMedia("(min-width: 992px)").matches) return;
  if (!expanded && (event.currentTarget as HTMLElement).contains(document.activeElement)) return;
  setExpanded(menuId, expanded);
}

function handleDropdownToggle(menuId: string): void {
  setExpanded(menuId, expandedMenuId.value !== menuId);
}

function handleDropdownFocusOut(event: FocusEvent, menuId: string): void {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
    setExpanded(menuId, false);
  }
}

function handleDropdownEscape(event: KeyboardEvent, menuId: string): void {
  if (expandedMenuId.value !== menuId) return;
  event.stopPropagation();
  (event.currentTarget as HTMLElement).querySelector<HTMLButtonElement>("button")?.focus();
  setExpanded(menuId, false);
}

function currentNavigationPage(href: string): "page" | undefined {
  return href.startsWith("/") && !href.startsWith("//") && href.split(/[?#]/, 1)[0] === route.path
    ? "page"
    : undefined;
}

function toggleMobileMenu(): void {
  menuOpen.value = !menuOpen.value;
  if (!menuOpen.value) {
    expandedMenuId.value = undefined;
    legacyNavigation.value?.close();
  }
}

function handleHeaderNavigation(event: MouseEvent): void {
  const target = event.target;
  const link =
    target instanceof Element
      ? target.closest<HTMLAnchorElement>("a[data-fashion-store-route]")
      : null;
  if (
    link?.hasAttribute("href") &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  ) {
    if (link.href === window.location.href && link.target !== "_blank") event.preventDefault();
    void closeTransient(true);
  }
}

async function closeTransient(restoreMenuFocus = false): Promise<void> {
  const restore = restoreMenuFocus && menuOpen.value;
  if (restore) menuToggle.value?.focus();
  menuOpen.value = false;
  expandedMenuId.value = undefined;
  legacyNavigation.value?.close();
  miniCart.value?.closeCart();
  searchOverlay.value?.closeSearch();
  document
    .querySelectorAll("[data-fashion-store-header] .dropdown-menu.show")
    .forEach((element) => {
      element.classList.remove("show");
      element
        .closest(".nav-item.dropdown")
        ?.querySelector(".dropdown-toggle")
        ?.setAttribute("aria-expanded", "false");
    });
  if (restore) {
    await nextTick();
    menuToggle.value?.focus();
  }
}

defineExpose({ closeTransient });
</script>

<template>
  <header
    class="header-with-topbar fashion-store-header-canonical"
    :data-editor-instance="editorMode ? 'shared-header' : undefined"
    :class="`fashion-store-header-surface-${background ?? 'solid'}`"
    data-fashion-store-header="true"
    @click="handleHeaderNavigation"
  >
    <nav
      class="navbar navbar-expand-lg header-light bg-white disable-fixed"
      :data-header-hover="background === 'transparent-overlay' ? 'light' : undefined"
    >
      <div class="container-fluid">
        <div class="col-auto col-xxl-3 col-lg-2 menu-logo">
          <div
            class="header-icon d-none"
            :class="liveMode ? 'fashion-store-public-contact d-xxl-flex' : 'd-lg-flex'"
          >
            <div
              v-if="!publicContact && configuration?.contactCopy"
              class="widget-text icon alt-font"
            >
              <span>{{ configuration.contactCopy }}</span>
            </div>
            <div v-if="configuration?.highlightLink" class="widget-text icon alt-font">
              <a :href="configuration.highlightLink.href" data-fashion-store-route>
                {{ configuration.highlightLink.label }}
              </a>
            </div>
            <div v-if="configuration?.legalLink" class="widget-text icon alt-font">
              <a :href="configuration.legalLink.href" data-fashion-store-route>
                {{ configuration.legalLink.label }}
              </a>
            </div>
            <div
              v-for="social in publicContact?.socials ?? []"
              :key="social.id"
              class="widget-text icon alt-font fashion-store-header-social"
            >
              <a
                :href="social.url"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="`${social.label} (opens in a new tab)`"
                >{{ social.label }}</a
              >
            </div>
            <div
              v-if="!publicContact && configuration?.socialLink"
              class="widget-text icon alt-font"
            >
              <a
                :href="configuration.socialLink.href"
                :target="
                  configuration.socialLink.targetBehavior === 'new-window' ? '_blank' : undefined
                "
                :rel="
                  configuration.socialLink.targetBehavior === 'new-window'
                    ? 'noopener noreferrer'
                    : undefined
                "
                >{{ configuration.socialLink.label }}</a
              >
            </div>
          </div>
          <a
            v-if="configuration?.logoPresentation?.visible !== false"
            class="navbar-brand"
            :class="{
              'd-none d-lg-grid': configuration?.logoPresentation?.mobileVisible === false,
            }"
            href="/"
            data-fashion-store-route
            :data-logo-asset-id="configuration?.logoPresentation?.assetId"
            :data-logo-variant="configuration?.logoPresentation?.variant"
            :aria-label="`${configuredBrandName} home`"
            :style="{
              justifyContent: configuration?.logoPresentation?.placement,
              padding: configuration?.logoPresentation
                ? `${configuration.logoPresentation.spacing}px`
                : undefined,
            }"
          >
            <span v-if="liveMode && !configuredLogo()" class="fashion-store-brand-name">{{
              configuredBrandName
            }}</span>
            <template v-else>
              <img
                :alt="configuration?.logo?.alt ?? ''"
                class="default-logo"
                :src="configuredLogo() ?? fallbackLogo()"
                :srcset="configuredLogo() ? undefined : fallbackLogoSrcSet()"
                :style="
                  configuration?.logoPresentation
                    ? { width: `${configuration.logoPresentation.width}px` }
                    : undefined
                "
                v-bind:data-at2x="configuredLogo() ?? fallbackLogoAt2x()"
              />
              <img
                :alt="configuration?.logo?.alt ?? ''"
                class="alt-logo"
                :src="configuredLogo() ?? fallbackLogo()"
                :srcset="configuredLogo() ? undefined : fallbackLogoSrcSet()"
                :style="
                  configuration?.logoPresentation
                    ? { width: `${configuration.logoPresentation.width}px` }
                    : undefined
                "
                v-bind:data-at2x="configuredLogo() ?? fallbackLogoAt2x()"
              />
              <img
                :alt="configuration?.logo?.alt ?? ''"
                class="mobile-logo"
                v-if="configuration?.logoPresentation?.mobileVisible !== false"
                :src="configuredLogo() ?? fallbackLogo()"
                :srcset="configuredLogo() ? undefined : fallbackLogoSrcSet()"
                :style="
                  configuration?.logoPresentation
                    ? { width: `${configuration.logoPresentation.width}px` }
                    : undefined
                "
                v-bind:data-at2x="configuredLogo() ?? fallbackLogoAt2x()"
              />
            </template>
          </a>
        </div>
        <div class="col-auto col-xxl-6 col-lg-8 menu-order position-static">
          <button
            ref="menuToggle"
            class="navbar-toggler float-end"
            :class="{ 'navbar-collapse-show': menuOpen }"
            type="button"
            aria-controls="navbarNav"
            aria-label="Toggle navigation"
            :aria-expanded="menuOpen"
            @click="toggleMobileMenu"
          >
            <span class="navbar-toggler-line"></span><span class="navbar-toggler-line"></span
            ><span class="navbar-toggler-line"></span><span class="navbar-toggler-line"></span>
          </button>
          <div
            id="navbarNav"
            class="collapse navbar-collapse justify-content-between"
            :class="{ show: menuOpen }"
          >
            <FashionStoreLegacyHeaderNavigation
              v-if="configuration?.legacyNavigation"
              ref="legacyNavigation"
              :account-visible="accountVisible"
              :navigation="configuration.legacyNavigation"
              :published-routes="publishedRoutes"
              :source-asset="sourceAsset"
              :wishlist-visible="wishlistVisible"
            />
            <ul v-else class="navbar-nav alt-font navbar-left" data-released-header-navigation>
              <li
                v-for="item in configuration?.navigation?.items ?? []"
                :key="item.id"
                class="nav-item"
                :class="{ dropdown: item.children.length }"
                @pointerenter="item.children.length && setHovered($event, item.id, true)"
                @pointerleave="item.children.length && setHovered($event, item.id, false)"
                @focusout="item.children.length && handleDropdownFocusOut($event, item.id)"
                @keydown.esc="item.children.length && handleDropdownEscape($event, item.id)"
              >
                <a
                  :href="item.href"
                  data-fashion-store-route
                  class="nav-link"
                  :aria-current="currentNavigationPage(item.href)"
                  :target="item.targetBehavior === 'new-window' ? '_blank' : undefined"
                  :rel="item.targetBehavior === 'new-window' ? 'noopener noreferrer' : undefined"
                  >{{ item.label }}</a
                >
                <template v-if="item.children.length">
                  <button
                    :id="`navigation-toggle-${item.id}`"
                    type="button"
                    class="dropdown-toggle fashion-store-menu-toggle"
                    :aria-controls="`navigation-menu-${item.id}`"
                    :aria-label="`Toggle ${item.label} menu`"
                    :aria-expanded="expandedMenuId === item.id"
                    @click="handleDropdownToggle(item.id)"
                  >
                    <FashionStoreIcon name="chevron-down" :stroke-width="1.5" />
                  </button>
                  <ul
                    :id="`navigation-menu-${item.id}`"
                    class="dropdown-menu fashion-store-submenu"
                    :class="{ show: expandedMenuId === item.id }"
                    :aria-labelledby="`navigation-toggle-${item.id}`"
                  >
                    <li v-for="child in item.children" :key="child.id">
                      <a
                        :href="child.href"
                        data-fashion-store-route
                        :aria-current="currentNavigationPage(child.href)"
                        :target="child.targetBehavior === 'new-window' ? '_blank' : undefined"
                        :rel="
                          child.targetBehavior === 'new-window' ? 'noopener noreferrer' : undefined
                        "
                        >{{ child.label }}</a
                      >
                    </li>
                  </ul>
                </template>
              </li>
            </ul>
          </div>
        </div>
        <div class="col-auto col-xxl-3 col-lg-2 text-end fashion-store-header-actions">
          <div class="header-icon">
            <FashionStoreSearchOverlay
              v-if="searchVisible"
              ref="searchOverlay"
              v-model="searchOpen"
            />
            <div v-if="accountVisible" class="widget-text icon alt-font">
              <a
                :href="routeHref('/account')"
                :aria-disabled="routeHref('/account') ? undefined : 'true'"
                class="fashion-store-header-labeled-action"
                data-fashion-store-route
                aria-label="Account"
                ><FashionStoreIcon name="user" class="d-inline-block me-5px" /><span
                  class="d-none d-xxl-inline-block"
                  >Account</span
                ></a
              >
            </div>
            <FashionStoreMiniCart ref="miniCart" :source-asset="sourceAsset" />
          </div>
        </div>
      </div>
    </nav>
  </header>
</template>

<style scoped>
.fashion-store-brand-name {
  color: #232323;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
  white-space: normal;
  overflow-wrap: anywhere;
}
.fashion-store-header-surface-transparent-overlay {
  position: absolute;
  inset: 0 0 auto;
  z-index: 20;
}
.fashion-store-header-surface-transparent-overlay .navbar {
  background: transparent !important;
}
.fashion-store-header-surface-solid .navbar,
.fashion-store-header-surface-transparent-overlay .navbar.submenu-light {
  background: #fff !important;
}
.fashion-store-header-canonical {
  --alt-font: "Plus Jakarta Sans", "Plus Jakarta Sans Fallback", sans-serif;
  --primary-font: "Plus Jakarta Sans", "Plus Jakarta Sans Fallback", sans-serif;
}
.fashion-store-header-canonical :deep(.fashion-store-header-labeled-action) {
  font-weight: 600;
}
.fashion-store-header-canonical .navbar {
  line-height: 32px;
  padding: 0;
}
.fashion-store-header-canonical .navbar > .container-fluid {
  min-height: 96px;
  padding-right: 45px;
  padding-left: 45px;
}
.fashion-store-header-canonical .menu-logo {
  display: flex;
  align-items: center;
  min-width: 0;
}
.fashion-store-header-canonical .fashion-store-public-contact {
  flex: none;
  max-width: 50%;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.fashion-store-public-contact:not(:empty) {
  margin-inline-end: 10px;
}
.fashion-store-public-contact .widget-text {
  min-width: 0;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.fashion-store-public-contact .widget-text > a {
  padding-left: 0;
  font-size: 14px;
}
.fashion-store-header-canonical .navbar-brand {
  display: flex;
  min-width: 0;
  max-width: 167px;
  margin: 0;
}
.fashion-store-header-canonical .navbar-brand:has(.fashion-store-brand-name) {
  max-width: 100%;
  padding-block: 0;
}
.fashion-store-header-canonical .navbar-brand img {
  max-width: 100%;
  max-height: 36px;
  object-fit: contain;
}
.fashion-store-header-canonical .navbar-nav .nav-link {
  padding-right: 20px;
  padding-left: 20px;
  font-size: 17px;
  font-weight: 600;
}
.fashion-store-header-canonical .navbar .navbar-nav .fashion-store-menu-toggle {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 30px;
  height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dark-gray);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}
.fashion-store-header-canonical .navbar .navbar-nav .fashion-store-menu-toggle::after {
  content: none;
}
.fashion-store-menu-toggle[aria-expanded="true"] > .fashion-store-icon {
  transform: rotate(180deg);
}
.fashion-store-header-canonical [data-released-header-navigation] .nav-link {
  min-width: 0;
  padding-inline: 10px;
  overflow-wrap: anywhere;
}
.fashion-store-header-canonical [data-released-header-navigation] .dropdown > .nav-link {
  padding-inline-end: 4px;
}
.fashion-store-header-canonical [data-released-header-navigation] .nav-link:hover,
.fashion-store-header-canonical [data-released-header-navigation] .nav-link[aria-current="page"] {
  opacity: 1;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.fashion-store-header-canonical .navbar .navbar-nav .dropdown .fashion-store-submenu {
  display: none;
  min-width: 0;
  padding: 35px 32px;
  margin: 0;
  border: 0;
  border-radius: 0;
  background: #fff;
  box-shadow: 0 8px 24px rgb(35 35 35 / 8%);
  animation: none;
}
.fashion-store-header-canonical .navbar .navbar-nav .dropdown .fashion-store-submenu.show {
  display: block;
}
.fashion-store-header-canonical .navbar .navbar-nav .fashion-store-submenu > li {
  padding: 0;
}
.fashion-store-header-canonical .navbar .navbar-nav .fashion-store-submenu > li > a {
  display: block;
  padding: 6px 0;
  color: #626262;
  font-size: 16px;
  font-weight: 400;
  line-height: 24px;
  overflow-wrap: anywhere;
}
.fashion-store-header-canonical
  .navbar
  .navbar-nav
  .fashion-store-submenu
  > li
  > a:is(:hover, :focus-visible, [aria-current="page"]) {
  color: var(--dark-gray);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.fashion-store-header-canonical .navbar .navbar-nav .fashion-store-submenu > li > a:focus-visible {
  outline: none;
  text-decoration-style: dotted;
  text-decoration-thickness: 2px;
}
.fashion-store-header-canonical
  .navbar
  .navbar-nav
  .fashion-store-submenu
  > li
  > a[aria-current="page"] {
  font-weight: 600;
}
.fashion-store-header-canonical :is(.navbar-toggler, .fashion-store-menu-toggle):focus-visible {
  outline: 2px solid var(--dark-gray);
  outline-offset: 2px;
}
@media (min-width: 992px) {
  .fashion-store-header-canonical [data-released-header-navigation] .dropdown {
    position: relative;
    display: flex;
    align-items: center;
  }
  .fashion-store-header-canonical .navbar .navbar-nav .dropdown .fashion-store-submenu {
    inset-inline-start: 0;
    width: clamp(224px, 24vw, 245px);
  }
  .fashion-store-header-canonical
    .navbar
    .navbar-nav
    .dropdown:nth-last-child(-n + 2):not(:first-child)
    .fashion-store-submenu {
    inset-inline: auto 0;
  }
  .fashion-store-header-canonical .navbar-brand[data-logo-asset-id] {
    display: grid;
    width: 167px;
  }
  .fashion-store-header-canonical .navbar-brand[data-logo-asset-id] img {
    grid-area: 1 / 1;
  }
}
@media (max-width: 1599px) {
  .fashion-store-header-canonical .fashion-store-header-social {
    display: none;
  }
}
@media (max-width: 1199px) {
  .fashion-store-header-canonical .navbar > .container-fluid {
    padding-right: 35px;
    padding-left: 35px;
  }
}
@media (max-width: 991px) {
  .fashion-store-header-canonical .navbar {
    min-height: 80px;
  }
  .fashion-store-header-surface-transparent-overlay .navbar {
    background: #fff !important;
  }
  .fashion-store-header-canonical .navbar > .container-fluid {
    min-height: 80px;
    padding-right: 15px;
    padding-left: 15px;
    flex-wrap: nowrap;
  }
  .fashion-store-header-canonical .navbar > .container-fluid > [class*="col-"] {
    padding-inline: 0;
  }
  .fashion-store-header-canonical .menu-logo {
    flex: 1 1 0;
  }
  .fashion-store-brand-name {
    font-size: clamp(16px, 5vw, 18px);
  }
  .fashion-store-header-canonical .menu-order {
    order: 3;
    flex: none;
    margin-inline-start: 10px;
  }
  .fashion-store-header-canonical .navbar-toggler {
    position: relative;
    inset-inline: auto;
    width: 44px;
    height: 44px;
  }
  .fashion-store-header-canonical .navbar-toggler-line {
    margin-top: 15px;
  }
  .fashion-store-header-canonical .fashion-store-header-actions {
    flex: none;
  }
  .fashion-store-header-canonical .navbar-collapse {
    position: absolute;
    top: 100%;
    right: 0;
    left: 0;
    background: #fff;
    padding: 10px 15px 14px;
  }
  .fashion-store-header-canonical .navbar .navbar-nav[data-released-header-navigation] {
    padding: 0;
  }
  .fashion-store-header-canonical .navbar .navbar-nav[data-released-header-navigation] > .nav-item {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
  }
  .fashion-store-header-canonical [data-released-header-navigation] .nav-link {
    display: block;
    padding: 11px 12px 11px 0 !important;
    font-size: 16px;
    line-height: 1.35;
  }
  .fashion-store-header-canonical .navbar .navbar-nav .fashion-store-menu-toggle {
    position: static;
    width: 44px;
    height: 44px;
  }
  .fashion-store-header-canonical .navbar .navbar-nav .dropdown .fashion-store-submenu {
    position: static;
    grid-column: 1 / -1;
    width: auto;
    margin: 0;
    padding: 0 0 8px 15px;
    background: transparent;
    box-shadow: none;
  }
}

.fashion-store-header-canonical .navbar-brand {
  flex: 0 0 auto;
}

/* Unified right-side utility hierarchy: quiet secondary Search/Account + prominent Bag CTA */
.fashion-store-header-canonical .fashion-store-header-actions .header-icon {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}

.fashion-store-header-canonical .fashion-store-header-actions .header-search-icon,
.fashion-store-header-canonical .fashion-store-header-actions .widget-text.icon,
.fashion-store-header-canonical .fashion-store-header-actions .header-cart-icon {
  margin: 0 !important;
  padding: 0 !important;
}

.fashion-store-header-canonical .fashion-store-header-actions :deep(.search-form-icon),
.fashion-store-header-canonical .fashion-store-header-actions .fashion-store-header-labeled-action {
  display: inline-flex !important;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 10px !important;
  border-radius: 6px;
  font-size: 14px !important;
  font-weight: 500 !important;
  line-height: 1 !important;
  color: #525252 !important;
  white-space: nowrap;
  transition: background-color 150ms ease, color 150ms ease;
}

.fashion-store-header-canonical .fashion-store-header-actions :deep(.search-form-icon:hover),
.fashion-store-header-canonical .fashion-store-header-actions .fashion-store-header-labeled-action:hover {
  background: #f5f5f7;
  color: #111111 !important;
}

.fashion-store-header-canonical .fashion-store-header-actions :deep(.search-form-icon svg),
.fashion-store-header-canonical .fashion-store-header-actions .fashion-store-header-labeled-action svg {
  width: 16px;
  height: 16px;
  margin: 0 !important;
}

.fashion-store-header-canonical .fashion-store-header-actions :deep(.sf-header-bag-trigger) {
  display: inline-flex !important;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 14px !important;
  margin-left: 4px;
  border: 0;
  border-radius: 6px;
  background: #111111;
  color: #ffffff;
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.fashion-store-header-canonical .fashion-store-header-actions :deep(.sf-header-bag-trigger:hover) {
  background: #2b2b2b;
}

.fashion-store-header-canonical .fashion-store-header-actions :deep(.sf-header-bag-icon) {
  width: 16px;
  height: 16px;
  color: #ffffff;
}

.fashion-store-header-canonical .fashion-store-header-actions :deep(.sf-header-bag-badge) {
  position: static !important;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: #ffffff;
  color: #111111;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 767.98px) {
  .fashion-store-header-canonical .fashion-store-header-actions :deep(.sf-header-bag-label) {
    display: none;
  }
  .fashion-store-header-canonical .fashion-store-header-actions :deep(.sf-header-bag-trigger) {
    padding: 0 10px !important;
  }
}
</style>
