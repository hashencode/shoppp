<script setup lang="ts">
import {
  editorParentMessageSchema,
  isEditorMessageSource,
  themePackageSchema,
  type EditorParentMessage,
  type ThemePackage,
  type CatalogReleaseV3,
  type CanonicalCatalogRelease,
  type ExperienceSnapshot,
} from "@shoppp/contracts";
import EditorEmptySection from "../components/EditorEmptySection.vue";
import { composeStoreEditorPreview } from "../store-composition";
import Renderer from "~/theme-engine/renderer.vue";
import {
  composeEditorExperienceRoute,
  type ComposedExperienceRoute,
} from "~/theme-engine/composer";
import { storefrontEditorPathKey, storefrontEditorSelectionKey } from "~/theme-engine/editor-context";
import { resolveThemeRoute } from "~/theme-engine/routes";
import { storefrontPresentationShellKey } from "~/theme-engine/presentation-context";
import { liveCommerceModeKey } from "~/theme-engine/runtime-commerce";
import { createThemeAssetResolver } from "~/theme-engine/assets";
import { resolveStorefrontRedesignRegistry } from "~/themes/fashion-store/redesign-registry";
import { themeRegistry, themeRoutes, themeAssets } from "~/themes/fashion-store/successor/registry";
import type { PresentationProvider } from "~/theme-engine/providers";

type Context = {
  dataSource?: "store";
  id: string;
  nonce: string;
  expiresAt: string;
  package: ThemePackage;
  draft: { presetId: string };
  release: CatalogReleaseV3 | CanonicalCatalogRelease;
  contact: ExperienceSnapshot["contact"];
};
const context = shallowRef<Context>();
const composition = shallowRef<ComposedExperienceRoute>();
const template = shallowRef<ThemePackage["presets"][number]["templates"][number]>();
const storeEditor = { emptySection: EditorEmptySection };
const editorLocale =
  new URLSearchParams(window.location.search).get("locale") ?? navigator.language;
const sessionUnavailable = "The preview session is no longer available.";
let current: Extract<EditorParentMessage, { kind: "update" }> | undefined;
const selectedForEditing = ref<string>();
provide(storefrontEditorSelectionKey, selectedForEditing);
let initialization = 0;
let previousSelection: string | undefined;
const resolveAsset = createThemeAssetResolver("fashion-store", themeAssets);
const effectiveThemeRegistry = resolveStorefrontRedesignRegistry(themeRegistry, {});
const provider = computed<PresentationProvider>(() => ({
  resolve: ({ instanceId }) => {
    const result = composition.value?.viewModels[instanceId];
    if (!result) throw new Error("The selected resource is unavailable in this preview.");
    return result;
  },
  resolveShell: () => {
    if (!composition.value?.shell) throw new Error("The store header is unavailable.");
    return composition.value.shell;
  },
}));
provide(
  storefrontPresentationShellKey,
  computed(() => composition.value?.shell),
);
provide(liveCommerceModeKey, false);
provide(
  storefrontEditorPathKey,
  computed(() => composition.value?.path),
);

function reply(value: Record<string, unknown>) {
  window.parent.postMessage(
    { protocol: 1, sessionId: context.value?.id, nonce: context.value?.nonce, ...value },
    window.location.origin,
  );
}
async function receive(event: MessageEvent) {
  if (!isEditorMessageSource(event, window.location.origin, window.parent)) return;
  const parsed = editorParentMessageSchema.safeParse(event.data);
  if (!parsed.success) return;
  const message = parsed.data;
  if (message.kind === "initialize") {
    const generation = ++initialization;
    current = undefined;
    previousSelection = undefined;
    context.value = undefined;
    composition.value = undefined;
    let failure = "Store data could not be read.";
    try {
      const response = await fetch(
        `/api/admin/storefront-editor/sessions/${encodeURIComponent(message.sessionId)}`,
        { credentials: "same-origin", cache: "no-store" },
      );
      if (!response.ok) {
        if ([401, 403, 404, 410].includes(response.status)) failure = sessionUnavailable;
        throw new Error(failure);
      }
      const result = (await response.json()).data as Context;
      if (
        generation !== initialization ||
        result.id !== message.sessionId ||
        result.nonce !== message.nonce
      )
        return;
      context.value = result;
      reply({ kind: "applied", revision: 0 });
    } catch {
      if (generation !== initialization) return;
      window.parent.postMessage(
        {
          protocol: 1,
          sessionId: message.sessionId,
          nonce: message.nonce,
          kind: "error",
          revision: 0,
          message: failure,
        },
        window.location.origin,
      );
    }
    return;
  }
  const authorized = context.value;
  if (
    !authorized ||
    message.sessionId !== authorized.id ||
    message.nonce !== authorized.nonce ||
    message.revision < (current?.revision ?? 0)
  )
    return;
  if (Date.parse(authorized.expiresAt) <= Date.now()) {
    reply({ kind: "error", revision: message.revision, message: sessionUnavailable });
    composition.value = undefined;
    return;
  }
  try {
    const preset = authorized.package.presets.find(({ id }) => id === authorized.draft.presetId);
    if (!preset) throw new Error("The selected preset is unavailable.");
    themePackageSchema.parse({
      ...authorized.package,
      presets: [{ ...preset, templates: message.document.templates }],
    });
    const route = resolveThemeRoute(message.path, themeRoutes, authorized.release, "live");
    const selected = message.document.templates.find(({ id }) => id === message.templateId);
    if (!selected || (route && route.pageType !== selected.pageType))
      throw new Error("Invalid preview template.");
    let result: ComposedExperienceRoute;
    if (authorized.dataSource === "store" && authorized.release.schemaVersion === 3) {
      result = composeStoreEditorPreview({
        adapter: themeRegistry.composition,
        contact: authorized.contact,
        document: message.document,
        editorLocale,
        path: message.path,
        release: authorized.release,
        route,
        template: selected,
      });
    } else {
      if (!route) throw new Error("Unavailable preview route.");
      result = composeEditorExperienceRoute({
        experience: {
          bindings: message.document.bindings,
          resolvedTemplates: message.document.templates,
          themeId: authorized.package.manifest.id,
          themeVersion: authorized.package.manifest.themeVersion,
          configurationSchemaVersion: authorized.package.manifest.configurationSchemaVersion,
          contact: authorized.contact,
        },
        release: authorized.release,
        route,
        path: message.path,
        locale: "en",
        adapter: themeRegistry.composition,
        sectionComposition: themeRegistry.sectionComposition,
      });
    }
    if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join(" "));
    const pageChanged = current?.templateId !== message.templateId || current.path !== message.path;
    current = message;
    selectedForEditing.value = message.mode === "inspect" ? message.selectedId : undefined;
    template.value = selected;
    composition.value = result;
    await nextTick();
    if (current !== message) return;
    document
      .querySelectorAll("[data-editor-selected]")
      .forEach((node) => node.removeAttribute("data-editor-selected"));
    if (message.mode === "inspect" && message.selectedId) {
      const target = document.querySelector(
        `[data-editor-instance="${CSS.escape(message.selectedId)}"]`,
      );
      target?.setAttribute("data-editor-selected", "true");
      if (pageChanged || message.selectedId !== previousSelection)
        (target?.classList.contains("storefront-editor-region")
          ? target.firstElementChild
          : target
        )?.scrollIntoView({ block: "nearest" });
      previousSelection = message.selectedId;
    } else {
      previousSelection = undefined;
      if (pageChanged) window.scrollTo({ top: 0, behavior: "instant" });
    }
    reply({ kind: "applied", revision: message.revision });
  } catch {
    reply({
      kind: "error",
      revision: message.revision,
      message: "This page could not be rendered.",
    });
  }
}
function click(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target || !current) return;
  // Let the preview's keyboard shortcut move focus within its own document.
  if (target.closest('a.skip-link[href^="#"]')) return;
  if (current.mode === "inspect" || target.closest("[data-editor-select]")) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const instanceId =
      target.closest<HTMLElement>("[data-editor-instance]")?.dataset.editorInstance;
    if (instanceId) {
      // A carousel can cancel pointer-down and leave keyboard focus in the parent inspector.
      window.focus();
      reply({ kind: "select", revision: current.revision, instanceId });
    }
    return;
  }
  const anchor = target.closest("a");
  if (anchor) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const url = new URL(anchor.href, window.location.origin);
    if (
      url.origin === window.location.origin &&
      resolveThemeRoute(url.pathname, themeRoutes, context.value?.release, "live")
    )
      reply({ kind: "navigate", revision: current.revision, path: url.pathname });
  }
}
function preventSubmit(event: Event) {
  event.preventDefault();
  event.stopImmediatePropagation();
}
let timer: ReturnType<typeof setInterval>;
onMounted(() => {
  document.documentElement.dataset.fashionStoreDocument = "true";
  document.body.dataset.fashionStoreShell = "true";
  document.body.dataset.sfRedesignShell = "v2";
  window.addEventListener("message", receive);
  document.addEventListener("click", click, true);
  document.addEventListener("submit", preventSubmit, true);
  window.parent.postMessage({ kind: "ready", protocol: 1 }, window.location.origin);
  timer = setInterval(async () => {
    if (!context.value) return;
    const identity = context.value;
    let failure = "Store data could not be read.";
    try {
      const response = await fetch(
        `/api/admin/storefront-editor/sessions/${encodeURIComponent(identity.id)}${identity.dataSource === "store" ? "?check=1" : ""}`,
        {
          credentials: "same-origin",
          cache: "no-store",
        },
      );
      if (!response.ok) {
        if ([401, 403, 404, 410].includes(response.status)) failure = sessionUnavailable;
        throw new Error(failure);
      }
    } catch {
      if (context.value !== identity) return;
      reply({
        kind: "error",
        revision: current?.revision ?? 0,
        message: failure,
      });
      context.value = undefined;
      composition.value = undefined;
    }
  }, 30_000);
});
onBeforeUnmount(() => {
  delete document.documentElement.dataset.fashionStoreDocument;
  delete document.body.dataset.fashionStoreShell;
  delete document.body.dataset.sfRedesignShell;
  initialization++;
  clearInterval(timer);
  window.removeEventListener("message", receive);
  document.removeEventListener("click", click, true);
  document.removeEventListener("submit", preventSubmit, true);
});
</script>

<template>
  <div v-if="template && composition" :data-editor-mode="current?.mode">
    <Renderer
      :key="context?.id"
      :store-editor="context?.dataSource === 'store' ? storeEditor : undefined"
      :template="template"
      :registry="effectiveThemeRegistry"
      :provider="provider"
      :resolve-asset="resolveAsset"
      editor
    />
  </div>
</template>

<style>
.storefront-editor-region[data-editor-selected] > * {
  outline: 2px solid #4f46e5;
  outline-offset: -2px;
}
[data-editor-mode="inspect"] [data-editor-selected] {
  outline: 2px solid #4f46e5;
  outline-offset: -2px;
}
.storefront-editor-hover:not([hidden]) {
  position: fixed;
  z-index: 2147483647;
  pointer-events: none;
  box-shadow: inset 0 0 0 2px #4f46e5;
}
.storefront-editor-hover-label {
  position: fixed;
  max-width: min(320px, 100vw);
  padding: 3px 8px;
  overflow: hidden;
  color: white;
  background: #4f46e5;
  border-radius: 0 0 4px 0;
  font: 500 13px/20px system-ui, sans-serif;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
