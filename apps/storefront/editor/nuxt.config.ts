import { basename } from "node:path";
import { fashionStoreEditorPackage } from "../app/themes/fashion-store/authoring/package";
import { fileURLToPath } from "node:url";

export default defineNuxtConfig({
  compatibilityDate: "2026-07-30",
  srcDir: "app",
  ssr: false,
  pages: true,
  devtools: { enabled: false },
  modules: ["@pinia/nuxt"],
  imports: { dirs: [fileURLToPath(new URL('../app/composables', import.meta.url))] },
  vite: {
    plugins: [
      {
        name: "editor-theme-image-index",
        apply: "build",
        applyToEnvironment: (environment) => environment.name === "client",
        generateBundle(_options, bundle) {
          // Use the client bundle's actual hashed asset URLs for the Admin thumbnail picker.
          const paths = fashionStoreEditorPackage.manifest.componentRegistry.blocks.flatMap((block) =>
            block.settings.flatMap((setting) => setting.kind === "asset" && setting.allowCatalogMedia
              ? (setting.themeOptions ?? []).map((option) => option.value.path)
              : []),
          );
          const assets = Object.values(bundle).filter((entry) => entry.type === "asset");
          const index = Object.fromEntries(paths.map((path) => {
            const asset = assets.find((asset) => asset.names.includes(basename(path)));
            if (!asset) throw new Error(`Editor thumbnail missing for ${path}`);
            return [path, `/theme-editor/${asset.fileName}`];
          }));
          this.emitFile({ type: "asset", fileName: "_nuxt/theme-images.json", source: JSON.stringify(index) });
        },
      },
      {
        name: "editor-local-fonts",
        enforce: "pre",
        transform(source, id) {
          if (
            !id.split("?")[0]?.includes("/themes/fashion-store/upstream/") ||
            !id.split("?")[0]?.endsWith(".css")
          )
            return;
          return {
            code: source.replace(
              /@import url\(['"]https:\/\/fonts\.googleapis\.com\/[^)]+\);\s*/g,
              "",
            ),
            map: null,
          };
        },
      },
    ],
  },
  alias: {
    "~": fileURLToPath(new URL("../app", import.meta.url)),
    "@": fileURLToPath(new URL("../app", import.meta.url)),
  },
  app: {
    baseURL: "/theme-editor/",
    head: { meta: [{ name: "robots", content: "noindex, nofollow" }] },
  },
  runtimeConfig: { public: { fashionStoreHomeProfile: "combined" } },
  nitro: { output: { dir: ".output" }, prerender: { crawlLinks: false, routes: ["/"] } },
});
