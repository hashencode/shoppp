import { describe, expect, test } from "bun:test";
import { homeBlockDestinations, resolveFashionStoreHomeFoundation, resolveLiveHomeData } from "../app/themes/fashion-store/components/sections/home-section-context";
import { campaignPresentation } from "../app/themes/fashion-store/contracts/block-destinations";
import { migrateFashionStoreCampaignOverrides } from "../app/themes/fashion-store/authoring/migration";
import { fashionStoreThemeRoutes } from "../app/themes/fashion-store/page-contracts";
import { resolveThemeRoute } from "../app/theme-engine/routes";
import { composeStoreEditorPreview } from "../editor/app/store-composition";
import { catalogReleaseV3Schema, type PageTemplate, themePackageSchema } from "@shoppp/contracts";
import { composeEditorExperienceRoute } from "../app/theme-engine/composer";
import { fashionStoreCompositionAdapter } from "../app/themes/fashion-store/composition";
import { fashionStoreSectionComposition } from "../app/themes/fashion-store/successor/composition";
import { fashionStoreCampaignV14Package, fashionStoreEditorPackage } from "../app/themes/fashion-store/authoring/package";
import { editorDocument, editorRelease } from "./fixtures/editor-context";
import { themeStyleCss } from "../app/theme-engine/styles";
import { fashionStoreSuccessorPackage } from '../app/themes/fashion-store/package-registry';

function compose(document = editorDocument, release = editorRelease) {
  return composeEditorExperienceRoute({
    experience: { bindings: document.bindings, resolvedTemplates: document.templates, themeId: "fashion-store", themeVersion: fashionStoreEditorPackage.manifest.themeVersion, configurationSchemaVersion: fashionStoreEditorPackage.manifest.configurationSchemaVersion },
    release, route: { id: "home", pageType: "home", path: "/", variant: "home" }, path: "/", locale: "en",
    adapter: fashionStoreCompositionAdapter, sectionComposition: fashionStoreSectionComposition,
  });
}
describe("transient visual editor composition", () => {
  test("limits campaign destinations by exact package version", () => {
    for (const source of [fashionStoreCampaignV14Package, fashionStoreEditorPackage]) {
      const theme = structuredClone(source);
      const settings = theme.presets[0]!.templates[0]!.sections[0]!.blocks[0]!.settings;
      settings.destination = { label: "Summer edit", targetBehavior: "same-window", target: {
        kind: "internal", reference: { kind: "page", id: "page.summer" },
      } };
      expect(themePackageSchema.safeParse(theme).success).toBe(source === fashionStoreEditorPackage);
      settings.destination = { label: "External", targetBehavior: "same-window", target: {
        kind: "external", url: "https://example.com/summer",
      } };
      expect(themePackageSchema.safeParse(theme).success).toBe(false);
    }
  });
  test("previews and publishes the same campaign destination and price", () => {
    const document = structuredClone(editorDocument);
    const home = document.templates[0]!;
    const hero = home.sections[0]!;
    const slide = hero.blocks[0]!;
    const release = structuredClone(editorRelease);
    const collection = release.collections.find((item) => item.productIds.length > 1)!;
    const product = release.products.find((item) => collection.productIds.includes(item.id))!;
    const setTarget = (kind: "product" | "collection" | "page", id: string) => {
      slide.settings.destination = { label: "Shop", target: { kind: "internal", reference: { kind, id } }, targetBehavior: "same-window" };
    };
    const check = (expected: { href: string; price: string; buttonLabel?: string }) => {
      const edited = composeStoreEditorPreview({ adapter: fashionStoreCompositionAdapter, document, editorLocale: "en", path: "/", release, template: home });
      for (const result of [edited, compose(document, release)]) {
        const presentation = homeBlockDestinations(result.viewModels[hero.id]!);
        expect(campaignPresentation(slide, presentation)).toEqual(expected);
      }
    };
    slide.settings.price = "";
    check({ href: "", price: "" });
    slide.settings.price = "$199.00";
    slide.settings["button-label"] = "View this collection";
    check({ href: "/shop", price: "$199.00", buttonLabel: "Shop all products" });
    slide.settings.price = "";
    setTarget("collection", collection.id);
    check({ href: `/collections/${collection.slug}`, price: "$65.00", buttonLabel: "View this collection" });
    delete slide.settings["button-label"];
    check({ href: `/collections/${collection.slug}`, price: "$65.00" });
    setTarget("product", product.id);
    product.variants.forEach((variant) => {
      variant.prices = [{ amount: 3900, currency: "EUR" }, { amount: 8900, currency: "USD" }];
    });
    check({ href: `/products/${product.slug}`, price: "$89.00" });
    product.presentation = { ...product.presentation, purchaseStatus: "unverified" };
    check({ href: `/products/${product.slug}`, price: "" });
    setTarget("collection", collection.id);
    const eligible = release.products.filter((item) =>
      collection.productIds.includes(item.id) && item.id !== product.id &&
      item.status === "published" && item.presentation?.purchaseStatus !== "unverified",
    );
    for (const item of eligible) {
      for (const variant of item.variants) variant.prices = [{ amount: 9900, currency: "USD" }];
    }
    check({ href: `/collections/${collection.slug}`, price: "$99.00" });
    setTarget("product", product.id);
    slide.settings.price = "$72.00";
    check({ href: `/products/${product.slug}`, price: "$72.00" });
    slide.settings.price = "";
    setTarget("product", "missing-product");
    check({ href: "", price: "" });
    slide.settings.price = "$72.00";
    check({ href: "", price: "$72.00" });
    const campaign = {
      id: "page.summer", kind: "page" as const, slug: "summer", route: "/pages/summer",
      title: "Summer edit", digest: "a".repeat(64), version: 1, payload: { sections: [{ id: "intro", kind: "paragraph" as const, text: "A summer collection." }] },
    };
    release.content.push(campaign);
    setTarget("page", campaign.id);
    slide.settings.price = "";
    check({ href: "", price: "" });
    release.routes.push(campaign.route);
    release.routeOutput.push(campaign.route);
    slide.settings["button-label"] = "Explore the summer edit";
    check({ href: campaign.route, price: "", buttonLabel: "Explore the summer edit" });
  });
  test("upgrades saved campaign destinations while preserving manual prices and source overrides", () => {
    const slide = structuredClone(editorDocument.templates[0]!.sections[0]!.blocks[0]!);
    slide.settings.destination = { kind: "collection", id: editorRelease.collections[0]!.id };
    slide.settings.price = "$77";
    const source = { schemaVersion: 4, templateId: "home", presetId: "source-parity", operations: [
      { kind: "add-block" as const, block: slide, sectionId: "hero" },
      { kind: "set-setting" as const, instanceId: slide.id, settingId: "destination", value: slide.settings.destination },
    ] };
    const [upgraded] = migrateFashionStoreCampaignOverrides([source]);
    const link = { target: { kind: "internal", reference: slide.settings.destination } };
    expect(upgraded).toMatchObject({ schemaVersion: 5, operations: [
      { block: { settings: { destination: link, price: "$77" } } }, { value: link },
    ] });
    expect(source.operations[0]).toMatchObject({ block: { settings: { destination: { kind: "collection" } } } });
  });
  test('keeps the old asset reader while bounding new visual authoring to declared Theme assets', () => {
    const legacy = structuredClone(fashionStoreSuccessorPackage);
    const current = structuredClone(fashionStoreEditorPackage);
    for (const theme of [legacy, current]) {
      const block = theme.presets[0]!.templates[0]!.sections[0]!.blocks[0]!;
      block.settings['product-image'] = { kind: 'theme', path: 'assets/custom-valid-path.webp', alt: 'Historical media', width: 900, height: 900 };
    }
    expect(themePackageSchema.safeParse(legacy).success).toBe(true);
    expect(themePackageSchema.safeParse(current).success).toBe(false);
  });
  test("validates editable campaign media and copy without opening decorative images to catalog URLs", () => {
    const current = structuredClone(fashionStoreEditorPackage);
    const hero = current.presets[0]!.templates[0]!.sections[0]!.blocks[0]!;
    const asset = { kind: "catalog" as const, alt: "Summer campaign", key: "catalog/theme-media/summer.webp", width: 900, height: 600 };
    hero.settings["product-image"] = asset;
    hero.settings["button-label"] = "See the summer edit";
    expect(themePackageSchema.safeParse(current).success).toBe(true);
    hero.settings["pattern-desktop"] = asset;
    expect(themePackageSchema.safeParse(current).success).toBe(false);
  });
  test("binds campaign images to the catalog version for the editor and the released storefront", () => {
    const document = structuredClone(editorDocument);
    const home = document.templates[0]!;
    const section = home.sections[0]!;
    const asset = { kind: "catalog" as const, alt: "Summer campaign", key: "catalog/theme-media/summer.webp", width: 900, height: 600 };
    section.blocks[0]!.settings["product-image"] = asset;
    const src = "https://media.example.test/catalog-release-media/sha256/frozen-content";
    const release = catalogReleaseV3Schema.parse({ ...editorRelease, themeMedia: [{ key: asset.key, alt: asset.alt, width: asset.width, height: asset.height, src }] });
    const edited = composeStoreEditorPreview({ adapter: fashionStoreCompositionAdapter, document, editorLocale: "en", path: "/", release, template: home });
    const released = compose(document, release);
    for (const result of [edited, released]) {
      expect(result.diagnostics).toEqual([]);
      expect(result.viewModels[section.id]).toMatchObject({ data: { blockMedia: { [asset.key]: src } } });
    }
    expect(compose(document).diagnostics).toContainEqual(expect.objectContaining({
      code: "catalog-reference-missing", sectionId: section.id, settingId: "product-image",
    }));
  });
  test("uses the canonical renderer projection without forging an approved Snapshot", () => {
    const result = compose();
    expect(result.diagnostics).toEqual([]);
    expect(result.shell?.siteName).toBe("Editor fixture store");
    expect(result.viewModels[editorDocument.templates[0]!.sections[0]!.id]).toBeDefined();
  });
  test("composes authored copy without catalog bindings on static Home sections", () => {
    const document = structuredClone(editorDocument);
    const home = document.templates[0]!;
    const products = home.sections.find(({ type }) => type === "fashion-store.products")!;
    const services = home.sections.find(({ type }) => type === "fashion-store.services")!;
    const dataSectionIds = home.sections
      .filter(({ type }) => ["fashion-store.products", "fashion-store.collection-feature", "fashion-store.product-merchandising"].includes(type))
      .map(({ id }) => id);
    document.bindings = document.bindings.filter(({ instanceId }) => dataSectionIds.includes(instanceId));
    const result = compose(document);
    expect(result.diagnostics).toEqual([]);
    const serviceBlock = resolveFashionStoreHomeFoundation(result.viewModels[services.id]!, services).services[0]!;
    expect(serviceBlock.title).toBe(services.blocks[0]!.settings.title);
    document.bindings.push({
      id: "old-unused-collection",
      instanceId: services.id,
      kind: "catalog",
      settingId: "featured-collection",
      reference: { kind: "collection", id: crypto.randomUUID() },
    });
    document.bindings = document.bindings.filter(({ instanceId }) => instanceId !== products.id);
    expect(compose(document).diagnostics).toEqual([expect.objectContaining({
      code: "catalog-binding-missing", sectionId: products.id, settingId: "featured-collection",
    })]);
  });
  test("keeps the shared shell after removing Hero and gives a new section its own binding", () => {
    const document = structuredClone(editorDocument);
    const home = document.templates[0]!;
    home.sections = home.sections.filter(({ type }) => type !== "fashion-store.hero");
    const products = structuredClone(home.sections.find(({ type }) => type === "fashion-store.products")!);
    products.id = "new-products";
    home.sections.push(products);
    document.bindings.push({ id: "new-products-binding", instanceId: "new-products", kind: "catalog", settingId: "featured-collection", reference: { id: editorRelease.collections[0]!.id, kind: "collection" } });
    expect(compose(document).diagnostics).toEqual([]);
    expect(compose(document).shell?.siteName).toBe("Editor fixture store");
    expect(compose(document).viewModels["new-products"]).toBeDefined();
    expect(themePackageSchema.safeParse({ ...fashionStoreEditorPackage, presets: [{ ...fashionStoreEditorPackage.presets[0], templates: document.templates }] }).success).toBe(true);
  });
  test("applies bounded styles while leaving default parity untouched", () => {
    expect(themeStyleCss(undefined)).toBe("");
    const css = themeStyleCss({ accent: "#123456", font: "outfit", spacing: 24, buttonRadius: 12 });
    expect(css).toContain("--base-color:#123456");
    expect(css).toContain("--sf-action-primary-bg:#123456");
    expect(css).toContain('--sf-font-sans:"Outfit", sans-serif');
    expect(css).toContain("--sf-radius-control:12px");
    expect(css).toContain(".site-shell>*+*{margin-top:24px");
    expect(css).toContain("border-radius:12px");
    expect(css).toContain('h1{font-family:"Outfit", sans-serif!important}');
  });
});

describe("current store editor canvas", () => {
  const empty = {
    ...editorRelease,
    site: { ...editorRelease.site, name: "" },
    products: [],
    collections: [],
    navigation: [],
    content: [],
    routes: [],
  };
  function preview(
    pageType: PageTemplate["pageType"],
    release = editorRelease,
    document = editorDocument,
    path = "/",
  ) {
    const template = document.templates.find((item) => item.pageType === pageType)!;
    return composeStoreEditorPreview({
      adapter: fashionStoreCompositionAdapter,
      document,
      editorLocale: "zh-CN",
      path,
      release,
      route: resolveThemeRoute(path, fashionStoreThemeRoutes, release, "live"),
      template,
    });
  }
  test("renders draft Home blocks and independent, actionable collection gaps for an empty store", () => {
    const draft = { ...structuredClone(editorDocument), bindings: [] };
    const home = draft.templates.find(({ pageType }) => pageType === "home")!;
    const services = home.sections.find(({ type }) => type === "fashion-store.services")!;
    services.blocks[0]!.settings.title = "Edited delivery title";
    const result = preview("home", empty, draft);
    expect(result.shell?.siteName).toBe("尚未设置店名");
    const sections = home.sections.filter(({ type }) => type === "fashion-store.products");
    expect(sections).toHaveLength(2);
    for (const section of sections)
      expect(result.viewModels[section.id]).toMatchObject({
        state: "empty",
        data: { editorEmpty: "chooseCollection" },
      });
    const data = resolveFashionStoreHomeFoundation(result.viewModels[services.id]!, services);
    expect(data.services[0]?.title).toBe("Edited delivery title");
    expect(result.viewModels[services.id]).toMatchObject({ data: { resourceDestinations: [] } });
    expect(catalogReleaseV3Schema.safeParse(empty).success).toBe(false);
  });
  test("a stale binding degrades only its own section while another uses real merchandise", () => {
    const draft = structuredClone(editorDocument);
    const home = draft.templates.find(({ pageType }) => pageType === "home")!;
    const [first, second] = home.sections.filter(({ type }) => type === "fashion-store.products");
    const stale = draft.bindings.find((item) => item.instanceId === first!.id)!;
    if (stale.kind !== "catalog") throw new Error("Missing catalog binding");
    stale.reference.id = "removed-collection";
    const result = preview("home", editorRelease, draft);
    expect(result.viewModels[first!.id]).toMatchObject({
      data: { editorEmpty: "missingCollection" },
    });
    const populated = result.viewModels[second!.id]!;
    const cards = resolveLiveHomeData(populated).products;
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect(editorRelease.collections[0]!.productIds).toContain(card.id);
  });
  test("absent details keep a local empty region; checkout and cart keep their theme models", () => {
    for (const [type, path, reason] of [
      ["product", "/product", "noProduct"],
      ["collection", "/shop", "noCollection"],
      ["content", "/content", "noContent"],
    ] as const) {
      const result = preview(type, empty, editorDocument, path);
      expect(Object.values(result.viewModels)[0]).toMatchObject({ data: { editorEmpty: reason } });
    }
    for (const page of ["cart", "checkout"] as const)
      expect(
        Object.values(preview(page, empty, editorDocument, "/" + page).viewModels)[0]?.kind,
      ).toBe(page);
  });
  test("an empty collection only displays a separately featured product in a featured list", () => {
    const release = structuredClone(editorRelease);
    release.collections[0]!.productIds = [];
    const draft = structuredClone(editorDocument);
    const sections = draft.templates[0]!.sections.filter(
      ({ type }) =>
        type === "fashion-store.products" || type === "fashion-store.product-merchandising",
    );
    for (const section of sections) {
      section.visible = true;
      draft.bindings.push({
        kind: "catalog",
        id: "featured-" + section.id,
        instanceId: section.id,
        settingId: "featured-product",
        reference: { kind: "product", id: release.products[0]!.id },
      });
    }
    const result = preview("home", release, draft);
    for (const section of sections) {
      if (section.settings["product-layout"] === "featured-products") {
        expect(resolveLiveHomeData(result.viewModels[section.id]!).featuredProduct?.id).toBe(
          release.products[0]!.id,
        );
      } else {
        expect(result.viewModels[section.id]).toMatchObject({
          data: { editorEmpty: "emptyCollection" },
        });
      }
    }
  });
  test("a large collection keeps full membership and displays the first 24 eligible cards", () => {
    const release = structuredClone(editorRelease);
    const original = release.products[0]!;
    const item = release.collections[0]!;
    release.products = Array.from({ length: 26 }, (_, index) => ({
      ...original,
      id: crypto.randomUUID(),
      slug: "product-" + index,
    }));
    release.products[0]!.variants = [];
    item.productIds = release.products.map(({ id }) => id);
    const result = preview("collection", release, editorDocument, "/collections/" + item.slug);
    const model = Object.values(result.viewModels)[0]!;
    if (model.kind !== "collection-grid") throw new Error("Missing collection grid");
    expect(model.resource?.productIds).toHaveLength(26);
    expect(model.products.map(({ id }) => id)).toEqual(item.productIds.slice(1, 25));
    const noDefault = preview("collection", release, { ...editorDocument, bindings: [] }, "/shop");
    expect(Object.values(noDefault.viewModels)[0]).toMatchObject({
      data: { editorEmpty: "selectPreviewCollection" },
    });
  });
  test("a published product without gallery media still shows its name and price", () => {
    const release = structuredClone(editorRelease);
    const item = release.products[0]!;
    item.media = [];
    item.description = "";
    item.presentation = { ...item.presentation, colorMediaIds: { Black: ["removed-image"] } };
    const result = preview("product", release, editorDocument, "/products/" + item.slug);
    expect(Object.values(result.viewModels)[0]).toMatchObject({
      kind: "product",
      heading: item.name,
      media: [],
      colorMedia: {},
      description: "暂无商品描述",
    });
  });
  test("the current product preview changes when the published catalog changes", () => {
    const previous = structuredClone(editorRelease);
    const product = previous.products[0]!;
    const path = "/products/" + product.slug;
    const revision = { ...product, name: "Updated shirt" };
    const published = structuredClone(previous);
    published.releaseId = "new-product-release";
    published.products[0] = revision;
    const productHeading = (release: typeof previous) =>
      Object.values(preview("product", release, editorDocument, path).viewModels)[0];
    expect(productHeading(previous)).toMatchObject({ heading: product.name });
    expect(productHeading(published)).toMatchObject({ heading: revision.name });
    expect(productHeading(previous)).toMatchObject({ heading: product.name });
  });
  test("two selected route objects render from the store without changing the document", () => {
    const draft = structuredClone(editorDocument);
    for (const item of editorRelease.products.slice(0, 2)) {
      const result = preview("product", editorRelease, draft, "/products/" + item.slug);
      expect(Object.values(result.viewModels)[0]).toMatchObject({
        kind: "product",
        resource: { id: item.id },
      });
    }
    const unpriced = structuredClone(editorRelease);
    const item = unpriced.products[0]!;
    for (const variant of item.variants) variant.prices = [];
    const result = preview("product", unpriced, draft, "/products/" + item.slug);
    expect(Object.values(result.viewModels)[0]).toMatchObject({
      data: { editorEmpty: "noPrice", name: item.name },
    });
    expect(draft).toEqual(editorDocument);
  });
});
