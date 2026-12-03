<script setup lang="ts">
import type { EmptyReason } from "../store-composition";
import type { PresentationViewModel } from "../../../app/theme-engine/view-models";
import FashionStoreShell from "../../../app/themes/fashion-store/components/shared/FashionStoreShell.vue";
import type { SectionInstance } from "@shoppp/contracts";
import type { ThemeAssetResolver } from "../../../app/theme-engine/assets";

const props = defineProps<{
  instance: SectionInstance;
  resolveAsset: ThemeAssetResolver;
  viewModel: PresentationViewModel;
}>();
const query = new URLSearchParams(window.location.search);
const chinese = (query.get("locale") ?? navigator.language).startsWith("zh");
const editable = query.get("editable") !== "0";
const messages = {
  chooseCollection: ["尚未选择商品系列", "No collection selected"],
  missingCollection: ["原商品系列已不可用", "The selected collection is unavailable"],
  emptyCollection: ["该系列暂无可展示的商品", "No products to show in this collection"],
  noPrice: ["此商品暂无可预览的价格", "No price available to preview for this product"],
  noProduct: ["暂无可预览的商品", "No product available to preview"],
  selectPreviewCollection: [
    "请在预览设置中选择商品系列",
    "Choose a collection in Preview settings",
  ],
  noCollection: ["暂无可预览的商品系列", "No collection available to preview"],
  noContent: ["暂无可预览的内容", "No content available to preview"],
} as const satisfies Record<EmptyReason, readonly [string, string]>;
const reason = computed(() =>
  props.viewModel.kind === "theme-section"
    ? (props.viewModel.data.editorEmpty as keyof typeof messages)
    : undefined,
);
const detail = computed(
  () =>
    reason.value &&
    ["noPrice", "noProduct", "selectPreviewCollection", "noCollection", "noContent"].includes(reason.value),
);
</script>

<template>
  <component :is="detail ? FashionStoreShell : 'div'" v-bind="detail ? { resolveAsset } : {}">
    <section v-if="reason" class="editor-empty-section" :lang="chinese ? 'zh-CN' : 'en'">
      <strong v-if="reason === 'noPrice' && viewModel.kind === 'theme-section'">{{ viewModel.data.name }}</strong>
      <p>{{ messages[reason][chinese ? 0 : 1] }}</p>
      <button
        v-if="
          editable && ['chooseCollection', 'missingCollection', 'emptyCollection'].includes(reason)
        "
        type="button"
        data-editor-select
      >
        {{ chinese ? "选择商品系列" : "Choose collection" }}
      </button>
    </section>
  </component>
</template>

<style scoped>
.editor-empty-section {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 10px;
  min-height: 160px;
  padding: 32px 16px;
  background: #f7f8fa;
  color: #475467;
  text-align: center;
}
.editor-empty-section p {
  margin: 0;
}
.editor-empty-section button {
  border: 1px solid #c4cbd5;
  border-radius: 6px;
  padding: 4px 14px;
  background: white;
  color: #243142;
  font: inherit;
  cursor: pointer;
}
</style>
