import { themeCompositionDescriptorSchema, type SectionInstance } from "@shoppp/contracts";

export const fashionStoreHomeSections = [
  { fixtureResource: "home", id: "fashion-store-home", required: true, type: "fashion-store.hero" },
  {
    fixtureResource: "services",
    id: "fashion-store-home-services",
    required: false,
    type: "fashion-store.services",
  },
  {
    fixtureResource: "categories",
    id: "fashion-store-home-categories",
    required: false,
    type: "fashion-store.categories",
  },
  {
    fixtureResource: "best-sellers",
    id: "fashion-store-home-best-sellers",
    required: false,
    type: "fashion-store.products",
  },
  {
    fixtureResource: "promotion",
    id: "fashion-store-home-promotion",
    required: false,
    type: "fashion-store.promotion",
  },
  {
    fixtureResource: "collection",
    id: "fashion-store-home-collection",
    required: false,
    type: "fashion-store.collection-feature",
  },
  {
    fixtureResource: "brands",
    id: "fashion-store-home-brands",
    required: false,
    type: "fashion-store.brand-strip",
  },
  {
    fixtureResource: "featured-products",
    id: "fashion-store-home-featured-products",
    required: false,
    type: "fashion-store.products",
  },
  {
    fixtureResource: "marquee",
    id: "fashion-store-home-marquee",
    required: false,
    type: "fashion-store.marquee",
  },
  {
    fixtureResource: "magazine",
    id: "fashion-store-home-magazine",
    required: false,
    type: "fashion-store.editorial",
  },
  {
    fixtureResource: "product-merchandising",
    id: "fashion-store-home-product-merchandising",
    required: false,
    type: "fashion-store.product-merchandising",
  },
] as const;

export const fashionStoreHomeSectionTypes = [
  ...new Set(fashionStoreHomeSections.map(({ type }) => type)),
];

export const fashionStoreCollectionSectionTypes: ReadonlySet<string> = new Set([
  "fashion-store.collection-feature",
  "fashion-store.product-merchandising",
  "fashion-store.products",
]);

// Schema 4 retains historical per-section binding fields when a layout does not read them.
export function fashionStoreSectionReadsBinding(section: SectionInstance, settingId: string) {
  if (!fashionStoreHomeSections.some(({ type }) => type === section.type)) return true;
  if (settingId === "featured-collection")
    return fashionStoreCollectionSectionTypes.has(section.type);
  if (settingId === "featured-product") {
    return (
      section.type === "fashion-store.product-merchandising" ||
      (section.type === "fashion-store.products" && section.settings["product-layout"] === "featured-products")
    );
  }
  return true;
}

export const fashionStoreFixtureBindingAliases = Object.fromEntries(
  fashionStoreHomeSections
    .slice(1)
    .map(({ fixtureResource, id }) => [
      id,
      { resource: fixtureResource, sourceInstanceId: fashionStoreHomeSections[0].id },
    ]),
);

export type FashionStoreProductSectionVariant = "best-sellers" | "featured-products";

export function fashionStoreProductSectionVariant(
  instanceId: string,
): FashionStoreProductSectionVariant {
  const resource = fashionStoreHomeSections.find(({ id }) => id === instanceId)?.fixtureResource;
  if (resource === "best-sellers" || resource === "featured-products") return resource;
  throw new Error(`Unknown Fashion Store products Section instance ${instanceId}.`);
}

const homeBindings = [
  {
    cardinality: "required",
    name: "featured-collection",
    referenceKind: "collection",
    settingId: "featured-collection",
  },
  {
    cardinality: "optional",
    name: "featured-product",
    referenceKind: "product",
    settingId: "featured-product",
  },
] as const;

export const fashionStoreSectionComposition = themeCompositionDescriptorSchema.parse({
  pageTypes: ["home"],
  rendererShell: {
    fixtureResource: "home",
    liveResolver: "experience-shell",
    owner: "renderer",
    sourceSectionType: "fashion-store.hero",
  },
  sections: Object.fromEntries(
    fashionStoreHomeSectionTypes.map((type) => [
      type,
      {
        bindings: [...homeBindings],
        fixture: { kind: "theme-section" },
        live: { kind: "theme-section", resolver: "home-sections" },
        shell: "none",
      },
    ]),
  ),
});
