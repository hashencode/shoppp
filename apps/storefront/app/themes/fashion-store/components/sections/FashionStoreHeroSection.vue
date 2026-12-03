<script setup lang="ts">
import { storefrontEditorSelectionKey } from "../../../../theme-engine/editor-context";
import FashionStoreDecorHero from "../FashionStoreDecorHero.vue";
import type { FashionStoreHomeSectionProperties } from "./home-section-context";
import { homeBlockDestinations, homeBlockImage, resolveHomeAsset } from "./home-section-context";
import { campaignPresentation } from "../../contracts/block-destinations";
import { fashionStoreAssetId } from "../../resources";

const properties = defineProps<FashionStoreHomeSectionProperties>();
const destinations = computed(() => homeBlockDestinations(properties.viewModel));
const slides = computed(() =>
  properties.instance.blocks
    .filter(({ visible, type }) => visible && type === "fashion-store.hero-slide")
    .map((block) => {
      const asset = (settingId: string) => {
        const value = block.settings[settingId];
        return typeof value === "object" &&
          value !== null &&
          "kind" in value &&
          value.kind === "theme"
          ? fashionStoreAssetId(value.path)
          : "";
      };
      const backgroundColors: Record<string, string> = {
        aqua: "#e9fafb",
        mist: "#e5eff3",
        peach: "#f7eee3",
      };
      const foregroundColors: Record<string, string> = {
        black: "#111111",
        ink: "#232323",
        white: "#ffffff",
      };
      return {
        background: backgroundColors[String(block.settings["background-color"])] ?? "#e5eff3",
        foreground: foregroundColors[String(block.settings["foreground-color"])] ?? "#232323",
        ...campaignPresentation(block, destinations.value),
        id: block.id,
        patternDesktop: asset("pattern-desktop"),
        patternMobile: asset("pattern-mobile"),
        product: resolveHomeAsset(properties.resolveAsset, homeBlockImage(properties.viewModel, block.settings["product-image"])),
        buttonLabel: typeof block.settings["button-label"] === "string" ? block.settings["button-label"] : undefined,
        thumb: asset("thumbnail"),
        title: typeof block.settings.title === "string" ? block.settings.title : "",
      };
    }),
);
const selectedId = inject(storefrontEditorSelectionKey, undefined);
const selectedSlide = computed(() => slides.value.find((slide) => slide.id === selectedId?.value));
</script>

<template>
  <section class="p-0" data-home-section="hero">
    <FashionStoreDecorHero
      :key="selectedSlide?.id"
      :resolve-asset="properties.resolveAsset"
      :slides="selectedSlide ? [selectedSlide] : slides"
    />
  </section>
</template>
