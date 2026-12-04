import {
  themePackageSchema,
  type SectionDefinition,
  type StorefrontThemeDescriptor,
} from "@shoppp/contracts";
import { fashionStoreCollectionSectionTypes } from "../successor/composition";
import { fashionStoreManifest } from "../successor/manifest";
import { fashionStorePreset } from "../successor/presets/source-parity";
import { fashionStoreUnifiedPreset } from "../successor/presets/unified-store";

// The 1.2.0 payload is left intact for exact historical reads.
const homeTypes = new Set(
  fashionStorePreset.templates
    .find(({ pageType }) => pageType === "home")!
    .sections.map(({ type }) => type),
);
const isShellSetting = (id: string) => /^(header-|footer-|identity-logo-|announcement)/.test(id);
const hero = fashionStorePreset.templates.find(({ pageType }) => pageType === "home")!.sections[0]!;
const shellSettings = fashionStoreManifest.componentRegistry.sections
  .find(({ type }) => type === "fashion-store.hero")!
  .settings.filter(({ id }) => isShellSetting(id));
const shell = {
  capabilities: [],
  settings: Object.fromEntries(Object.entries(hero.settings).filter(([id]) => isShellSetting(id))),
};
function withReferenceFields(section: SectionDefinition) {
  const requiresCollection = fashionStoreCollectionSectionTypes.has(section.type);
  const settings = section.settings
    .filter(({ id }) => !isShellSetting(id))
    .map((setting) =>
      homeTypes.has(section.type) && setting.id === "featured-collection"
        ? { ...setting, required: requiresCollection }
        : setting,
    );
  if (homeTypes.has(section.type)) {
    if (!settings.some(({ id }) => id === "featured-collection"))
      settings.push({
        id: "featured-collection",
        kind: "collection-reference",
        required: requiresCollection,
        label: "Collection",
      });
    if (!settings.some(({ id }) => id === "featured-product"))
      settings.push({
        id: "featured-product",
        kind: "product-reference",
        required: false,
        label: "Featured product",
      });
  }
  return settings;
}
export const fashionStoreVisualV13Package = themePackageSchema.parse({
  manifest: {
    ...structuredClone(fashionStoreManifest),
    themeVersion: "1.3.0",
    configurationSchemaVersion: 4,
    shellSettings: [
      ...shellSettings,
      { id: "header-menu", kind: "navigation-reference", required: false, label: "Header menu" },
      { id: "footer-menu", kind: "navigation-reference", required: false, label: "Footer menu" },
    ],
    shellCapabilities: [],
    componentRegistry: {
      ...structuredClone(fashionStoreManifest.componentRegistry),
      blocks: fashionStoreManifest.componentRegistry.blocks.map((block) => ({
        ...block,
        settings: [
          ...block.settings.map((setting) =>
            setting.kind === "asset" && (setting.id === "product-image" || setting.id === "image")
              ? { ...setting, allowCatalogMedia: true }
              : setting,
          ),
          ...(block.type === "fashion-store.hero-slide"
            ? [{ id: "button-label", label: "Button text", kind: "text", default: "Shop Now", maxLength: 60, required: false }]
            : []),
        ],
      })),
      sections: fashionStoreManifest.componentRegistry.sections.map((section) => ({
        ...structuredClone(section),
        settings: withReferenceFields(section),
        ...(homeTypes.has(section.type)
          ? {
              authoring: {
                label: section.type.replace("fashion-store.", "").replaceAll("-", " "),
                maxInstances: section.type === "fashion-store.hero" ? 1 : 6,
                pageTypes: ["home"],
              },
            }
          : {}),
        ...(section.type === "fashion-store.products"
          ? {
              settings: [
                ...withReferenceFields(section),
                {
                  id: "product-layout",
                  kind: "select",
                  required: true,
                  default: "best-sellers",
                  label: "Product layout",
                  options: [
                    { label: "Best sellers", value: "best-sellers" },
                    { label: "Featured products", value: "featured-products" },
                  ],
                },
              ],
            }
          : {}),
      })),
    },
  },
  presets: [fashionStorePreset, fashionStoreUnifiedPreset].map((preset) => ({
    ...structuredClone(preset),
    templates: preset.templates.map((template) => ({
      ...structuredClone(template),
      shell: structuredClone(shell),
      sections: template.sections.map((section) => ({
        ...structuredClone(section),
        settings: Object.fromEntries(
          Object.entries(section.settings).filter(([id]) => !isShellSetting(id)),
        ),
        ...(section.type === "fashion-store.hero" ? { required: false } : {}),
        ...(section.type === "fashion-store.products"
          ? {
              settings: {
                ...Object.fromEntries(
                  Object.entries(section.settings).filter(([id]) => !isShellSetting(id)),
                ),
                "product-layout": section.id.includes("featured")
                  ? "featured-products"
                  : "best-sellers",
              },
            }
          : {}),
      })),
    })),
  })),
});

// Retain the exact 1.3.0 definition for existing snapshots and draft upgrades.
const campaignPackage = structuredClone(fashionStoreVisualV13Package);
campaignPackage.manifest.themeVersion = "1.4.0";
campaignPackage.manifest.configurationSchemaVersion = 5;
const campaignSlide = campaignPackage.manifest.componentRegistry.blocks.find(
  ({ type }) => type === "fashion-store.hero-slide",
)!;
campaignSlide.settings = campaignSlide.settings.map((setting) => {
  if (setting.id === "price" && setting.kind === "text")
    return { ...setting, default: "", required: false };
  if (setting.id === "destination")
    return { id: "destination", kind: "link", label: "Destination", allowedTargets: ["product", "collection"], required: false };
  return setting;
});
export const fashionStoreCampaignV14Package = themePackageSchema.parse(campaignPackage);

const pageCampaignPackage = structuredClone(fashionStoreCampaignV14Package);
pageCampaignPackage.manifest.themeVersion = "1.5.0";
pageCampaignPackage.manifest.configurationSchemaVersion = 6;
const campaignDestination = pageCampaignPackage.manifest.componentRegistry.blocks
  .find(({ type }) => type === "fashion-store.hero-slide")!
  .settings.find(({ id }) => id === "destination");
if (campaignDestination?.kind !== "link") throw new Error("Expected a Hero slide destination link.");
campaignDestination.allowedTargets.push("page");
export const fashionStoreEditorPackage = themePackageSchema.parse(pageCampaignPackage);

export const fashionStoreEditorDescriptor: StorefrontThemeDescriptor = {
  id: "fashion-store",
  themeVersion: fashionStoreEditorPackage.manifest.themeVersion,
  configurationSchemaVersion: fashionStoreEditorPackage.manifest.configurationSchemaVersion,
  platformContractVersion: fashionStoreEditorPackage.manifest.platformContractVersion,
  platformCompatibility: fashionStoreEditorPackage.manifest.platformCompatibility,
  presets: fashionStoreEditorPackage.presets.map(({ id }) => id),
  supportedPageTemplates: fashionStoreEditorPackage.manifest.supportedPageTemplates,
};
