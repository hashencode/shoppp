import type {
  CatalogReleaseV3,
  EditorDocument,
  ExperienceSnapshot,
  PageTemplate,
} from "@shoppp/contracts";
import {
  collectionViewModel,
  contentViewModel,
  heroDestinations,
  homeResourceDestinations,
  homeViewModel,
  productViewModel,
  relatedCollectionForProduct,
  resolveBlockMedia,
  shellViewModel,
  transactionViewModel,
  type ComposedExperienceRoute,
} from "../../app/theme-engine/composer";
import {
  fashionStoreCollectionSectionTypes,
  fashionStoreSectionReadsBinding,
} from "../../app/themes/fashion-store/successor/composition";
import type { ThemeCompositionAdapter } from "../../app/theme-engine/composition";
import type { ResolvedThemeRouteContract } from "../../app/theme-engine/routes";
import type { PresentationViewModel } from "../../app/theme-engine/view-models";

export type EmptyReason =
  | "chooseCollection"
  | "missingCollection"
  | "emptyCollection"
  | "noPrice"
  | "noProduct"
  | "selectPreviewCollection"
  | "noCollection"
  | "noContent";

function emptySection(reason: EmptyReason, name?: string): PresentationViewModel {
  return { kind: "theme-section", state: "empty", data: { editorEmpty: reason, ...(name ? { name } : {}) } };
}

export function composeStoreEditorPreview(input: {
  adapter: ThemeCompositionAdapter;
  contact?: ExperienceSnapshot["contact"];
  document: EditorDocument;
  editorLocale: string;
  path: string;
  release: CatalogReleaseV3;
  route?: ResolvedThemeRouteContract;
  template: PageTemplate;
}): ComposedExperienceRoute {
  const { adapter, contact, document, path, route, template } = input;
  const release = input.release.site.name.trim()
    ? input.release
    : {
        ...input.release,
        site: {
          ...input.release.site,
          name: input.editorLocale.startsWith("zh") ? "尚未设置店名" : "Store name not set",
        },
      };
  const currency = release.site.defaultCurrency;
  const locale = "en";
  const products = new Map(
    release.products
      .filter(({ status }) => status === "published")
      .map((product) => [product.id, product]),
  );
  const collections = new Map(
    release.collections
      .filter(({ status }) => status === "published")
      .map((collection) => [collection.id, collection]),
  );
  const destinations = homeResourceDestinations(release);
  const mediaByKey = new Map(release.themeMedia?.map(({ key, src }) => [key, src]));
  const home = document.templates.find(({ pageType }) => pageType === "home");
  const hero = home?.sections.find(({ type }) => type === "fashion-store.hero");
  const shellSettings = template.shell?.settings ?? home?.shell?.settings ?? hero?.settings ?? {};
  const shell = shellViewModel(adapter, release, shellSettings, contact, true);
  const viewModels: Record<string, PresentationViewModel> = {};
  for (const section of template.sections.filter(({ visible }) => visible)) {
    const bindingInstance =
      template.pageType === "home" && !template.shell && hero ? hero.id : section.id;
    const binding = (setting: string, kind: "product" | "collection") => {
      const candidate = document.bindings.find(
        (item) =>
          item.kind === "catalog" &&
          item.instanceId === bindingInstance &&
          item.settingId === setting,
      );
      return candidate?.kind === "catalog" && candidate.reference.kind === kind
        ? candidate.reference.id
        : undefined;
    };
    if (template.pageType === "home") {
      if (!fashionStoreCollectionSectionTypes.has(section.type)) {
        viewModels[section.id] = {
          kind: "theme-section",
          state: "populated",
          data: {
            presentation: section.settings,
            resourceDestinations: section.type === "fashion-store.hero"
              ? heroDestinations(release, section, products, collections) : destinations,
            blockMedia: resolveBlockMedia(section, mediaByKey),
          },
        };
        continue;
      }
      const id = binding("featured-collection", "collection");
      const collection = id ? collections.get(id) : undefined;
      if (!collection) {
        viewModels[section.id] = emptySection(id ? "missingCollection" : "chooseCollection");
        continue;
      }
      const featured =
        !template.shell || fashionStoreSectionReadsBinding(section, "featured-product")
          ? binding("featured-product", "product")
          : undefined;
      const model = homeViewModel(
        adapter,
        release,
        collection,
        products,
        currency,
        locale,
        section.settings,
        featured ? products.get(featured) : undefined,
        contact,
        true,
      );
      const showsFeaturedProduct =
        section.type === "fashion-store.products" &&
        section.settings["product-layout"] === "featured-products" &&
        model.featuredProduct;
      if (
        !model.products.length &&
        !showsFeaturedProduct &&
        section.type !== "fashion-store.collection-feature"
      ) {
        viewModels[section.id] = emptySection("emptyCollection");
        continue;
      }
      viewModels[section.id] = {
        kind: "theme-section",
        state: "populated",
        data: {
          home: model,
          ...adapter.home?.sectionData?.({ home: model, sectionType: section.type }),
          mode: "live",
          presentation: section.settings,
          sectionType: section.type,
        },
      };
    } else if (template.pageType === "product") {
      const product = products.get(route?.parameters?.productId ?? "");
      const related = binding("related-collection", "collection");
      viewModels[section.id] =
        (product &&
          productViewModel(
            release,
            products,
            product.description.trim()
              ? product
              : {
                  ...product,
                  description: input.editorLocale.startsWith("zh")
                    ? "暂无商品描述"
                    : "No product description yet",
                },
            locale,
            relatedCollectionForProduct(release, product, related),
            section.settings,
            true,
          )) ??
        (product ? emptySection("noPrice", product.name) : emptySection("noProduct"));
    } else if (template.pageType === "collection") {
      const id =
        route?.parameters?.collectionId ??
        (route ? binding("default-collection", "collection") : undefined);
      const collection = collections.get(id ?? "");
      viewModels[section.id] = collection
        ? collectionViewModel(collection, products, currency, locale, section.settings, 24)
        : emptySection(collections.size ? "selectPreviewCollection" : "noCollection");
    } else if (template.pageType === "content") {
      const model =
        route && contentViewModel(adapter, path, section.settings, release, locale, contact);
      const dynamic = route?.family === "released-page" || route?.family === "released-article";
      viewModels[section.id] =
        model && (!dynamic || model.kind === "released-content")
          ? model
          : emptySection("noContent");
    } else if (template.pageType === "cart" || template.pageType === "checkout") {
      viewModels[section.id] = transactionViewModel(
        adapter,
        template.pageType,
        section.settings,
        release,
      );
    }
  }
  return {
    diagnostics: [],
    locale,
    ok: true,
    pageId: template.id,
    path,
    releaseId: release.releaseId,
    shell,
    template,
    viewModels,
  };
}
